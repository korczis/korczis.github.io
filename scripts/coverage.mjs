#!/usr/bin/env node
// New code is tested (rule project.new-code-tested): every line a change adds or modifies in the
// site's code must have run under the tests, or be exempt with a written reason. Judged:
//   static/js/**/*.js  (not vendor/)  by the browser audit's V8 coverage (audit-ui.mjs --coverage,
//                                     <dir>/browser.json: every page and interaction it drives)
//   scripts/**/*.mjs                  by Node's own V8 coverage of every process the gates and the
//                                     audit started (NODE_V8_COVERAGE=<dir>/node)
// A changed line is covered when any of its characters ran; blank lines, comments and lines of
// punctuation only are never judged. A script no test loaded is unread as a whole: every changed
// line of it is refused. A reading of another version of a file than the one on disk is refused.
// A function literal a script hands to the page (page.evaluate and the like) is compiled and run by
// the browser, never by Node: the audit finds each such function's text in its own source and
// records its block coverage as that script's browser reading, which counts with Node's. The audit's
// own scripts (scripts/audit-*.mjs) run only beside a browser: --no-browser leaves them, like
// static/js, to the full run and names them.
//
// The change is the diff (git diff -U0, plus untracked files whole) from a base: --changed <ref>,
// else COVERAGE_BASE when it names a commit (CI: the pull request's base, or the commit before the
// push), else the merge base with origin/master; where that is HEAD itself, HEAD when the working
// tree holds a change to the judged paths, else HEAD's first parent (master after a merge).
//
// Exemptions: data/coverage-exemptions.toml, one [[exempt]] per entry: file, optionally contains
// (only the lines holding that text), and reason (required). Every entry is listed with its reason
// in every run; one without a reason, for a file that is gone or text no longer in it, is refused.
//
// usage: node scripts/coverage.mjs --dir <dir> [--changed <ref>] [--no-browser]
//          --dir defaults to COVERAGE_DIR; npm run verify and CI's validate job make it, run the
//          gates under NODE_V8_COVERAGE=<dir>/node and the audit with --coverage <dir>/browser.json;
//          --no-browser leaves static/js and the audit's scripts (scripts/audit-*.mjs) to the full
//          run, naming each skipped file (verify --fast)
//        node scripts/coverage.mjs --self-test
//          proves the gate on a scratch repository: an added line no test ran is refused by file and
//          line, a covered change passes, exemptions need a reason and are listed, a missing or
//          stale reading is refused, a page function counts by the audit's reading (gate coverage-self)
// exit 0 pass, 1 a changed line no test ran or a problem with the readings, 2 usage
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';
import { INERT, lines, measuredLength, paint } from './lib/v8lines.mjs';

const opts = cliArgs({ '--dir': '<dir>', '--changed': '<ref>', '--no-browser': true, '--self-test': true });
const SELF = fileURLToPath(import.meta.url);
// COVERAGE_ROOT judges another repository with this script (the self-test's scratch repository).
const ROOT = realpathSync(process.env.COVERAGE_ROOT || join(dirname(SELF), '..'));
const TRUNK = 'origin/master';
const EXEMPTIONS = 'data/coverage-exemptions.toml';
const PATHS = ['static/js', 'scripts'];
const JUDGED = [
  { kind: 'browser', test: (f) => /^static\/js\/(?!vendor\/).+\.js$/.test(f) },
  { kind: 'node', test: (f) => /^scripts\/.+\.mjs$/.test(f) },
];
// The browser audit's own scripts: they run only beside a browser, in the full run.
const AUDIT = /^scripts\/audit-[\w-]+\.mjs$/;
const kindOf = (file) => JUDGED.find((j) => j.test(file))?.kind ?? null;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function usage(message) {
  process.stderr.write(`coverage.mjs: ${message}; run with --help\n`);
  process.exit(2);
}

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 });
  } catch {
    return null;
  }
}
const commit = (ref) => git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])?.trim() || null;

