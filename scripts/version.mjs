#!/usr/bin/env node
// The version of the site (rule project.version-is-released). Nobody types it: it is the highest tag
// vX.Y.Z on the line of the commit, raised by the commits since (data/release-version.rhai judges
// each, crates/release-version raises). It is stamped before the build, so the pages the gates read
// are the pages that deploy, and the Pages run tags it once production serves it.
//
// usage: node scripts/version.mjs             print the version this commit would release
//        node scripts/version.mjs --stamp     write static/version.json, which the footer reads: the
//                                             version with RELEASE=true (pages.yml), else unreleased
//        node scripts/version.mjs --tag       wait until production serves HEAD, then tag it
//        node scripts/version.mjs --served    exit 0 when production shows a version whose tag is on
//                                             the commit it serves, 10 when not, 12 could not tell
// Tests: scripts/check-version.mjs (gate version-lib). The binary: node scripts/build-core.mjs --native.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cliArgs } from './lib/cli.mjs';

const ROOT = join(import.meta.dirname, '..');
export const SITE = 'https://korczis.github.io/';
const TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const SHA = /^[0-9a-f]{40}$/;

// A git that must answer; `run(argv, input)` answers { status, stdout }, so tests replay answers.
function ask(run, argv, input) {
  const r = run(argv, input);
  if (r.status !== 0) throw new Error(`${argv.slice(0, 3).join(' ')} failed${r.stderr ? `: ${r.stderr.trim()}` : ''}`);
  return r.stdout.trim();
}

const releases = (text) => text.split('\n').filter((t) => TAG.test(t));

// The binary's answer about a history of tags and commit messages.
export const core = (run, history, args = []) => JSON.parse(ask(run, [join(ROOT, 'target/release/release-version'), join(ROOT, 'data/release-version.rhai'), ...args], JSON.stringify(history)));

// What HEAD releases -> { version, level, base, revision }.
export function next(run) {
  const git = (...args) => ask(run, ['git', ...args]);
  if (git('rev-parse', '--is-shallow-repository') !== 'false') throw new Error('a shallow clone does not hold the tags and commits a version is made of: fetch-depth: 0');
  const all = releases(git('tag', '--list', '--sort=-v:refname'));
  const [newest] = releases(git('tag', '--merged', 'HEAD', '--sort=-v:refname'));
  if (!newest) throw new Error('no tag vX.Y.Z on the line of this commit');
  // An old run started again would take the site back, or a number another commit holds.
  if (all[0] !== newest) throw new Error(`${all[0]} is released and this commit does not contain it: deploy a newer commit`);
  const commits = git('log', '--format=%B%x00', `${newest}..HEAD`).split('\0').map((m) => m.trim()).filter(Boolean);
  return { ...core(run, { tags: [newest], commits }), revision: git('rev-parse', 'HEAD') };
}

// What the build carries: only a release names a version; every other build says it is none.
export function stamp(run, release) {
  const { version = null, level = null, revision = null } = release ? next(run) : {};
  return { schema: 'korczis-hub-version/v1', version, level, revision };
}

// Production, read as a reader sees it: the version, the footer that shows it, and the tag.
export function served(run, site = SITE) {
  const answer = (code, line, live = null) => ({ code, line, live });
  const get = (path) => run(['curl', '--http1.1', '-fsS', '-m', '30', `${site}${path}?nocache=${Date.now()}`]);
  const file = get('version.json');
  // Only a 404 says the file is not there (over HTTP/2 curl exits 56 for it, as for a lost connection).
  // Any other refusal is no answer: GitHub Pages rate-limits a busy address with a 429.
  if (file.status === 22 && /error: 404\b/.test(file.stderr)) return answer(10, 'not yet: production has no version.json');
  if (file.status !== 0) return answer(12, 'could not tell: production does not answer');
  let live;
  try { live = JSON.parse(file.stdout); } catch { return answer(12, 'could not tell: version.json is no JSON'); }
  if (!TAG.test(`v${live.version}`) || !SHA.test(live.revision)) return answer(10, 'not yet: production serves an unreleased build', live);
  const name = `v${live.version}`;
  const home = get('');
  if (home.status !== 0) return answer(12, 'could not tell: the home page does not answer', live);
  if (!home.stdout.includes(`data-version="${live.version}"`)) return answer(10, `not yet: the footer does not show ${name}`, live);
  const tags = run(['git', 'ls-remote', 'origin', `refs/tags/${name}^{}`]);
  if (tags.status !== 0) return answer(12, 'could not tell: the remote did not list its tags', live);
  const at = tags.stdout.split(/\s/)[0];
  const commit = live.revision.slice(0, 8);
  if (!at) return answer(10, `not yet: production shows ${name} and no annotated tag has that name`, live);
  // A landing of measured data alone keeps the version: its tag stands on an earlier commit.
  if (live.level !== 'none' && at !== live.revision) return answer(10, `not yet: ${name} is the tag of ${at.slice(0, 8)}, production serves ${commit}`, live);
  return answer(0, `released: production serves ${commit} as ${name}`, live);
}

// Tags what production serves -> the line to print. A tag is made once and never moved.
export async function tag(run, { site = SITE, attempts = 40, wait = () => new Promise((r) => setTimeout(r, 15_000)) } = {}) {
  const head = ask(run, ['git', 'rev-parse', 'HEAD']);
  let now = served(run, site);
  for (let i = 1; i < attempts && now.live?.revision !== head; i += 1) {
    await wait();
    now = served(run, site);
  }
  if (now.live?.revision !== head) throw new Error(`production does not serve ${head.slice(0, 8)}: ${now.line}`);
  if (now.code === 0) return now.line;
  if (now.code !== 10 || !now.line.includes('no annotated tag') || now.live.level === 'none') throw new Error(now.line);
  const name = `v${now.live.version}`;
  const message = `${name}: deployed on production\n\nProduction serves ${head} (version.json). Whether its checks passed is the verdict of the\njob Verify production of the same Pages run.`;
  ask(run, ['git', '-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'tag', '-a', name, '-m', message, head]);
  ask(run, ['git', 'push', 'origin', `refs/tags/${name}`]);
  const after = served(run, site);
  if (after.code !== 0) throw new Error(after.line);
  return after.line;
}

export const shell = ([cmd, ...args], input) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', input, maxBuffer: 1 << 26 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr || r.error?.message || '' };
};

export async function main(opts, run = shell, env = process.env, root = ROOT) {
  if (opts.served) {
    const { code, line } = served(run);
    return { code, line };
  }
  try {
    if (opts.tag) return { code: 0, line: await tag(run) };
    if (!opts.stamp) {
      const n = next(run);
      return { code: 0, line: `version: ${n.version} (${n.level} since ${n.base})` };
    }
    const data = stamp(run, env.RELEASE === 'true');
    mkdirSync(join(root, 'static'), { recursive: true });
    writeFileSync(join(root, 'static/version.json'), `${JSON.stringify(data, null, 2)}\n`);
    return { code: 0, line: `version: ${data.version ? `${data.version} at ${data.revision.slice(0, 8)}` : 'unreleased build'}` };
  } catch (e) {
    return { code: 1, line: `✗ version: ${e.message}` };
  }
}

if (process.argv[1] === import.meta.filename) {
  const { code, line } = await main(cliArgs({ '--stamp': true, '--tag': true, '--served': true }));
  console[code ? 'error' : 'log'](line);
  process.exitCode = code;
}
