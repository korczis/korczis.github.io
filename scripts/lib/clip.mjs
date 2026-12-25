// Cutting a text to a length or a width. It reads no file, so the browser runs it too: the drawing
// of a picture (scripts/lib/post-art.mjs) is bundled for the academy with it.

// Text cut to a limit at a word boundary, with an ellipsis; padded when it is too short.
// With `measure` (a function from text to its width, e.g. pixels at a font size) the limit is a
// width and the cut is always between words: the longest run of whole words that fits with the
// ellipsis, without the punctuation it ended on. A first word wider than the limit is the only
// mid-word cut, and cutAtWord() reports it.
export function clip(text, max, { min = 0, pad = '', measure = null } = {}) {
  let out = text;
  if (measure) {
    if (measure(out) <= max) return out;
    const words = out.split(/\s+/);
    let kept = '';
    for (const word of words) {
      const next = kept ? `${kept} ${word}` : word;
      if (measure(`${next.replace(/[\s,.;:–—-]+$/, '')}…`) > max) break;
      kept = next;
    }
    if (!kept) {
      kept = words[0];
      while (kept.length > 1 && measure(`${kept}…`) > max) kept = kept.slice(0, -1);
    }
    return `${kept.replace(/[\s,.;:–—-]+$/, '')}…`;
  }
  if (out.length > max) out = `${out.slice(0, max - 3).replace(/\s+\S*$/, '')}…`;
  if (out.length < min && pad) out = `${out} ${pad}`;
  return out;
}
