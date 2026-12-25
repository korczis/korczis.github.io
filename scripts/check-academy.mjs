#!/usr/bin/env node
// Tests of the academy (rule project.academy-in-sync): the lessons' tooling (scripts/lib/academy.mjs,
// scripts/build-academy.mjs), what the demonstrations compute (scripts/lib/demos.mjs) and the cut
// they show (scripts/lib/clip.mjs), with properties.
//
// usage: node scripts/check-academy.mjs     run the tests (node:test), exit 1 on a failure
import assert from 'node:assert/strict';
import test from 'node:test';
import * as fc from 'fast-check';
import { lessons, settle } from './build-academy.mjs';
import { blockOf, commandsMissing, embed } from './lib/academy.mjs';
import { cliArgs } from './lib/cli.mjs';
import { clip } from './lib/clip.mjs';
import { CUTS, entries, pictureOf, property, random, ratchet, report, shrink } from './lib/demos.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();
const check = (p) => fc.assert(p, { seed: 20261225, numRuns: 300 });
const FILE = 'const a = 1;\n\nexport function f(x) {\n  if (x) {\n    return 1;\n  }\n\n  return 2;\n}\n\ntheorem t :\n    a = a := by\n  rfl\n\nmod m {\n    fn g() {\n        1\n    }\n}\nlast';

test('a property that does not hold fails', async () => {
  await assert.rejects(check(fc.asyncProperty(fc.nat(), async (n) => n < 0)), /Property failed/);
});

test('a block is the function, the statement or the line it begins with', () => {
  assert.equal(blockOf(FILE, 'export function f'), 'export function f(x) {\n  if (x) {\n    return 1;\n  }\n\n  return 2;\n}');
  assert.equal(blockOf(FILE, 'theorem t'), 'theorem t :\n    a = a := by\n  rfl');
  assert.equal(blockOf(FILE, '    fn g'), 'fn g() {\n    1\n}');
  assert.equal(blockOf(FILE, 'const a'), 'const a = 1;');
  assert.equal(blockOf(FILE, 'last'), 'last');
  assert.throws(() => blockOf(FILE, 'nowhere'), /begins 0 lines/);
  assert.throws(() => blockOf('a\nab', 'a'), /begins 2 lines/);
});

test('a lesson takes the code as the file has it, and taking it twice changes nothing', async () => {
  const marked = (inner) => `Text\n\n<!-- code: x.zz :: export function f -->\n${inner}<!-- /code -->\nmore`;
  const once = embed(marked(''), () => FILE, 'https://a.test/r');
  assert.match(once, /```text\nexport function f\(x\) \{[\s\S]*?\n\}\n```\n\n\[`x\.zz`\]\(https:\/\/a\.test\/r\/blob\/master\/x\.zz\): `export function f`\n<!-- \/code -->\nmore$/);
  await check(fc.asyncProperty(fc.string().filter((s) => !s.includes('<!--')), async (old) => {
    assert.equal(embed(marked(`${old}\n`), () => FILE, 'https://a.test/r'), once);
    assert.equal(embed(once, () => FILE, 'https://a.test/r'), once);
  }));
});

test('a marker without its pair is refused, whatever follows it', () => {
  const block = '<!-- code: f.js :: last -->\nlast\n<!-- /code -->';
  for (const text of ['<!-- code: f.js :: last -->\nold', `<!-- code: f.js :: last -->\nprose\n${block}`, '<!-- code: f.js -->\n<!-- /code -->', `${block}\n<!-- /code -->`]) {
    assert.throws(() => embed(text, () => FILE, 'u'), /without its pair/, text);
  }
});

test('a command or a file that is not there is named', () => {
  const have = { scripts: ['build'], exists: (p) => p === 'scripts/a.mjs' };
  assert.deepEqual(commandsMissing('npm run build, node scripts/a.mjs, https://x.test/scripts/b.mjs', have), []);
  assert.deepEqual(commandsMissing('npm run gone and data/gone.json', have), ['npm run gone is no script of package.json', 'data/gone.json is no file here']);
});

test('an incomplete lesson is refused by name', () => {
  const task = (id) => ({ id });
  const page = (rel, lang, extra, text = '<!-- code: f.js :: last -->\n<!-- /code -->') => ({ rel, lang, file: rel, text, fm: { weight: 1, extra } });
  const whole = { demo: 'picture', tasks: ['a', 'b', 'c'].map(task), terms: ['x'] };
  const at = { read: () => FILE, scripts: [], exists: () => true, url: 'u' };
  const run = (...pages) => lessons(pages, ['en', 'cs'], at).findings;
  const index = page('academy/_index.md', 'en', {}, 'text');
  assert.deepEqual(run(index, page('academy/a.md', 'en', whole), page('academy/a.cs.md', 'cs', whole)), []);
  assert.deepEqual(run(page('academy/a.md', 'en', whole)), ['academy/a: written in en, not in every language']);
  assert.deepEqual(run(page('academy/a.md', 'en', whole), page('academy/a.cs.md', 'cs', { ...whole, demo: 'depth' })), ['academy/a: order, demonstration, tasks or terms differ between languages']);
  const bare = run(page('academy/a.md', 'en', {}, 'npm run gone'), page('academy/a.cs.md', 'cs', {}, '<!-- code: f.js :: nowhere -->\n<!-- /code -->')).join('\n');
  for (const said of [/no demonstration/, /fewer than three tasks/, /teaches no code/, /npm run gone/, /begins 0 lines/]) assert.match(bare, said);
});

