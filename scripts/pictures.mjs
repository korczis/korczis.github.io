#!/usr/bin/env node
// Every picture of this site is a PNG or an SVG this site serves itself, never a JPEG. Rule
// project.pictures-are-png; owner order of 2026-12-19, verbatim: "nikde nechceme jpeh, chceme
// png,enforce it, fix it". On the same day the landing's one picture was dead: it named a social card
// another repository had moved, and no gate looked at what a page's pictures lead to. It refuses:
//  - a tracked file that is a JPEG, by its extension (jpg, jpeg, jpe, jfif, pjpeg, pjp) or by its
//    first bytes (FF D8 FF, the start-of-image marker);
//  - a content, data, i18n, script, static, style, template or test file, or zola.toml, that names a
//    JPEG picture or the JPEG media type; a vendored library under a vendor/ folder may name the
//    format and is not read for it;
//  - with --site, over a built site: a JPEG file of the build, and a page whose img src or srcset,
//    source, poster, SVG image, icon, inline style or CSS url(), og:image or twitter:image leads to a
//    JPEG; a picture on this site's own address that the build does not serve (another repository's
//    Pages under the same host included: copy the picture here, as scripts/spotlight.mjs does); and a
//    picture on another host unless data/pictures.toml lists that host with its reason. A listed host
//    no page needs any longer is refused as well, so the list only shrinks.
//
// usage: node scripts/pictures.mjs                the repository: every tracked file and its text
//        node scripts/pictures.mjs --site <dir>   a built site (npm run build writes public/)
// The gates (scripts/gates.mjs) are no-jpeg and no-jpeg-site; no-jpeg-lib runs
// scripts/check-pictures.mjs with line coverage of this file at 100 %.
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = join(dirname(SELF), '..');
export const POLICY = 'data/pictures.toml';

// The names and the media type, written so that this file names neither itself.
const JPEG_NAME = /\.(?:jpe?g|jpe|jfif|pjpeg|pjp)(?![\w-])/i;
const JPEG_TYPE = /image\/(?:jpe?g|pjpeg)/i;
// The directories whose text is read, and the root files.
const TEXT_DIRS = ['content', 'data', 'i18n', 'scripts', 'static', 'styles', 'templates', 'tests'];
const TEXT_FILES = ['zola.toml'];
const BINARY = /\.(?:png|ico|gif|webp|avif|bmp|tiff?|woff2?|ttf|otf|eot|pdf|zip|gz|br|zst|mp4|webm|mp3|wav)$/i;

// A JPEG by its name, or by its first bytes (null when the bytes are not read).
export const jpegByName = (path) => JPEG_NAME.test(path.split(/[?#]/)[0]);
export const jpegByBytes = (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
export const namesJpeg = (text) => JPEG_NAME.test(text) || JPEG_TYPE.test(text);

function head(file, size = 8192) {
  const fd = openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(size);
    return buffer.subarray(0, readSync(fd, buffer, 0, size, 0));
  } finally {
    closeSync(fd);
  }
}

// Whether a tracked path's text is read: under a text directory or a root file, never under vendor/.
export const readsText = (path) => (TEXT_FILES.includes(path) || TEXT_DIRS.some((d) => path.startsWith(`${d}/`)))
  && !/(?:^|\/)vendor\//.test(path) && !BINARY.test(path);

// The findings over the repository's files: { path } entries relative to root, as git lists them.
export function judgeFiles(root, paths) {
  const findings = [];
  for (const path of paths) {
    const file = join(root, path);
    if (!existsSync(file) || !statSync(file).isFile()) continue;
    if (jpegByName(path)) { findings.push(`${path}: a JPEG file (by its name); this site keeps PNG only`); continue; }
    const start = head(file);
    if (jpegByBytes(start)) { findings.push(`${path}: a JPEG file (by its first bytes); this site keeps PNG only`); continue; }
    if (!readsText(path) || start.includes(0)) continue;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (namesJpeg(line)) findings.push(`${path}:${i + 1}: names a JPEG picture or the JPEG media type: ${line.trim().slice(0, 120)}`);
    });
  }
  return findings;
}

// The tracked files of a repository, as git lists them.
export function tracked(root, run = spawnSync) {
  const r = run('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`git ls-files failed in ${root}: ${(r.stderr || '').trim()}`);
  return r.stdout.split('\0').filter(Boolean);
}

// --- the built site -----------------------------------------------------------------------------------
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const ATTRS = new Map();
const attr = (tag, name) => {
  if (!ATTRS.has(name)) ATTRS.set(name, new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  const m = tag.match(ATTRS.get(name));
  return m ? decode(m[1] ?? m[2]) : null;
};
const candidates = (srcset) => srcset.split(/,\s+/).map((c) => c.trim().split(/\s+/)[0]).filter(Boolean);
const cssUrls = (css) => [...css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]*))\s*\)/gi)].map((m) => m[1] ?? m[2] ?? m[3]);
const ICON = /(?:^|\s)(?:icon|apple-touch-icon|apple-touch-icon-precomposed|mask-icon)(?:\s|$)/i;
const IMAGE_META = new Set(['og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src']);

