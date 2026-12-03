#!/usr/bin/env node
// Starts a blog post in every language of the site (rule project.blog-bilingual): writes
// content/blog/<slug>.md and content/blog/<slug>.<lang>.md with the date, the front matter the site
// requires (template, schema, Open Graph title and card path, tags, glossary terms, keywords) and a
// draft body per language. Everything that can be derived is: the slug from the English title, the
// terms from the tags (a tag that names a glossary term, by id, name or alias, brings that term;
// "blog" always), the keywords from the tags and the author, the card path from the slug.
//
// A page linked from a translation is linked in that language (@/glossary/blog.cs.md); the blog
// gate refuses a translation that links another language's page.
//
// Every file carries the marker DRAFT until its text is written: the blog gate
// (scripts/check-blog.mjs) refuses a post that still holds it, so a half-written post never ships.
// After writing both texts: `npm run derive` (the Open Graph cards, the glossary's lists of pages),
// then `npm run check`.
//
// usage: npm run post -- --title "<English title>" --title-cs "<Czech title>" --tags "A,B"
//          [--tags-cs "A,B"]        the Czech tags, in the same order (default: the English ones)
//          [--description "<text>"] [--description-cs "<text>"]   50 to 165 characters each
//          [--date YYYY-MM-DD]      default: today
//          [--slug <slug>]          default: from the English title
//          [--dir <directory>]      default: content/blog (the blog gate's self-test writes elsewhere)
//        A file that exists is never overwritten (exit 1).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, identity, languages, ogPrefix, q, readToml, slug as slugOf, suffix } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({
  '--title': '<text>', '--title-cs': '<text>', '--tags': '<a,b>', '--tags-cs': '<a,b>',
  '--description': '<text>', '--description-cs': '<text>', '--date': '<YYYY-MM-DD>', '--slug': '<slug>', '--dir': '<directory>',
});

const fail = (message) => {
  process.stderr.write(`new-post.mjs: ${message}\n`);
  process.exit(1);
};
const list = (s) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

if (!opts.title || !opts.titleCs || !opts.tags) fail('--title, --title-cs and --tags are required (see --help)');
const today = new Date().toISOString().slice(0, 10);
const date = opts.date ?? today;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(`--date ${date} is not YYYY-MM-DD`);
const slug = opts.slug ?? slugOf(opts.title);
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fail(`the slug "${slug}" is not lowercase words joined by hyphens`);
const dir = opts.dir ?? join(ROOT, 'content/blog');

const tags = { en: list(opts.tags), cs: opts.tagsCs ? list(opts.tagsCs) : list(opts.tags) };
if (tags.en.length !== tags.cs.length) fail(`--tags has ${tags.en.length} tags and --tags-cs ${tags.cs.length}: give them in the same order`);

// The glossary terms the tags name (by id, English or Czech name, or alias), "blog" first.
const glossary = readToml('data/glossary.toml').terms;
const named = (tag) => {
  const t = tag.toLowerCase();
  return glossary.find((g) => [g.id, g.term, g.term_cs, ...(g.aliases ?? [])].filter(Boolean).some((n) => n.toLowerCase() === t));
};
const terms = ['blog'];
for (const tag of [...tags.en, ...tags.cs]) {
  const g = named(tag);
  if (g && !terms.includes(g.id)) terms.push(g.id);
}

const me = identity();
const text = {
  en: {
    title: opts.title, description: opts.description,
    draft: 'DRAFT: a sentence, within the length limits, that says what this post gives its reader.',
    body: 'DRAFT: the opening paragraph, the point of the post in a few sentences.\n\n## The first section\n\nDRAFT: the text. Link a concept to its glossary page, e.g. [blog](@/glossary/blog.md).\n',
  },
  cs: {
    title: opts.titleCs, description: opts.descriptionCs,
    draft: 'DRAFT: věta v mezích délky, která říká, co článek čtenáři dá.',
    body: 'DRAFT: úvodní odstavec, pointa článku v několika větách.\n\n## První oddíl\n\nDRAFT: text. Pojem odkažte na jeho stránku ve slovníku, např. [blog](@/glossary/blog.cs.md).\n',
  },
};

const files = languages().map((lang) => {
  const t = text[lang];
  const own = tags[lang];
  const keywords = [...new Set([...own, me.nameIn(lang)])];
  const fm = [
    '+++',
    `title = ${q(t.title)}`,
    `description = ${q(t.description ?? t.draft)}`,
    `date = ${q(date)}`,
    'template = "post.html"',
    '',
    '[taxonomies]',
    `tags = [${own.map(q).join(', ')}]`,
    '',
    '[extra]',
    `og_title = ${q(t.title)}`,
    `og_image = ${q(`og/${ogPrefix(lang)}blog-${slug}.png`)}`,
    'schema = "post"',
    `terms = [${terms.map(q).join(', ')}]`,
    `keywords = [${keywords.map(q).join(', ')}]`,
    '+++',
  ];
  return { file: join(dir, `${slug}${suffix(lang)}.md`), text: `${fm.join('\n')}\n${t.body}` };
});

for (const f of files) if (existsSync(f.file)) fail(`${f.file} exists; choose another --slug or edit it`);
mkdirSync(dir, { recursive: true });
for (const f of files) writeFileSync(f.file, f.text);
process.stdout.write([
  ...files.map((f) => `wrote ${f.file}`),
  `tags ${tags.en.join(', ')}; terms ${terms.join(', ')}`,
  'next: write the text of every language (replace each DRAFT), then npm run derive and npm run check',
  '',
].join('\n'));
