#!/usr/bin/env node
// Proves in a real browser what the local Majordomus UI does with this repository's intents (issue
// I0004). It clones HEAD into a scratch directory, serves the clone with the local majordomus and
// drives its UI with Playwright, so nothing it writes reaches this repository:
//   shows     /ui/idd lists every intent the API lists, each with its derived stage; each has at
//             least one milestone and a stage past declared
//   move      the move panel of one open issue makes its next move as an execution (start for a
//             ready issue, else verify for an active one; the confirm is accepted); the execution
//             must reach a final state, and its outcome is printed. When every issue is done, the
//             clone gets one probe issue under an intent's milestone, so there is always a move
//   propose   the cockpit's intents.propose form writes a new intent, and /ui/idd then shows it
// Then it measures what the UI still cannot do and prints each as a gap (not a failure); the gaps
// are routed to Majordomus, never built here (https://github.com/korczis/prismatic-majordomus/issues/3436).
//
// usage: node scripts/check-local-ui.mjs    exit 0 every check holds, 1 one fails,
//                                           12 could not tell (no majordomus or no browser)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';

cliArgs({});
const require = createRequire(join(ROOT, 'package.json'));
const PROBE = 'ui-check-probe';

const unknown = (why) => { console.log(`local-ui: could not tell: ${why}`); process.exit(12); };
if (spawnSync('majordomus', ['--version'], { encoding: 'utf8' }).status !== 0) unknown('majordomus is not on PATH');
let chromium;
try { ({ chromium } = require(process.env.PLAYWRIGHT || 'playwright-core')); } catch { unknown('playwright-core is not installed'); }

const freePort = () => new Promise((done) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); });
});
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const dir = mkdtempSync(join(tmpdir(), 'local-ui-'));
const clone = join(dir, 'repo');
const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
spawnSync('git', ['clone', '--quiet', '--shared', '--no-checkout', ROOT, clone]);
spawnSync('git', ['checkout', '--quiet', head], { cwd: clone });
// A ready issue in the clone only, under the first milestone an intent names, so the move check
// does not depend on the real plan having open work.
function probeIssue(milestone) {
  return ['id: "I9999"', `milestone: ${milestone}`, 'title: "Probe issue of the local UI check"', 'slug: "local-ui-probe"',
    'priority: "p3"', 'profile: "implementation"', 'objective: "Exists only in the scratch clone of scripts/check-local-ui.mjs."',
    'why: "A move needs an open issue."', 'scope:', '  - "scripts"', 'depends_on: []', 'acceptance_criteria:', '  - "None."',
    'validation:', '  - "true"', 'evidence_required:', '  - "verified"', 'created_at: "2026-12-04"', ''].join('\n');
}
const intentsDir = join(clone, '.ai/repo/project/intents');
const named = existsSync(intentsDir) ? readdirSync(intentsDir).map((f) => readFileSync(join(intentsDir, f), 'utf8'))
  .map((t) => t.match(/^milestones:\s*\n-\s*(\S+)/m)?.[1]).find(Boolean) : undefined;
if (named) writeFileSync(join(clone, '.ai/repo/project/issues/I9999.yaml'), probeIssue(named));
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const server = spawn('majordomus', ['serve', '--repo', clone, '--port', String(port), '--idle', '300', '--discovery', 'filesystem'],
  { stdio: 'ignore', detached: true });
let browser;
const cleanup = async () => {
  await browser?.close().catch(() => {});
  try { process.kill(-server.pid); } catch { /* already gone */ }
  rmSync(dir, { recursive: true, force: true });
};

const api = async (path, init) => {
  const r = await fetch(`${base}${path}`, init);
  return r.json();
};

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const gaps = [];

