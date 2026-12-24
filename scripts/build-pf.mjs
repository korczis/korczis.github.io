#!/usr/bin/env node
// Derives the New Year card, /pf/ in every language: its pages (content/pf*.md), its pictures in every
// format it is shared in (static/pf/*.png), the embeds (static/pf/embed-*.svg, oembed-*.json) and what
// the templates read of it (data/pf.json). Words and season from data/pf.toml, one firework per live
// project of data/projects.toml, the year from the day data/github.json was measured, so the scheduled
// refresh turns the year by itself. The drawing is scripts/lib/pf.mjs; the page's Open Graph card is
// drawn with the same figures by scripts/build-og.mjs.
//
// usage: node scripts/build-pf.mjs           write them (renders with rsvg-convert and pngquant)
//        node scripts/build-pf.mjs --check   exit 1 if any is missing, stale or orphaned (renders nothing)
import { ROOT, identity, languages, readJson, readToml, report } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';
import { build } from './lib/pf.mjs';

const opts = cliArgs({ '--check': true }, { derived: true });
const catalogue = readToml('data/projects.toml');
const done = build({
  root: ROOT, conf: readToml('data/pf.toml'), projects: catalogue.projects, categories: Object.keys(catalogue.categories),
  at: readJson('data/github.json').generated_at, languages: languages(), base: identity().base, check: opts.check === true,
});
report(done.findings, `pf: ${done.year}, ${done.fireworks} fireworks, ${done.pictures} pictures ${opts.check ? 'current' : 'written'}`);