// The commit the change is measured from, and why that one.
function base() {
  if (opts.changed) {
    const ref = commit(opts.changed);
    if (!ref) usage(`--changed ${opts.changed} names no commit`);
    return { ref, why: `--changed ${opts.changed}` };
  }
  const env = process.env.COVERAGE_BASE && commit(process.env.COVERAGE_BASE);
  if (env) return { ref: env, why: 'COVERAGE_BASE' };
  const head = commit('HEAD');
  const mb = git(['merge-base', TRUNK, 'HEAD'])?.trim() || null;
  if (mb && mb !== head) return { ref: mb, why: `the merge base with ${TRUNK}` };
  if (mb && git(['status', '--porcelain', '--', ...PATHS])?.trim()) return { ref: head, why: 'HEAD (the working tree holds the change)' };
  const parent = commit('HEAD^1');
  return parent ? { ref: parent, why: `HEAD's first parent (HEAD is on ${TRUNK})` } : null;
}

// File -> the line numbers (1-based, in the working tree) the change adds or modifies.
function changedLines(from) {
  const out = new Map();
  const diff = git(['diff', '-U0', '--no-color', '--no-ext-diff', from, '--', ...PATHS]);
  // A diff git could not make is no reading, never "nothing changed".
  if (diff === null) throw new Error(`git diff from ${from} failed`);
  let file = null;
  for (const line of diff.split('\n')) {
    const target = /^\+\+\+ (?:b\/(.+)|\/dev\/null)$/.exec(line);
    if (target) { file = target[1] ?? null; continue; }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk || !file) continue;
    const set = out.get(file) ?? new Set();
    for (let i = 0; i < Number(hunk[2] ?? 1); i += 1) set.add(Number(hunk[1]) + i);
    out.set(file, set);
  }
  for (const file of (git(['ls-files', '--others', '--exclude-standard', '--', ...PATHS]) ?? '').split('\n').filter(Boolean)) {
    const n = readFileSync(join(ROOT, file), 'utf8').split('\n').length;
    out.set(file, new Set(Array.from({ length: n }, (_, i) => i + 1)));
  }
  return out;
}

// The exemptions, each checked: a reason, a file that exists, text that is still in it.
function exemptions() {
  const file = join(ROOT, EXEMPTIONS);
  if (!existsSync(file)) return { entries: [], problems: [] };
  const problems = [];
  let data;
  try {
    data = parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { entries: [], problems: [`${EXEMPTIONS}: ${error.message.split('\n')[0]}`] };
  }
  const entries = (data.exempt ?? []).map((e, i) => ({ ...e, at: `${EXEMPTIONS} [[exempt]] #${i + 1}`, used: 0 }));
  for (const e of entries) {
    const unknown = Object.keys(e).filter((k) => !['file', 'contains', 'reason', 'at', 'used'].includes(k));
    if (unknown.length) problems.push(`${e.at}: unknown key ${unknown.join(', ')} (file, contains, reason)`);
    if (typeof e.reason !== 'string' || e.reason.trim().length < 12) problems.push(`${e.at}: no written reason (reason = "...", a sentence)`);
    if (typeof e.file !== 'string' || !existsSync(join(ROOT, e.file))) problems.push(`${e.at}: file ${e.file} does not exist: remove the entry`);
    else if (e.contains !== undefined && !readFileSync(join(ROOT, e.file), 'utf8').includes(e.contains)) {
      problems.push(`${e.at}: ${e.file} no longer contains ${JSON.stringify(e.contains)}: remove or correct the entry`);
    }
  }
  return { entries, problems };
}

