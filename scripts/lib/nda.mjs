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

// The endings a Czech case, adjective or plural adds to a name, without diacritics. An inflected
// name is as readable as the name, and a whole-word scan for the first form never sees it.
const ENDINGS = ['a', 'e', 'i', 'o', 'u', 'y', 'em', 'um', 'am', 'ou', 'ovi', 'ove', 'ova', 'ovo', 'ovy', 'ovou', 'ovych', 'ovym', 'ech', 'ich', 'ach', 'ami', 'emi', 'mi', 'ho', 'mu'];
const INFLECTED_FROM = 5; // a shorter name plus an ending is too often an ordinary word
function stemOf(name) {
  if (name.length < INFLECTED_FROM || !/\p{L}$/u.test(name)) return null;
  return /[aeiouy]$/.test(name) && name.length > INFLECTED_FROM ? name.slice(0, -1) : name;
}

// One case-insensitive, whole-word matcher over every name and its inflected forms, also blind to
// diacritics. An underscore counts as a word boundary, so an identifier that embeds a name still
// matches. A plain search for the stems comes first: it is fast, and nearly every text holds none.
export function compileDenylist(names) {
  if (!names.length) return () => false;
  const plain = names.map((n) => strip(n).toLowerCase()).sort((a, b) => b.length - a.length);
  const quick = new RegExp(plain.map((n) => escapeRe(stemOf(n) ?? n)).join('|'));
  const forms = plain.map((n) => {
    const stem = stemOf(n);
    return stem ? `${escapeRe(n)}|${escapeRe(stem)}(?:${ENDINGS.join('|')})` : escapeRe(n);
  });
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${forms.join('|')})(?![\\p{L}\\p{N}])`, 'u');
  return (text) => {
    const read = strip(text).toLowerCase();
    return quick.test(read) && re.test(read);
  };
}

// The same text as a reader gets it: HTML character references, JSON and JavaScript \u escapes and
// percent-encoding decoded. A letter named by an entity (&aacute;) decodes to its base letter,
// which is what the matcher compares.
const codePoint = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ');
export function decoded(text) {
  return text
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => codePoint(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_, d) => codePoint(Number(d)))
    .replace(/&([a-z])(?:acute|caron|ring|uml|grave|circ|tilde|cedil);/gi, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\\u(?:\{([0-9a-f]{1,6})\}|([0-9a-f]{4}))/gi, (_, braced, four) => codePoint(parseInt(braced ?? four, 16)))
    .replace(/(?:%[0-9a-f]{2})+/gi, (run) => Buffer.from(run.replaceAll('%', ''), 'hex').toString('utf8'));
}

const named = (test, text) => test(text) || (/[&%\\]/.test(text) && test(decoded(text)));

// Line numbers (1-based) of a text where a denylisted name appears, as written or once decoded. The
// whole text is judged first: nearly every file is clean, and a site has a thousand of them.
export function matchingLines(test, text) {
  if (!named(test, text)) return [];
  return text.split('\n').flatMap((line, i) => (named(test, line) ? [i + 1] : []));
}
