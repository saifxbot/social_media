import { NextRequest, NextResponse } from 'next/server';
import { isValidCountryCode } from '@/lib/location/countries';

type Detected = { country: string | null };

const LOOKUP_TIMEOUT_MS = 2000;

function clientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip') || null;
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === '::1' ||
    ip.startsWith('127.') ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe80')
  );
}

/** Country (and city, when the edge provides it) from CDN/proxy headers: free and instant. */
function fromHeaders(request: NextRequest): Detected | null {
  const country = (
    request.headers.get('cf-ipcountry') ||
    request.headers.get('x-vercel-ip-country') ||
    request.headers.get('x-country-code') ||
    ''
  ).toUpperCase();
  if (!isValidCountryCode(country)) return null;
  return { country };
}

async function fromLookup(ip: string): Promise<Detected | null> {
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { success?: boolean; country_code?: string };
    if (!data.success || !isValidCountryCode(data.country_code)) return null;
    return { country: data.country_code };
  } catch {
    return null;
  }
}

/**
 * Best-effort guess of the caller's country/city from their IP. Public on purpose: the sign-up
 * form calls it before an account exists. It never errors; no guess is `{ country: null }`
 * and the user just picks their location manually.
 */
export async function GET(request: NextRequest) {
  const headerGuess = fromHeaders(request);
  if (headerGuess) return NextResponse.json(headerGuess);

  const ip = clientIp(request);
  if (!ip || isPrivateIp(ip)) return NextResponse.json({ country: null });

  return NextResponse.json((await fromLookup(ip)) ?? { country: null });
}
