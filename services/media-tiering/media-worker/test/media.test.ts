import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { signedUrl } from "../src/signing";
import { BUNNY, bytes, insertVideo, MEDIA, uid, videoRow, worker } from "./helpers";

const SIZE = 1000;
const content = bytes(SIZE);
let id: string;
let key: string;

async function mediaUrl(path: string, ttl = 600): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  return (await signedUrl(MEDIA, path, exp, env.MEDIA_SIGNING_KEY)).slice(MEDIA.length);
}

beforeAll(async () => {
  id = uid();
  key = `v/${id}/1.mp4`;
  await env.MEDIA.put(key, content, { httpMetadata: { contentType: "video/mp4" } });
  await insertVideo({ id, tier: "hot", generation: 1, r2_key: key });
});

describe("R2 delivery", () => {
  it("serves the whole file", async () => {
    const res = await worker(await mediaUrl(`/${key}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(res.headers.get("etag")).toMatch(/^".+"$/);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(content);
  });

  it.each([
    ["bytes=100-199", 100, 199],
    ["bytes=900-", 900, 999],
    ["bytes=-100", 900, 999],
    ["bytes=990-5000", 990, 999],
    ["bytes=0-0", 0, 0],
  ])("serves %s as 206", async (range, start, end) => {
    const res = await worker(await mediaUrl(`/${key}`), { headers: { range } });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes ${start}-${end}/${SIZE}`);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(content.slice(start, end + 1));
  });

  it("answers 416 for a range past the end", async () => {
    const res = await worker(await mediaUrl(`/${key}`), { headers: { range: "bytes=5000-" } });
    expect(res.status).toBe(416);
    expect(res.headers.get("content-range")).toBe(`bytes */${SIZE}`);
  });

  it("answers HEAD with the size and no body", async () => {
    const res = await worker(await mediaUrl(`/${key}`), { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-length")).toBe(String(SIZE));
    expect(await res.text()).toBe("");
  });

  it("honours If-None-Match", async () => {
    const etag = (await env.MEDIA.head(key))!.httpEtag;
    const res = await worker(await mediaUrl(`/${key}`), { headers: { "if-none-match": etag } });
    expect(res.status).toBe(304);
  });

  it("rejects bad, expired and unsigned links", async () => {
    const good = await mediaUrl(`/${key}`);
    expect((await worker(good.replace("sig=", "sig=A"))).status).toBe(403);
    const expired = await worker(await mediaUrl(`/${key}`, -10));
    expect(expired.status).toBe(403);
    expect(await expired.text()).toBe("link expired");
    expect((await worker(`/${key}`)).status).toBe(403);
    expect((await worker(await mediaUrl("/v/../secret"))).status).toBe(404);
  });

  it("adds CORS headers only for allowed origins", async () => {
    const url = await mediaUrl(`/${key}`);
    const allowed = await worker(url, { headers: { origin: "https://example.com", range: "bytes=0-9" } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://example.com");
    expect(allowed.headers.get("access-control-expose-headers")).toContain("Content-Range");
    const other = await worker(url, { headers: { origin: "https://evil.example" } });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();

    const pre = await worker(url, { method: "OPTIONS", headers: { origin: "https://example.com" } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-headers")).toBe("Range");
  });

  it("redirects to Bunny and resets the video when its R2 copy is missing", async () => {
    const lost = uid();
    const lostKey = `v/${lost}/3.mp4`;
    await insertVideo({ id: lost, tier: "hot", generation: 3, r2_key: lostKey });

    const res = await worker(await mediaUrl(`/${lostKey}`), { redirect: "manual" });
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe(BUNNY);
    expect(location.pathname).toBe(`/v/archive/${lost}.mp4`);
    expect(location.searchParams.get("token")).toMatch(/^HS256-/);

    await vi.waitFor(async () => expect((await videoRow(lost))?.tier).toBe("cold"));
    expect((await videoRow(lost))?.last_error).toBe("R2 copy missing");
  });
});
