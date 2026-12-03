#!/usr/bin/env node
// Gate for rule project.blog-bilingual over content/blog/: every post exists in every language of
// the site, and its versions agree. For each post (<slug>.md and <slug>.<lang>.md) it fails when
//  - a language's file is missing;
//  - the slug is not lowercase words joined by hyphens;
//  - a version's date is not YYYY-MM-DD, differs from the default language's, or lies more than a
//    day ahead (Zola publishes whatever it builds; a post is dated the day it ships);
//  - a version's template is not post.html, its schema not "post", or its Open Graph card not
//    og/<prefix>blog-<slug>.png (the card build-og.mjs renders from it);
//  - the versions carry a different number of tags (the tag at one position is that tag's
//    translation: base.html pairs tag pages by position), no tag at all, or different glossary
//    terms, or the terms leave out "blog";
//  - any version still holds the marker DRAFT: that scripts/new-post.mjs writes;
//  - a translation links a page of another language (@/x.md from a .cs.md: Zola resolves it to the
//    default language, and the reader leaves their language);
//  - a ```mermaid block (drawn by the flow simulator, templates/partials/post-body.html) lacks its
//    "%% title:" or "%% lead:" line, or its flowchart does not parse or lay out under the grammar of
//    scripts/lib/flowchart.mjs; a ```viz block is not TOML, names a kind or a source the
//    front-matter schema does not list, or has no title or lead. A block inside another fence (an
//    example in ~~~) is text and is not judged.
// Then it proves itself: scripts/new-post.mjs starts a post in a scratch directory, and the gate
// must refuse it (the drafts), and refuse each defect put into a finished copy, by name.
//
// usage: node scripts/check-blog.mjs                  check content/blog/, then the self-test
//        node scripts/check-blog.mjs --dir <directory>   check another directory only (no self-test)
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'smol-toml';
import { ROOT, defaultLanguage, languages, ogPrefix, readJson, suffix } from './lib/derive.mjs';
import { layout, parse as parseFlowchart } from './lib/flowchart.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--dir': '<directory>' });

const FRONT = /^\+\+\+\n([\s\S]*?)\n\+\+\+\n?([\s\S]*)$/;
const DAY = 24 * 60 * 60 * 1000;
const VIZ = readJson('static/schemas/front-matter.schema.json').properties.extra.properties.viz.items.properties;

