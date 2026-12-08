/** Opt-in verbose modesty logs: `localStorage.setItem('MODESTY_DEBUG','1')` then refresh. */
export function isModestyDebug(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem('MODESTY_DEBUG') === '1';
}

export function modestyDebugLog(tag: string, payload?: Record<string, unknown>): void {
  if (!isModestyDebug()) return;
  if (payload === undefined) {
    // eslint-disable-next-line no-console
    console.log(tag);
    return;
  }
  // eslint-disable-next-line no-console
  console.log(tag, payload);
}
