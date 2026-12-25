#!/usr/bin/env node
// Tests of the pictures of the blog posts (rule project.blog-pictures): scripts/lib/post-art.mjs,
// scripts/lib/posts.mjs, scripts/lib/card-text.mjs and scripts/build-posts.mjs.
//   examples     each kind of figure is chosen from the text that holds it, and says its facts
//   properties   over generated posts (fast-check, a fixed seed, so a failure repeats): every text
//                has a picture; the picture is the same each time; it is well-formed SVG without an
//                undefined or NaN; nothing is drawn outside the canvas; a label is never cut; a
//                bar is as long as its number; another text gives another picture
//   defects      a missing, stale and foreign file and two posts with one figure are each refused
//   the blog     every post of this site has its own picture in every language
//   the budget   drawing stays within BUDGET_MS a picture, measured on the blog's own posts and on
//                the largest generated ones (median of rounds, so a busy machine does not decide)
//
// usage: node scripts/check-posts.mjs           run the tests (node:test), exit 1 on a failure
//        node scripts/check-posts.mjs --bench   print the measured times alone
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import * as fc from 'fast-check';
import { apply, derive } from './build-posts.mjs';
import { escape, measure, unescape, wrap } from './lib/card-text.mjs';
import { cliArgs } from './lib/cli.mjs';
import { contentPages, identity, languages } from './lib/derive.mjs';
import { COVER, accentOf, cover, describe, draw, figureOf, number, plain } from './lib/post-art.mjs';
import { altOf, catalogue, feed, isPost, posts } from './lib/posts.mjs';

const opts = process.env.NODE_TEST_CONTEXT ? {} : cliArgs({ '--bench': true });
const BUDGET_MS = 8; // the median picture; a laptop under load measures well below 2
const SEED = 20261225;
// fast-check answers with a promise: a property not awaited proves nothing (the first test below).
const check = (property, runs = 150) => fc.assert(property, { seed: SEED, numRuns: runs });

const picture = (body, lang = 'en') => {
  const figure = figureOf(body, { lang, title: 'A post', intro: 'Introduction' });
  return { figure, svg: cover(figure, { accent: '#fff', lang, title: 'A post' }) };
};

// --- generated posts -----------------------------------------------------------------------------
const word = fc.stringMatching(/^[A-Za-zěščřžýáíéůú]{1,14}$/);
const words = (max) => fc.array(word, { minLength: 1, maxLength: max }).map((w) => w.join(' '));
const flowchart = fc.record({
  labels: fc.array(words(5), { minLength: 1, maxLength: 12 }),
  links: fc.array(fc.tuple(fc.nat(11), fc.nat(11), fc.constantFrom('-->', '-.->', '---', '-->|yes|')), { maxLength: 16 }),
  shape: fc.constantFrom(['[', ']'], ['(', ')'], ['{', '}'], ['([', '])']),
}).map(({ labels, links, shape: [open, close] }) => ['```mermaid', '%% title: How it goes', 'flowchart TD',
  ...labels.map((l, i) => `  n${i}${open}"${l}"${close}`),
  ...links.map(([a, b, link]) => `  n${a % labels.length} ${link} n${b % labels.length}`), '```'].join('\n'));
