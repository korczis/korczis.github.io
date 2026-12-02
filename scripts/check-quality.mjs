#!/usr/bin/env node
// Tests of the quality ratchet (scripts/quality.mjs, rule project.quality-ratchet), offline, on
// the fixtures in scripts/fixtures/quality/ (a data/ tree and a built site): every metric is
// measured, every state of the comparison is reached (ok, within, regressed, warn, headroom,
// raise, new, dropped), --write ratchets up and refuses a regression unless accepted, --check
// fails and warns where the rule says, and every metric has its label and reason in every
// language (i18n/quality.toml), so /quality/ cannot show a metric without words.
//
// usage: node scripts/check-quality.mjs      run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, quality-lib) runs it under node --test with line coverage of
// scripts/quality.mjs at 100 %: a line of the ratchet that no test runs fails the gate.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';
import { FAILING, HISTORY_MAX, METRICS, ROOT, SCHEMA, compare, definitions, main, measure, measureSite, ratchet } from './quality.mjs';

cliArgs();

const FIX = join(ROOT, 'scripts/fixtures/quality');
const EXPECTED = {
  'dossiers.count': 3,
  'dossiers.coverage': 0.75,
  'dossiers.fresh': 0.6667,
  'dossiers.high': 0.3333,
  'links.mean': 1.5,
  'links.min': 1,
  'links.orphans': 1,
  'glossary.evidenced': 0.5,
  'live.answering': 0.5,
  'seo.jsonld': 0.8,
  'og.present': 0.6,
  'og.own': 0.4,
  'i18n.parity': 0.8,
  'pages.total': 5,
};
const bar = (over = {}) => ({ ...EXPECTED, ...over });
const stateOf = (rows, id) => rows.find((r) => r.id === id).state;

test('measures every metric of the fixture tree and site, in the order of METRICS', () => {
  const values = measure(FIX, join(FIX, 'public'));
  assert.deepEqual(values, EXPECTED);
  assert.deepEqual(Object.keys(values), METRICS.map((m) => m.id));
});

test('a missing build is an error that says to build', () => {
  assert.throws(() => measureSite(join(FIX, 'data')), /npm run build first/);
});

test('compare: every state, in both directions', () => {
  const values = { ...EXPECTED };
  assert.ok(compare(bar(), values).every((r) => r.state === 'ok'));
  // hard, up: inside the tolerance, beyond it, above the margin
  assert.equal(stateOf(compare(bar({ 'dossiers.high': 0.35 }), values), 'dossiers.high'), 'within');
  assert.equal(stateOf(compare(bar({ 'dossiers.high': 0.36 }), values), 'dossiers.high'), 'regressed');
  assert.equal(stateOf(compare(bar({ 'dossiers.high': 0.3 }), values), 'dossiers.high'), 'headroom');
  assert.equal(stateOf(compare(bar({ 'links.mean': 1.2 }), values), 'links.mean'), 'ok');
  assert.equal(stateOf(compare(bar({ 'links.mean': 0.9 }), values), 'links.mean'), 'headroom');
  // hard, down: more orphans regress, fewer are headroom
  assert.equal(stateOf(compare(bar({ 'links.orphans': 0 }), values), 'links.orphans'), 'regressed');
  assert.equal(stateOf(compare(bar({ 'links.orphans': 2 }), values), 'links.orphans'), 'headroom');
  // warn-only: a fall warns, a gain waits for the next --write
  assert.equal(stateOf(compare(bar({ 'dossiers.fresh': 0.9 }), values), 'dossiers.fresh'), 'warn');
  assert.equal(stateOf(compare(bar({ 'dossiers.fresh': 0.5 }), values), 'dossiers.fresh'), 'raise');
  // no bar, and a bar nothing measures
  const { 'pages.total': _, ...partial } = bar();
  assert.equal(stateOf(compare(partial, values), 'pages.total'), 'new');
  assert.equal(stateOf(compare(bar({ 'gone.metric': 3 }), values), 'gone.metric'), 'dropped');
  assert.ok(compare(null, values).every((r) => r.state === 'new'));
  assert.deepEqual(FAILING, ['regressed', 'headroom', 'new', 'dropped']);
});

test('every warn-only metric says why, and only metrics moved from outside are warn-only', () => {
  for (const m of METRICS) {
    assert.ok(['hard', 'warn'].includes(m.gate), m.id);
    assert.ok(['up', 'down'].includes(m.better), m.id);
    assert.ok(m.why.length > 20, `${m.id} says why`);
  }
  assert.deepEqual(METRICS.filter((m) => m.gate === 'warn').map((m) => m.id),
    ['dossiers.coverage', 'dossiers.fresh', 'links.min', 'glossary.evidenced', 'live.answering', 'og.own', 'pages.total']);
});

test('ratchet: a first write sets every bar and one history entry', () => {
  const out = ratchet(null, EXPECTED, { at: 't1', commit: 'c1' });
  assert.equal(out.written, true);
  assert.equal(out.doc.schema, SCHEMA);
  assert.deepEqual(out.doc.bar, EXPECTED);
  assert.deepEqual(out.doc.metrics, definitions());
  assert.deepEqual(out.doc.history, [{ at: 't1', commit: 'c1', values: EXPECTED }]);
});

