#!/usr/bin/env node
// Is what runs in production what the trunk holds? For every live project in data/projects.toml
// this asks GitHub which commit its Pages site was built from and whether the trunk has moved past
// it. Work that is merged but never deployed does not exist for a reader (owner order 2026-12-03,
// rule project.deployed-is-current): u-tygra served its 2026-03-22 build for months while its
// trunk moved on, because a red deploy notifies nobody. The Monitor (monitor.yml) runs this daily.
//
// How the deployed commit is read: first from production itself, the commit its revision.txt serves
// (40 hex digits, what a reader is served: algoglyph's latest github-pages deployment named a commit
// 273 behind the one its revision.txt served on 2026-12-11); a site without one, by its Pages build
// type:
//   workflow   the latest github-pages deployment's sha
//   legacy     the source branch's head; a branch other than the trunk (gh-pages) names the trunk
//              commit it was built from in its message ("deploy: site from 6429c67"), and a site
//              published by hand, whose message names none, is listed as not judged, with that reason
// A trunk ahead of production is stale when its oldest undeployed landing (landedSince) is older
// than GRACE_HOURS and the commits change more than documentation (DOCS: root *.md, docs/, .ai/,
// LICENSE); within the grace it is "deploying".
//
// usage: node scripts/deployed.mjs           exit 1 when a live project is stale or cannot be read
// GITHUB_TOKEN or GH_TOKEN, when set, authenticates the API calls (about five per project).
// Tests: scripts/check-deployed.mjs (gate deployed-lib) runs main() on recorded answers.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'smol-toml';
import { ROOT, identity } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';

const SELF = join(ROOT, 'scripts/deployed.mjs');
export const GRACE_HOURS = 24;
export const DOCS = /^(?:[^/]+\.md|docs\/.*|\.ai\/.*|LICENSE.*)$/;
export const FAILING = ['stale', 'unknown'];

// The trunk commit a deploy branch's head message names ("deploy: site from 6429c67", "deploy site
// cf564d9"), or null when it names none (a site published by hand).
export function sourceSha(message) {
  return message.match(/\b(?:from|site)\s+([0-9a-f]{7,40})\b/)?.[1] ?? null;
}

// When the oldest undeployed work landed on the trunk: the committer date of the first commit on
// the trunk's first-parent chain after production. The oldest commit of the range would be wrong:
// a merged branch's commits keep the date they were written (a merge of 11-30 work read 66 h).
export function landedSince(commits, head) {
  const bySha = new Map(commits.map((c) => [c.sha, c]));
  let landing = bySha.get(head);
  while (bySha.has(landing.parents[0]?.sha)) landing = bySha.get(landing.parents[0].sha);
  return landing.commit.committer.date;
}

// The commit production serves in <url>revision.txt, or null when it serves none (a 404, a page that
// is not one commit, no answer): the reading then falls back to GitHub's Pages records.
export async function servedSha(fetch, url, now) {
  const at = new URL('revision.txt', url.endsWith('/') ? url : `${url}/`);
  at.searchParams.set('nocache', String(Date.parse(now)));
  try {
    const response = await fetch(at.href, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) return null;
    const text = (await response.text()).trim();
    return /^[0-9a-f]{40}$/.test(text) ? text : null;
  } catch {
    return null;
  }
}