const row = fc.tuple(words(4), fc.integer({ min: -5000, max: 5000 }), fc.integer({ min: 0, max: 900 }));
const numbers = fc.array(row, { minLength: 2, maxLength: 8 })
  .map((rows) => ['| What | Before | After |', '| --- | --- | --- |', ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n'));
const terms = fc.array(fc.tuple(words(4), words(9)), { minLength: 1, maxLength: 8 })
  .map((rows) => ['| Term | Meaning |', '| --- | --- |', ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n'));
const code = fc.array(fc.stringMatching(/^[ -_a-~]{0,90}$/), { minLength: 1, maxLength: 14 })
  .map((lines) => ['```js', 'const first = 1;', ...lines, '```'].join('\n'));
const prose = fc.array(fc.tuple(words(7), words(60)), { maxLength: 9 }).map((s) => s.map(([h, p]) => `## ${h}\n\n${p}`).join('\n\n'));
const post = fc.tuple(words(20), prose, fc.oneof(flowchart, numbers, terms, code, fc.constant(''))).map((parts) => parts.join('\n\n'));

// Every rectangle and text of a picture, by its own numbers.
const marks = (svg, tag) => [...svg.matchAll(new RegExp(`<${tag} ([^>]*)>`, 'g'))].map((m) => Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])));

// --- the budget ------------------------------------------------------------------------------------
const median = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
function bench(bodies, rounds) {
  const times = [];
  for (let i = 0; i < rounds; i += 1) {
    for (const { body, lang } of bodies) {
      const start = performance.now();
      picture(body, lang);
      times.push(performance.now() - start);
    }
  }
  return { pictures: times.length, median: median(times), slowest: times.at(-1) };
}
const real = () => contentPages().filter(isPost);
const large = async () => (await fc.sample(fc.oneof(flowchart, numbers, code), { seed: SEED, numRuns: 40 })).map((body) => ({ body, lang: 'en' }));
const line = (name, r) => `${name}: ${r.pictures} pictures, median ${r.median.toFixed(2)} ms, slowest ${r.slowest.toFixed(1)} ms (budget ${BUDGET_MS} ms)`;

if (opts.bench) {
  console.log(line('the blog', bench(real(), 10)));
  console.log(line('generated', bench(await large(), 10)));
} else {
  test('a property that does not hold fails', async () => {
    await assert.rejects(check(fc.property(fc.nat(), (n) => n < 0)), /Property failed/);
    assert.doesNotMatch(readFileSync(import.meta.filename, 'utf8'), /^\s+check\(/m, 'every property is awaited');
  });

  test('a figure is taken from the richest part of the text, in one order', async () => {
    const flow = '```mermaid\n%% title: Path\nflowchart LR\n  a[Start] --> b{Ready?}\n```';
    const bars = '| Map | Steps |\n| --- | --- |\n| 1 | 219 |\n| 2 | 17 |';
    const pairs = '| Key | Hue |\n| --- | --- |\n| Beat | Pulse |';
    const snippet = '## The line\n\n```rust\n\nlet x = 1;\n\n```';
    const kind = (...parts) => figureOf(parts.join('\n\n'), { title: 'T' }).kind;
    assert.equal(kind(snippet, pairs, bars, flow), 'flow');
    assert.equal(kind(snippet, pairs, bars), 'bars');
    assert.equal(kind(snippet, pairs), 'pairs');
    assert.equal(kind(snippet), 'code');
    assert.equal(kind('Only words.'), 'outline');
    assert.equal(kind(''), 'outline');
    assert.equal(kind('```mermaid\nnot a chart\n```'), 'outline', 'a chart that does not parse is passed over');
    assert.equal(kind('```mermaid\nflowchart LR\n```'), 'outline', 'so is one without a node');
    assert.equal(kind('| a | b |\n| no | rule |'), 'outline', 'and a table without its rule');
    assert.deepEqual(figureOf(bars).labels, ['Map 1', 'Map 2'], 'a bare number takes the name of its column');
    assert.equal(figureOf(snippet).title, 'The line', 'code is named by the section it stands in');
    assert.equal(figureOf('| | Size |\n| --- | --- |\n| Full | big |').title, 'Size');
  });

  test('of several flowcharts the first that reads at a glance is drawn', async () => {
    const chain = (n) => `\`\`\`mermaid\n%% title: ${n}\nflowchart LR\n${Array.from({ length: n }, (_, i) => `  a${i} --> a${i + 1}`).join('\n')}\n\`\`\``;
    assert.equal(figureOf(`${chain(12)}\n\n${chain(3)}`).title, '3');
    assert.equal(figureOf(chain(12)).title, '12');
  });

  test('a cell is a number with its sign and unit, in the writing of its language', async () => {
    assert.equal(number('352 240 bytes').value, 352240);
    assert.equal(number('1,234').value, 1234);
    assert.equal(number('−5,2 %', 'cs').value, -5.2);
    assert.equal(number('+27.5 %').value, 27.5);
    for (const cell of ['57 % to 100 %', 'none', '', '1.2.3']) assert.equal(number(cell), null, cell);
  });

  test('code is drawn whole: a long line goes on under itself, at a space where there is one', async () => {
    const shown = (body, box) => [...draw(figureOf(`\`\`\`js\n${body}\n\`\`\``), box, '#fff').matchAll(/<text[^>]*>([^<]*)</g)].map((m) => unescape(m[1]));
    const box = { x: 0, y: 0, w: 264, h: 350 };
    const long = 'const total = items.filter((item) => item.open).reduce((sum, item) => sum + item.size, 0);';
    const squeeze = (lines) => lines.join('').replace(/\s/g, '');
    assert.equal(squeeze(shown(`${long}\n\n${long}\n\n`, box)), squeeze([long, long]));
    assert.equal(squeeze(shown(`${'x'.repeat(120)}\n// a\n// b`, box)), `${'x'.repeat(120)}//a//b`, 'a line without a space breaks where it must');
    assert.deepEqual(shown('unsupported wire type 4', box).map((l) => l.trim()).join(' '), 'unsupported wire type 4');
  });

  test('Markdown is read as its words', async () => {
    assert.equal(plain('The [Open Graph](@/glossary/open-graph.md) **card** of `x`, A\\* {{ <measure of="gates" /> }}'), 'The Open Graph card of x, A*');
    const nested = figureOf('~~~\n```mermaid\nflowchart LR\n  a --> b\n```\n~~~');
    assert.equal(nested.kind, 'code', 'a block quoted inside another is text');
  });

  test('text for a picture is measured, broken between words and escaped', async () => {
    await check(fc.property(words(12), fc.integer({ min: 60, max: 600 }), (text, width) => {
      const { lines, cut } = wrap(text, { size: 16, weight: 600, width, maxLines: 50 });
      assert.equal(cut, false);
      assert.equal(lines.join(' '), text);
    }));
    await check(fc.property(fc.string(), (text) => assert.equal(unescape(escape(text)), text)));
    assert.ok(measure('Wide', 20, 800) > measure('Wide', 20) && measure('Wide', 20, 600) > measure('Wide', 20));
    assert.ok(wrap('one two three four', { size: 20, weight: 400, width: 60, maxLines: 1 }).cut);
    assert.ok(wrap('a-very-long-repository-name', { size: 20, weight: 400, width: 90, maxLines: 9 }).lines.length > 1);
  });

  test('every text has a well-formed picture, the same each time, inside its canvas', async () => {
    await check(fc.property(post, fc.constantFrom('en', 'cs'), (body, lang) => {
      const { figure, svg } = picture(body, lang);
      assert.equal(svg, picture(body, lang).svg);
      assert.doesNotMatch(svg, /undefined|NaN|Infinity/);
      const open = [...svg.matchAll(/<(\w+)[^>]*?(\/?)>/g)].filter((m) => !m[2]).length;
      assert.equal(open, [...svg.matchAll(/<\/\w+>/g)].length, 'every element is closed');
      for (const r of marks(svg, 'rect')) {
        const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(r[k] ?? 0));
        assert.ok(w >= 0 && h >= 0 && x >= -1 && y >= -1 && x + w <= COVER.width + 1 && y + h <= COVER.height + 1, `${figure.kind}: ${JSON.stringify(r)}`);
      }
      for (const t of marks(svg, 'text')) assert.ok(Number(t.x) >= 0 && Number(t.x) <= COVER.width && Number(t.y) >= 0 && Number(t.y) <= COVER.height, `${figure.kind}: ${JSON.stringify(t)}`);
      // The same figure in the narrow frame of a social card stays inside that frame.
      const frame = { x: 860, y: 190, w: 264, h: 370 };
      for (const r of marks(draw(figure, frame, '#fff'), 'rect')) {
        const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(r[k]));
        assert.ok(x >= frame.x - 1 && x + w <= frame.x + frame.w + 1 && y >= frame.y - 1 && y + h <= frame.y + frame.h + 1, `${figure.kind} in a card: ${JSON.stringify(r)}`);
      }
    }));
  });

  test('a node of a flowchart shows its whole label or the diagram shows none', async () => {
    await check(fc.property(flowchart, fc.constantFrom({ x: 0, y: 0, w: 1088, h: 460 }, { x: 0, y: 0, w: 264, h: 350 }), (body, box) => {
      const figure = figureOf(body);
      const drawn = [...draw(figure, box, '#fff').matchAll(/<text[^>]*>([^<]*)</g)].map((m) => unescape(m[1]));
      assert.ok(!drawn.some((t) => t.endsWith('…')), drawn.join(' / '));
      const shown = drawn.join(' ').replace(/\s/g, '');
      const labels = figure.graph.nodes.map((n) => n.label.replace(/\s/g, ''));
      assert.ok(!drawn.length || labels.every((l) => shown.includes(l)), 'all or none');
    }));
  });

  test('a bar is as long as its number', async () => {
    await check(fc.property(fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: 2, maxLength: 8 }), (values) => {
      const figure = figureOf(`| N | V |\n| --- | --- |\n${values.map((v, i) => `| r${i} | ${v} |`).join('\n')}`);
      const bars = marks(draw(figure, { x: 0, y: 0, w: 1000, h: 500 }, '#fff'), 'rect').map((r) => Number(r.width));
      const most = Math.max(...values);
      const scale = bars[values.indexOf(most)] / most;
      values.forEach((v, i) => assert.ok(Math.abs(bars[i] - Math.max(2, v * scale)) < 0.2, `${v} is ${bars[i]} px at ${scale}`));
    }));
    const order = figureOf('| N | Share | Bytes |\n| --- | --- | --- |\n| a | 0.5 | 9000 |\n| b | 1 | 4500 |');
    const [a, , b] = marks(draw(order, { x: 0, y: 0, w: 1000, h: 500 }, '#fff'), 'rect').slice(2).map((r) => Number(r.width));
    assert.ok(b > a * 1.9, 'series of another order each keep their own scale');
  });

  test('another text gives another picture; the colour follows the topic', async () => {
    const shape = (body) => draw(figureOf(body, { intro: 'Introduction' }), { x: 0, y: 0, w: 1000, h: 500 }, '#000');
    await check(fc.property(post, post, (a, b) => {
      const facts = (x) => JSON.stringify(figureOf(x, { intro: 'Introduction' }));
      fc.pre(facts(a) !== facts(b) && describe(figureOf(a)).items.join() !== describe(figureOf(b)).items.join());
      assert.notEqual(shape(a), shape(b));
    }));
    await check(fc.property(fc.string(), (topic) => assert.match(accentOf(topic), /^#[0-9a-f]{6}$/)));
    assert.equal(accentOf('rust'), accentOf('rust'));
  });

  const list = posts(contentPages());
  const me = identity();
  const root = mkdtempSync(join(tmpdir(), 'check-posts-'));
  test.after(() => rmSync(root, { recursive: true, force: true }));

  test('every post of this site has its own picture in every language, and says what it shows', async () => {
    const { files, twins } = derive(list, languages(), me);
    assert.deepEqual(twins, []);
    for (const { slug, langs } of list) {
      for (const lang of languages()) {
        const p = langs[lang];
        assert.ok(files.has(`static/${p.cover}`), `${slug} has a cover in ${lang}`);
        assert.equal(p.alt, altOf(p.figure, lang));
        assert.ok(p.alt.length > 20 && p.alt.length < 420, `${slug} ${lang}: ${p.alt.length} characters`);
      }
    }
    const data = catalogue(list);
    for (const [work, slugs] of Object.entries(data.works)) for (const slug of slugs) assert.ok(data.posts[slug].works.includes(work));
  });

  test('the JSON Feed carries every post of its language, newest first, with its pictures', async () => {
    for (const lang of languages()) {
      const f = feed(list, lang, me);
      assert.equal(f.version, 'https://jsonfeed.org/version/1.1');
      assert.equal(f.items.length, list.length);
      assert.deepEqual(f.items.map((i) => i.date_published), f.items.map((i) => i.date_published).sort().reverse());
      for (const i of f.items) for (const url of [i.url, i.image, i.banner_image]) assert.ok(url.startsWith(`${me.base}/`), url);
    }
  });

  test('a missing, stale and foreign file and a shared figure are each refused by name', async () => {
    const made = derive(list, languages(), me);
    assert.equal(apply(made, root, false).length, 0);
    assert.deepEqual(apply(made, root, true), []);
    const first = [...made.files.keys()].find((f) => f.endsWith('.svg'));
    writeFileSync(join(root, first), 'old');
    rmSync(join(root, 'static/feed.json'));
    writeFileSync(join(root, 'static/covers/gone.svg'), 'x');
    const found = apply(made, root, true).join('\n');
    assert.match(found, new RegExp(`${first.replace(/[.]/g, '\\.')} is stale`));
    assert.match(found, /static\/feed\.json is missing/);
    assert.match(found, /gone\.svg belongs to no post/);
    apply(made, root, false);
    assert.deepEqual(apply(made, root, true), [], 'writing again repairs all three');
    assert.equal(readFileSync(join(root, first), 'utf8'), made.files.get(first));
    const [a, b] = list;
    const copy = { ...b, langs: { en: { ...b.langs.en, figure: a.langs.en.figure } } };
    assert.match(derive([a, copy], languages(), me).twins.join(), new RegExp(`${b.slug} \\(en\\) has the picture of ${a.slug}`));
  });

  test('a picture is drawn within its budget', async () => {
    for (const [name, bodies] of [['the blog', real()], ['generated', await large()]]) {
      const r = bench(bodies, 3);
      console.log(line(name, r));
      assert.ok(r.median <= BUDGET_MS, line(name, r));
    }
  });
}
