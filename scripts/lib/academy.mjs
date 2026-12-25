// The academy's lessons kept in step with the code they teach (rule project.academy-in-sync). A
// lesson never holds a typed copy of code: it names the place, and the text between the markers is
// the repository's own, written there by scripts/build-academy.mjs:
//
//   <!-- code: scripts/lib/post-art.mjs :: export function figureOf -->
//   (the block as a fence, and a link to the file)
//   <!-- /code -->
//
// The block starts at the one line that begins with the given text and ends where it closes: at the
// first later line of the same indent that starts with a closing bracket or `end`, or at the first
// blank line when nothing closes it (a Lean statement, a list of settings).
const MARK = /<!-- code: (\S+) :: (.+?) -->\n[\s\S]*?<!-- \/code -->/g;
const TONGUE = { mjs: 'javascript', js: 'javascript', rs: 'rust', rhai: 'rust', lean: 'text', toml: 'toml', html: 'html' };

export function blockOf(text, start) {
  const lines = text.split('\n');
  const found = lines.flatMap((l, i) => (l.startsWith(start) ? [i] : []));
  if (found.length !== 1) throw new Error(`"${start}" begins ${found.length} lines, not one`);
  const [at] = found;
  const indent = lines[at].match(/^\s*/)[0];
  if (/[;,]$/.test(lines[at])) return lines[at];
  const blank = lines.findIndex((l, i) => i > at && !l.trim());
  const closes = lines.findIndex((l, i) => i > at && l.startsWith(indent) && /^(?:[})\]]|end\b)/.test(l.slice(indent.length)));
  const opens = /[{([]$/.test(lines[at]);
  const end = opens && closes > 0 ? closes + 1 : blank > 0 ? blank : lines.length;
  return lines.slice(at, end).map((l) => l.slice(indent.length)).join('\n').trimEnd();
}

// text with every block as the file has it now; read(path) answers a file or throws.
export function embed(text, read, url) {
  const count = (part) => text.split(part).length - 1;
  const whole = [...text.matchAll(MARK)].filter(([block]) => block.split('<!-- code:').length === 2).length;
  if (count('<!-- code:') !== whole || count('<!-- /code -->') !== whole) throw new Error('a code marker without its pair');
  return text.replace(MARK, (_, path, start) => {
    const code = blockOf(read(path), start);
    return `<!-- code: ${path} :: ${start} -->\n\`\`\`${TONGUE[path.split('.').pop()] ?? 'text'}\n${code}\n\`\`\`\n\n[\`${path}\`](${url}/blob/master/${path}): \`${start}\`\n<!-- /code -->`;
  });
}

// What a lesson asks the reader to run must exist: every `npm run x` and `node scripts/x.mjs`.
export function commandsMissing(text, { scripts, exists }) {
  return [
    ...[...text.matchAll(/npm run ([\w:-]+)/g)].filter((m) => !scripts.includes(m[1])).map((m) => `npm run ${m[1]} is no script of package.json`),
    ...[...text.matchAll(/(?<![\w/])((?:scripts|crates|data|static)\/[\w./-]+\.\w+)/g)].filter((m) => !exists(m[1])).map((m) => `${m[1]} is no file here`),
  ];
}
