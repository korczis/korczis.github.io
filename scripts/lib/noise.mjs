// Which console errors of a page are the browser's echo of another origin failing, not a defect of
// the site: the browser audit (scripts/audit-ui.mjs) leaves exactly these out. A page that asks
// another origin (the live pulse asks api.github.com) falls back to its snapshot and says so, so a
// refused answer there is no finding; an error of our own scripts or files always is.

const originOf = (url) => { try { return new URL(url).origin; } catch { return null; } };

// `text` and `url` are the console message and the address it is reported at, `origin` the site's.
//   Failed to load resource   an answer of 400 and above, or none (a shared runner is rate-limited)
//   Permission was denied     the browser refused the connection itself: Chrome's check of the
//                             network an address lies in. It is worded as a CORS error, but a CORS
//                             header missing from an API's answer reads differently and stays a finding.
export function foreignFailure(text, url, origin) {
  if (/^Failed to load resource/.test(text)) return originOf(url) !== origin;
  const denied = /^Access to \S+ at '([^']+)' from origin '[^']*' has been blocked by CORS policy: Permission was denied for this request/.exec(text);
  return Boolean(denied) && originOf(denied[1]) !== origin;
}
