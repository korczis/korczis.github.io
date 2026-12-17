// Runs one function over many items on a fixed number of workers, for the browser audit's page
// walks (scripts/audit-ui.mjs): the walks were sequential and took 36 of the audit's 38 minutes in
// CI. The results keep the items' order, so a report reads as a sequential run would.
//
//   await pooled(items, fn, { size, open })
//     fn(item, held)   the work for one item; held is what open() gave the worker running it
//     size             workers at once (at least 1, at most one per item)
//     open()           optional: gives each worker its resources, e.g. { context, page }; a held
//                      `context` is closed when the worker is done, after an error too
// The first error stops every worker from taking another item and is thrown.

// AUDIT_POOL, else the default: three workers fit the four cores of a hosted runner beside Chromium.
export function poolSize(env = process.env, fallback = 3) {
  const n = Number.parseInt(env.AUDIT_POOL ?? '', 10);
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

export async function pooled(items, fn, { size = 1, open } = {}) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    const held = open ? await open() : {};
    try {
      while (next < items.length) {
        const i = next;
        next += 1;
        out[i] = await fn(items[i], held);
      }
    } catch (error) {
      next = items.length;
      throw error;
    } finally {
      await held.context?.close();
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, size), Math.max(1, items.length)) }, worker));
  return out;
}
