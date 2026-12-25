#!/usr/bin/env node
// Derives data/tags.json, what each tag page says beyond its list of pages (rule
// project.pages-are-papers): counts by kind, the newest page, the tags it is used with and the
// glossary terms its pages build on, from the front matter of content/ through scripts/lib/tags.mjs.
// templates/taxonomy_single.html and templates/partials/references.html read it.
//
// usage: node scripts/build-tags.mjs           write data/tags.json
//        node scripts/build-tags.mjs --check   exit 1 if it is missing or stale
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cliArgs } from './lib/cli.mjs';
import { CHECK, ROOT, contentPages, languages, report } from './lib/derive.mjs';
import { profiles } from './lib/tags.mjs';

cliArgs({ '--check': true }, { derived: true });
const file = join(ROOT, 'data/tags.json');
const all = profiles(contentPages(), languages());
const text = `${JSON.stringify(all, null, 1)}\n`;
const stale = !existsSync(file) || readFileSync(file, 'utf8') !== text;
if (!CHECK) writeFileSync(file, text);
report(CHECK && stale ? ['data/tags.json is missing or stale'] : [], `tags: ${Object.values(all).map((x) => Object.keys(x).length).join(' + ')} tags ${CHECK ? 'current' : 'written'}`);
