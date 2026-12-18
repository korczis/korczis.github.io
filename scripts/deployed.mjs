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
// Served is half of done; the other half is verified (owner order 2026-12-03: "verified using
// playwright a testy"). Each live project declares in data/projects.toml either `verify`, the name
// (a prefix, so matrix shards count) of the job that checks production in a real browser, or
// `verify_gap`, why it has none. A declared job must have run green on the commit production serves:
// every matching job of the newest workflow run of that commit that has one. Running or queued is
// "verifying"; red, cancelled or never run fails, and so does a project that declares neither. Gaps
// are listed in every run and may not grow past MAX_VERIFY_GAPS: the number only goes down.
//
// usage: node scripts/deployed.mjs           exit 1 when a live project is stale, unverified or cannot be read
//        node scripts/deployed.mjs --write <file>
//          the same judgement, also written as JSON (schema korczis-hub-production/v1) for the
//          Production page (templates/production.html); exits 0 whatever it found, because the
//          refresh that writes it must not stop on another project's red deploy (the plain run,
//          gate `deployed` in monitor.yml, is what fails). It writes nothing and exits 1 when the
//          measurement itself could not be made: no token (GitHub hides the Pages settings and
//          allows 60 anonymous calls an hour), or an answer GitHub refused (401, 403, 429)
// GITHUB_TOKEN or GH_TOKEN, when set, authenticates the API calls (about five per project).
// Tests: scripts/check-deployed.mjs (gate deployed-lib) runs main() on recorded answers.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'smol-toml';
import { ROOT, identity } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';

const SELF = join(ROOT, 'scripts/deployed.mjs');
export const GRACE_HOURS = 24;
export const DOCS = /^(?:[^/]+\.md|docs\/.*|\.ai\/.*|LICENSE.*)$/;
export const FAILING = ['stale', 'unknown'];
// Statuses that say GitHub refused the reader, not that a project is broken.
export const REFUSED = [401, 403, 429];
// Live projects with no production browser check, measured 2026-12-13; lower it as each gains one.
export const MAX_VERIFY_GAPS = 1;
export const UNVERIFIED = ['failed', 'unrun', 'undeclared'];
export const SCHEMA = 'korczis-hub-production/v1';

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
  if (!response.ok) {
    throw Object.assign(new Error(`GitHub answered ${response.status} for ${path}`), { refused: REFUSED.includes(response.status) });
  }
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
    // A deploy commit may name its source abbreviated ("deploy: site from 83aa4e8"), and the runs of a
    // commit are listed by its full sha only, so the verify run was never found (majordomus-reel,
    // 2026-12-15). An abbreviation two objects of a large repository share is refused with a 422
    // (prismatic-majordomus 178d68a, 2026-12-18), so the trunk's latest commits are asked first.
    if (/^[0-9a-f]{7,39}$/.test(deployed ?? '')) {
      const short = deployed;
      const latest = await get(`${base}/commits?sha=${trunk}&per_page=100`);
      deployed = latest?.find((c) => c.sha.startsWith(short))?.sha ?? (await get(`${base}/commits/${short}`)).sha;
    }
  }
  const compare = deployed && deployed !== head
    ? await get(`${base}/compare/${deployed}...${head}`)
    : { status: 'identical' };
  return { ...judge({ pages, trunk, head, deployed, compare, now, served }), deployed, trunk, head };
}

// The verdict on the production check of the commit production serves, from the jobs of the newest
// workflow run of that commit that ran a job named <verify>: { state, detail }.
export function judgeVerified(project, deployed, runs) {
  if (project.verify_gap) return { state: 'gap', detail: `no production browser check: ${project.verify_gap}` };
  if (!project.verify) return { state: 'undeclared', detail: 'data/projects.toml declares neither verify nor verify_gap' };
  if (!deployed) return { state: 'unrun', detail: `production names no commit for ${project.verify} to have checked` };
  const at = deployed.slice(0, 8);
  const run = runs.find((r) => r.jobs.some((j) => j.name.startsWith(project.verify)));
  if (!run) return { state: 'unrun', detail: `no ${project.verify} job ran on the served ${at}` };
  const jobs = run.jobs.filter((j) => j.name.startsWith(project.verify));
  const what = `${project.verify} (${jobs.length} job${jobs.length === 1 ? '' : 's'}, run ${run.id}) on the served ${at}`;
  if (jobs.some((j) => j.status !== 'completed')) return { state: 'verifying', detail: `${what}: still running`, run: run.id };
  const bad = jobs.filter((j) => j.conclusion !== 'success');
  if (bad.length) {
    return { state: 'failed', detail: `${what}: ${bad.map((j) => `${j.name} ${j.conclusion}`).join(', ')}`, run: run.id };
  }
  return { state: 'verified', detail: what, run: run.id };
}

// The workflow runs of one commit, newest first, each with the jobs of its latest attempt.
export async function runsOf(get, owner, repo, sha) {
  const base = `/repos/${owner}/${repo}/actions/runs`;
  const runs = (await get(`${base}?head_sha=${sha}&per_page=20`))?.workflow_runs ?? [];
  runs.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return Promise.all(runs.map(async (r) => ({ id: r.id, jobs: (await get(`${base}/${r.id}/jobs?per_page=100`))?.jobs ?? [] })));
}