// File -> { covered, uncovered } from Node's coverage files: every process's painting merged.
function nodeReading(dir) {
  const painted = new Map();
  const prefix = `${pathToFileURL(ROOT).href}/scripts/`;
  let processes = 0;
  for (const name of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.json')) : []) {
    let data;
    try { data = JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch { continue; }
    processes += 1;
    for (const entry of data.result ?? []) {
      if (!entry.url?.startsWith(prefix)) continue;
      const file = relative(ROOT, fileURLToPath(entry.url));
      if (kindOf(file) !== 'node' || !existsSync(join(ROOT, file))) continue;
      const source = painted.get(file)?.source ?? readFileSync(join(ROOT, file), 'utf8');
      if (measuredLength(entry.functions) !== source.length) {
        painted.set(file, { source, state: painted.get(file)?.state ?? paint(source, []), stale: true });
        continue;
      }
      const was = painted.get(file);
      painted.set(file, { source, state: paint(source, entry.functions, was?.state), stale: was?.stale ?? false });
    }
  }
  const out = new Map();
  for (const [file, { source, state, stale }] of painted) out.set(file, { ...lines(source, state), stale });
  return { files: out, processes };
}

// A script's Node reading and the audit's reading of the functions it hands to the page: a line is
// covered when either ran it.
function merged(a, b) {
  const covered = new Set([...(a?.covered ?? []), ...b.covered]);
  const uncovered = [...new Set([...(a?.uncovered ?? []), ...b.uncovered])].filter((n) => !covered.has(n));
  return { covered: [...covered], uncovered };
}

function judge() {
  const dir = opts.dir || process.env.COVERAGE_DIR;
  if (!dir) usage('no coverage directory: --dir <dir> or COVERAGE_DIR (npm run verify makes one)');
  const from = base();
  if (!from) {
    console.error(`coverage: no base to measure the change from (no ${TRUNK}, no parent)`);
    process.exit(1);
  }
  const problems = [];
  const node = nodeReading(join(dir, 'node'));
  if (!node.processes) problems.push(`no Node reading in ${join(dir, 'node')}: run the gates with NODE_V8_COVERAGE=${join(dir, 'node')}`);
  const browserFile = join(dir, 'browser.json');
  const browser = !opts.noBrowser && existsSync(browserFile) ? JSON.parse(readFileSync(browserFile, 'utf8')) : null;
  const { entries, problems: bad } = exemptions();
  problems.push(...bad);
  const changed = changedLines(from.ref);
  const listed = [];
  const missing = [];
  const skipped = [];
  let executable = 0;
  let ran = 0;
  for (const [file, set] of [...changed].sort(([a], [b]) => a.localeCompare(b))) {
    const kind = kindOf(file);
    if (!kind || !existsSync(join(ROOT, file))) continue;
    if (opts.noBrowser && (kind === 'browser' || AUDIT.test(file))) { skipped.push(file); continue; }
    const source = readFileSync(join(ROOT, file), 'utf8');
    const text = source.split('\n');
    let reading = null;
    if (kind === 'node') {
      reading = node.files.get(file) ?? null;
      if (reading?.stale) problems.push(`${file}: the Node reading is of another version of the file: run the gates again`);
      // A function the script hands to the page runs in the browser: the audit reads it there.
      const page = browser?.files?.[file];
      if (page && page.sha256 !== sha256(source)) problems.push(`${file}: the browser reading is of another version of the file: run the audit again`);
      else if (page) reading = merged(reading, page);
    } else if (!browser) {
      problems.push(`${file}: no browser reading (${browserFile}): run the audit with --coverage ${browserFile}`);
      continue;
    } else {
      reading = browser.files?.[file] ?? null;
      if (reading && reading.sha256 !== sha256(source)) problems.push(`${file}: the browser reading is of another version of the file: run the audit again`);
    }
    // A script no test loaded: every executable line of it is unread.
    const uncovered = new Set(reading ? reading.uncovered : text.flatMap((t, i) => (INERT.test(t) ? [] : [i + 1])));
    const covered = new Set(reading ? reading.covered : []);
    for (const n of [...set].sort((a, b) => a - b)) {
      if (covered.has(n)) { executable += 1; ran += 1; continue; }
      if (!uncovered.has(n)) continue;
      executable += 1;
      const exempt = entries.find((e) => e.file === file && (e.contains === undefined || text[n - 1].includes(e.contains)));
      const code = text[n - 1].trim().slice(0, 90);
      if (exempt) {
        exempt.used += 1;
        listed.push(`${file}:${n}: exempt (${exempt.reason.trim()}): ${code}`);
      } else {
        missing.push(`${file}:${n}: ${reading ? 'never ran under the tests' : `never loaded by any test (${kind})`}: ${code}`);
      }
    }
  }
  console.log(`coverage: changes since ${from.ref.slice(0, 12)} (${from.why}); readings: ${node.files.size} script(s) from ${node.processes} Node process(es), `
    + `${opts.noBrowser ? 'browser skipped (--no-browser)' : `${Object.keys(browser?.files ?? {}).length} browser script(s)`}`);
  console.log(`exemptions (${EXEMPTIONS}): ${entries.length}`);
  for (const e of entries) console.log(`  ${e.file}${e.contains === undefined ? '' : ` [${JSON.stringify(e.contains)}]`}: ${e.reason?.trim?.() ?? ''} (${e.used} changed line(s) this run)`);
  for (const f of skipped) console.log(`skipped ${f}: ${AUDIT.test(f) ? 'runs only under the browser audit' : 'no browser reading here'} (--no-browser); npm run verify and CI judge it`);
  for (const l of listed) console.log(`exempt  ${l}`);
  for (const m of missing) console.error(`missing ${m}`);
  for (const p of problems) console.error(`problem ${p}`);
  const verdict = missing.length || problems.length ? 'FAIL' : 'PASS';
  console.log(`coverage: ${executable} changed executable line(s) in ${changed.size} file(s): ${ran} ran, ${listed.length} exempt with a reason, `
    + `${missing.length} never ran, ${problems.length} problem(s), ${verdict}`);
  process.exit(verdict === 'PASS' ? 0 : 1);
}

// --- self-test: the gate proven against the change it must refuse ---------------------------------
function selfTest() {
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'coverage-self-')));
  const repo = join(work, 'repo');
  const cov = join(work, 'cov');
  // A hook exports GIT_DIR and friends: the scratch repository must never act on the calling one.
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && k !== 'COVERAGE_BASE' && k !== 'COVERAGE_DIR'));
  const failures = [];
  let passed = 0;
  const write = (rel, text) => { mkdirSync(dirname(join(repo, rel)), { recursive: true }); writeFileSync(join(repo, rel), text); };
  const g = (...args) => {
    const r = spawnSync('git', args, { cwd: repo, env: clean, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  // Node's real coverage of the fixture script, recorded the way the gates record theirs: two
  // processes, so their paintings merge as every gate's do.
  const record = (...rels) => {
    rmSync(join(cov, 'node'), { recursive: true, force: true });
    for (const rel of rels) for (let i = 0; i < 2; i += 1) spawnSync(process.execPath, [rel], { cwd: repo, env: { ...clean, NODE_V8_COVERAGE: join(cov, 'node') }, stdio: 'ignore' });
  };
  const reading = (files) => writeFileSync(join(cov, 'browser.json'), JSON.stringify({ schema: 'korczis-hub-coverage-browser/v1', files }));
  const browserOf = (rel, covered, uncovered) => ({ [rel]: { sha256: sha256(readFileSync(join(repo, rel), 'utf8')), covered, uncovered } });
  // The real script from its real path, so its own lines count under the outer NODE_V8_COVERAGE.
  const run = (args = [], env = {}) => {
    const r = spawnSync(process.execPath, [SELF, '--dir', cov, ...args], { cwd: repo, env: { ...clean, COVERAGE_ROOT: repo, ...env }, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const expect = (what, r, status, ...texts) => {
    // A text that starts with ! must not be in the output.
    const absent = texts.filter((t) => (t.startsWith('!') ? r.out.includes(t.slice(1)) : !r.out.includes(t)));
    if (r.status === status && !absent.length) { passed += 1; console.log(`ok   ${what}`); return; }
    failures.push(`${what}: exit ${r.status} (expected ${status})${absent.length ? `, missing ${absent.map((t) => JSON.stringify(t)).join(', ')}` : ''}\n${r.out}`);
  };
  try {
    const OLD = 'export function old() {\n  return 1;\n}\nold();\n';
    const APP = 'function old() {\n  return 1;\n}\nold();\n';
    write('scripts/tool.mjs', OLD);
    write('static/js/app.js', APP);
    write('static/js/vendor/lib.js', 'var vendored = 1;\n');
    g('init', '-q', '-b', 'master');
    g('config', 'user.email', 'self-test@example.invalid');
    g('config', 'user.name', 'self-test');
    g('add', '-A');
    g('commit', '-qm', 'base');
    mkdirSync(cov, { recursive: true });
    expect('a repository with nothing to diff against is refused, never judged against nothing', run(), 1, 'no base to measure the change from');
    g('update-ref', 'refs/remotes/origin/master', 'HEAD');

    // The change: a function no test calls (lines 5-7 of the script, line 5 of the page script).
    write('scripts/tool.mjs', `${OLD}export function added() {\n  return 2;\n}\n`);
    write('static/js/app.js', `${APP}function added() { return 2; }\n`);
    write('static/js/vendor/lib.js', 'var vendored = 2;\n');
    record('scripts/tool.mjs');
    reading(browserOf('static/js/app.js', [1, 2, 4], [5]));
    expect('an added line no test ran is refused, by file and line (Node and browser)', run(), 1,
      'scripts/tool.mjs:6: never ran under the tests: return 2;', 'static/js/app.js:5: never ran under the tests', 'HEAD (the working tree holds the change)');
    expect('vendored scripts are never judged', run(), 1, '!vendor/lib.js:');

    // Every changed line ran: accepted.
    write('scripts/tool.mjs', `${OLD}export function added() {\n  return 2;\n}\nadded();\n`);
    record('scripts/tool.mjs');
    reading(browserOf('static/js/app.js', [1, 2, 4, 5], []));
    expect('a change whose every line ran passes', run(), 0, ' 0 never ran, 0 problem(s), PASS');

    // A reading of another version of a file than the one on disk is refused.
    write('scripts/tool.mjs', `${OLD}export function added() {\n  return 2;\n}\nadded(); // edited\n`);
    expect('a Node reading of another version is refused', run(), 1, 'the Node reading is of another version');
    record('scripts/tool.mjs');
    write('static/js/app.js', `${APP}function added() { return 3; }\n`);
    expect('a browser reading of another version is refused', run(), 1, 'the browser reading is of another version');
    reading(browserOf('static/js/app.js', [1, 2, 4], [5]));

    // An exemption with a reason is listed with it; without one, or stale, it is refused.
    write('data/coverage-exemptions.toml', '[[exempt]]\nfile = "static/js/app.js"\ncontains = "return 3"\nreason = "only a printer reaches it"\n');
    expect('an exemption with a reason passes and is listed with it', run(), 0,
      'static/js/app.js:5: exempt (only a printer reaches it)', 'exemptions (data/coverage-exemptions.toml): 1', '(1 changed line(s) this run)');
    write('data/coverage-exemptions.toml', '[[exempt]]\nfile = "static/js/app.js"\ncontains = "return 3"\nreason = ""\n');
    expect('an exemption without a reason is refused', run(), 1, 'no written reason');
    write('data/coverage-exemptions.toml', '[[exempt]]\nfile = "static/js/gone.js"\nreason = "a file that left the tree"\n'
      + '[[exempt]]\nfile = "static/js/app.js"\ncontains = "return 4"\nreason = "text that left the file"\nline = 3\n');
    expect('a stale exemption is refused', run(), 1, 'static/js/gone.js does not exist', 'no longer contains "return 4"', 'unknown key line');
    write('data/coverage-exemptions.toml', '[[exempt]\n');
    expect('an exemptions file that does not parse is refused', run(), 1, 'data/coverage-exemptions.toml:');
    rmSync(join(repo, 'data'), { recursive: true });
    reading(browserOf('static/js/app.js', [1, 2, 4, 5], []));

    // A missing reading is refused; --no-browser names the page scripts it leaves to the full run.
    rmSync(join(cov, 'browser.json'));
    expect('a missing browser reading is refused', run(), 1, 'static/js/app.js: no browser reading');
    expect('--no-browser names what it skips and judges the rest', run(['--no-browser']), 0, 'skipped static/js/app.js', 'browser skipped');
    rmSync(join(cov, 'node'), { recursive: true });
    expect('a missing Node reading is refused', run(['--no-browser']), 1, 'no Node reading');
    record('scripts/tool.mjs');
    reading(browserOf('static/js/app.js', [1, 2, 4, 5], []));

    // A new script no test loaded is unread as a whole.
    write('scripts/lib/new.mjs', '// a helper\nexport const unused = () => 1;\n');
    expect('a new script no test loaded is refused', run(), 1, 'scripts/lib/new.mjs:2: never loaded by any test (node)');
    rmSync(join(repo, 'scripts/lib'), { recursive: true });

    // A function a script hands to the page runs in the browser: the audit's reading of that script
    // counts with Node's, and --no-browser leaves the audit's scripts to the full run.
    write('scripts/audit-page.mjs', 'const page = { evaluate: () => 0 };\npage.evaluate(() => {\n  return document.title;\n});\n');
    record('scripts/tool.mjs', 'scripts/audit-page.mjs');
    const app = browserOf('static/js/app.js', [1, 2, 4, 5], []);
    expect('a page function Node never ran is refused without the audit\'s reading', run(), 1, 'scripts/audit-page.mjs:3: never ran under the tests: return document.title;');
    reading({ ...app, ...browserOf('scripts/audit-page.mjs', [2, 3], []) });
    expect('a page function the audit ran in the browser passes', run(), 0, ' 0 never ran, 0 problem(s), PASS');
    expect('--no-browser leaves the audit\'s scripts to the full run', run(['--no-browser']), 0, 'skipped scripts/audit-page.mjs: runs only under the browser audit');
    reading({ ...app, 'scripts/audit-page.mjs': { covered: [2, 3], uncovered: [], sha256: sha256('another version') } });
    expect('a browser reading of another version of a script is refused', run(), 1, 'scripts/audit-page.mjs: the browser reading is of another version');
    rmSync(join(repo, 'scripts/audit-page.mjs'));
    record('scripts/tool.mjs');
    reading(app);

    // Committed on a branch: the base is the merge base with origin/master, whatever the tree.
    g('checkout', '-qb', 'feature/x');
    g('add', '-A');
    g('commit', '-qm', 'change');
    expect('a committed branch is judged from its merge base', run(), 0, 'the merge base with origin/master');
    expect('--changed names the base', run(['--changed', 'HEAD']), 0, '--changed HEAD', '0 changed executable line(s)');
    expect('--changed refuses a ref that names no commit', run(['--changed', 'nowhere']), 2, '--changed nowhere names no commit');
    expect('COVERAGE_BASE names the base (CI)', run([], { COVERAGE_BASE: g('rev-parse', 'HEAD') }), 0, '(COVERAGE_BASE)');
    // master after the merge: HEAD is on origin/master and clean, so its first parent is the base.
    g('update-ref', 'refs/remotes/origin/master', 'HEAD');
    expect('on master the change is the last commit', run(), 0, "HEAD's first parent");
    expect('no coverage directory is a usage error', run(['--dir', '']), 2, 'no coverage directory');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  for (const f of failures) console.error(`✗ ${f}`);
  console.log(`coverage self-test: ${passed} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
}

if (opts.selfTest) selfTest();
else judge();
