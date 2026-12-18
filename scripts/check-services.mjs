#!/usr/bin/env node
// Tests of the services model (scripts/lib/services.mjs) on small fixtures: the words that are
// refused and why, which services a piece of client work covers, and what a service leads on to.
//
// usage: node scripts/check-services.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, services-lib) runs it under node --test with line coverage of
// scripts/lib/services.mjs at 100 %.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { caseStudies, loadServices, loadSourceRegister, serviceEvidence, serviceFaults, serviceLinks, servicesCovered, shortTitle } from './lib/services.mjs';
import { loadSources } from './lib/skills.mjs';
import { loadGlossary } from './lib/terms.mjs';
import { ROOT } from './lib/derive.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const both = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => [[k, v], [`${k}_cs`, v]]));
const service = (id, skills, over = {}) => ({
  id, skills, ...both({ name: id, promise: 'p', problem: 'p', principle: 'p', signals: ['s'], limits: ['l'] }),
  steps: [{ ...both({ name: 'n', text: 't' }), skills, sources: ['Register'] }],
  deliverables: [both({ name: 'n', text: 't' })],
  questions: [both({ q: 'q', a: 'a' })],
  cases: [{}],
  ...over,
});
const register = [{ name: 'Register', url: 'https://example.org/', ...both({ text: 't' }) }];
const faults = (services, reg = register, isTerm) => serviceFaults(services, reg, isTerm);

test('the committed words have no fault', () => {
  const g = loadGlossary(ROOT);
  assert.deepEqual(serviceFaults(loadServices().services, loadSourceRegister(), (id) => g.byId.has(id)), []);
});

test('a complete service is accepted', () => assert.deepEqual(faults([service('a', ['x'])]), []));

test('a missing part, a missing twin and an uneven list are refused by name', () => {
  assert.deepEqual(faults([service('a', ['x'], { questions: [] })]), ['data/services.toml a: no questions']);
  assert.deepEqual(faults([service('a', ['x'], { signals_cs: [] })]),
    ['data/services.toml a: no signals_cs', 'data/services.toml a: signals and signals_cs differ in length']);
  assert.deepEqual(faults([service('a', ['x'], { deliverables: [{ name: 'n', name_cs: 'n', text: 't' }] })]),
    ['data/services.toml a deliverable 1: no text_cs']);
  assert.deepEqual(faults([service('a', ['x'], { steps: undefined })], []), [
    'data/services.toml a: no steps', 'data/services.toml a: no step practises "x"']);
  assert.deepEqual(faults([service('a', ['x'], { deliverables: undefined, questions: undefined })]),
    ['data/services.toml a: no deliverables', 'data/services.toml a: no questions']);
});

test('a step practises its service\'s skills and reads listed sources, and nothing is left unused', () => {
  const step = (skills, sources) => ({ steps: [{ ...both({ name: 'n', text: 't' }), skills, sources }] });
  assert.deepEqual(faults([service('a', ['x', 'y'], step(['x', 'z'], ['Register']))]), [
    'data/services.toml a step 1: "z" is not a skill of the service', 'data/services.toml a: no step practises "y"']);
  assert.deepEqual(faults([service('a', ['x'], step(['x'], ['Elsewhere']))]), [
    'data/services.toml a step 1: source "Elsewhere" is not in data/sources.toml', 'data/sources.toml "Register": no step reads it']);
  assert.deepEqual(faults([service('a', [], step(undefined, undefined))], []), ['data/services.toml a step 1: practises no skill']);
});

test('a duplicate, an unaddressed source and an unknown term are refused', () => {
  assert.deepEqual(faults([service('a', ['x']), service('a', ['x'])]), ['data/services.toml a: listed twice']);
  assert.deepEqual(faults([service('a', ['x'])], [...register, ...register]), ['data/sources.toml "Register": listed twice']);
  const one = (o) => faults([service('a', ['x'])], [{ name: 'Register', ...both({ text: 't' }), ...o }], (id) => id === 'known');
  assert.deepEqual(one({}), ['data/sources.toml "Register": give it either a url or a term']);
  assert.deepEqual(one({ url: 'https://example.org/', term: 'known' }), ['data/sources.toml "Register": give it either a url or a term']);
  assert.deepEqual(one({ url: 'http://example.org/' }), ['data/sources.toml "Register": the url is not https']);
  assert.deepEqual(one({ term: 'unknown' }), ['data/sources.toml "Register": no glossary term "unknown"']);
  assert.deepEqual(one({ term: 'known' }), []);
});

test('client work covers the services it shows at least half of, else the two nearest', () => {
  const list = [service('a', ['x', 'y']), service('b', ['x', 'p', 'q']), service('c', ['x', 'p', 'q', 'r']), service('d', ['z'])];
  const ids = (caps) => servicesCovered(list, caps).map((c) => `${c.s.id} ${c.hit}/${c.of}`);
  assert.deepEqual(ids(['x', 'y']), ['a 2/2']);
  assert.deepEqual(ids(['p']), ['b 1/3', 'c 1/4']);
  assert.deepEqual(ids(['none']), []);
});

test('a service leads on to its nearest services, its case studies, its posts and its sources', () => {
  const list = [service('a', ['x', 'y']), service('b', ['y']), service('c', ['x', 'y']), service('d', ['z'])];
  const experience = { engagements: [
    { sector: 'bank', capabilities: [{ key: 'x' }] }, { sector: null, capabilities: [{ key: 'x' }] }, { sector: 'empty', capabilities: [] },
  ] };
  assert.equal(caseStudies(experience).length, 1);
  const posts = [
    { slug: 'common', date: '2026-01-03', terms: ['one'] }, { slug: 'older', date: '2026-01-01', terms: ['one'] },
    { slug: 'rare', date: '2026-01-02', terms: ['two', 'other'] }, { slug: 'unrelated', date: '2026-01-04', terms: ['other'] },
  ];
  const links = serviceLinks(list[0], list, { experience, posts, concepts: new Set(['one', 'two']) });
  assert.deepEqual(links.related, [{ id: 'c', shared: ['x', 'y'] }, { id: 'b', shared: ['y'] }]);
  assert.deepEqual(links.cases, [{ slug: 'bank', hit: 1, of: 2 }]);
  assert.deepEqual(links.posts.map((p) => p.slug), ['rare', 'common', 'older']);
  assert.deepEqual(links.sources, [{ name: 'Register', steps: [1] }]);
  assert.deepEqual(serviceLinks({ ...list[3], steps: [{ skills: ['z'] }] }, list, { experience, concepts: new Set() }), { related: [], cases: [], posts: [], sources: [] });
});

test('the evidence of every committed service is complete', () => {
  const ev = serviceEvidence(loadGlossary(ROOT), loadSources());
  for (const s of loadServices().services) {
    assert.deepEqual(ev.services[s.id].skills, s.skills);
    assert.ok(ev.services[s.id].repos.length && ev.services[s.id].sources.length && ev.services[s.id].related.length, s.id);
  }
});

test('a long name needs a short one that fits', () => {
  const titled = (o) => shortTitle({ id: 'x', field: 'short', by: ' · A', max: 12, ...o });
  assert.equal(titled({ name: 'Short' }), null);
  assert.equal(titled({ name: 'A long service name', short: 'Short' }), 'Short · A');
  assert.throws(() => titled({ name: 'A long service name' }), /give it short/);
  assert.throws(() => titled({ name: 'A long service name', short: 'Still too long' }), /shorten short/);
});