export async function verification(get, owner, project, deployed) {
  const needsRuns = project.verify && !project.verify_gap && deployed;
  return judgeVerified(project, deployed, needsRuns ? await runsOf(get, owner, project.repo, deployed) : []);
}

// The judgement as the Production page reads it: one entry per live project, in registry order, with
// what production serves against the trunk and the verdict on its production browser check.
export function record(rows, { owner, now, maxGaps }) {
  const projects = rows.map(({ p, state, detail, deployed = null, trunk = null, head = null, verified }) => ({
    name: p.name,
    url: p.url,
    repo: p.repo,
    source: `https://github.com/${owner}/${p.repo}`,
    trunk,
    head,
    served: deployed,
    deploy: { state, detail, failing: FAILING.includes(state) },
    verify: {
      state: verified.state,
      detail: verified.detail,
      job: p.verify ?? null,
      run: verified.run ? `https://github.com/${owner}/${p.repo}/actions/runs/${verified.run}` : null,
      failing: UNVERIFIED.includes(verified.state),
    },
  }));
  const tally = (key, states) => Object.fromEntries(states.map((s) => [s, projects.filter((x) => x[key].state === s).length]));
  return {
    schema: SCHEMA,
    measured_at: now,
    max_gaps: maxGaps,
    totals: {
      live: projects.length,
      deploy: tally('deploy', ['current', 'deploying', 'stale', 'hand', 'none', 'unknown']),
      verify: tally('verify', ['verified', 'verifying', 'gap', 'failed', 'unrun', 'undeclared']),
    },
    projects,
  };
}

export async function main(argv = process.argv.slice(2), {
  fetch = globalThis.fetch, env = process.env, now = () => new Date().toISOString(), out = console.log,
  projects = parse(readFileSync(join(ROOT, 'data/projects.toml'), 'utf8')).projects,
  owner = identity().github, maxGaps = MAX_VERIFY_GAPS,
} = {}) {
  const opts = cliArgs({ '--write': '<file>' }, { argv, file: SELF });
  const token = env.GITHUB_TOKEN || env.GH_TOKEN;
  const get = (path) => api(fetch, token, path);
  if (opts.write && !token) {
    out(`FAIL ${opts.write} not written: the measurement needs GITHUB_TOKEN or GH_TOKEN (locally: GH_TOKEN=$(gh auth token))`);
    return 1;
  }
  const live = projects.filter((p) => p.url && p.repo);
  const rows = await Promise.all(live.map(async (p) => {
    try {
      const served = await servedSha(fetch, p.url, now());
      const row = await inspect(get, owner, p.repo, now(), served);
      return { p, ...row, verified: await verification(get, owner, p, row.deployed) };
    } catch (e) {
      return { p, state: 'unknown', detail: e.message, refused: e.refused === true, verified: { state: 'unrun', detail: 'not read: the deploy could not be read' } };
    }
  }));
  for (const { p, state, detail } of rows) {
    out(`${FAILING.includes(state) ? 'FAIL' : 'ok  '} ${state.padEnd(9)} ${p.name} ${p.url} - ${detail}`);
  }
  for (const { p, verified } of rows) {
    out(`${UNVERIFIED.includes(verified.state) ? 'FAIL' : 'ok  '} ${verified.state.padEnd(10)} ${p.name} - ${verified.detail}`);
  }
  const failed = rows.filter((r) => FAILING.includes(r.state)).length;
  const count = (s) => rows.filter((r) => r.state === s).length;
  const unverified = rows.filter((r) => UNVERIFIED.includes(r.verified.state)).length;
  const verifiedCount = (s) => rows.filter((r) => r.verified.state === s).length;
  const gaps = verifiedCount('gap');
  const tooMany = gaps > maxGaps;
  if (tooMany) out(`FAIL ${gaps} live projects have no production browser check, more than the ${maxGaps} allowed`);
  const bad = failed + unverified + (tooMany ? 1 : 0);
  out(`verified: ${verifiedCount('verified')} verified, ${verifiedCount('verifying')} verifying, `
    + `${gaps} without a browser check (at most ${maxGaps}), ${unverified} failing`);
  out(`deployed: ${live.length} live projects, ${count('current')} current, ${count('deploying')} deploying, `
    + `${count('hand')} published by hand, ${count('none')} without Pages, ${failed} failing, ${bad ? 'FAIL' : 'PASS'}`);
  const refused = rows.filter((r) => r.refused).length;
  if (opts.write && refused) {
    out(`FAIL ${opts.write} not written: GitHub refused to answer for ${refused} project(s), so nothing was measured for them`);
    return 1;
  }
  if (opts.write) {
    writeFileSync(resolve(opts.write), `${JSON.stringify(record(rows, { owner, now: now(), maxGaps }), null, 2)}\n`);
    out(`wrote ${opts.write}`);
    return 0;
  }
  return bad ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exitCode = await main();
