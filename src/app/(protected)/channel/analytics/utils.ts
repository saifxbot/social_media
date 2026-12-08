export function secondsToHours(seconds: number) {
  if (!seconds) return '0';
  return (Math.round((seconds / 3600) * 100) / 100).toFixed(2);
}