test('ratchet: bars only rise; a warn-only fall keeps its bar; unchanged writes nothing', () => {
  const first = ratchet(null, EXPECTED, { at: 't1', commit: 'c1' }).doc;
  const better = { ...EXPECTED, 'dossiers.count': 4, 'dossiers.fresh': 0.5, 'links.orphans': 0 };
  const second = ratchet(first, better, { at: 't2', commit: 'c2' });
  assert.equal(second.written, true);
  assert.equal(second.doc.bar['dossiers.count'], 4);
  assert.equal(second.doc.bar['links.orphans'], 0);
  assert.equal(second.doc.bar['dossiers.fresh'], 0.6667, 'a warn-only fall never lowers the bar');
  assert.equal(second.doc.history.length, 2);
  const third = ratchet(second.doc, better, { at: 't3', commit: 'c3' });
  assert.equal(third.written, false);
  assert.equal(third.doc, second.doc);
});

test('ratchet: refuses a hard regression and a dropped bar unless accepted', () => {
  const first = ratchet(null, EXPECTED, { at: 't1', commit: 'c1' }).doc;
  const worse = { ...EXPECTED, 'links.orphans': 3 };
  const refused = ratchet(first, worse, { at: 't2', commit: 'c2' });
  assert.deepEqual(refused.refused.map((r) => r.id), ['links.orphans']);
  const accepted = ratchet(first, worse, { accept: ['links.orphans'], at: 't2', commit: 'c2' });
  assert.equal(accepted.doc.bar['links.orphans'], 3);
  assert.deepEqual(accepted.doc.history.at(-1).accepted, ['links.orphans']);
  const ghost = { ...first, bar: { ...first.bar, 'gone.metric': 1 } };
  assert.deepEqual(ratchet(ghost, EXPECTED, { at: 't3', commit: 'c3' }).refused.map((r) => r.id), ['gone.metric']);
  const retired = ratchet(ghost, EXPECTED, { accept: ['gone.metric'], at: 't3', commit: 'c3' });
  assert.equal('gone.metric' in retired.doc.bar, false);
  assert.match(ratchet(first, EXPECTED, { accept: ['no.such'], at: 't4', commit: 'c4' }).error, /no\.such/);
});

test('ratchet: changed definitions rewrite the ledger; the history keeps the newest entries', () => {
  const first = ratchet(null, EXPECTED, { at: 't1', commit: 'c1' }).doc;
  const stale = { ...first, metrics: [] };
  assert.equal(ratchet(stale, EXPECTED, { at: 't2', commit: 'c2' }).written, true);
  const long = { ...first, history: Array.from({ length: HISTORY_MAX }, (_, i) => ({ at: `h${i}`, commit: null, values: { n: i } })) };
  const out = ratchet(long, EXPECTED, { at: 'last', commit: 'c' });
  assert.equal(out.doc.history.length, HISTORY_MAX);
  assert.equal(out.doc.history[0].at, 'h1');
  assert.equal(out.doc.history.at(-1).at, 'last');
});

test('the command line: report, --check, --write, --accept on a copy of a ledger', () => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-'));
  const file = join(dir, 'quality.json');
  const quiet = { now: () => 'now', out: () => {}, err: () => {} };
  const run = (...args) => main(['--root', FIX, '--file', file, ...args], quiet);
  const edit = (change) => {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    change(doc);
    writeFileSync(file, JSON.stringify(doc));
  };
  try {
    assert.equal(run('--check', '--write'), 2);
    assert.equal(run(), 0, 'no ledger: a report');
    assert.equal(run('--check'), 1, 'no ledger: the gate fails');
    assert.equal(run('--write'), 0);
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).measured_at, 'now');
    assert.equal(run('--write'), 0, 'nothing changed: nothing written');
    assert.equal(run('--check'), 0);
    assert.equal(run(), 0);
    copyFileSync(file, join(dir, 'good.json'));
    edit((d) => { d.bar['dossiers.fresh'] = 0.9; });
    assert.equal(run('--check'), 0, 'a warn-only fall only warns');
    edit((d) => { d.bar['links.orphans'] = 0; });
    assert.equal(run('--check'), 1, 'a hard regression fails');
    assert.equal(run('--write'), 1, 'and is not written over');
    assert.equal(run('--write', '--accept', 'nope'), 2);
    assert.equal(run('--write', '--accept', 'links.orphans'), 0);
    assert.equal(run('--check'), 0);
    copyFileSync(join(dir, 'good.json'), file);
    edit((d) => { d.bar['dossiers.count'] = 2; });
    assert.equal(run('--check'), 1, 'a gain not written fails: ratchet up');
    copyFileSync(join(dir, 'good.json'), file);
    edit((d) => { d.metrics[0].tolerance = 9; });
    assert.equal(run('--check'), 1, 'stale definitions fail');
    assert.equal(main(['--root', FIX, '--site', join(dir, 'nowhere'), '--file', file], quiet), 1, 'no build');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the script itself: --help, an unknown flag, the direct run', () => {
  const node = (...args) => spawnSync('node', ['scripts/quality.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });
  assert.match(node('--help').stdout, /quality ratchet/);
  assert.equal(node('--bogus').status, 2);
  assert.equal(node('--root', FIX, '--site', join(FIX, 'data')).status, 1);
});

test('every metric has its label and reason in every language (i18n/quality.toml)', () => {
  const strings = parse(readFileSync(join(ROOT, 'i18n/quality.toml'), 'utf8'));
  const config = parse(readFileSync(join(ROOT, 'zola.toml'), 'utf8'));
  const langs = [config.default_language, ...Object.keys(config.languages)];
  for (const m of METRICS) {
    const key = `quality_m_${m.id.replace('.', '_')}`;
    for (const k of [key, `${key}_why`]) {
      for (const lang of langs) assert.ok(strings[k]?.[lang]?.trim(), `${k} has no ${lang} text`);
    }
  }
});