test('a lesson whose code moved on is written, or named when only checking', () => {
  const pages = [{ rel: 'academy/a.md', file: 'a', text: 'old' }, { rel: 'academy/b.md', file: 'b', text: 'same' }];
  const texts = new Map([['a', 'new'], ['b', 'same']]);
  const written = [];
  assert.deepEqual(settle(pages, texts, (...at) => written.push(at)), []);
  assert.deepEqual(written, [['a', 'new']]);
  assert.deepEqual(settle(pages, texts, null), ["academy/a.md: its code is not the repository's any more"]);
});

test('the picture demonstration draws what the blog would', () => {
  const table = '| Map | Steps |\n| --- | --- |\n| Maze | 219 |\n| Town | 84 |';
  const drawn = pictureOf(table, { title: 'T' });
  assert.equal(drawn.kind, 'bars');
  assert.equal(drawn.alt, 'Maze: 219; Town: 84');
  assert.equal(pictureOf(table.replace('219', 'many').replace('84', 'few')).kind, 'pairs');
  assert.equal(pictureOf('').kind, 'outline');
  assert.doesNotMatch(pictureOf('| <script>x</script> | b |\n| --- | --- |\n| <img onerror=1> | c |').svg, /<script|<img/);
});

test('the property demonstration finds the defect, shrinks it to the boundary and repeats by its seed', async () => {
  await check(fc.asyncProperty(fc.nat(), async (seed) => {
    const found = property(CUTS.wrong, { seed, runs: 1000 });
    assert.deepEqual([found.ok, found.smallest.length, found.got.length], [false, found.max + 1, found.max + 1]);
    assert.ok(found.first.startsWith(found.smallest));
    assert.deepEqual(property(CUTS.wrong, { seed, runs: 1000 }), found);
    assert.deepEqual(property(CUTS.right, { seed, runs: 50 }), { ok: true, run: 50, max: 20 });
    const next = random(seed)();
    assert.ok(next >= 0 && next < 1);
  }));
});

test('without await the test passes whatever the check finds', async () => {
  const outcome = async (cut, awaited) => {
    const r = await report(CUTS[cut], { awaited, seed: 1, runs: 1000 });
    return [r.passed, r.found.ok];
  };
  assert.deepEqual(await outcome('wrong', true), [false, false]);
  assert.deepEqual(await outcome('wrong', false), [true, false]);
  assert.deepEqual(await outcome('right', true), [true, true]);
  assert.deepEqual(await outcome('right', false), [true, true]);
});

test('a tolerated list refuses what is new and what is gone, and only ever shrinks', async () => {
  assert.deepEqual(entries(' a \n\nb\na\n'), ['a', 'b']);
  assert.deepEqual(ratchet(['a', 'c'], ['a', 'b']), { ok: false, added: ['c'], stale: ['b'] });
  assert.equal(ratchet(['a'], ['a']).ok, true);
  const list = fc.uniqueArray(fc.constantFrom('a', 'b', 'c', 'd', 'e'));
  await check(fc.asyncProperty(list, list, async (found, tolerated) => {
    const kept = shrink(found, tolerated);
    assert.ok(kept.every((x) => tolerated.includes(x)), 'nothing new enters');
    assert.deepEqual(shrink(found, kept), kept, 'writing twice changes nothing');
    const after = ratchet(found, kept);
    assert.deepEqual([after.stale, after.added], [[], found.filter((x) => !tolerated.includes(x))], 'what was refused stays refused');
  }));
});

test('a cut stays within its limit, counted or measured, and ends between words', async () => {
  const words = fc.array(fc.stringMatching(/^[a-z]{1,8}$/), { minLength: 1, maxLength: 20 }).map((w) => w.join(' '));
  const width = (s) => s.length * 2;
  await check(fc.asyncProperty(words, fc.integer({ min: 12, max: 60 }), async (text, max) => {
    assert.ok(clip(text, max).length <= max);
    const measured = clip(text, max * 2, { measure: width });
    assert.ok(width(measured) <= max * 2);
    assert.ok(measured === text || `${text} `.startsWith(`${measured.slice(0, -1)} `));
  }));
  assert.equal(clip('unbreakable', 10, { measure: width }), 'unbr…');
  assert.equal(clip('short', 20, { min: 10, pad: 'and more' }), 'short and more');
});
