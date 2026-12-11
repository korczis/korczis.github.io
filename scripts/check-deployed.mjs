#!/usr/bin/env node
// Tests of the deployed-is-current check (scripts/deployed.mjs, rule project.deployed-is-current),
// offline: main() runs against a fake GitHub that serves recorded answers per API path, so every
// verdict is reached without the network: current (equal, behind, documentation only, Pages built
// from the trunk itself), deploying (within the grace), stale (past it, diverged, a workflow site
// never deployed), hand (a deploy branch that names no trunk commit), none (no Pages) and unknown
// (an API error, commits GitHub cannot relate). The commit a site's revision.txt serves outranks
// GitHub's records of the deploy; a 404, a page that is not one commit or no answer fall back to
// them. A stale project fails the run; a token is sent only when one is set.
//
// usage: node scripts/check-deployed.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, deployed-lib) runs it under node --test with line coverage of
// scripts/deployed.mjs at 100 %: a line of the check that no test runs fails the gate.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { DOCS, GRACE_HOURS, judge, landedSince, main, servedSha, sourceSha } from './deployed.mjs';

cliArgs();

const NOW = '2026-12-03T12:00:00Z';
const hoursAgo = (h) => new Date(Date.parse(NOW) - h * 3.6e6).toISOString();
const commit = (sha, date, parent) => ({ sha, parents: parent ? [{ sha: parent }] : [], commit: { committer: { date } } });

// A fake GitHub and production: answers maps an API path (or a production address, without its
// query) to a body (an object for JSON, a string for text), a status (a number) or an Error (thrown).
function github(answers) {
  const calls = [];
  const fetch = async (url, { headers = {} } = {}) => {
    const path = url.replace('https://api.github.com', '').replace(/\?nocache=\d+$/, '');
    calls.push({ path, headers });
    const body = answers[path];
    if (body instanceof Error) throw body;
    if (body === undefined) return { status: 404, ok: false };
    if (typeof body === 'number') return { status: body, ok: false };
    if (typeof body === 'string') return { status: 200, ok: true, text: async () => body };
    return { status: 200, ok: true, json: async () => body };
  };
  return { fetch, calls };
}

// The answers of one repository: its trunk, Pages and head, plus what a case adds.
const repo = (name, { trunk = 'main', pages, head = 'h'.repeat(40), extra = {} }) => ({
  [`/repos/o/${name}`]: { default_branch: trunk },
  ...(pages ? { [`/repos/o/${name}/pages`]: pages } : {}),
  [`/repos/o/${name}/commits/${trunk}`]: { sha: head },
  ...extra,
});

async function run(answers, projects, env = {}) {
  const lines = [];
  const { fetch, calls } = github(answers);
  const code = await main([], { fetch, env, now: () => NOW, out: (l) => lines.push(l), projects, owner: 'o' });
  return { code, lines, calls };
}

test('a deploy branch names the trunk commit it was built from, or none', () => {
  assert.equal(sourceSha('deploy: site from 6429c67'), '6429c67');
  assert.equal(sourceSha('deploy site cf564d9'), 'cf564d9');
  assert.equal(sourceSha('Update index.html'), null);
});

test('production names the commit it serves in revision.txt, or the reading falls back', async () => {
  const sha = 'a'.repeat(40);
  const { fetch, calls } = github({
    'https://x/ok/revision.txt': `${sha}\n`,
    'https://x/root/revision.txt': sha,
    'https://x/page/revision.txt': '<!doctype html><title>Not found</title>',
    'https://x/down/revision.txt': new Error('ECONNRESET'),
  });
  assert.equal(await servedSha(fetch, 'https://x/ok/', NOW), sha);
  assert.equal(await servedSha(fetch, 'https://x/root', NOW), sha, 'a site at a bare host gets the slash');
  assert.equal(await servedSha(fetch, 'https://x/page/', NOW), null, 'a page that is not one commit');
  assert.equal(await servedSha(fetch, 'https://x/missing/', NOW), null, 'a 404');
  assert.equal(await servedSha(fetch, 'https://x/down/', NOW), null, 'no answer');
  assert.ok(calls.every((c) => c.path.endsWith('/revision.txt')), 'the cache-busting query is the only addition');
});

