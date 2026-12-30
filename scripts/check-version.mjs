#!/usr/bin/env node
// Tests of scripts/version.mjs (gate version-lib): the version of real histories in scratch
// repositories, every state of production on recorded answers, and the wiring that makes a landing
// tag itself, read from the workflows and then broken one way at a time. Needs the binary:
// node scripts/build-core.mjs --native.
//
// usage: node --test scripts/check-version.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { scratchEnv } from './lib/scratch.mjs';
import { main, next, served, shell, stamp, tag } from './version.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();
const ROOT = join(import.meta.dirname, '..');
const scratch = mkdtempSync(join(tmpdir(), 'version-'));
after(() => rmSync(scratch, { recursive: true }));

// A git of its own: no variable or setting of the caller's repository reaches it.
const env = scratchEnv({ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' });
const inside = (dir) => ([cmd, ...args], input) => {
  const r = spawnSync(cmd, args, { cwd: dir, env, input, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
function repository(name, ...steps) {
  const dir = join(scratch, name);
  const run = inside(scratch);
  assert.equal(run(['git', 'init', '-q', '-b', 'master', dir]).status, 0);
  const git = (...args) => {
    const r = inside(dir)(['git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args]);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  for (const s of steps) {
    if (/^v[\d.]+$/.test(s)) git('tag', '-a', s, '-m', s);
    else git('commit', '-q', '--allow-empty', '-m', s);
  }
  return { dir, git, run: inside(dir) };
}

test('the version is the last tag raised by the commits since, by number and not by text', () => {
  const r = repository('line', 'feat: a', 'v1.9.0', 'v1.10.0', 'chore(data): refresh');
  assert.deepEqual([next(r.run).version, next(r.run).level], ['1.10.0', 'none']);
  r.git('commit', '-q', '--allow-empty', '-m', 'fix: b\n\nMore about it.');
  assert.equal(next(r.run).version, '1.10.1');
  r.git('commit', '-q', '--allow-empty', '-m', 'feat: c');
  r.git('commit', '-q', '--allow-empty', '-m', 'chore(data): refresh');
  assert.deepEqual(next(r.run), { base: '1.10.0', level: 'minor', version: '1.11.0', revision: r.git('rev-parse', 'HEAD') });
  r.git('tag', '-a', 'v1.11.0', '-m', 'x');
  assert.deepEqual([next(r.run).version, next(r.run).level], ['1.11.0', 'none'], 'a second run of a tagged commit keeps its version');
});

test('a feature inside a merged branch counts', () => {
  const r = repository('merge', 'feat: a', 'v1.0.0');
  r.git('checkout', '-q', '-b', 'side');
  r.git('commit', '-q', '--allow-empty', '-m', 'feat: b');
  r.git('checkout', '-q', 'master');
  r.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #1 from x/side', 'side');
  assert.equal(next(r.run).version, '1.1.0');
});

test('an old commit, a line without a tag and a shallow clone are refused', () => {
  const r = repository('old', 'feat: a', 'v1.0.0', 'feat: b', 'v1.1.0');
  r.git('checkout', '-q', 'HEAD~1');
  assert.throws(() => next(r.run), /v1\.1\.0 is released and this commit does not contain it/);
  assert.throws(() => next(repository('bare', 'feat: a').run), /no tag/);
  assert.equal(inside(scratch)(['git', 'clone', '-q', '--depth', '1', `file://${r.dir}`, join(scratch, 'shallow')]).status, 0);
  assert.throws(() => next(inside(join(scratch, 'shallow'))), /shallow/);
  assert.throws(() => next(inside(scratch)), /git rev-parse/);
});

test('only a build that releases names a version', () => {
  const r = repository('stamp', 'feat: a', 'v1.0.0', 'fix: b');
  assert.deepEqual(stamp(r.run, false), { schema: 'korczis-hub-version/v1', version: null, level: null, revision: null });
  assert.equal(stamp(r.run, true).version, '1.0.1');
});

// Production by what it answers; a case overrides the answers it is about.
const HEAD = 'a'.repeat(40);
const ok = (stdout = '') => ({ status: 0, stdout });
const live = (over = {}) => ok(JSON.stringify({ version: '1.10.0', level: 'minor', revision: HEAD, ...over }));
const replay = (over = {}, calls = []) => (argv) => {
  const line = argv.join(' ');
  calls.push(line);
  const answers = { 'version.json': live(), 'curl': ok('<a data-version="1.10.0">'), 'ls-remote': ok(`${HEAD}\trefs/tags/v1.10.0^{}\n`), 'rev-parse': ok(`${HEAD}\n`), 'tag -a': ok(), push: ok(), ...over };
  const answer = answers[['version.json', 'curl', 'ls-remote', 'rev-parse', 'tag -a', 'push'].find((k) => line.includes(k))];
  return typeof answer === 'function' ? answer() : answer;
};
const OTHER = 'b'.repeat(40);
for (const [name, over, code] of [
  ['tagged on the served commit', {}, 0],
  ['a data landing keeps the version of an earlier commit', { 'version.json': live({ level: 'none' }), 'ls-remote': ok(`${OTHER}\tx`) }, 0],
  ['no version.json', { 'version.json': { status: 22, stdout: '', stderr: 'curl: (22) The requested URL returned error: 404' } }, 10],
  ['the reader is rate-limited', { 'version.json': { status: 22, stdout: '', stderr: 'curl: (22) The requested URL returned error: 429' } }, 12],
  ['production is down', { 'version.json': { status: 28, stdout: '' } }, 12],
  ['a page instead of JSON', { 'version.json': ok('<html>') }, 12],
  ['an unreleased build', { 'version.json': live({ version: null, revision: null }) }, 10],
  ['a revision that is no commit', { 'version.json': live({ revision: 'x' }) }, 10],
  ['the home page does not answer', { curl: { status: 22, stdout: '' } }, 12],
  ['the footer shows another version', { curl: ok('<a data-version="1.9.0">') }, 10],
  ['the remote does not answer', { 'ls-remote': { status: 128, stdout: '' } }, 12],
  ['no such tag', { 'ls-remote': ok() }, 10],
  ['the tag is on another commit', { 'ls-remote': ok(`${OTHER}\tx`) }, 10],
]) test(`served: ${name} is ${code}`, () => assert.equal(served(replay(over)).code, code));

const wait = async () => {};
test('a landing is tagged once production serves it, on that commit, and pushed by name', async () => {
  const calls = [];
  let asked = 0;
  let tagged = false;
  const run = replay({
    'version.json': () => live({ revision: (asked += 1) < 3 ? OTHER : HEAD }),
    'ls-remote': () => ok(tagged ? `${HEAD}\tx` : ''),
    push: () => { tagged = true; return ok(); },
  }, calls);
  assert.match(await tag(run, { wait }), /^released: production serves aaaaaaaa as v1\.10\.0/);
  assert.ok(calls.some((c) => c.includes('tag -a v1.10.0') && c.endsWith(HEAD)));
  assert.equal(calls.filter((c) => c.includes('push')).join(), 'git push origin refs/tags/v1.10.0');
});
test('a second run tags nothing', async () => {
  const calls = [];
  await tag(replay({}, calls), { wait });
  assert.ok(!calls.some((c) => c.includes('tag -a')));
});
for (const [name, over, why] of [
  ['production never serves the commit', { 'version.json': live({ revision: OTHER }) }, /does not serve aaaaaaaa/],
  ['the number is another commit\'s', { 'ls-remote': ok(`${OTHER}\tx`) }, /v1\.10\.0 is the tag of bbbbbbbb/],
  ['a data landing whose version has no tag', { 'version.json': live({ level: 'none' }), 'ls-remote': ok() }, /no annotated tag/],
  ['the remote is silent', { 'ls-remote': { status: 1, stdout: '' } }, /could not tell/],
  ['the push is refused', { 'ls-remote': ok(), push: { status: 1, stdout: '', stderr: 'denied' } }, /git push origin failed: denied/],
  ['the pushed tag is not there', { 'ls-remote': ok() }, /no annotated tag/],
]) test(`not tagged: ${name}`, async () => assert.rejects(tag(replay(over), { wait, attempts: 2 }), why));

test('the command prints, stamps, tags and asks production', async () => {
  const { run } = repository('main', 'feat: a', 'v1.0.0', 'fix: b');
  const root = join(scratch, 'root');
  assert.deepEqual(await main({}, run), { code: 0, line: 'version: 1.0.1 (patch since 1.0.0)' });
  const file = () => JSON.parse(readFileSync(join(root, 'static/version.json'), 'utf8')).version;
  assert.match((await main({ stamp: true }, run, { RELEASE: 'true' }, root)).line, /^version: 1\.0\.1 at [0-9a-f]{8}$/);
  assert.equal(file(), '1.0.1');
  assert.equal((await main({ stamp: true }, run, { RELEASE: 'false' }, root)).line, 'version: unreleased build');
  assert.equal(file(), null);
  assert.equal((await main({ served: true }, replay())).code, 0);
  assert.equal((await main({ tag: true }, replay())).code, 0);
  assert.deepEqual(await main({}, replay({ 'rev-parse': ok('true') })), { code: 1, line: '✗ version: a shallow clone does not hold the tags and commits a version is made of: fetch-depth: 0' });
  assert.equal(shell(['no-such-command-here']).status, null);
});
test('the script itself names what is missing', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/version.mjs')], { encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent' } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /✗ version: git rev-parse/);
});

// Each line that makes the rule true, by the file that holds it. A job runs unless something skips it.
const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const job = (text, key) => text.match(new RegExp(`^  ${key}:\\n(?:(?:    .*)?\\n)*`, 'm'))?.[0] ?? '';
export function wiring(files) {
  const release = job(files.pages, 'release');
  const must = [
    ['the build does not stamp the version', /"assets": "[^"]*version\.mjs --stamp"/.test(files.pack)],
    ['package.json states a version of its own', !/^  "version":/m.test(files.pack)],
    ['the footer does not show the version', files.footer.includes('data-version="{{ fver.version }}"')],
    ['pages.yml does not build a release', job(files.pages, 'ci').includes("release: ${{ github.ref == 'refs/heads/master' }}")],
    ['ci.yml does not hand the release to the build', job(files.ci, 'validate').includes('RELEASE: ${{ inputs.release }}')],
    ['the landing does not tag itself', release.includes('run: node scripts/version.mjs --tag') && release.includes('contents: write') && release.includes('needs: deploy')],
    ['the tag is pushed without what the push hook needs', /majordomus\.dev\/install\.sh[\s\S]*GITHUB_PATH[\s\S]*version\.mjs --tag/.test(release)],
    ['the tag may be skipped', !/^\s*(?:- )?(?:if|continue-on-error):/m.test(release)],
    ['the Monitor does not ask for the tag', files.monitor.includes('run: node scripts/version.mjs --served')],
  ];
  return must.filter(([, holds]) => !holds).map(([what]) => what);
}
const real = { pack: read('package.json'), footer: read('templates/partials/footer.html'), pages: read('.github/workflows/pages.yml'), ci: read('.github/workflows/ci.yml'), monitor: read('.github/workflows/monitor.yml') };
test('the real wiring is intact', () => assert.deepEqual(wiring(real), []));
for (const [file, from, to, problem] of [
  ['pack', ' && node scripts/version.mjs --stamp', '', 'the build does not stamp the version'],
  ['pack', '  "private"', '  "version": "1.0.0",\n  "private"', 'package.json states a version of its own'],
  ['footer', 'data-version', 'data-v', 'the footer does not show the version'],
  ['pages', "      release: ${{ github.ref == 'refs/heads/master' }}\n", '', 'pages.yml does not build a release'],
  ['ci', 'RELEASE: ', 'OTHER: ', 'ci.yml does not hand the release to the build'],
  ['pages', 'version.mjs --tag', 'version.mjs', 'the landing does not tag itself'],
  ['pages', 'majordomus.dev/install.sh', 'example.test/other.sh', 'the tag is pushed without what the push hook needs'],
  ['pages', '    name: Tag the version\n', '    name: Tag the version\n    if: false\n', 'the tag may be skipped'],
  ['pages', '        run: node scripts/version.mjs --tag', '        continue-on-error: true\n        run: node scripts/version.mjs --tag', 'the tag may be skipped'],
  ['monitor', 'version.mjs --served', 'version.mjs', 'the Monitor does not ask for the tag'],
]) {
  test(`wiring: ${problem}`, () => {
    assert.ok(real[file].includes(from), `the fixture text is in ${file}: ${from}`);
    assert.ok(wiring({ ...real, [file]: real[file].replace(from, to) }).includes(problem));
  });
}
