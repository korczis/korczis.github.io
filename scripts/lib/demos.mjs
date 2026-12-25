// What the academy's demonstrations compute, bundled for the browser as KorczisDemos
// (scripts/vendor.mjs) and tested in Node (scripts/check-academy.mjs): the picture of a text the
// reader types, by the code that draws every post's picture, a property check whose defect and whose
// missing `await` the reader switches on, and a list of tolerated findings that may only shrink.
import { clip } from './clip.mjs';
import { accentOf, cover, describe, figureOf } from './post-art.mjs';

// The picture of a text, as the blog would draw it, with the text a screen reader gets.
export function pictureOf(text, { lang = 'en', title = '' } = {}) {
  const figure = figureOf(text, { lang, title });
  return { kind: figure.kind, alt: describe(figure).items.join('; '), svg: cover(figure, { accent: accentOf(title), lang, title }) };
}

// Two ways to shorten a text to `max` characters: the site's own, and one that adds the ellipsis
// after the cut, so its answer is one character too long.
export const CUTS = { right: (text, max) => clip(text, max), wrong: (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text) };

// Random numbers from a seed (mulberry32), so a failure can be repeated.
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LETTERS = 'abcdefghijklmnop';
function textOf(next) {
  const words = Array.from({ length: 1 + Math.floor(next() * 12) }, () => Array.from({ length: 1 + Math.floor(next() * 9) }, () => LETTERS[Math.floor(next() * LETTERS.length)]).join(''));
  return words.join(' ');
}

// The property: a shortened text is never longer than its limit. Runs it on `runs` random texts and
// makes the first failure as small as it can: one character less while it still fails.
export function property(cut, { seed, runs, max = 20 }) {
  const next = random(seed);
  const fails = (text) => cut(text, max).length > max;
  for (let run = 1; run <= runs; run += 1) {
    let text = textOf(next);
    if (!fails(text)) continue;
    const first = text;
    while (fails(text.slice(0, -1))) text = text.slice(0, -1);
    return { ok: false, run, first, smallest: text, got: cut(text, max), max };
  }
  return { ok: true, run: runs, max };
}

// What a test reports of a check that answers later. Awaited, the check's failure is the test's;
// not awaited, the test ends first and passes whatever the check finds.
export async function report(cut, { awaited, ...options }) {
  const check = Promise.resolve().then(() => property(cut, options));
  if (!awaited) return { passed: true, found: await check };
  const found = await check;
  return { passed: found.ok, found };
}

// The lines of a list as a person types it: trimmed, without empty ones, each once.
export const entries = (text) => [...new Set(text.split('\n').map((line) => line.trim()).filter(Boolean))];

// What a gate finds against the list it tolerates. A finding outside the list is refused, and so is
// an entry nobody finds any more: left in, it would excuse the same defect when it comes back.
export function ratchet(found, tolerated) {
  const added = found.filter((x) => !tolerated.includes(x));
  const stale = tolerated.filter((x) => !found.includes(x));
  return { ok: !added.length && !stale.length, added, stale };
}

// The list a person may write back: what it held and is still found. Nothing new ever enters.
export const shrink = (found, tolerated) => tolerated.filter((x) => found.includes(x));
