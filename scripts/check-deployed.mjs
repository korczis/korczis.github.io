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
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'smol-toml';
import { ROOT } from './lib/derive.mjs';
import {
  DOCS, GRACE_HOURS, MAX_VERIFY_GAPS, SCHEMA, inspect, judge, judgeVerified, landedSince, main, record, runsOf, servedSha,
  sourceSha, verification,
} from './deployed.mjs';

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

async function run(answers, projects, env = {}, { maxGaps = MAX_VERIFY_GAPS } = {}) {
  const lines = [];
  const { fetch, calls } = github(answers);
  const code = await main([], { fetch, env, now: () => NOW, out: (l) => lines.push(l), projects, owner: 'o', maxGaps });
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
      '/repos/o/reel/commits/6429c672aa': { sha: '6429c672aa' },
    } }),
    ...repo('self', { pages: { build_type: 'legacy', source: { branch: 'main' } } }),
    ...repo('nopages', {}),
    '/repos/o/broken': 500,
  };
  const projects = [
    { name: 'Stale', repo: 'stale', url: 'https://x/stale/', verify_gap: 'none yet' },
    { name: 'Reel', repo: 'reel', url: 'https://x/reel/', verify_gap: 'none yet' },
    { name: 'Self', repo: 'self', url: 'https://x/self/', verify_gap: 'none yet' },
    { name: 'No pages', repo: 'nopages', url: 'https://x/n/', verify_gap: 'none yet' },
    { name: 'Broken', repo: 'broken', url: 'https://x/b/', verify: 'Verify production' },
    { name: 'Words only', repo: 'words' },
  ];
  const { code, lines, calls } = await run(answers, projects);
  assert.equal(code, 1);
  assert.match(lines[0], /^FAIL stale +Stale .*18 commit\(s\) ahead.*\(72 h\)/);
  assert.match(lines[1], /^ok   current +Reel/);
  assert.match(lines[2], /^ok   current +Self/);
  assert.match(lines[3], /^ok   none +No pages/);
  assert.match(lines[4], /^FAIL unknown +Broken .*GitHub answered 500/);
  assert.match(lines[5], /^ok   gap +Stale - no production browser check: none yet$/);
  assert.match(lines[9], /^FAIL unrun +Broken - not read: the deploy could not be read$/);
  assert.equal(lines.at(-2),
    `verified: 0 verified, 0 verifying, 4 without a browser check (at most ${MAX_VERIFY_GAPS}), 1 failing`);
  assert.match(lines.at(-1), /5 live projects, 2 current, 0 deploying, 0 published by hand, 1 without Pages, 2 failing, FAIL$/);
  assert.ok(calls.every((c) => !c.headers.authorization), 'no token, no authorization header');
});

test('a run with every project current passes, and a token is sent when set', async () => {
  const answers = repo('ok', { pages: { build_type: 'workflow' }, extra: {
    '/repos/o/ok/deployments?environment=github-pages&per_page=1': [{ sha: 'h'.repeat(40) }],
    [`/repos/o/ok/actions/runs?head_sha=${'h'.repeat(40)}&per_page=20`]: { workflow_runs: [{ id: 7, created_at: NOW }] },
    '/repos/o/ok/actions/runs/7/jobs?per_page=100': { jobs: [{ name: 'Verify production', status: 'completed', conclusion: 'success' }] },
  } });
  const project = { name: 'Ok', repo: 'ok', url: 'https://x/ok/', verify: 'Verify production' };
  const { code, lines, calls } = await run(answers, [project], { GH_TOKEN: 't' });
  assert.equal(code, 0, lines.join('\n'));
  assert.match(lines[1], /^ok   verified +Ok - Verify production \(1 job, run 7\) on the served hhhhhhhh$/);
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
    { name: 'algoglyph', repo: 'glyph', url: 'https://x/glyph/', verify_gap: 'none yet' },
    { name: 'SIG', repo: 'sig', url: 'https://x/sig/', verify_gap: 'none yet' },
  ];
  // two declared gaps: what this test judges is the served commit, not the gap bound
  const { code, lines, calls } = await run(answers, projects, {}, { maxGaps: projects.length });
  assert.equal(code, 0, lines.join('\n'));
  assert.match(lines[0], /^ok   current +algoglyph .*production cccccccc \(revision\.txt\), trunk main cccccccc$/);
  assert.match(lines[1], /^ok   deploying +SIG .*production dddddddd \(revision\.txt\).*1 commit\(s\) ahead/);
  assert.ok(!calls.some((c) => c.path.includes('/deployments')), 'a served commit needs no deployment record');
});

