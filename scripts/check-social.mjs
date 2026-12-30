#!/usr/bin/env node
// Tests of what a shared link says of each kind of page (scripts/lib/social.mjs, rule
// project.seo-derived): the scene, the facts and the pills come from that page's own data, a page
// without them falls back to what the site measures, and an empty, unfilled, cut or foreign text is
// refused by name.
//
// usage: node scripts/check-social.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, social-lib) runs it with line coverage of the module at 100 %.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { readToml, t } from './lib/derive.mjs';
import { cardOf, checkCard, kindOf, lostCard, stateOf, taxonomyPages } from './lib/social.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const repo = (over) => ({ name: 'alpha', category: 'ai', languages: [{ name: 'Rust', share: 60 }, { name: 'CSS', share: 40 }], commits: [], created_at: '2020-01-01', last_commit: '2026-01-01', period: 12, ...over });
const data = {
  social: readToml('data/social.toml'), host: 'example.test', author: (lang) => `Ada ${lang}`, available: true,
  repos: new Map([repo(), repo({ name: 'old', period: null, languages: [], site: 'https://example.test/old/', supervised: true })].map((r) => [r.name, r])),
  stacks: new Map([['old', ['Elixir', 'Phoenix', 'Ecto', 'Oban', 'Nx']]]),
  live: [{ category: 'ai' }, { category: 'web' }],
  index: { counts: { own: 9 }, by_category: { ai: 4 } },
  services: { skills: { ocr: { services: ['a', 'b'], technologies: [{ id: 'rust' }] }, bare: { services: ['a'], technologies: [] } } },
  deliverables: new Map([['dd', 5]]), greeting: { year: 2027, fireworks: [] },
  termName: (id, lang) => `${id}-${lang}`, members: new Map([['/blog/', 7]]), fixed: new Set([t('og_pill_live', 'en')]),
};
const page = (rel, extra, over = {}) => ({
  rel, lang: rel.endsWith('.cs.md') ? 'cs' : 'en', body: '## One\n\nWords.\n\n## Two\n\nMore words.\n',
  fm: { title: 'A title', description: 'What it holds.', ...over, extra: { og_image: `og/${rel.replace(/\W+/g, '-')}.png`, og_title: 'A sharing title.', ...extra } },
});
const facts = (entry) => Object.fromEntries(entry.facts);
const pills = (entry, tone) => entry.card.pills.filter((p) => p.tone === tone).map((p) => p.text);
const clean = (entry) => assert.deepEqual(checkCard(entry, data), []);

test('a repository shows its languages, state and stack', () => {
  const live = cardOf(page('work/alpha.md', { schema: 'project', repo: 'alpha' }), data);
  assert.equal(live.card.title, 'A title');
  assert.equal(live.card.address, 'example.test/work/alpha/');
  assert.deepEqual([live.card.scene.kind, live.card.scene.tone, live.card.scene.shares], ['repository', 'violet', [0.6, 0.4]]);
  assert.equal(facts(live)['Built with'], 'Rust, CSS');
  assert.match(live.alt, /languages the project is written in: Rust, CSS\.$/);
  assert.deepEqual(pills(live, 'open'), []);
  const old = cardOf(page('work/old.md', { schema: 'project', repo: 'old' }), data);
  assert.equal(facts(old).State, 'Archive · 2020–2026');
  assert.deepEqual(pills(old, 'open'), ['Live site']);
  assert.deepEqual(pills(old, 'chip'), ['Supervised by Majordomus', 'Elixir', 'Phoenix', 'Ecto', 'Oban']);
  assert.match(old.alt, /built of blocks/);
  assert.equal(stateOf(repo({ period: null, created_at: null, last_commit: null, pushed_at: '2021-05-05', commits: [{ at: '2021-01-01' }] }), 'en'), 'Archive · 2021');
  const bare = cardOf(page('work/bare.md', { schema: 'project', repo: 'old' }), { ...data, stacks: new Map() });
  assert.deepEqual(Object.keys(facts(bare)), ['State']);
  [live, old, bare].forEach(clean);
});

