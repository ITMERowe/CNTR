/** "v0.3.0" is newer than "0.2.4" or "0.2.4-dev.47"; anything that isn't a version number is not. */
export function isNewer(latest: string, current: string): boolean {
  const parts = (version: string) => /^v?(\d+)\.(\d+)\.(\d+)/.exec(version)?.slice(1).map(Number);
  const [a, b] = [parts(latest), parts(current)];
  if (!a || !b) return false;
  const at = a.findIndex((part, i) => part !== b[i]);
  return at >= 0 && a[at] > b[at];
}
