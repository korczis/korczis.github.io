#!/usr/bin/env node
// Tests of the New Year card (scripts/lib/pf.mjs) on a scratch tree, with a renderer that writes only a
// PNG header: the year turns with the season and not with the machine's clock, a project without a site
// is no firework, a new one changes the pictures, every picture is a drawing of its format, nothing is
// drawn behind the text or the clock, an unchanged tree is written once, and a stale page, a changed,
// missing or foreign file is refused.
//
// usage: node scripts/check-pf.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, pf-lib) runs it under node --test with line coverage of
// scripts/lib/pf.mjs at 100 %.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { readToml } from './lib/derive.mjs';
import { BURSTS, FORMATS, art, build, cardArt, fireworks, render, season, spread } from './lib/pf.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const CONF = readToml('data/pf.toml');
const PROJECTS = [
  { repo: 'a', name: 'A & B', category: 'ai', url: 'https://x.test/a/' },
  { repo: 'b', name: 'B', category: 'web' },
  { repo: 'c', name: 'C', category: 'gone', url: 'https://x.test/c/' },
];
const header = (width, height) => {
  const bytes = Buffer.alloc(24);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};

test('the year is the coming one from the season\'s first month, else the running one', () => {
  assert.deepEqual(season('2026-12-24T10:00:00Z', CONF), { year: 2027, from: '2026-11-01', until: '2027-01-31' });
  assert.equal(season('2027-01-02T10:00:00Z', CONF).year, 2027);
  assert.equal(season('2027-10-31T10:00:00Z', CONF).year, 2027);
  assert.equal(season('2027-11-01T00:00:00Z', CONF).year, 2028);
});

test('a firework is a live project, coloured by its category', () => {
  const list = fireworks(PROJECTS, ['web', 'ai']);
  assert.deepEqual(list.map((f) => [f.repo, f.colour]), [['a', BURSTS[1]], ['c', BURSTS[0]]]);
});

test('bursts keep clear of what they must not cover, the same on every run', () => {
  const list = Array.from({ length: 12 }, (_v, i) => ({ repo: `r${i}` }));
  const box = { x: 0, y: 0, w: 1000, h: 600, r: 30 };
  const placed = spread(list, box, [[500, 300, 150]]);
  for (const b of placed) assert.ok(Math.hypot(b.x - 500, b.y - 300) >= 150 + b.r, `${b.repo} is over the kept area`);
  assert.deepEqual(placed, spread(list, box, [[500, 300, 150]]));
});

test('every format is drawn at its size with its words escaped, and the card with the same figures', () => {
  const list = fireworks(PROJECTS, ['ai']);
  const words = { title: 'A < B', eyebrow: 'PF', lines: ['Q & A'] };
  for (const [format, { w, h }] of Object.entries(FORMATS)) {
    const svg = art({ format, year: 1234567890, words, list, address: 'x.test/pf/', lang: 'en' });
    assert.ok(svg.includes(`width="${w}" height="${h}"`));
    assert.ok(svg.includes('A &lt; B') && svg.includes('Q &amp; A'));
    assert.ok(!/NaN|undefined/.test(svg));
  }
  assert.ok(!/NaN|undefined/.test(cardArt({ list, year: 2027 })));
});

test('a picture is rendered at its width, then put on a palette', () => {
  const calls = [];
  render('<svg/>', 'x.png', 2400, (tool, args, opts) => calls.push([tool, args.includes('2400'), opts?.input]));
  assert.deepEqual(calls, [['rsvg-convert', true, '<svg/>'], ['pngquant', false, undefined]]);
});

test('the tree is written once, checked, and every defect in it is refused', () => {
  const root = mkdtempSync(join(tmpdir(), 'pf-'));
  mkdirSync(join(root, 'data'));
  let drawn = 0;
  const draw = (_svg, file, width) => { drawn += 1; writeFileSync(file, header(width, 1)); };
  const run = (more = {}) => build({
    root, conf: CONF, projects: PROJECTS, categories: ['ai', 'web'], at: '2026-12-24T10:00:00Z', languages: ['en', 'cs'], base: 'https://x.test', draw, ...more,
  });
  assert.ok(run({ check: true }).findings.some((f) => f === 'content/pf.md is missing'));
  assert.deepEqual(run().findings, []);
  assert.equal(drawn, 8);
  assert.deepEqual(run({ check: true }).findings, []);
  run();
  assert.equal(drawn, 8, 'an unchanged picture is not rendered again');
  const page = readFileSync(join(root, 'content/pf.cs.md'), 'utf8');
  assert.ok(page.includes('PF 2027') && page.includes('path = "cs/pf"') && !page.includes('{year}'));
  const embed = JSON.parse(readFileSync(join(root, 'static/pf/oembed-cs.json'), 'utf8'));
  assert.ok(embed.html.includes('https://x.test/pf/embed-cs.svg'));
  const frame = readFileSync(join(root, 'static/pf/embed-cs.svg'), 'utf8');
  assert.ok(frame.includes('width="100%" height="100%" viewBox="0 0 1200 630"') && /<a href="https:\/\/x\.test\/cs\/pf\/" target="_top">[\s\S]*<\/a>\n<\/svg>\n$/.test(frame));

  writeFileSync(join(root, 'static/pf/old.png'), 'x');
  writeFileSync(join(root, 'static/pf/wide-en.png'), 'x');
  const findings = run({ check: true, at: '2027-11-02T00:00:00Z' }).findings.join('\n');
  for (const what of ['content/pf.md is stale', 'static/pf/old.png is no picture', 'static/pf/wide-en.png is missing or not', 'data/pf.json is stale']) assert.ok(findings.includes(what), `${what}\n${findings}`);
  run({ projects: [...PROJECTS, { repo: 'd', name: 'D', category: 'ai', url: 'https://x.test/d/' }] });
  assert.equal(drawn, 16, 'a new live project draws every picture again');
  assert.ok(!existsSync(join(root, 'static/pf/old.png')));
  rmSync(root, { recursive: true });
});
