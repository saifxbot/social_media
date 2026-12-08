import { introspectWorkflowInstance } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markHot } from "../src/db";
import { promoteInstanceId, type PromoteParams } from "../src/promote";
import { bytes, fakeHostbrr, insertVideo, sha256, uid, videoRow } from "./helpers";

const MiB = 1024 * 1024;

afterEach(() => {
  vi.restoreAllMocks();
});

/** A video already claimed for promotion (what startPromotion does before creating the instance). */
async function promotingVideo(size: number) {
  const id = uid();
  const path = `2024/02/${id}.mp4`;
  const row = await insertVideo({ id, path, size_bytes: size, tier: "promoting", generation: 1 });
  return { id, path, instanceId: await promoteInstanceId(id, row.created_at, 1) };
}

function run(instanceId: string, id: string, partSize: number) {
  return env.PROMOTE.create({
    id: instanceId,
    params: { videoId: id, generation: 1, partSize } satisfies PromoteParams,
  });
}

describe("PromoteVideo workflow", () => {
  it("copies a multi-part file byte-for-byte and marks the video hot", async () => {
    const file = bytes(12 * MiB + 123);
    const { id, path, instanceId } = await promotingVideo(file.length);
    const hostbrr = fakeHostbrr({ [path]: file });

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("complete");

    expect(await instance.getOutput()).toEqual({ outcome: "hot", key: `v/${id}/1.mp4` });
    expect(hostbrr.requests.map((r) => r.range)).toEqual([
      `bytes=0-${5 * MiB - 1}`,
      `bytes=${5 * MiB}-${10 * MiB - 1}`,
      `bytes=${10 * MiB}-${file.length - 1}`,
    ]);
    const copy = await env.MEDIA.get(`v/${id}/1.mp4`);
    expect(copy?.httpMetadata?.contentType).toBe("video/mp4");
    expect(await sha256(await copy!.arrayBuffer())).toBe(await sha256(file));
    expect(await videoRow(id)).toMatchObject({ tier: "hot", r2_key: `v/${id}/1.mp4`, promote_failures: 0 });
    expect(hostbrr.requests.every((r) => r.cache === "no-store")).toBe(true);
  });

  it("copies a multi-part file from one whole-file answer when Range is not honoured", async () => {
    const file = bytes(12 * MiB + 123);
    const { id, path, instanceId } = await promotingVideo(file.length);
    const hostbrr = fakeHostbrr({ [path]: file }, { ignoreRange: () => true });

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("complete");

    expect(await instance.getOutput()).toEqual({ outcome: "hot", key: `v/${id}/1.mp4` });
    expect(hostbrr.requests).toHaveLength(1);
    expect(hostbrr.requests[0]?.range).toBe(`bytes=0-${5 * MiB - 1}`);
    const copy = await env.MEDIA.get(`v/${id}/1.mp4`);
    expect(await sha256(await copy!.arrayBuffer())).toBe(await sha256(file));
    expect(await videoRow(id)).toMatchObject({ tier: "hot", r2_key: `v/${id}/1.mp4`, promote_failures: 0 });
  });

  it("fails a later part that comes back whole", async () => {
    const file = bytes(11 * MiB);
    const { id, path, instanceId } = await promotingVideo(file.length);
    fakeHostbrr({ [path]: file }, { ignoreRange: (r) => !r.startsWith("bytes=0-") });

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await instance.modify(async (m) => {
      await m.disableRetryDelays();
    });
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("errored");

    const row = await videoRow(id);
    expect(row).toMatchObject({ tier: "cold", r2_key: null });
    expect(row?.last_error).toContain("ignored the Range");
    expect(await env.MEDIA.head(`v/${id}/1.mp4`)).toBeNull();
  });

  it("refuses a whole-file answer longer than the registered size", async () => {
    const { id, path, instanceId } = await promotingVideo(1000);
    const hostbrr = fakeHostbrr({ [path]: bytes(1001) }, { ignoreRange: () => true });

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("errored");

    expect(hostbrr.requests).toHaveLength(1);
    expect((await videoRow(id))?.tier).toBe("cold");
  });

  it("retries a failed part on its own", async () => {
    const file = bytes(11 * MiB);
    const { id, path, instanceId } = await promotingVideo(file.length);
    const hostbrr = fakeHostbrr({ [path]: file });
    hostbrr.failNext(path, `bytes=${5 * MiB}-${10 * MiB - 1}`, 2);

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await instance.modify(async (m) => {
      await m.disableRetryDelays();
    });
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("complete");

    const statuses = hostbrr.requests.filter((r) => r.range?.startsWith(`bytes=${5 * MiB}-`)).map((r) => r.status);
    expect(statuses).toEqual([500, 500, 206]);
    expect(hostbrr.requests.filter((r) => r.range === `bytes=0-${5 * MiB - 1}`)).toHaveLength(1);
    expect(await sha256(await (await env.MEDIA.get(`v/${id}/1.mp4`))!.arrayBuffer())).toBe(await sha256(file));
  });

  it("gives up on a missing source file and leaves the video cold", async () => {
    const { id, instanceId } = await promotingVideo(1000);
    fakeHostbrr({});

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("errored");

    const row = await videoRow(id);
    expect(row).toMatchObject({ tier: "cold", promote_failures: 1, r2_key: null });
    expect(row?.last_error).toContain("404");
    expect(await env.MEDIA.head(`v/${id}/1.mp4`)).toBeNull();
  });

  it("rejects a source whose size no longer matches", async () => {
    const { id, path, instanceId } = await promotingVideo(1000);
    fakeHostbrr({ [path]: bytes(999) });

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("errored");
    expect((await videoRow(id))?.tier).toBe("cold");
  });

  it("skips videos that are no longer waiting for this promotion", async () => {
    const id = uid();
    const row = await insertVideo({ id, tier: "cold", generation: 1 });
    fakeHostbrr({});
    const instanceId = await promoteInstanceId(id, row.created_at, 1);

    await using instance = await introspectWorkflowInstance(env.PROMOTE, instanceId);
    await run(instanceId, id, 5 * MiB);
    await instance.waitForStatus("complete");
    expect(await instance.getOutput()).toEqual({ outcome: "skipped" });
  });
});

describe("markHot", () => {
  it("only goes live if the copied file is still the registered one", async () => {
    const { id, path } = await promotingVideo(1000);
    await env.DB.prepare("UPDATE videos SET size_bytes = 2000 WHERE id = ?").bind(id).run();
    const copied = { box: "box1", path, size: 1000, key: `v/${id}/1.mp4` };
    expect(await markHot(env.DB, id, 1, copied, Date.now())).toBe("cold");
    expect(await videoRow(id)).toMatchObject({ tier: "cold", r2_key: null, last_error: "file changed during promotion" });
    expect(await markHot(env.DB, id, 1, copied, Date.now())).toBe("gone");
  });
});