test('documentation is the root markdown, docs/, .ai/ and the licence; site content is not', () => {
  for (const f of ['README.md', 'docs/a.md', '.ai/x.yaml', 'LICENSE']) assert.ok(DOCS.test(f), f);
  for (const f of ['content/a.md', 'templates/base.html', 'package.json']) assert.ok(!DOCS.test(f), f);
});

test('undeployed work is dated by its landing on the trunk, not by when it was written', () => {
  const commits = [commit('b1', '2026-11-30T00:00:00Z', 'd'), commit('m', '2026-12-03T11:00:00Z', 'd')];
  assert.equal(landedSince(commits, 'm'), '2026-12-03T11:00:00Z');
  const chain = [commit('a', '2026-12-01T00:00:00Z', 'd'), commit('b', '2026-12-02T00:00:00Z', 'a')];
  assert.equal(landedSince(chain, 'b'), '2026-12-01T00:00:00Z');
});

test('each verdict, from the answers alone', () => {
  const pages = { build_type: 'workflow', source: { branch: 'main' } };
  const base = { pages, trunk: 'main', head: 'h'.repeat(40), deployed: 'd'.repeat(40), now: NOW };
  const ahead = (h, files = [{ filename: 'templates/x.html' }]) => ({
    status: 'ahead', ahead_by: 1, behind_by: 0, files, commits: [commit('h'.repeat(40), hoursAgo(h), 'd'.repeat(40))],
  });
  assert.equal(judge({ ...base, pages: null }).state, 'none');
  assert.equal(judge({ ...base, deployed: null }).state, 'stale');
  assert.equal(judge({ ...base, deployed: null, pages: { build_type: 'legacy', source: { branch: 'gh-pages' } } }).state, 'hand');
  assert.equal(judge({ ...base, compare: null }).state, 'unknown');
  assert.equal(judge({ ...base, compare: { status: 'behind' } }).state, 'current');
  assert.equal(judge({ ...base, compare: ahead(GRACE_HOURS + 1, [{ filename: 'README.md' }]) }).state, 'current');
  assert.equal(judge({ ...base, compare: ahead(GRACE_HOURS - 1) }).state, 'deploying');
  assert.equal(judge({ ...base, compare: ahead(GRACE_HOURS + 1) }).state, 'stale');
  // majordomus.dev on 2026-12-03: a branch written days ago, merged an hour ago, is still deploying
  const merged = { ...ahead(1), ahead_by: 2, commits: [commit('b', hoursAgo(66), 'd'.repeat(40)), commit('h'.repeat(40), hoursAgo(1), 'd'.repeat(40))] };
  assert.equal(judge({ ...base, compare: merged }).state, 'deploying');
  // a site that says what it serves is judged even where GitHub knows no Pages site for it
  const served = judge({ ...base, pages: null, served: 'd'.repeat(40), compare: { status: 'identical' } });
  assert.equal(served.state, 'current');
  assert.match(served.detail, /^production dddddddd \(revision\.txt\), trunk main hhhhhhhh$/);
  const diverged = { ...ahead(GRACE_HOURS + 1, [{ filename: 'README.md' }]), status: 'diverged', behind_by: 2 };
  assert.match(judge({ ...base, compare: diverged }).detail, /diverged \(1 ahead, 2 behind\)/);
});