test('each other kind is told by its own numbers', () => {
  const of = (rel, extra, over) => { const e = cardOf(page(rel, extra, over), data); clean(e); return e; };
  const term = of('glossary/rust.md', { schema: 'term', kind: 'language', pages: ['a', 'b'] });
  assert.deepEqual([facts(term)['Used on'], term.card.scene.count, term.card.scene.tone], ['2 pages', 2, 'fuchsia']);
  const skill = of('skills/ocr.md', { schema: 'skill', skill: 'ocr' });
  assert.deepEqual([facts(skill)['Used in'], facts(skill).Technologies], ['2 services', 'rust-en']);
  assert.deepEqual(Object.keys(facts(of('skills/bare.md', { schema: 'skill', skill: 'bare' }))), ['Used in']);
  const service = of('services/dd.md', { schema: 'service', service: 'dd' });
  assert.deepEqual([pills(service, 'open').length, pills(service, 'fact')], [1, ['5 deliverables']]);
  assert.equal(service.card.title, 'A sharing title.');
  const closed = cardOf(page('services/dd.md', { schema: 'service', service: 'dd' }), { ...data, available: false });
  assert.deepEqual([pills(closed, 'open'), closed.facts.length], [[], 1]);
  assert.equal(facts(of('cases/a.md', { schema: 'case' }, { taxonomies: { tags: ['Case studies', 'Finance'] } })).Fields, 'Finance');
  const category = of('projects/ai.md', { schema: 'collection', category: 'ai' });
  assert.deepEqual([facts(category), category.card.scene.count], [{ Repositories: '4 repositories', Live: '1 live project' }, 4]);
  assert.deepEqual(Object.keys(facts(of('projects/data.md', { schema: 'collection', category: 'data' }))), ['Repositories']);
  assert.equal(facts(of('academy/a.md', { schema: 'lesson', minutes: 20, terms: ['rust'] })).Time, '20 minutes');
  const post = of('blog/a.md', { schema: 'post', terms: ['blog', 'rust'] }, { date: '2026-12-01', taxonomies: { tags: ['Rust'] } });
  assert.deepEqual([post.card.scene.kind, post.card.scene.figures.length, facts(post).Published], ['figure', 2, '1 December 2026']);
  assert.match(post.alt, /^A sharing title\. /);
  assert.equal(facts(of('pf.md', { schema: 'page' }, { template: 'pf.html' })).Year, '2027');
});

test('a list looks like what it lists, and any page says what the site measures', () => {
  for (const [dir, kind] of [['glossary', 'term'], ['skills', 'skill'], ['services', 'service'], ['cases', 'case'], ['work', 'repository'], ['academy', 'lesson'], ['repositories', 'category']]) {
    const e = cardOf(page(`${dir}/_index.md`, { schema: 'collection' }), data);
    assert.equal(kindOf(page(`${dir}/_index.md`, { schema: 'collection' }), `/${dir}/`), kind);
    clean(e);
  }
  const blog = cardOf(page('blog/_index.md', { schema: 'blog' }), data);
  assert.deepEqual(facts(blog), { Pages: '7 pages', Repositories: '9 repositories' });
  const home = cardOf(page('_index.md', { schema: 'home' }), data);
  assert.deepEqual([home.card.address, pills(home, 'open').length, home.card.scene.kind], ['example.test/', 1, 'brand']);
  assert.deepEqual(pills(cardOf(page('stack.md', { schema: 'about' }), data), 'open'), []);
  const lost = lostCard(data);
  assert.deepEqual([lost.name, lost.card.scene.kind], ['404', 'lost']);
  [blog, home, lost].forEach(clean);
});

test('a translation keeps the picture of its original and speaks its own language', () => {
  const [en, cs] = ['glossary/rust.md', 'glossary/rust.cs.md'].map((rel) => cardOf(page(rel, { schema: 'term', kind: 'concept', pages: ['a'] }), data));
  assert.deepEqual(en.card.scene, cs.card.scene);
  assert.equal(cs.card.author, 'Ada cs');
  assert.equal(facts(cs)['Používá'], '1 stránka');
  clean(cs);
});

test('tag pages are counted by language, with the slug Zola gives them', () => {
  const tagged = (rel, tags) => page(rel, { schema: 'page' }, { taxonomies: { tags } });
  const pages = taxonomyPages([tagged('a.md', ['Data and AI', 'Rust']), tagged('b.md', ['Rust']), tagged('b.cs.md', ['Žurnál']), page('c.md', {})], { languages: ['en', 'cs'] });
  assert.deepEqual(pages.map((p) => [p.path, p.fm.extra.count]), [['/tags/data-and-ai/', 1], ['/tags/rust/', 2], ['/cs/tags/zurnal/', 1], ['/tags/', 2], ['/cs/tags/', 1]]);
  const cards = pages.map((p) => cardOf(p, data));
  assert.equal(facts(cards[1]).Pages, '2 pages');
  assert.equal(facts(cards[3]).Pages, '2 tags');
  assert.equal(cards[2].name, 'cs-tag-zurnal');
  cards.forEach(clean);
});

test('an empty, unfilled, cut, endless or foreign text is refused', () => {
  const good = () => structuredClone(cardOf(page('stack.cs.md', { schema: 'about' }), data));
  const refuse = (change, want) => { const e = good(); change(e); assert.match(checkCard(e, data).join('\n'), want); };
  clean(good());
  refuse((e) => { e.facts = []; }, /a fact of its preview is empty/);
  refuse((e) => { e.facts[0][1] = ''; }, /a fact of its preview is empty/);
  refuse((e) => { e.alt = 'x'.repeat(500); }, /take 500 characters, over 420/);
  refuse((e) => { e.alt = 'A {list} of it'; }, /is not filled in/);
  refuse((e) => { e.card.title = 'undefined'; }, /is not filled in/);
  refuse((e) => { e.card.description = 'It stops…'; }, /the card cuts its text/);
  refuse((e) => { e.card.pills = [{ text: 'Live site', tone: 'open' }]; }, /a cs card carries the en text "Live site"/);
  const braces = good();
  braces.card.description = 'Templates write {{name}} in braces.';
  clean(braces);
});
