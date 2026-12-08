import { createHmac } from "node:crypto";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { vi } from "vitest";
import type { VideoRow } from "../src/db";
import handler from "../src/index";
import { DAY_MS, type Policy } from "../src/policy";
import { HOSTBRR, LIBRARY, MEDIA } from "./vars";

export { BUNNY, HOSTBRR, LIBRARY, MEDIA } from "./vars";

let counter = 0;
/** Unique video id per call: test storage is shared between tests in a file. */
export function uid(prefix = "vid"): string {
  return `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;
}

export function worker(path: string, init?: RequestInit): Promise<Response> {
  return exports.default.fetch(new Request(`${MEDIA}${path}`, init));
}

export function api(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${env.API_KEY}`);
  return worker(path, { ...init, headers });
}

/** Like api(), with some POLICY values changed; waits for background work (promotions) to start. */
export async function apiWithPolicy(policy: Partial<Policy>, path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${env.API_KEY}`);
  const ctx = createExecutionContext();
  const res = await handler.fetch(
    new Request(`${MEDIA}${path}`, { ...init, headers }) as Request<unknown, IncomingRequestCfProperties>,
    { ...env, POLICY: { ...env.POLICY, ...policy } } as Env,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}

/** Make every recorded playback session and viewer day `seconds` older, as if time had passed. */
export async function ageViewData(seconds: number): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("UPDATE view_sessions SET created_at = created_at - ?").bind(seconds * 1000),
    env.DB.prepare("UPDATE viewer_days SET first_at = first_at - ?").bind(seconds * 1000),
  ]);
}

export function putJson(path: string, body: unknown): Promise<Response> {
  return api(path, { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
}

export async function insertVideo(fields: Partial<VideoRow> & { id: string }): Promise<VideoRow> {
  const now = Date.now();
  const row: VideoRow = {
    box: "box1",
    path: `archive/${fields.id}.mp4`,
    size_bytes: 1000,
    duration_sec: null,
    content_type: "video/mp4",
    published_at: now - 365 * DAY_MS,
    tier: "cold",
    generation: 0,
    r2_key: null,
    r2_source: null,
    tier_changed_at: now,
    demote_after: null,
    last_view_at: null,
    promote_failures: 0,
    last_error: null,
    created_at: now,
    updated_at: now,
    ...fields,
  };
  // Unless a test says otherwise, an R2 copy was made from the registered file.
  if (row.r2_key && fields.r2_source === undefined) row.r2_source = `${row.box}|${row.size_bytes}|${row.path}`;
  const cols = Object.keys(row) as Array<keyof VideoRow>;
  await env.DB.prepare(`INSERT INTO videos (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
    .bind(...cols.map((c) => row[c]))
    .run();
  return row;
}

export async function videoRow(id: string): Promise<VideoRow | null> {
  return env.DB.prepare("SELECT * FROM videos WHERE id = ?").bind(id).first<VideoRow>();
}

export function bytes(size: number, seed = 7): Uint8Array {
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i++) out[i] = (i * 31 + seed) & 0xff;
  return out;
}

/**
 * Stand-in for hostbrr/public_html/serve.php: checks the signature with an
 * independent implementation (node:crypto) and serves byte ranges the same way.
 */
export function fakeHostbrr(
  files: Record<string, Uint8Array>,
  options: { ignoreRange?: (range: string) => boolean } = {},
) {
  const requests: Array<{ path: string; range: string | null; status: number; cache: string | null }> = [];
  const failures = new Map<string, number>(); // "path|range" -> remaining forced 500s

  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    // The library box is a public site: plain file URLs, no signature.
    const library = url.origin === LIBRARY;
    if (!library && url.origin !== HOSTBRR) throw new Error(`unexpected outbound fetch to ${url.origin}`);
    const range = request.headers.get("range");
    const respond = (res: Response) => {
      requests.push({ path: url.pathname, range, status: res.status, cache: init?.cache ?? null });
      return res;
    };

    const exp = url.searchParams.get("exp") ?? "";
    const expected = createHmac("sha256", env.HOSTBRR_SIGNING_KEY).update(`${url.pathname}\n${exp}`).digest("base64url");
    if (!library && (url.searchParams.get("sig") !== expected || Number(exp) < Date.now() / 1000)) {
      return respond(new Response("forbidden", { status: 403 }));
    }

    const forced = failures.get(`${url.pathname}|${range}`) ?? 0;
    if (forced > 0) {
      failures.set(`${url.pathname}|${range}`, forced - 1);
      return respond(new Response("boom", { status: 500 }));
    }

    const file = files[url.pathname.slice(library ? 1 : "/v/".length)];
    if (!file) return respond(new Response("not found", { status: 404 }));
    if (range && options.ignoreRange?.(range)) {
      // What came back through Cloudflare in production: the whole file, chunked (no Content-Length),
      // in uneven chunks that straddle part boundaries.
      const CHUNK = 1_000_003;
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          for (let i = 0; i < file.length; i += CHUNK) c.enqueue(file.slice(i, i + CHUNK));
          c.close();
        },
      });
      return respond(new Response(body, { headers: { "content-type": "video/mp4" } }));
    }
    const m = range ? /^bytes=(\d+)-(\d+)$/.exec(range) : null;
    if (!m) return respond(new Response(file, { headers: { "content-length": String(file.length) } }));
    const start = Number(m[1]);
    const end = Math.min(Number(m[2]), file.length - 1);
    return respond(
      new Response(file.slice(start, end + 1), {
        status: 206,
        headers: { "content-range": `bytes ${start}-${end}/${file.length}`, "content-length": String(end - start + 1) },
      }),
    );
  };

  vi.spyOn(globalThis, "fetch").mockImplementation(handler);
  return {
    requests,
    failNext(path: string, range: string, times = 1) {
      failures.set(`/v/${path}|${range}`, times);
    },
  };
}

/** Compare large binaries by hash: a failing toEqual on megabytes would print a giant diff. */
export async function sha256(data: ArrayBuffer | Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