test('the production check of the served commit: each verdict, from the jobs alone', () => {
  const served = 'd'.repeat(40);
  const p = { verify: 'Verify production' };
  const job = (name, conclusion, status = 'completed') => ({ name, status, conclusion });
  const shards = [job('Verify production (shard 1 of 2)', 'success'), job('Verify production (shard 2 of 2)', 'success')];
  assert.equal(judgeVerified({ verify_gap: 'a static mirror' }, served, []).state, 'gap');
  assert.equal(judgeVerified({}, served, []).state, 'undeclared');
  assert.match(judgeVerified(p, null, []).detail, /no commit for Verify production/);
  assert.equal(judgeVerified(p, served, [{ id: 1, jobs: [job('Build', 'success')] }]).state, 'unrun');
  const ok = judgeVerified(p, served, [{ id: 2, jobs: [job('Build', 'success'), ...shards] }]);
  assert.deepEqual(ok, { state: 'verified', detail: 'Verify production (2 jobs, run 2) on the served dddddddd', run: 2 });
  assert.equal(judgeVerified(p, served, [{ id: 3, jobs: [job('Verify production', null, 'queued')] }]).state, 'verifying');
  const red = judgeVerified(p, served, [{ id: 4, jobs: [shards[0], job('Verify production (shard 2 of 2)', 'cancelled')] }]);
  assert.equal(red.state, 'failed');
  assert.match(red.detail, /shard 2 of 2\) cancelled$/);
  // the newest run that ran the check decides; an older green run does not answer a newer red one
  const runs = [{ id: 9, jobs: [job('Verify production', 'failure')] }, { id: 8, jobs: [job('Verify production', 'success')] }];
  assert.equal(judgeVerified(p, served, runs).state, 'failed');
});

test('the runs of a commit come newest first, and a missing answer reads as none', async () => {
  const answers = {
    '/repos/o/r/actions/runs?head_sha=s&per_page=20': { workflow_runs: [
      { id: 1, created_at: '2026-12-01T00:00:00Z' }, { id: 2, created_at: '2026-12-02T00:00:00Z' },
    ] },
    '/repos/o/r/actions/runs/2/jobs?per_page=100': { jobs: [{ name: 'a' }] },
  };
  const get = async (path) => answers[path] ?? null;
  assert.deepEqual(await runsOf(get, 'o', 'r', 's'), [{ id: 2, jobs: [{ name: 'a' }] }, { id: 1, jobs: [] }]);
  assert.deepEqual(await runsOf(get, 'o', 'r', 'none'), []);
});

test('more projects without a browser check than allowed fail the run, and so does an undeclared one', async () => {
  const answers = repo('a', { pages: { build_type: 'legacy', source: { branch: 'main' } } });
  const gap = [{ name: 'A', repo: 'a', url: 'https://x/a/', verify_gap: 'none yet' }];
  const { fetch } = github(answers);
  const lines = [];
  const code = await main([], { fetch, env: {}, now: () => NOW, out: (l) => lines.push(l), projects: gap, owner: 'o', maxGaps: 0 });
  assert.equal(code, 1);
  assert.ok(lines.includes('FAIL 1 live projects have no production browser check, more than the 0 allowed'), lines.join('\n'));
  const undeclared = await run(answers, [{ name: 'A', repo: 'a', url: 'https://x/a/' }]);
  assert.equal(undeclared.code, 1);
  assert.match(undeclared.lines[1], /^FAIL undeclared +A - data\/projects\.toml declares neither verify nor verify_gap$/);
});

