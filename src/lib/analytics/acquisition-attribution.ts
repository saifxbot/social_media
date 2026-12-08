const MAX_LENGTH = 64;
const TOKEN = /^[a-z0-9][a-z0-9._-]*$/;

function normalized(value: string | null): string | null {
  const token = value?.trim().toLowerCase().slice(0, MAX_LENGTH) ?? '';
  return TOKEN.test(token) ? token : null;
}

/** Keep only a source token or referrer hostname; never send a raw referral URL. */
export function getAcquisitionAttribution(
  search: string,
  referrer: string,
  origin: string,
): { acquisition_source: string; acquisition_campaign?: string } {
  const params = new URLSearchParams(search);
  const source = normalized(params.get('utm_source'));
  if (source) {
    return {
      acquisition_source: source,
      acquisition_campaign: normalized(params.get('utm_campaign')) ?? undefined,
    };
  }
  try {
    const referred = new URL(referrer);
    const current = new URL(origin);
    const hostname = referred.hostname.toLowerCase().replace(/^www\./, '');
    if (
      (referred.protocol === 'https:' || referred.protocol === 'http:') &&
      referred.origin !== current.origin &&
      TOKEN.test(hostname) &&
      hostname.length <= MAX_LENGTH
    )
      return { acquisition_source: hostname };
  } catch {
    // Missing or invalid referrer is direct traffic.
  }
  return { acquisition_source: 'direct' };
}
