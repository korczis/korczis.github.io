// How wide a text is and where its lines break on a picture drawn without a browser: the social
// cards (scripts/build-og.mjs) and the pictures of the blog posts (scripts/lib/post-art.mjs) set
// their type with it, so both agree on what fits. Pure: no file is read.
//
//   measure(text, size, weight)                      -> width in pixels
//   wrap(text, { size, weight, width, maxLines })    -> { lines, cut }
//   escape(text), unescape(text)                     -> a text for, and out of, SVG
import { clip } from './derive.mjs';

export const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');

// Text width at a font size: the advance widths of Helvetica (per 1000 units of the em), the face
// librsvg falls back to when Inter is not installed, widened for bold and by a margin for Inter,
// which runs a little wider. Accented letters take their base letter's width.
const ADVANCE = {
  ' ': 278, a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833,
  n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722,
  O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  '.': 278, ',': 278, ':': 278, ';': 278, '!': 278, '?': 556, "'": 191, '"': 355, '(': 333, ')': 333, '-': 333,
  '–': 556, '—': 1000, '·': 278, '…': 1000, '&': 667, '/': 278, '+': 584, '#': 556, '@': 1015, '%': 889,
};
export function measure(text, size, weight = 400) {
  const bold = weight >= 700 ? 1.04 : weight >= 600 ? 1.05 : 1;
  let units = 0;
  for (const ch of text.normalize('NFD').replace(/\p{M}/gu, '')) units += ADVANCE[ch] ?? (/\d/.test(ch) ? 556 : 600);
  return (units / 1000) * size * bold * 1.06;
}

// Lines of whole words within a width; when the text needs more than maxLines, the last line is
// clipped between words with the shared clip(). Returns the lines and whether the text was cut.
export function wrap(text, { size, weight, width, maxLines }) {
  const fits = (s) => measure(s, size, weight) <= width;
  // A word wider than the column (a long repository name) may break after its own hyphens, dots
  // and underscores; every other word stays whole.
  const words = text.split(/\s+/).filter(Boolean).flatMap((w) => (fits(w) ? [{ word: w, gap: ' ' }]
    : w.split(/(?<=[-._])/).map((word, i) => ({ word, gap: i ? '' : ' ' }))));
  const lines = [];
  let line = '';
  let used = 0;
  for (const [i, { word, gap }] of words.entries()) {
    const next = line ? `${line}${gap}${word}` : word;
    if (fits(next) || !line) {
      line = next;
      used = i + 1;
      continue;
    }
    if (lines.length === maxLines - 1) break;
    lines.push(line);
    line = word;
    used = i + 1;
  }
  if (used < words.length) {
    lines.push(clip(words.slice(used).reduce((s, { word, gap }) => `${s}${gap}${word}`, line), width, { measure: (s) => measure(s, size, weight) }));
    return { lines, cut: true };
  }
  if (line) lines.push(line);
  return { lines, cut: false };
}
