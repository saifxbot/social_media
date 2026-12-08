/*
 * Guards for watch-time reports from browsers (POST /api/media/views). Reports decide which
 * videos are copied to R2, so who sends them matters.
 */

/**
 * Whether a request comes from a page other than the app's own. Browsers say where a request
 * comes from: Sec-Fetch-Site, or the Origin header in browsers too old for that. Without this,
 * any site (sibling subdomains included) could make its visitors' browsers send reports, each
 * visitor counting as another viewer. Clients that send neither aren't browsers a page can steer.
 */
export function isFromAnotherOrigin(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site');
  if (site) return site !== 'same-origin';
  const origin = headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== headers.get('host');
  } catch {
    return true;
  }
}

/** An IPv4 address as is; an IPv6 address as its /64 prefix; null when it is neither. */
export function networkOf(ip: string): string | null {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1];
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) return ip;
  const [head, tail, extra] = ip.toLowerCase().split('%')[0].split('::');
  if (extra !== undefined) return null;
  const front = head ? head.split(':') : [];
  const back = tail ? tail.split(':') : [];
  const groups = tail === undefined ? front : [...front, ...Array(8 - front.length - back.length).fill('0'), ...back];
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return `${groups
    .slice(0, 4)
    .map((g) => g.padStart(4, '0'))
    .join(':')}::/64`;
}

/**
 * Who an anonymous viewer is: their address from the header the reverse proxy sets
 * (`ipHeader`, e.g. X-Real-IP from nginx), IPv6 addresses by their /64 network (one
 * subscriber's block), or "unknown" without a trusted header, so all anonymous viewers then
 * count as one: a header the client can set itself must not let it pose as many viewers.
 */
export function anonymousViewer(headers: Headers, ipHeader: string | undefined): string {
  const ip = ipHeader ? headers.get(ipHeader)?.split(',').at(-1)?.trim() : undefined;
  return (ip && networkOf(ip)) || 'unknown';
}

export interface ViewReport {
  src: string;
  watchedSeconds: number;
}

/** A report is about 100 bytes; nothing bigger is read into memory. */
const MAX_REPORT_BYTES = 4096;

/** Reads `{src, watchedSeconds}` (sent as text/plain by navigator.sendBeacon), or null if invalid. */
export async function readViewReport(req: Request): Promise<ViewReport | null> {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_REPORT_BYTES || !req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    // eslint-disable-next-line no-await-in-loop -- a stream is read in order
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REPORT_BYTES) {
      reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  let body: { src?: unknown; watchedSeconds?: unknown } | null;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
  const watchedSeconds = Number(body?.watchedSeconds);
  if (typeof body?.src !== 'string' || !(watchedSeconds >= 0 && watchedSeconds <= 86_400)) return null;
  return { src: body.src, watchedSeconds };
}
