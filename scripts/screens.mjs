#!/usr/bin/env node
// Measures the screens a project publishes and copies them here, so its work page shows the
// project's own interface in light and in dark (rule project.data-measured; the pictures are PNGs
// this site serves itself, rule project.pictures-are-png). A project of data/projects.toml names
// `screens`: the address of a list `{ "screens": [{ "name", "alt", "light", "dark" }] }`, each
// file named relative to the list. Every picture is copied into static/screens/<repo>/ and
// data/screens.json records what was measured, when and from where.
//
// A list that is not served yet (404) is recorded as such with no screens, so the page shows none
// until the project publishes them and the next refresh copies them. Any other error, a screen
// without a name, words or both modes, a name outside its folder, a picture that is no PNG or a
// project the catalogue lacks is refused, and a refused measurement writes nothing.
//
// usage: node scripts/screens.mjs            measure every project's list and copy its pictures
//        node scripts/screens.mjs --check    judge data/screens.json against the catalogue and
//                                            the copied pictures, without the network
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';
import { ROOT } from './lib/derive.mjs';

const SELF = fileURLToPath(import.meta.url);
const DIR = 'screens';
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MODES = ['light', 'dark'];

/** Whether the bytes start as a PNG does. */
export const isPng = (bytes) => Boolean(bytes) && PNG.every((b, i) => bytes[i] === b);

/** The width and height a PNG's header states, so a page reserves its room before it loads. */
export function pngSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Where a screen's picture of one mode is served on this site. */
export const served = (repo, file) => `${DIR}/${repo}/${file}`;

/** The findings of one project's list: each screen needs a name, words and a PNG in both modes. */
export function judgeList(repo, list) {
  if (!Array.isArray(list?.screens)) return [`${repo}: the list has no "screens" array`];
  const findings = [];
  list.screens.forEach((s, i) => {
    const at = `${repo}: screen ${i + 1}`;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(s?.name ?? '')) findings.push(`${at} has no name of letters, digits and dashes`);
    if (!s?.alt?.trim()) findings.push(`${at} has no words for a reader who cannot see it`);
    for (const mode of MODES) {
      if (!/^[a-z0-9][a-z0-9.-]*\.png$/.test(s?.[mode] ?? '')) findings.push(`${at} names no PNG of its folder for ${mode}`);
    }
  });
  return findings;
}

/** Measures every project that names a list: what data/screens.json records and the files to copy. */
export async function derive(projects, get, getBytes, now) {
  const data = { generated_at: now.toISOString(), projects: {} };
  const files = {};
  const findings = [];
  for (const p of projects.filter((x) => x.screens)) {
    const answer = await get(p.screens);
    if (answer.status === 404) {
      data.projects[p.repo] = { source: p.screens, status: 404, screens: [] };
      continue;
    }
    if (answer.status !== 200) {
      findings.push(`${p.repo}: ${p.screens} answered ${answer.status}`);
      continue;
    }
    const list = JSON.parse(answer.text);
    const wrong = judgeList(p.repo, list);
    findings.push(...wrong);
    if (wrong.length) continue;
    const screens = [];
    for (const s of list.screens) {
      const shown = { name: s.name, alt: s.alt };
      for (const mode of MODES) {
        const bytes = await getBytes(new URL(s[mode], p.screens).href);
        if (!isPng(bytes) || bytes.length < 24) {
          findings.push(`${p.repo}: ${s[mode]} is no PNG`);
          continue;
        }
        files[served(p.repo, s[mode])] = bytes;
        shown[mode] = served(p.repo, s[mode]);
        Object.assign(shown, pngSize(bytes));
      }
      screens.push(shown);
    }
    data.projects[p.repo] = { source: p.screens, status: 200, screens };
  }
  return { data, files, findings };
}

/** The findings of a recorded measurement against the catalogue and the pictures it names. */
export function validate(data, projects, file) {
  const findings = [];
  if (!data.generated_at) findings.push('no measurement time (generated_at)');
  const named = new Map(projects.filter((p) => p.screens).map((p) => [p.repo, p.screens]));
  for (const [repo, source] of named) {
    if (data.projects[repo]?.source !== source) findings.push(`${repo}: the catalogue names ${source}, data/screens.json measured ${data.projects[repo]?.source ?? 'nothing'}`);
  }
  for (const [repo, m] of Object.entries(data.projects)) {
    if (!named.has(repo)) findings.push(`${repo}: measured, but the catalogue names no screens for it`);
    for (const s of m.screens) {
      for (const mode of MODES) if (!isPng(file(s[mode]))) findings.push(`${repo}: static/${s[mode]} is not a PNG this site holds`);
    }
  }
  return findings;
}

async function answer(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'korczis-hub-screens' } });
  return { status: res.status, text: res.ok ? await res.text() : '' };
}
export const fetchAnswer = answer;
export async function fetchBytes(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'korczis-hub-screens' } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function main(argv, { get = fetchAnswer, getBytes = fetchBytes, now = new Date(), root = ROOT } = {}) {
  const opts = cliArgs({ '--check': true }, { argv, file: SELF });
  const { projects } = parse(readFileSync(join(root, 'data/projects.toml'), 'utf8'));
  const out = join(root, 'data/screens.json');
  const at = (path) => join(root, 'static', path);
  const kept = (path) => (existsSync(at(path)) ? readFileSync(at(path)) : null);
  const { data, files, findings } = opts.check
    ? { data: JSON.parse(readFileSync(out, 'utf8')), files: null, findings: [] }
    : await derive(projects, get, getBytes, now);
  findings.push(...validate(data, projects, files ? (path) => files[path] ?? null : kept));
  for (const f of findings) console.error(`✗ screens: ${f}`);
  if (findings.length) return 1;
  if (files) {
    // The folder holds what the lists name now, nothing a project no longer publishes.
    rmSync(at(DIR), { recursive: true, force: true });
    for (const [path, bytes] of Object.entries(files)) {
      mkdirSync(join(at(path), '..'), { recursive: true });
      writeFileSync(at(path), bytes);
    }
    writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
  }
  const counts = Object.entries(data.projects).map(([repo, m]) => `${repo} ${m.status === 404 ? 'not served yet' : `${m.screens.length} screens`}`);
  console.log(`screens: ${counts.join(', ') || 'no project names screens'}${opts.check ? ', PASS' : ''}`);
  return 0;
}

if (process.argv[1] === SELF) process.exitCode = await main(process.argv.slice(2));
