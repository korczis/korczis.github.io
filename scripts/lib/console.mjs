// Which console errors of a page the browser audit (scripts/audit-ui.mjs) does not count: a request
// to another origin that the network refused. The live pulse asks api.github.com; when it gets no
// answer it falls back to its snapshot and says so. Two refusals are excused, both by name:
//   - the browser's echo of a failed response (a shared runner is rate-limited with a 403);
//   - Chrome's local-network check, which a runner meets when its network resolves the API to a
//     private address (production run 50269973335: 16 of 408 page runs failed on it).
// An error of the site's own scripts, or of a request to its own origin, always counts.
export function excusedError(text, url, origin) {
  if (/^Failed to load resource/.test(text)) return !url.startsWith(origin);
  const target = text.match(/^Access to fetch at '([^']+)' from origin '[^']+' has been blocked by CORS policy: Permission was denied for this request to access /)?.[1];
  return target !== undefined && new URL(target).origin !== origin;
}
