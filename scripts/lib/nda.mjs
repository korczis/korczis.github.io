// The NDA denylist as a library (scripts/check-nda.mjs, scripts/mine-experience.mjs --check).
// The names themselves never live in this repository, which is public: they come from the
// environment (NDA_DENYLIST, newline-separated; CI sets it from a secret), from the owner-level
// file ~/.config/korczis-hub/nda-denylist.txt, and from the owner's private engagement map
// (every `client` and the folder name of every source). Callers report only where a name
// matched, never which one.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { parse } from 'smol-toml';

export const DENYLIST_FILE = join(homedir(), '.config/korczis-hub/nda-denylist.txt');
export const MAP_FILE = process.env.EXPERIENCE_MAP || join(homedir(), '.config/korczis-hub/experience.toml');

const lines = (text) => text.split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);

// -> { names: [string], sources: [where the names came from] }
export function loadDenylist() {
  const names = new Set();
  const sources = [];
  if (process.env.NDA_DENYLIST) {
    lines(process.env.NDA_DENYLIST).forEach((n) => names.add(n));
    sources.push('NDA_DENYLIST');
  } else if (existsSync(DENYLIST_FILE)) {
    lines(readFileSync(DENYLIST_FILE, 'utf8')).forEach((n) => names.add(n));
    sources.push('the owner-level denylist file');
  }
  if (existsSync(MAP_FILE)) {
    const map = parse(readFileSync(MAP_FILE, 'utf8'));
    for (const e of map.engagement ?? []) {
      if (e.client) names.add(e.client);
      for (const s of e.sources ?? []) names.add(basename(s.replace(/\/+$/, '')));
    }
    sources.push('the private engagement map');
  }
  return { names: [...names].filter((n) => n.length >= 2), sources };
}

const strip = (text) => text.normalize('NFD').replace(/\p{M}/gu, '');
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The endings a Czech case, gender, plural or possessive adds to a name, without diacritics. An
// inflected name is as readable as the name, and a whole-word scan for the first form never sees it.
const ENDINGS = ['a', 'e', 'i', 'o', 'u', 'y', 'em', 'um', 'am', 'ou', 'ech', 'ich', 'ach', 'ami', 'emi', 'mi',
  'ho', 'mu', 'eho', 'emu', 'iho', 'imu', 'ym', 'im', 'ych', 'ymi', 'imi', // an adjective used as a name
  'ovi', 'ove', 'uv', 'ova', 'ovo', 'ovy', 'ovu', 'ovou', 'ovem', 'ovych', 'ovym', 'ovymi']; // what is theirs
const INFLECTED_FROM = 5; // a shorter name plus an ending is too often an ordinary word
const SOFT = { k: 'c', h: 'z', g: 'z' }; // the last consonant before -e and -i: Praha, v Praze

// Every form of one word of a name: { read: a pattern, start: what all its forms begin with }.
function wordForms(word) {
  if (word.length < INFLECTED_FROM || !/\p{L}$/u.test(word)) return { read: escapeRe(word), start: word };
  const stem = word.replace(/[aeiouy]$/, '');
  const forms = [escapeRe(word), `${escapeRe(stem)}(?:${ENDINGS.join('|')})`];
  let start = stem;
  const soft = SOFT[stem.at(-1)];
  if (soft) {
    forms.push(`${escapeRe(stem.slice(0, -1) + soft)}[ei]`);
    start = stem.slice(0, -1);
  }
  if (/[^aeiouy]e[kc]$/.test(word)) { // the e that only the first case has: Havlíček, Havlíčka
    forms.push(`${escapeRe(word.slice(0, -2) + word.at(-1))}(?:${ENDINGS.join('|')})`);
    start = word.slice(0, -2);
  }
  return { read: `(?:${forms.join('|')})`, start };
}

// What stands between the words of a name: a space or a line break, the hyphen or underscore of a
// path, markup, or nothing at all in an identifier.
const BETWEEN = '(?:[\\s\\-_.+/]|<[^<>]{0,200}>){0,8}';

// One case-insensitive, whole-word matcher over every name and its inflected forms, also blind to
// diacritics. An underscore counts as a word boundary, so an identifier that embeds a name still
// matches. A plain search for what the forms begin with comes first: it is fast, and nearly every
// text holds none. `test.lines(text)` lists the lines (from 1) where a match begins.
export function compileDenylist(names) {
  if (!names.length) return Object.assign(() => false, { lines: () => [] });
  const words = names.map((n) => strip(n).toLowerCase()).sort((a, b) => b.length - a.length)
    .map((n) => n.split(/[\s\-_]+/).filter(Boolean).map(wordForms));
  const quick = new RegExp(words.map(([first]) => escapeRe(first.start)).join('|'));
  const any = words.map((name) => name.map((w) => w.read).join(BETWEEN)).join('|');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${any})(?![\\p{L}\\p{N}])`, 'gu');
  const lines = (text) => {
    const read = strip(text).toLowerCase();
    if (!quick.test(read)) return [];
    return [...read.matchAll(re)].map((m) => read.slice(0, m.index).split('\n').length);
  };
  return Object.assign((text) => lines(text).length > 0, { lines });
}

// The same text as a reader gets it: HTML character references, JSON and JavaScript escapes and
// percent-encoding decoded. A letter named by an entity (&aacute;) decodes to its base letter, which
// is what the matcher compares. A control character decodes to a space, so a decoded text keeps the
// lines of the text it came from.
const codePoint = (n) => (n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ');
export function decoded(text) {
  return text
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => codePoint(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_, d) => codePoint(Number(d)))
    .replace(/&([a-z])(?:acute|caron|ring|uml|grave|circ|tilde|cedil);/gi, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\\(?:u\{([0-9a-f]{1,6})\}|u([0-9a-f]{4})|x([0-9a-f]{2}))/gi, (_, braced, four, two) => codePoint(parseInt(braced ?? four ?? two, 16)))
    .replace(/\\[nrtfvb]/g, ' ')
    .replace(/(?:%[0-9a-f]{2})+/gi, (run) => Buffer.from(run.replaceAll('%', ''), 'hex').toString('utf8').replace(/\p{Cc}/gu, ' '));
}

// Line numbers (1-based) of a text where a denylisted name begins, as written or once decoded.
export function matchingLines(test, text) {
  const found = new Set(test.lines(text));
  if (/[&%\\]/.test(text)) for (const line of test.lines(decoded(text))) found.add(line);
  return [...found].sort((a, b) => a - b);
}