test('every live project in data/projects.toml declares its production check or why it has none', () => {
  const { projects } = parse(readFileSync(join(ROOT, 'data/projects.toml'), 'utf8'));
  const live = projects.filter((p) => p.url && p.repo);
  for (const p of live) assert.ok(Boolean(p.verify) !== Boolean(p.verify_gap), `${p.name}: exactly one of verify, verify_gap`);
  const gaps = live.filter((p) => p.verify_gap).length;
  assert.ok(gaps <= MAX_VERIFY_GAPS, `${gaps} gaps, at most ${MAX_VERIFY_GAPS}`);
  assert.equal(gaps, MAX_VERIFY_GAPS, 'a closed gap lowers MAX_VERIFY_GAPS in the same change');
});

test('--write records the judgement for the Production page and exits 0 even when a project fails', async () => {
  const served = 'c'.repeat(40);
  const answers = {
    ...repo('a', { pages: { build_type: 'workflow' }, head: served }),
    'https://x/a/revision.txt': served,
    [`/repos/o/a/actions/runs?head_sha=${served}&per_page=20`]: { workflow_runs: [{ id: 7, created_at: NOW }] },
    '/repos/o/a/actions/runs/7/jobs?per_page=100': { jobs: [{ name: 'Verify production', status: 'completed', conclusion: 'success' }] },
    '/repos/o/b': 500,
  };
  const projects = [
    { name: 'A', repo: 'a', url: 'https://x/a/', verify: 'Verify production' },
    { name: 'B', repo: 'b', url: 'https://x/b/', verify_gap: 'none yet' },
  ];
  const dir = mkdtempSync(join(tmpdir(), 'deployed-'));
  const file = join(dir, 'production.json');
  try {
    const { fetch } = github(answers);
    const lines = [];
    const code = await main(['--write', file], { fetch, env: { GH_TOKEN: 't' }, now: () => NOW, out: (l) => lines.push(l), projects, owner: 'o' });
    assert.equal(code, 0, 'the plain run fails (B cannot be read); --write still exits 0');
    assert.equal(lines.at(-1), `wrote ${file}`);
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(doc.schema, SCHEMA);
    assert.equal(doc.measured_at, NOW);
    assert.equal(doc.max_gaps, MAX_VERIFY_GAPS);
    assert.equal(doc.totals.live, 2);
    assert.deepEqual(doc.totals.deploy, { current: 1, deploying: 0, stale: 0, hand: 0, none: 0, unknown: 1 });
    assert.deepEqual(doc.totals.verify, { verified: 1, verifying: 0, gap: 0, failed: 0, unrun: 1, undeclared: 0 });
    const [a, b] = doc.projects;
    assert.deepEqual(a, {
      name: 'A', url: 'https://x/a/', repo: 'a', source: 'https://github.com/o/a', trunk: 'main', head: served, served,
      deploy: { state: 'current', detail: `production cccccccc (revision.txt), trunk main cccccccc`, failing: false },
      verify: {
        state: 'verified', detail: 'Verify production (1 job, run 7) on the served cccccccc', job: 'Verify production',
        run: 'https://github.com/o/a/actions/runs/7', failing: false,
      },
    });
    assert.equal(b.deploy.state, 'unknown');
    assert.equal(b.deploy.failing, true);
    assert.equal(b.served, null);
    assert.equal(b.verify.run, null);
    assert.equal(b.verify.job, null);
    assert.equal(b.verify.failing, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an abbreviation the forge calls ambiguous is found among the latest commits of the trunk', async () => {
  const full = '178d68a3' + 'e'.repeat(32);
  const answers = repo('big', { pages: { build_type: 'legacy', source: { branch: 'gh-pages' } }, head: full, extra: {
    '/repos/o/big/commits/gh-pages': { commit: { message: 'deploy: site from 178d68a (registry 8c46b61eca36)' } },
    '/repos/o/big/commits?sha=main&per_page=100': [{ sha: 'f'.repeat(40) }, { sha: full }],
    '/repos/o/big/commits/178d68a': 422,
  } });
  const { code, lines } = await run(answers, [{ name: 'Big', repo: 'big', url: 'https://x/big/', verify_gap: 'none yet' }]);
  assert.match(lines[0], /^ok   current +Big .*production 178d68a3/);
  assert.equal(code, 0);
});

// On 2026-12-18 an anonymous run hit GitHub's limit and wrote "0 of 19 verified" over a good reading.
test('--write keeps the last reading when GitHub refuses the reader or no token is set', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deployed-'));
  const file = join(dir, 'production.json');
  const projects = [{ name: 'B', repo: 'b', url: 'https://x/b/', verify_gap: 'none yet' }];
  try {
    writeFileSync(file, 'the last reading');
    for (const [env, status, said] of [
      [{}, 200, /needs GITHUB_TOKEN or GH_TOKEN/],
      [{ GH_TOKEN: 't' }, 401, /refused to answer for 1 project/],
      [{ GH_TOKEN: 't' }, 403, /refused to answer for 1 project/],
      [{ GITHUB_TOKEN: 't' }, 429, /refused to answer for 1 project/],
    ]) {
      const lines = [];
      const { fetch, calls } = github({ '/repos/o/b': status });
      const code = await main(['--write', file], { fetch, env, now: () => NOW, out: (l) => lines.push(l), projects, owner: 'o' });
      assert.equal(code, 1);
      assert.match(lines.at(-1), said);
      assert.equal(readFileSync(file, 'utf8'), 'the last reading');
      if (!Object.keys(env).length) assert.equal(calls.length, 0, 'without a token nothing is asked');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('record keeps registry order and names no run when the check never ran', () => {
  const rows = [{ p: { name: 'G', repo: 'g', url: 'u', verify_gap: 'why' }, state: 'none', detail: 'd',
    verified: { state: 'gap', detail: 'no production browser check: why' } }];
  const doc = record(rows, { owner: 'o', now: NOW, maxGaps: 3 });
  assert.equal(doc.projects[0].served, null);
  assert.equal(doc.projects[0].verify.state, 'gap');
  assert.equal(doc.projects[0].verify.failing, false);
  assert.equal(doc.totals.verify.gap, 1);
  assert.equal(doc.max_gaps, 3);
});

test('a deploy branch that names its source abbreviated is judged by the full sha, so its verify run is found', async () => {
  // majordomus-reel on 2026-12-15: gh-pages said "deploy: site from 83aa4e8", Verify production had passed
  // on 83aa4e85..., and the Production page still read "unrun" because runs are listed by full sha only.
  const full = '83aa4e85' + 'e'.repeat(32);
  const runs = `/repos/o/reel/actions/runs?head_sha=${full}&per_page=20`;
  const answers = {
    ...repo('reel', { pages: { build_type: 'legacy', source: { branch: 'gh-pages' } }, head: full, extra: {
      '/repos/o/reel/commits/gh-pages': { commit: { message: 'deploy: site from 83aa4e8' } },
      '/repos/o/reel/commits?sha=main&per_page=100': [],
      '/repos/o/reel/commits/83aa4e8': { sha: full },
      [runs]: { workflow_runs: [{ id: 7, created_at: '2026-12-15T12:00:00Z' }] },
      '/repos/o/reel/actions/runs/7/jobs?per_page=100': { jobs: [{ name: 'Verify production', status: 'completed', conclusion: 'success' }] },
    } }),
  };
  const { fetch } = github(answers);
  const get = async (path) => { const r = await fetch(`https://api.github.com${path}`); if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json(); };
  const seen = await inspect(get, 'o', 'reel', NOW);
  assert.equal(seen.deployed, full);
  assert.equal(seen.state, 'current');
  const verdict = await verification(get, 'o', { repo: 'reel', verify: 'Verify production' }, seen.deployed);
  assert.equal(verdict.state, 'verified');
});
