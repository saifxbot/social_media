// Copies a video from its HostBrr box into R2, then switches it to "hot".
//
// The file is pulled over HTTPS with signed Range requests and written as an
// R2 multipart upload, one Workflow step per part, so a failed part is retried
// on its own instead of restarting the whole copy. When Range is lost on the way
// (Cloudflare answered a whole-file 200 in production), the first step stores
// every part from that one answer.

import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep, type WorkflowStepConfig } from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import { boxFileUrl, getBox, getPolicy, r2KeyFor } from "./config";
import {
  claimForPromotion,
  getVideo,
  markHot,
  markPromotionFailed,
  releasePromotionBytes,
  reservePromotionBytes,
} from "./db";
import { log, logError } from "./http";
import { dailyPromotionBytes, dayNumber, maxHotBytes, type PromotionReason } from "./policy";

export const DEFAULT_PART_SIZE = 64 * 1024 * 1024;
const PARALLEL_PARTS = 4;
const SOURCE_URL_TTL_SECONDS = 3600;
const READ_CHUNK = 1024 * 1024; // bytes read at a time when one answer is split into parts

const COPY_STEP: WorkflowStepConfig = {
  retries: { limit: 5, delay: "30 seconds", backoff: "exponential" },
  timeout: "15 minutes",
};
const DB_STEP: WorkflowStepConfig = {
  retries: { limit: 5, delay: "5 seconds", backoff: "exponential" },
  timeout: "1 minute",
};

export interface PromoteParams {
  videoId: string;
  generation: number;
  partSize: number;
}

interface CopyJob {
  box: string;
  path: string;
  size: number;
  contentType: string;
  key: string;
}

/**
 * Workflow instance id for one promotion. Instance ids are at most 100 characters, and video
 * ids can be 128, so the id is a hash. The row's creation time tells apart a video that was
 * deleted and registered again, whose generations start over.
 */
