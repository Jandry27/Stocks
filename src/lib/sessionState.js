const resets = new Set();
let revision = 0;
export const sessionRevision = () => revision;
export const registerSessionReset = (reset) => resets.add(reset);
export function resetSessionStores() {
  revision += 1;
  for (const reset of resets) reset();
}