// The verdict for one project from GitHub's answers and the commit production serves (served, from
// revision.txt, else null): { state, detail }.
export function judge({ pages, trunk, head, deployed, compare, now, served = null }) {
  if (!pages && !served) return { state: 'none', detail: 'no GitHub Pages site; nothing to compare' };
  if (!deployed) {
    return pages.build_type === 'workflow'
      ? { state: 'stale', detail: 'a workflow-built site with no github-pages deployment' }
      : {
        state: 'hand',
        detail: `published by hand from ${pages.source.branch}: its head names no trunk commit, not judged`,
      };
  }
  const short = (sha) => sha.slice(0, 8);
  const at = `production ${short(deployed)}${served ? ' (revision.txt)' : ''}, trunk ${trunk} ${short(head)}`;
  if (!compare) return { state: 'unknown', detail: `${at}: GitHub cannot relate the two commits` };
  if (compare.status === 'identical' || compare.status === 'behind') return { state: 'current', detail: at };
  const files = compare.files.map((f) => f.filename);
  if (compare.status === 'ahead' && files.every((f) => DOCS.test(f))) {
    const detail = `${at}: ${compare.ahead_by} commit(s) ahead change documentation only`;
    return { state: 'current', detail };
  }
  const since = landedSince(compare.commits, head);
  const hours = (Date.parse(now) - Date.parse(since)) / 3.6e6;
  const ahead = compare.status === 'ahead'
    ? `${compare.ahead_by} commit(s) ahead`
    : `diverged (${compare.ahead_by} ahead, ${compare.behind_by} behind)`;
  const detail = `${at}: ${ahead}, undeployed since ${since} (${Math.floor(hours)} h)`;
  return { state: hours > GRACE_HOURS ? 'stale' : 'deploying', detail };
}

// GitHub's answer to one API path: the parsed JSON, null on 404, and an error on anything else.
export async function api(fetch, token, path) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'korczis-hub-deployed' };
  if (token) headers.authorization = `Bearer ${token}`;
  const signal = AbortSignal.timeout(20000);
  const response = await fetch(`https://api.github.com${path}`, { headers, signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  return response.json();
}

export async function inspect(get, owner, repo, now, served = null) {
  const base = `/repos/${owner}/${repo}`;
  const info = await get(base);
  const trunk = info.default_branch;
  const pages = await get(`${base}/pages`);
  const head = (await get(`${base}/commits/${trunk}`)).sha;
  // What production said it serves outranks GitHub's records of the deploy, which are not asked.
  let deployed = served;
  if (!served && pages?.build_type === 'workflow') {
    deployed = (await get(`${base}/deployments?environment=github-pages&per_page=1`))[0]?.sha ?? null;
  } else if (!served && pages) {
    const branch = pages.source.branch;
    deployed = branch === trunk ? head : sourceSha((await get(`${base}/commits/${branch}`)).commit.message);
  }
  const compare = deployed && deployed !== head
    ? await get(`${base}/compare/${deployed}...${head}`)
    : { status: 'identical' };
  return judge({ pages, trunk, head, deployed, compare, now, served });
}

export async function main(argv = process.argv.slice(2), {
  fetch = globalThis.fetch, env = process.env, now = () => new Date().toISOString(), out = console.log,
  projects = parse(readFileSync(join(ROOT, 'data/projects.toml'), 'utf8')).projects,
  owner = identity().github,
} = {}) {
  cliArgs({}, { argv, file: SELF });
  const token = env.GITHUB_TOKEN || env.GH_TOKEN;
  const get = (path) => api(fetch, token, path);
  const live = projects.filter((p) => p.url && p.repo);
  const rows = await Promise.all(live.map(async (p) => {
    try {
      const served = await servedSha(fetch, p.url, now());
      return { p, ...(await inspect(get, owner, p.repo, now(), served)) };
    } catch (e) {
      return { p, state: 'unknown', detail: e.message };
    }
  }));
  for (const { p, state, detail } of rows) {
    out(`${FAILING.includes(state) ? 'FAIL' : 'ok  '} ${state.padEnd(9)} ${p.name} ${p.url} - ${detail}`);
  }
  const failed = rows.filter((r) => FAILING.includes(r.state)).length;
  const count = (s) => rows.filter((r) => r.state === s).length;
  out(`deployed: ${live.length} live projects, ${count('current')} current, ${count('deploying')} deploying, `
    + `${count('hand')} published by hand, ${count('none')} without Pages, ${failed} failing, ${failed ? 'FAIL' : 'PASS'}`);
  return failed ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exitCode = await main();
