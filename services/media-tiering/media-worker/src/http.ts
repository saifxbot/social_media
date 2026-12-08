import { allowedOrigin } from "./config";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  const res = Response.json(data, { status, headers });
  res.headers.set("cache-control", "no-store");
  return res;
}

export function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event, ...fields }));
}

export function logError(event: string, err: unknown, fields: Record<string, unknown> = {}): void {
  const error = err instanceof Error ? { message: err.message, stack: err.stack } : { message: String(err) };
  console.error(JSON.stringify({ event, ...fields, error }));
}

/** Read a small JSON body, refusing anything larger than `maxBytes`. */
export async function readJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new HttpError(413, "body too large");
  if (!request.body) throw new HttpError(400, "missing body");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "body too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, "body is not valid JSON");
  }
}

/** Add CORS headers when the request comes from an allowed origin. */
export function applyCors(headers: Headers, request: Request, env: Env, exposeHeaders?: string): void {
  headers.append("vary", "Origin");
  const origin = allowedOrigin(env, request.headers.get("origin"));
  if (!origin) return;
  headers.set("access-control-allow-origin", origin);
  if (exposeHeaders) headers.set("access-control-expose-headers", exposeHeaders);
}

export function preflight(request: Request, env: Env, methods: string, allowHeaders: string): Response {
  const headers = new Headers({
    "access-control-allow-methods": methods,
    "access-control-allow-headers": allowHeaders,
    "access-control-max-age": "86400",
  });
  applyCors(headers, request, env);
  return new Response(null, { status: 204, headers });
}