try {
  let ready = false;
  for (let i = 0; i < 90 && !ready; i += 1) {
    ready = await fetch(`${base}/`).then((r) => r.ok, () => false);
    if (!ready) await sleep(1000);
  }
  if (!ready) { await cleanup(); unknown(`majordomus serve did not answer on ${base} within 90 s`); }
  try { browser = await chromium.launch(); } catch (e) { await cleanup(); unknown(`no browser: ${e.message.split('\n')[0]}`); }
  const page = await browser.newPage();
  page.on('dialog', (d) => d.accept());

  // shows: every intent the API derives, with its stage, on the intent workspace.
  const { intents } = await api('/api/v1/intents');
  check('the API lists at least one intent', intents.length > 0, `${intents.length} intent(s)`);
  await page.goto(`${base}/ui/idd`, { waitUntil: 'networkidle' });
  const rows = await page.locator('main tr').allInnerTexts();
  for (const intent of intents) {
    const row = rows.find((r) => r.includes(intent.id)) ?? '';
    check(`${intent.id}: /ui/idd shows it with its stage`, row.toLowerCase().includes(intent.stage), `stage ${intent.stage}`);
    check(`${intent.id}: has a milestone and a stage past declared`, intent.milestones.length > 0 && intent.stage !== 'declared',
      `${intent.milestones.length} milestone(s), stage ${intent.stage}`);
  }

  // move: one open issue that serves an intent, moved from its panel on that intent's workspace.
  const { issues } = await api('/api/v1/plan/issues');
  const moves = [['READY', 'start'], ['ACTIVE', 'verify']];
  // Only issues under an intent's milestone: the plan's first ready issue may serve none.
  const ownerOf = (issue) => intents.find((i) => i.milestones.some((m) => m.id === issue?.milestone));
  const serving = issues.filter(ownerOf);
  const pick = moves.map(([status, move]) => [serving.find((i) => i.status === status), move]).find(([i]) => i) ?? [];
  const [issue, move] = pick;
  const owner = ownerOf(issue);
  if (!issue) {
    check('the plan has an open issue that serves an intent', false, `${issues.length} issue(s), ${serving.length} under an intent, none of them ready or active`);
  } else {
    await page.goto(`${base}/ui/idd?intent=${owner.id}&issue=${issue.id}#move`, { waitUntil: 'networkidle' });
    const [started] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/executions/start'), { timeout: 15000 }),
      page.locator(`#move button[data-mj-move=${move}]`).click(),
    ]);
    const execution = await started.json();
    let final = execution;
    for (let i = 0; i < 60 && !['succeeded', 'failed', 'cancelled'].includes(final.state); i += 1) {
      await sleep(500);
      final = await api(`/api/v1/executions/get?id=${encodeURIComponent(execution.id)}`);
    }
    const outcome = final.state === 'succeeded' ? 'succeeded' : `${final.state}: ${final.error?.message ?? 'no reason given'}`;
    check(`${move} ${issue.id} from the UI reaches a final state`, ['succeeded', 'failed'].includes(final.state), `${execution.id} ${outcome}`);
    await page.waitForTimeout(3000);
    const panel = await page.locator('#move').innerText();
    const told = final.state === 'succeeded' ? true : panel.includes(final.error?.message ?? '\u0000');
    if (!told) gaps.push(`the move panel does not show why the move was refused (${outcome}); only /api/v1/executions/get does`);
  }

  // propose: the cockpit's generic form for intents.propose, then the workspace shows the new intent.
  await page.goto(`${base}/cockpit/capabilities/intents.propose`, { waitUntil: 'networkidle' });
  const form = page.locator('form.mj-runner');
  await form.locator('#mj-field-statement').fill('A probe intent written by the local UI check.');
  await form.locator('#mj-field-id').fill(PROBE);
  const [proposed] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/intents/propose'), { timeout: 15000 }),
    form.locator('button').filter({ hasText: /run/i }).first().click(),
  ]);
  const answer = await proposed.json();
  check('propose from the cockpit writes the intent', answer.id === PROBE && existsSync(join(clone, answer.path ?? '-')), answer.path ?? JSON.stringify(answer));
  await page.goto(`${base}/ui/idd?intent=${PROBE}`, { waitUntil: 'networkidle' });
  check('/ui/idd shows the proposed intent', (await page.locator('main').innerText()).includes(PROBE));

  // gaps: what the UI cannot do yet, measured on the pages themselves.
  await page.goto(`${base}/ui/idd${owner ? `?intent=${owner.id}` : ''}`, { waitUntil: 'networkidle' });
  const workspace = await page.locator('main').innerHTML();
  if (!/intents[./]propose/.test(workspace)) gaps.push('the intent workspace (/ui/idd) offers no way to propose an intent; only the cockpit form for intents.propose does');
  const underived = /NOT_DERIVABLE/i.test(await page.locator('main').innerText());
  if (underived) gaps.push(`satisfaction criteria of evidence type command show NOT_DERIVABLE on ${owner?.id}: the UI cannot run or show a criterion's command, so the verdict stays unknown`);
  const escaped = intents.filter((i) => /\\"/.test(i.statement));
  if (escaped.length) gaps.push(`the statement of ${escaped.map((i) => i.id).join(', ')} keeps a backslash before each quote from YAML's \\" escape`);
} catch (e) {
  check('the browser run finished', false, e.message.split('\n')[0]);
} finally {
  await cleanup();
}

for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
for (const g of gaps) console.log(`gap  ${g}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`local-ui: ${results.length} checks, ${failed} failed, ${gaps.length} gap(s) for Majordomus; ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