export async function promoteInstanceId(videoId: string, createdAt: number, generation: number): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(videoId)));
  const hash = Array.from(digest.subarray(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
  return `promote-${hash}-${createdAt.toString(36)}-${generation}`;
}

/**
 * Move a cold video into "promoting" and start its copy. Returns the Workflow
 * instance id, or null when the video wasn't cold (already hot or in progress) or the
 * automatic rules have used up today's promotion budget (POLICY.dailyPromotionGB).
 */
export async function startPromotion(env: Env, videoId: string, reason: PromotionReason): Promise<string | null> {
  const now = Date.now();
  const day = dayNumber(now);
  const automatic = reason !== "manual";
  const limit = automatic ? dailyPromotionBytes(getPolicy(env)) : null;
  let reserved = 0;
  if (limit !== null) {
    const video = await getVideo(env.DB, videoId);
    if (video?.tier !== "cold") return null;
    if (!(await reservePromotionBytes(env.DB, day, video.size_bytes, limit))) {
      // The video stays on HostBrr; a view after midnight UTC tries again.
      log("promotion_budget_reached", { videoId, reason, sizeBytes: video.size_bytes });
      return null;
    }
    reserved = video.size_bytes;
  }
  const release = () => (reserved > 0 ? releasePromotionBytes(env.DB, day, reserved) : Promise.resolve());

  const claim = await claimForPromotion(env.DB, videoId, now, automatic ? maxHotBytes(getPolicy(env)) : null);
  if (claim === null) {
    await release();
    if (automatic && (await getVideo(env.DB, videoId))?.tier === "cold") {
      // R2 holds POLICY.maxHotGB already: the video stays on HostBrr until idle ones are demoted.
      log("hot_storage_full", { videoId, reason });
    }
    return null;
  }
  const { generation } = claim;
  const id = await promoteInstanceId(videoId, claim.createdAt, generation);
  try {
    await env.PROMOTE.create({ id, params: { videoId, generation, partSize: DEFAULT_PART_SIZE } satisfies PromoteParams });
  } catch (err) {
    logError("promotion_start_failed", err, { videoId, generation });
    const message = err instanceof Error ? err.message : String(err);
    await markPromotionFailed(env.DB, videoId, generation, `could not start copy: ${message}`, Date.now());
    await release();
    return null;
  }
  log("promotion_started", { videoId, generation, reason });
  return id;
}

export class PromoteVideo extends WorkflowEntrypoint<Env, PromoteParams> {
  override async run(event: WorkflowEvent<PromoteParams>, step: WorkflowStep) {
    const { videoId, generation, partSize } = event.payload;

    const job = await step.do("load video", DB_STEP, async (): Promise<CopyJob | null> => {
      const video = await getVideo(this.env.DB, videoId);
      if (!video || video.tier !== "promoting" || video.generation !== generation) return null;
      return {
        box: video.box,
        path: video.path,
        size: video.size_bytes,
        contentType: video.content_type,
        key: r2KeyFor(videoId, generation, video.path),
      };
    });
    if (!job) return { outcome: "skipped" as const };

    let uploadId: string | undefined;
    try {
      const id = await step.do("start upload", DB_STEP, async () => {
        const upload = await this.env.MEDIA.createMultipartUpload(job.key, {
          httpMetadata: { contentType: job.contentType },
          customMetadata: { videoId, generation: String(generation) },
        });
        return upload.uploadId;
      });
      uploadId = id;

      const partCount = Math.max(1, Math.ceil(job.size / partSize));
      // Part 1 on its own: if HostBrr's answer ignores Range, this step copies the whole file.
      const parts = await step.do("copy part 1 or whole file", COPY_STEP, () => copyPart(this.env, job, id, 1, partSize));
      for (let first = parts.length + 1; first <= partCount; first += PARALLEL_PARTS) {
        const batch: Promise<R2UploadedPart[]>[] = [];
        for (let n = first; n < first + PARALLEL_PARTS && n <= partCount; n++) {
          batch.push(step.do(`copy part ${n}`, COPY_STEP, () => copyPart(this.env, job, id, n, partSize)));
        }
        parts.push(...(await Promise.all(batch)).flat());
      }

      await step.do("complete upload", DB_STEP, async () => {
        // Idempotent: a retry after a successful complete() finds the object.
        const existing = await this.env.MEDIA.head(job.key);
        const object = existing ?? (await this.env.MEDIA.resumeMultipartUpload(job.key, id).complete(parts));
        if (object.size !== job.size) {
          throw new NonRetryableError(`R2 copy is ${object.size} bytes, expected ${job.size}`);
        }
        return object.size;
      });

      const result = await step.do("mark hot", DB_STEP, () => markHot(this.env.DB, videoId, generation, job, Date.now()));
      if (result !== "hot") {
        // Video was deleted, demoted by an admin, or its file changed meanwhile.
        await step.do("discard copy", DB_STEP, async () => {
          await this.env.MEDIA.delete(job.key);
        });
        log("promotion_discarded", { videoId, generation, result });
        return { outcome: "discarded" as const };
      }
      log("promotion_complete", { videoId, generation, key: job.key, bytes: job.size });
      return { outcome: "hot" as const, key: job.key };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await step.do("clean up failed copy", DB_STEP, async () => {
        if (uploadId) {
          // Best effort: fails harmlessly if the upload already completed or expired.
          await this.env.MEDIA.resumeMultipartUpload(job.key, uploadId)
            .abort()
            .catch(() => undefined);
        }
        await this.env.MEDIA.delete(job.key);
        await markPromotionFailed(this.env.DB, videoId, generation, message, Date.now());
      });
      logError("promotion_failed", err, { videoId, generation });
      throw err;
    }
  }
}

/**
 * Stream one byte range from HostBrr into one multipart part. Part 1 also accepts the whole file
 * in one 200 and then stores every part from it.
 */
export async function copyPart(
  env: Env,
  job: CopyJob,
  uploadId: string,
  partNumber: number,
  partSize: number,
): Promise<R2UploadedPart[]> {
  const box = getBox(env, job.box);
  if (!box) throw new NonRetryableError(`unknown box "${job.box}"`);

  const start = (partNumber - 1) * partSize;
  const end = Math.min(start + partSize, job.size) - 1;
  const length = end - start + 1;
  const exp = Math.floor(Date.now() / 1000) + SOURCE_URL_TTL_SECONDS;
  const source = await boxFileUrl(env, box, job.path, exp);

  // no-store: keep the request out of Cloudflare's cache, which can drop Range.
  const res = await fetch(source, { headers: { range: `bytes=${start}-${end}` }, cache: "no-store" });
  const contentRange = res.headers.get("content-range");
  const declaredLength = res.headers.get("content-length");
  const looksLikeText = /^text\//i.test(res.headers.get("content-type") ?? "");
  const ranged = res.status === 206 && contentRange === `bytes ${start}-${end}/${job.size}`;
  // A whole-file 200 (Range lost on the way; chunked, without Content-Length, through Cloudflare) is
  // fine for part 1 when its length is right or not stated: the parts' FixedLengthStreams and the
  // end-of-body check fail the copy unless it is exactly the registered size. Text answers (error and
  // bot-check pages) are refused outright.
  const whole =
    partNumber === 1 &&
    res.status === 200 &&
    !looksLikeText &&
    (declaredLength === null || declaredLength === String(job.size));
  if (!(ranged || whole) || !res.body) {
    // What came back instead of the video: a few headers and the start of the body (a bot-check
    // or error page shows up here), so a wrong answer can be diagnosed from the workflow log.
    let snippet = "";
    try {
      const reader = res.body?.getReader();
      const first = reader ? await reader.read() : undefined;
      if (first?.value) snippet = new TextDecoder().decode(first.value.slice(0, 160)).replace(/\s+/g, " ");
      await reader?.cancel();
    } catch {
      // diagnostics only
    }
    const seen = ["content-type", "content-length", "content-encoding", "server"]
      .map((name) => `${name}=${res.headers.get(name) ?? "-"}`)
      .join(", ");
    const detail =
      (res.status === 200 && partNumber > 1 ? `HostBrr ignored the Range header for part ${partNumber}; ` : "") +
      `HostBrr answered ${res.status} (content-range: ${contentRange}) for part ${partNumber} [${seen}] ` +
      `body starts: ${JSON.stringify(snippet)}`;
    // 404, or a size that no longer matches, won't fix itself on retry.
    if (res.status === 404 || (res.status === 206 && contentRange && !contentRange.endsWith(`/${job.size}`))) {
      throw new NonRetryableError(detail);
    }
    throw new Error(detail);
  }

  const upload = env.MEDIA.resumeMultipartUpload(job.key, uploadId);
  if (whole) {
    const parts = await copyWholeBody(upload, res.body, job.size, partSize);
    log("copied_without_range", { key: job.key, parts: parts.length });
    return parts;
  }

  // FixedLengthStream gives R2 the length up front and fails on a short read.
  const { readable, writable } = new FixedLengthStream(length);
  const [part] = await Promise.all([upload.uploadPart(partNumber, readable), res.body.pipeTo(writable)]);
  return [{ partNumber: part.partNumber, etag: part.etag }];
}

/**
 * Store one whole-file answer as consecutive parts of partSize bytes (the last one shorter), in
 * order: R2 needs every part but the last to be the same size.
 */
async function copyWholeBody(
  upload: R2MultipartUpload,
  body: ReadableStream<Uint8Array>,
  size: number,
  partSize: number,
): Promise<R2UploadedPart[]> {
  // A byte stream, so a megabyte is read per call (BYOB) instead of many small chunks.
  const reader = body.pipeThrough(new IdentityTransformStream()).getReader({ mode: "byob" });
  try {
    const parts: R2UploadedPart[] = [];
    for (let n = 1, offset = 0; offset < size; n++) {
      const length = Math.min(partSize, size - offset);
      const { readable, writable } = new FixedLengthStream(length);
      const fill = async () => {
        const writer = writable.getWriter();
        for (let left = length; left > 0; ) {
          const want = Math.min(left, READ_CHUNK);
          const { value } = await reader.readAtLeast(want, new Uint8Array(want));
          const got = value?.byteLength ?? 0;
          if (got < want) throw new Error(`HostBrr's answer ended after ${offset + length - left + got} of ${size} bytes`);
          await writer.write(value!);
          left -= want;
        }
        await writer.close();
      };
      // uploadPart first, so the writes above have a reader.
      const [part] = await Promise.all([upload.uploadPart(n, readable), fill()]);
      parts.push({ partNumber: part.partNumber, etag: part.etag });
      offset += length;
    }
    const extra = await reader.read(new Uint8Array(1));
    if (!extra.done && extra.value.byteLength > 0) {
      throw new NonRetryableError(`HostBrr sent more than the registered ${size} bytes`);
    }
    return parts;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
