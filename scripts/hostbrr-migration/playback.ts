import { fileNameToUrl } from '../../src/lib/storage/fileNameToUrl';

export interface ProbeResult {
  ok: boolean;
  url: string | null;
  status: number | null;
  contentType: string | null;
  error?: string;
}

/**
 * Fetch the first KB of a stored file through the URL the app itself builds for it
 * (fileNameToUrl), following redirects as a browser would. `kind` sets which content types count
 * as playable/displayable. `toUrl` replaces the app's URL (e.g. to try the failover zone).
 */
export async function probe(
  fileName: string,
  kind: 'video' | 'image' = 'video',
  toUrl: (fileName: string) => string | null = fileNameToUrl,
): Promise<ProbeResult> {
  const url = toUrl(fileName);
  if (!url) return { ok: false, url, status: null, contentType: null, error: 'no URL' };
  try {
    const res = await fetch(url, {
      headers: { Range: 'bytes=0-1023' },
      redirect: 'follow',
      signal: AbortSignal.timeout(30_000),
    });
    await res.body?.cancel().catch(() => undefined);
    const contentType = res.headers.get('content-type');
    const typeOk =
      kind === 'video'
        ? /^(video\/|application\/octet-stream)/i.test(contentType ?? '')
        : /^image\//i.test(contentType ?? '');
    return { ok: (res.status === 200 || res.status === 206) && typeOk, url, status: res.status, contentType };
  } catch (err) {
    return { ok: false, url, status: null, contentType: null, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Probe many files with bounded concurrency. */
export async function probeAll(
  files: string[],
  kind: 'video' | 'image' = 'video',
  concurrency = 16,
  toUrl?: (fileName: string) => string | null,
): Promise<Map<string, ProbeResult>> {
  const results = new Map<string, ProbeResult>();
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, files.length) }, async () => {
      while (next < files.length) {
        const file = files[next];
        next += 1;
        // eslint-disable-next-line no-await-in-loop
        results.set(file, await probe(file, kind, toUrl));
      }
    }),
  );
  return results;
}