// The top-level fenced blocks of a Markdown body: { info, code }; a fence inside another is text.
export function fences(body) {
  const out = [];
  let open = null;
  for (const line of body.split('\n')) {
    const m = line.match(/^(`{3,}|~{3,})\s*([\w-]*)/);
    if (!open && m) open = { mark: m[1], info: m[2], lines: [] };
    else if (open && m && line.trim() === open.mark) {
      out.push({ info: open.info, code: open.lines.join('\n') });
      open = null;
    } else if (open) open.lines.push(line);
  }
  return out;
}

// What is wrong with one ```mermaid or ```viz block, or null.
export function judgeBlock({ info, code }) {
  if (info === 'mermaid') {
    const lines = code.split('\n');
    for (const key of ['title', 'lead']) if (!lines.some((l) => l.trim().startsWith(`%% ${key}:`))) return `a mermaid block has no "%% ${key}:" line`;
    try {
      layout(parseFlowchart(lines.filter((l) => !/^\s*%% (title|lead):/.test(l)).join('\n')));
    } catch (error) {
      return `a mermaid block does not parse: ${error.message}`;
    }
  }
  if (info === 'viz') {
    let d;
    try {
      d = parse(code);
    } catch (error) {
      return `a viz block is not TOML: ${error.message.split('\n')[0]}`;
    }
    if (!VIZ.kind.enum.includes(d.kind)) return `a viz block names the kind ${JSON.stringify(d.kind)}, not one of ${VIZ.kind.enum.join(', ')}`;
    if (!VIZ.source.enum.includes(d.source)) return `a viz block names the source ${JSON.stringify(d.source)}, which partials/viz-grid.html does not render`;
    if (!d.title || !d.lead) return 'a viz block has no title or no lead';
  }
  return null;
}

// Every finding of the posts in dir, as "<file>: <what>".
export function checkBlog(dir, now = Date.now()) {
  const findings = [];
  const langs = languages();
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_index')) : [];
  const slugs = [...new Set(files.map((f) => f.replace(/(\.[a-z]{2})?\.md$/, '')))].sort();
  for (const slug of slugs) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) findings.push(`${slug}: the slug is not lowercase words joined by hyphens`);
    const versions = [];
    for (const lang of langs) {
      const name = `${slug}${suffix(lang)}.md`;
      if (!files.includes(name)) {
        findings.push(`${name}: missing; every post exists in every language (${langs.join(', ')})`);
        continue;
      }
      const text = readFileSync(join(dir, name), 'utf8');
      const m = text.match(FRONT);
      versions.push({ lang, name, text, fm: m ? parse(m[1]) : {} });
    }
    const first = versions.find((v) => v.lang === defaultLanguage()) ?? versions[0];
    for (const v of versions) {
      const { fm, name } = v;
      const extra = fm.extra ?? {};
      const fail = (what) => findings.push(`${name}: ${what}`);
      if (typeof fm.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fm.date)) fail(`date ${JSON.stringify(fm.date)} is not "YYYY-MM-DD"`);
      else if (Date.parse(fm.date) - now > DAY) fail(`date ${fm.date} lies ahead; a post is dated the day it ships`);
      if (fm.date !== first.fm.date) fail(`date ${fm.date} differs from ${first.name} (${first.fm.date})`);
      if (fm.template !== 'post.html') fail(`template is ${JSON.stringify(fm.template)}, not "post.html"`);
      if (extra.schema !== 'post') fail(`extra.schema is ${JSON.stringify(extra.schema)}, not "post"`);
      const card = `og/${ogPrefix(v.lang)}blog-${slug}.png`;
      if (extra.og_image !== card) fail(`extra.og_image is ${JSON.stringify(extra.og_image)}, not "${card}"`);
      const tags = fm.taxonomies?.tags ?? [];
      if (!tags.length) fail('no tags');
      if (tags.length !== (first.fm.taxonomies?.tags ?? []).length) fail(`${tags.length} tags, ${first.name} has ${(first.fm.taxonomies?.tags ?? []).length}; the tag at each position is its translation`);
      const terms = extra.terms ?? [];
      if (!terms.includes('blog')) fail('extra.terms leaves out "blog"');
      if (terms.join() !== (first.fm.extra?.terms ?? []).join()) fail(`extra.terms differ from ${first.name}`);
      if (v.text.includes('DRAFT:')) fail('still a draft: replace every DRAFT: with the text');
      if (v.lang !== defaultLanguage()) {
        const foreign = [...v.text.matchAll(/\]\(@\/([^)#]+?\.md)/g)].map((m) => m[1]).filter((t) => !t.endsWith(`.${v.lang}.md`));
        if (foreign.length) fail(`links a page of another language: ${foreign.join(', ')}; link @/<page>.${v.lang}.md`);
      }
      for (const block of fences(v.text.match(FRONT)?.[2] ?? '')) {
        const wrong = judgeBlock(block);
        if (wrong) fail(wrong);
      }
    }
  }
  return { findings, posts: slugs.length };
}

if (opts.dir) {
  const { findings, posts } = checkBlog(opts.dir);
  for (const f of findings) console.error(`  ${f}`);
  console.log(`blog: ${posts} post(s) in ${opts.dir}, ${findings.length ? 'FAIL' : 'PASS'}`);
  process.exit(findings.length ? 1 : 0);
}

const { findings, posts } = checkBlog(join(ROOT, 'content/blog'));
for (const f of findings) console.error(`  ${f}`);

// The self-test: a scaffolded post is refused until written; each defect in a written copy is named.
const scratch = mkdtempSync(join(tmpdir(), 'check-blog-'));
const failures = [];
try {
  const made = spawnSync(process.execPath, [join(ROOT, 'scripts/new-post.mjs'), '--dir', scratch, '--title', 'Self test of the blog gate',
    '--title-cs', 'Samotest kontroly blogu', '--tags', 'Blog,Zola', '--slug', 'self-test', '--date', '2026-01-02'], { encoding: 'utf8' });
  if (made.status !== 0) failures.push(`new-post.mjs exited ${made.status}: ${made.stderr.trim()}`);
  const again = spawnSync(process.execPath, [join(ROOT, 'scripts/new-post.mjs'), '--dir', scratch, '--title', 'Self test of the blog gate',
    '--title-cs', 'Samotest', '--tags', 'Blog', '--slug', 'self-test'], { encoding: 'utf8' });
  if (again.status !== 1) failures.push('new-post.mjs overwrote a post that exists');
  for (const [args, why] of [
    [['--title', 'x', '--title-cs', 'y', '--tags', 'A', '--tags-cs', 'A,B'], 'tags of unequal length'],
    [['--title', 'x', '--title-cs', 'y', '--tags', 'A', '--date', 'today'], 'a date that is not YYYY-MM-DD'],
    [['--title', 'x', '--title-cs', 'y', '--tags', 'A', '--slug', 'Not A Slug'], 'a slug that is not kebab-case'],
    [['--title', 'x'], 'missing --title-cs and --tags'],
  ]) {
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts/new-post.mjs'), '--dir', scratch, ...args], { encoding: 'utf8' });
    if (r.status !== 1) failures.push(`new-post.mjs accepted ${why}`);
  }
  const drafts = checkBlog(scratch).findings;
  if (!drafts.some((f) => f.includes('still a draft'))) failures.push('a scaffolded draft was not refused');
  const cli = spawnSync(process.execPath, [join(ROOT, 'scripts/check-blog.mjs'), '--dir', scratch], { encoding: 'utf8' });
  if (cli.status !== 1) failures.push(`check-blog.mjs --dir passed a draft (exit ${cli.status})`);

  // A finished copy: the drafts written, so only the defect put in below may be found.
  const files = Object.fromEntries(languages().map((l) => [l, join(scratch, `self-test${suffix(l)}.md`)]));
  const written = Object.fromEntries(Object.entries(files).map(([l, f]) => [l, readFileSync(f, 'utf8').replace(/DRAFT/g, 'Written')]));
  const other = languages().find((l) => l !== defaultLanguage());
  const reset = () => Object.entries(written).forEach(([l, text]) => writeFileSync(files[l], text));
  reset();
  const clean = checkBlog(scratch, Date.parse('2026-01-02')).findings;
  if (clean.length) failures.push(`a finished post was refused: ${clean.join('; ')}`);
  const DEFECTS = [
    ['missing', () => rmSync(files[other])],
    ['differs from', () => writeFileSync(files[other], written[other].replace('date = "2026-01-02"', 'date = "2026-01-03"'))],
    ['is not "YYYY-MM-DD"', () => writeFileSync(files[other], written[other].replace('date = "2026-01-02"', 'date = "2. 1. 2026"'))],
    ['lies ahead', () => Object.entries(written).forEach(([l, t]) => writeFileSync(files[l], t.replace('date = "2026-01-02"', 'date = "2999-01-01"')))],
    ['not "post.html"', () => writeFileSync(files[other], written[other].replace('template = "post.html"', 'template = "page.html"'))],
    ['not "post"', () => writeFileSync(files[other], written[other].replace('schema = "post"', 'schema = "page"'))],
    ['extra.og_image', () => writeFileSync(files[other], written[other].replace(/og_image = "[^"]+"/, 'og_image = "og/elsewhere.png"'))],
    ['tags, ', () => writeFileSync(files[other], written[other].replace('tags = ["Blog", "Zola"]', 'tags = ["Blog"]'))],
    ['no tags', () => Object.entries(written).forEach(([l, t]) => writeFileSync(files[l], t.replace('tags = ["Blog", "Zola"]', 'tags = []')))],
    ['leaves out "blog"', () => Object.entries(written).forEach(([l, t]) => writeFileSync(files[l], t.replace('terms = ["blog", "zola"]', 'terms = ["zola"]')))],
    ['extra.terms differ', () => writeFileSync(files[other], written[other].replace('terms = ["blog", "zola"]', 'terms = ["blog"]'))],
    ['the slug is not', () => writeFileSync(join(scratch, 'Bad_Slug.md'), written[defaultLanguage()])],
    ['another language', () => writeFileSync(files[other], written[other].replace(`blog${suffix(other)}.md)`, 'blog.md)'))],
    ['no "%% title:"', () => writeFileSync(files[other], `${written[other]}\n\`\`\`mermaid\nflowchart LR\n  a --> b\n\`\`\`\n`)],
    ['does not parse', () => writeFileSync(files[other], `${written[other]}\n\`\`\`mermaid\n%% title: T\n%% lead: L\nnot a flowchart\n\`\`\`\n`)],
    ['is not TOML', () => writeFileSync(files[other], `${written[other]}\n\`\`\`viz\nkind =\n\`\`\`\n`)],
    ['names the kind', () => writeFileSync(files[other], `${written[other]}\n\`\`\`viz\nkind = "nope"\nsource = "quality.history"\ntitle = "T"\nlead = "L"\n\`\`\`\n`)],
    ['names the source', () => writeFileSync(files[other], `${written[other]}\n\`\`\`viz\nkind = "ratchet"\nsource = "nope"\ntitle = "T"\nlead = "L"\n\`\`\`\n`)],
    ['no title or no lead', () => writeFileSync(files[other], `${written[other]}\n\`\`\`viz\nkind = "ratchet"\nsource = "quality.history"\n\`\`\`\n`)],
  ];
  for (const [named, put] of DEFECTS) {
    reset();
    put();
    const found = checkBlog(scratch, Date.parse('2026-01-02')).findings;
    if (!found.some((f) => f.includes(named))) failures.push(`defect "${named}" was not refused (found: ${found.join('; ') || 'nothing'})`);
    rmSync(join(scratch, 'Bad_Slug.md'), { force: true });
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
for (const f of failures) console.error(`  self-test: ${f}`);
console.log(`blog: ${posts} post(s) in every language; self-test ${failures.length ? 'FAIL' : 'held'}; ${findings.length + failures.length ? 'FAIL' : 'PASS'}`);
process.exit(findings.length + failures.length ? 1 : 0);
