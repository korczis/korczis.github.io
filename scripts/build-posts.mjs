#!/usr/bin/env node
// Derives what the site shows of its blog besides the text (rule project.blog-pictures), all of it
// from content/blog/ through scripts/lib/posts.mjs:
//   static/covers/<post>.svg   the picture of each post in each language: its own flowchart, table,
//                              code or outline, drawn wide (scripts/lib/post-art.mjs); the page and
//                              the post's cards show it, the social card holds the same figure
//   data/posts.json            each post's day, picture, alt text, the projects, posts and commits it
//                              links, and for each project the posts that link it (templates read it)
//   static/feed.json, static/<lang>/feed.json   the blog as JSON Feed 1.1, one per language
//
// usage: node scripts/build-posts.mjs           write them, remove the cover of a post that is gone
//        node scripts/build-posts.mjs --check   exit 1 if one is missing or stale, a cover belongs to
//                                               no post, or two posts of one language share a figure
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cliArgs } from './lib/cli.mjs';
import { CHECK, ROOT, contentPages, identity, languages, report } from './lib/derive.mjs';
import { cover, draw } from './lib/post-art.mjs';
import { catalogue, feed, feedPath, posts } from './lib/posts.mjs';

// Every derived file (path -> text), and the posts whose figure another post of the language has.
export function derive(list, langs, me) {
  const files = new Map([['data/posts.json', `${JSON.stringify(catalogue(list), null, 1)}\n`]]);
  const twins = [];
  for (const lang of langs) {
    files.set(`static/${feedPath(lang)}`, `${JSON.stringify(feed(list, lang, me), null, 1)}\n`);
    const seen = new Map();
    for (const { langs: versions } of list) {
      const post = versions[lang];
      if (!post) continue; // scripts/check-blog.mjs names the missing language
      files.set(`static/${post.cover}`, cover(post.figure, { accent: post.accent, lang, title: post.alt }));
      // Compared by the drawing alone: neither the colour nor the address makes a picture its own.
      const drawn = draw(post.figure, { x: 0, y: 0, w: 1000, h: 500 }, '#000');
      if (seen.has(drawn)) twins.push(`${post.slug} (${lang}) has the picture of ${seen.get(drawn)}`);
      else seen.set(drawn, post.slug);
    }
  }
  return { files, twins };
}

// Writes the files under root, or with check names every one that differs; covers of no post go.
export function apply({ files, twins }, root, check) {
  const findings = [...twins];
  for (const [rel, text] of files) {
    const file = join(root, rel);
    const current = existsSync(file) ? readFileSync(file, 'utf8') : null;
    if (current === text) continue;
    if (check) findings.push(`${rel} is ${current === null ? 'missing' : 'stale'}`);
    else {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
  const covers = join(root, 'static/covers');
  for (const name of existsSync(covers) ? readdirSync(covers).sort() : []) {
    if (files.has(`static/covers/${name}`) || !name.endsWith('.svg')) continue;
    if (check) findings.push(`static/covers/${name} belongs to no post`);
    else unlinkSync(join(covers, name));
  }
  return findings;
}

if (process.argv[1] === import.meta.filename) {
  cliArgs({ '--check': true }, { derived: true });
  const list = posts(contentPages());
  const result = derive(list, languages(), identity());
  report(apply(result, ROOT, CHECK), `posts: ${list.length} posts, each with its own picture in every language; ${result.files.size} files ${CHECK ? 'current' : 'written'}`);
}
