#!/usr/bin/env node
// Writes the code of every lesson of content/academy/ from the files it teaches, and refuses a
// lesson that has drifted (rule project.academy-in-sync): a block that is not the file's, a place that
// is gone, a command or file that does not exist, a lesson without its other language, without a
// demonstration, or without a task to check oneself by. scripts/lib/academy.mjs has the markers.
//
// usage: node scripts/build-academy.mjs           write the code blocks
//        node scripts/build-academy.mjs --check   exit 1 if one is stale or a lesson is incomplete
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { commandsMissing, embed } from './lib/academy.mjs';
import { cliArgs } from './lib/cli.mjs';
import { CHECK, ROOT, contentPages, identity, languages, report } from './lib/derive.mjs';

// pages: contentPages() of content/academy/ -> { findings, texts: Map(file -> text) }
export function lessons(pages, langs, { read, scripts, exists, url }) {
  const findings = [];
  const texts = new Map();
  const by = new Map();
  for (const page of pages) {
    const say = (what) => findings.push(`${page.rel}: ${what}`);
    let text = page.text;
    try {
      text = embed(page.text, read, url);
    } catch (e) {
      say(e.message);
    }
    texts.set(page.file, text);
    for (const m of commandsMissing(text, { scripts, exists })) say(m);
    if (/_index/.test(page.rel)) continue;
    const id = page.rel.replace(/(\.[a-z]{2})?\.md$/, '');
    by.set(id, [...(by.get(id) ?? []), page]);
    if (!page.fm.extra.demo) say('no demonstration (extra.demo)');
    if (!(page.fm.extra.tasks?.length >= 3)) say('fewer than three tasks to check oneself by (extra.tasks)');
    if (!text.includes('<!-- code: ')) say('teaches no code of this repository');
  }
  for (const [id, versions] of by) {
    if (versions.length !== langs.length) findings.push(`${id}: written in ${versions.map((v) => v.lang).join(', ')}, not in every language`);
    const same = (key) => new Set(versions.map((v) => JSON.stringify(key(v)))).size === 1;
    if (!same((v) => [v.fm.weight, v.fm.extra.demo, v.fm.extra.tasks?.map((t) => t.id), v.fm.extra.terms])) findings.push(`${id}: order, demonstration, tasks or terms differ between languages`);
  }
  return { findings, texts };
}

// Writes every lesson whose code has moved on, or, with nothing to write by, names it.
export function settle(pages, texts, write) {
  const moved = pages.filter((page) => texts.get(page.file) !== page.text);
  if (write) for (const page of moved) write(page.file, texts.get(page.file));
  return write ? [] : moved.map((page) => `${page.rel}: its code is not the repository's any more`);
}

if (process.argv[1] === import.meta.filename) {
  cliArgs({ '--check': true }, { derived: true });
  const pages = contentPages().filter((p) => p.rel.startsWith('academy/'));
  const { findings, texts } = lessons(pages, languages(), {
    read: (path) => readFileSync(join(ROOT, path), 'utf8'),
    scripts: Object.keys(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts),
    exists: (path) => existsSync(join(ROOT, path)),
    url: identity().repoUrl(identity().host),
  });
  findings.push(...settle(pages, texts, CHECK ? null : writeFileSync));
  report(findings, `academy: ${(pages.length / languages().length) - 1} lessons in every language, their code ${CHECK ? 'current' : 'written'}`);
}