// Every picture a page names, as [where, address]: what a reader's browser or a link preview loads.
export function pictures(html) {
  const out = [];
  for (const [tag] of html.matchAll(/<(?:img|source|video|image|link|meta)\b[^>]*>/gi)) {
    const name = tag.slice(1).split(/[\s/>]/)[0].toLowerCase();
    const add = (where, value) => { if (value) out.push([where, value]); };
    if (name === 'img' || name === 'source') {
      add(`${name} src`, attr(tag, 'src'));
      for (const c of candidates(attr(tag, 'srcset') ?? '')) add(`${name} srcset`, c);
    } else if (name === 'video') add('video poster', attr(tag, 'poster'));
    else if (name === 'image') add('svg image', attr(tag, 'href') ?? attr(tag, 'xlink:href'));
    else if (name === 'link' && (ICON.test(attr(tag, 'rel') ?? '') || (/preload/i.test(attr(tag, 'rel') ?? '') && attr(tag, 'as') === 'image'))) add('link', attr(tag, 'href'));
    else if (name === 'meta' && IMAGE_META.has(attr(tag, 'property') ?? attr(tag, 'name'))) add(attr(tag, 'property') ?? attr(tag, 'name'), attr(tag, 'content'));
  }
  for (const [, css] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) for (const u of cssUrls(css)) out.push(['style', u]);
  for (const [, style] of html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)) for (const u of cssUrls(decode(style))) out.push(['style attribute', u]);
  return out;
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

// The address a built file is served at.
const addressOf = (site, base, file) => {
  const rel = relative(site, file).split(sep).join('/');
  return new URL(rel.endsWith('index.html') ? rel.slice(0, -'index.html'.length) : rel, base);
};

// The file of the build an address under base names, or null.
export function servedFile(site, base, url) {
  let rel;
  try {
    rel = decodeURIComponent(url.pathname.slice(new URL(base).pathname.length));
  } catch {
    return null;
  }
  const file = join(site, rel);
  if (!file.startsWith(site) || !existsSync(file)) return null;
  return statSync(file).isFile() ? file : null;
}

// The findings over a built site, given its base address (zola.toml base_url) and the policy
// { hosts: { <host>: { reason } } } of pictures other hosts may serve.
export function judgeSite(site, base, policy = {}) {
  const findings = [];
  const root = new URL(base.replace(/\/?$/, '/'));
  const hosts = policy.hosts ?? {};
  const used = new Set();
  for (const [host, entry] of Object.entries(hosts)) {
    if (!String(entry?.reason ?? '').trim()) findings.push(`${POLICY}: ${host} is listed without a reason`);
  }
  const files = walk(site);
  for (const file of files) {
    const rel = relative(site, file).split(sep).join('/');
    if (jpegByName(rel) || jpegByBytes(head(file, 3))) findings.push(`${rel}: a JPEG file in the build; this site serves PNG only`);
  }
  const judge = (rel, from, where, value) => {
    if (value.startsWith('#')) return;
    if (/^data:/i.test(value)) {
      if (JPEG_TYPE.test(value.slice(0, 40))) findings.push(`${rel}: ${where} is a JPEG data address`);
      return;
    }
    let url;
    try {
      url = new URL(value, from);
    } catch {
      findings.push(`${rel}: ${where} ${value} is no address`);
      return;
    }
    if (jpegByName(url.pathname)) findings.push(`${rel}: ${where} ${url.href} is a JPEG; this site shows PNG only`);
    if (url.origin === root.origin) {
      if (!url.pathname.startsWith(root.pathname) || !servedFile(site, root, url)) findings.push(`${rel}: ${where} ${url.href} is not a file this build serves`);
      return;
    }
    if (!/^https?:$/.test(url.protocol)) return;
    if (hosts[url.host]) { used.add(url.host); return; }
    findings.push(`${rel}: ${where} ${url.href} is a picture on ${url.host}, which ${POLICY} does not list`);
  };
  let pages = 0;
  let named = 0;
  for (const file of files) {
    const rel = relative(site, file).split(sep).join('/');
    const from = addressOf(site, root, file);
    if (rel.endsWith('.html')) {
      pages += 1;
      for (const [where, value] of pictures(readFileSync(file, 'utf8'))) { named += 1; judge(rel, from, where, value); }
    } else if (rel.endsWith('.css')) {
      for (const value of cssUrls(readFileSync(file, 'utf8'))) { named += 1; judge(rel, from, 'url()', value); }
    }
  }
  for (const host of Object.keys(hosts)) if (!used.has(host)) findings.push(`${POLICY}: no page shows a picture from ${host} any longer: remove it (the list only shrinks)`);
  return { findings, pages, named, files: files.length };
}

export function main(argv, { root = ROOT, run = spawnSync } = {}) {
  const opts = cliArgs({ '--site': '<dir>' }, { argv, file: SELF });
  const policyFile = join(root, POLICY);
  const policy = existsSync(policyFile) ? parse(readFileSync(policyFile, 'utf8')) : {};
  if (opts.site) {
    const site = join(opts.site);
    if (!existsSync(join(site, 'index.html'))) {
      console.error(`✗ pictures: ${site}/index.html does not exist: run npm run build first`);
      return 1;
    }
    const base = parse(readFileSync(join(root, 'zola.toml'), 'utf8')).base_url;
    const { findings, pages, named, files } = judgeSite(site, base, policy);
    for (const f of findings) console.error(`✗ pictures: ${f}`);
    console.log(`pictures: ${pages} pages and ${files} files of ${site}, ${named} pictures named, ${Object.keys(policy.hosts ?? {}).length} other hosts listed; ${findings.length ? `${findings.length} refused, FAIL` : 'every one a PNG or SVG this build serves, PASS'}`);
    return findings.length ? 1 : 0;
  }
  const paths = tracked(root, run);
  const findings = judgeFiles(root, paths);
  for (const f of findings) console.error(`✗ pictures: ${f}`);
  console.log(`pictures: ${paths.length} tracked files, ${paths.filter(readsText).length} read for their text; ${findings.length ? `${findings.length} refused, FAIL` : 'no JPEG and no name of one, PASS'}`);
  return findings.length ? 1 : 0;
}

if (process.argv[1] === SELF) process.exitCode = main(process.argv.slice(2));