test('the run: a stale project fails it, every other state passes, and each is named', async () => {
  const head = 'h'.repeat(40);
  const answers = {
    // u-tygra's shape on 2026-12-03: a workflow site whose last deploy is far behind its trunk
    ...repo('stale', { pages: { build_type: 'workflow' }, extra: {
      '/repos/o/stale/deployments?environment=github-pages&per_page=1': [{ sha: 'd'.repeat(40) }],
      [`/repos/o/stale/compare/${'d'.repeat(40)}...${head}`]: {
        status: 'ahead', ahead_by: 18, behind_by: 0, files: [{ filename: 'package.json' }],
        commits: [commit(head, hoursAgo(72), 'd'.repeat(40))],
      },
    } }),
    ...repo('reel', { pages: { build_type: 'legacy', source: { branch: 'gh-pages' } }, head: '6429c672aa', extra: {
      '/repos/o/reel/commits/gh-pages': { commit: { message: 'deploy: site from 6429c672aa' } },
    } }),
    ...repo('self', { pages: { build_type: 'legacy', source: { branch: 'main' } } }),
    ...repo('nopages', {}),
    '/repos/o/broken': 500,
  };
  const projects = [
    { name: 'Stale', repo: 'stale', url: 'https://x/stale/' },
    { name: 'Reel', repo: 'reel', url: 'https://x/reel/' },
    { name: 'Self', repo: 'self', url: 'https://x/self/' },
    { name: 'No pages', repo: 'nopages', url: 'https://x/n/' },
    { name: 'Broken', repo: 'broken', url: 'https://x/b/' },
    { name: 'Words only', repo: 'words' },
  ];
  const { code, lines, calls } = await run(answers, projects);
  assert.equal(code, 1);
  assert.match(lines[0], /^FAIL stale +Stale .*18 commit\(s\) ahead.*\(72 h\)/);
  assert.match(lines[1], /^ok   current +Reel/);
  assert.match(lines[2], /^ok   current +Self/);
  assert.match(lines[3], /^ok   none +No pages/);
  assert.match(lines[4], /^FAIL unknown +Broken .*GitHub answered 500/);
  assert.match(lines.at(-1), /5 live projects, 2 current, 0 deploying, 0 published by hand, 1 without Pages, 2 failing, FAIL$/);
  assert.ok(calls.every((c) => !c.headers.authorization), 'no token, no authorization header');
});

test('a run with every project current passes, and a token is sent when set', async () => {
  const answers = repo('ok', { pages: { build_type: 'workflow' }, extra: {
    '/repos/o/ok/deployments?environment=github-pages&per_page=1': [{ sha: 'h'.repeat(40) }],
  } });
  const { code, lines, calls } = await run(answers, [{ name: 'Ok', repo: 'ok', url: 'https://x/ok/' }], { GH_TOKEN: 't' });
  assert.equal(code, 0);
  assert.match(lines.at(-1), /1 current.*0 failing, PASS$/);
  const api = calls.filter((c) => c.path.startsWith('/repos/'));
  assert.ok(api.length && api.every((c) => c.headers.authorization === 'Bearer t'));
  assert.ok(calls.filter((c) => !api.includes(c)).every((c) => !c.headers.authorization), 'the token never leaves for production');
});

test('the commit revision.txt serves outranks the deployment GitHub recorded', async () => {
  const head = 'c'.repeat(40);
  const old = 'd'.repeat(40);
  // algoglyph on 2026-12-11: its latest github-pages deployment named a commit 273 behind the trunk,
  // while its revision.txt served the trunk's head; SIG: revision.txt behind, within the grace
  const answers = {
    ...repo('glyph', { pages: { build_type: 'workflow' }, head, extra: {
      '/repos/o/glyph/deployments?environment=github-pages&per_page=1': [{ sha: old }],
      'https://x/glyph/revision.txt': `${head}\n`,
    } }),
    ...repo('sig', { pages: { build_type: 'workflow' }, head, extra: {
      'https://x/sig/revision.txt': old,
      [`/repos/o/sig/compare/${old}...${head}`]: {
        status: 'ahead', ahead_by: 1, behind_by: 0, files: [{ filename: 'crates/sig-core/src/lib.rs' }],
        commits: [commit(head, hoursAgo(1), old)],
      },
    } }),
  };
  const projects = [
    { name: 'algoglyph', repo: 'glyph', url: 'https://x/glyph/' },
    { name: 'SIG', repo: 'sig', url: 'https://x/sig/' },
  ];
  const { code, lines, calls } = await run(answers, projects);
  assert.equal(code, 0, lines.join('\n'));
  assert.match(lines[0], /^ok   current +algoglyph .*production cccccccc \(revision\.txt\), trunk main cccccccc$/);
  assert.match(lines[1], /^ok   deploying +SIG .*production dddddddd \(revision\.txt\).*1 commit\(s\) ahead/);
  assert.ok(!calls.some((c) => c.path.includes('/deployments')), 'a served commit needs no deployment record');
});
