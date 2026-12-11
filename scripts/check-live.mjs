#!/usr/bin/env node
// Every live project, reached as a reader reaches it, in a real browser (Playwright). For each live
// project in data/projects.toml the hub's own work page of it (content/work/<slug>.md, by its
// `repo`) is opened on BASE_URL (production unless set), the link to the live site is found among
// the links a reader sees and clicked, and the site must answer 2xx/3xx and, as HTML, render a
// body. Where it serves revision.txt (40 hex digits), that commit is compared with the head of the
// project's default branch, read with `git ls-remote` (the git protocol, no GitHub API quota):
// equal is current. Only a commit that differs is judged by scripts/deployed.mjs over GitHub's API
// (deploying within its grace, stale or unknown), so a run where every site serves its trunk makes
// no API call. The Majordomus build, which has no work page, is opened directly. The snapshot
// records the status at refresh time; this is the check that it still holds.
//
// usage: node scripts/check-live.mjs           exit 1 when a live project is unreachable from the
//                                              hub or does not answer (pages.yml, after every
//                                              deploy: another project's late deploy never turns
//                                              the hub's own verification red)
//        node scripts/check-live.mjs --commits also exit 1 when a served commit is stale or
//                                              unknown (monitor.yml, daily, beside deployed.mjs)
// BASE_URL   the hub to start from (default: zola.toml base_url, production)
// GITHUB_TOKEN or GH_TOKEN, when set, authenticates the API calls of a commit that differs; it is
// never sent to a live site and never stored.
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { parse } from 'smol-toml';
import { ROOT, identity } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';
import { FAILING, api, inspect, servedSha } from './deployed.mjs';

const opts = cliArgs({ '--commits': true });

const require = createRequire(join(ROOT, 'package.json'));
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const me = identity();
const BASE = (process.env.BASE_URL || `${me.base}/`).replace(/\/?$/, '/');
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const catalogue = parse(readFileSync(join(ROOT, 'data/projects.toml'), 'utf8'));
const live = catalogue.projects.filter((p) => p.url);

// The work page of every repository, from the content tree the site is built from.
const workDir = join(ROOT, 'content/work');
const pageOf = new Map(readdirSync(workDir).filter((f) => /^[^.]+\.md$/.test(f) && f !== '_index.md')
  .map((f) => [readFileSync(join(workDir, f), 'utf8').match(/^repo = "([^"]+)"/m)?.[1], f.replace(/\.md$/, '')])
  .filter(([repo]) => repo));

// The head of a repository's default branch over the git protocol (HEAD), or null.
async function trunkHead(repo) {
  try {
    const { stdout } = await promisify(execFile)('git', ['ls-remote', `${me.githubUrl}/${repo}`, 'HEAD'], { timeout: 30000 });
    return stdout.match(/^([0-9a-f]{40})\tHEAD$/m)?.[1] ?? null;
  } catch {
    return null;
  }
}

const bare = (url) => url.replace(/\/$/, '');
const short = (text) => (text.length > 60 ? `${text.slice(0, 57)}...` : text);

// The site the page now shows: its status, what it rendered and its served commit with the
// deployed verdict.
async function judgeSite(page, response, p) {
  const status = response?.status() ?? 0;
  if (status < 200 || status >= 400) return { ok: false, detail: `HTTP ${status}` };
  await page.waitForLoadState('load', { timeout: 30000 }).catch(() => {});
  const type = (await response.headerValue('content-type')) ?? '';
  const parts = [`HTTP ${status}`];
  if (type.includes('html')) {
    const elements = await page.evaluate(() => document.body?.childElementCount ?? 0);
    if (!elements) return { ok: false, detail: `HTTP ${status}, an empty page` };
    const title = (await page.title()).trim();
    parts.push(title ? `"${short(title)}"` : `untitled, ${elements} elements`);
  } else {
    parts.push(type.split(';')[0] || 'no content type');
  }
  if (!p.repo) return { ok: true, detail: parts.join(', ') };
  // revision.txt through the browser's own request context: what this reader would be served.
  const viaBrowser = async (href) => {
    const r = await page.request.get(href, { timeout: 20000 });
    return { ok: r.ok(), status: r.status(), text: () => r.text() };
  };
  const served = await servedSha(viaBrowser, p.url, new Date().toISOString());
  if (!served) return { ok: true, detail: `${parts.join(', ')}, no revision.txt` };
  const head = await trunkHead(p.repo);
  if (head === served) return { ok: true, detail: `${parts.join(', ')}, current: serves ${served.slice(0, 8)} (revision.txt), the trunk's head (git ls-remote)` };
  try {
    const now = new Date().toISOString();
    const verdict = await inspect((path) => api(fetch, token, path), me.github, p.repo, now, served);
    const ok = !opts.commits || !FAILING.includes(verdict.state);
    return { ok, detail: `${parts.join(', ')}, ${verdict.state}: ${verdict.detail}` };
  } catch (e) {
    return { ok: !opts.commits, detail: `${parts.join(', ')}, serves ${served.slice(0, 8)}, unknown: ${e.message}` };
  }
}

async function check(context, p) {
  const page = await context.newPage();
  try {
    const slug = p.repo ? pageOf.get(p.repo) : null;
    if (p.repo && !slug) return { ok: false, detail: `no work page in content/work/ for ${p.repo}` };
    if (!slug) return await judgeSite(page, await page.goto(p.url, { timeout: 30000 }).catch(() => null), p);
    const hub = `${BASE}work/${slug}/`;
    const start = await page.goto(hub, { timeout: 30000 }).catch(() => null);
    if (!start?.ok()) return { ok: false, detail: `the hub's ${hub} answered ${start?.status() ?? 'nothing'}` };
    // The first link a reader sees that leads to the live site in this tab.
    let link = null;
    for (const a of await page.locator('a[href]:visible:not([target="_blank"])').all()) {
      if (bare((await a.getAttribute('href')) ?? '') === bare(p.url)) { link = a; break; }
    }
    if (!link) return { ok: false, detail: `${hub} shows no link to ${p.url}` };
    const isPage = (r) => r.request().isNavigationRequest() && r.frame() === page.mainFrame();
    const navigation = page.waitForResponse(isPage, { timeout: 30000 }).catch(() => null);
    await link.click();
    const result = await judgeSite(page, await navigation, p);
    return { ...result, detail: `from /work/${slug}/, ${result.detail}` };
  } catch (e) {
    return { ok: false, detail: e.message.split('\n')[0] };
  } finally {
    await page.close().catch(() => {});
  }
}

const targets = [...live];
if (me.majordomusBuild) targets.push({ name: 'Majordomus build', url: me.majordomusBuild });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const rows = [];
// Four at a time: a bounded load on the hub and on GitHub's API, in a run of about a minute.
const queue = [...targets];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let p = queue.shift(); p; p = queue.shift()) rows.push({ p, ...(await check(context, p)) });
}));
await browser.close();

rows.sort((a, b) => targets.indexOf(a.p) - targets.indexOf(b.p));
for (const { p, ok, detail } of rows) console.log(`${ok ? 'ok  ' : 'FAIL'} ${p.name} ${p.url} - ${detail}`);
const failed = rows.filter((r) => !r.ok).length;
const judged = opts.commits ? ', served commits judged' : '';
console.log(`live: ${targets.length - failed}/${targets.length} reached from ${BASE} in a browser${judged}, ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
