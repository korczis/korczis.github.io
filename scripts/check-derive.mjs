#!/usr/bin/env node
// Unit checks of the derivation's pure rules (scripts/lib/repos.mjs, scripts/lib/derive.mjs),
// offline, against the fixtures in scripts/fixtures/derive/: the measuring paths of fetch-index
// (paginated contributors, an unreadable list keeping the last measurement, GitLab's language) are
// network code that no gate can run, so their logic is proven here instead. The re-mining list of
// the dossiers (scripts/lib/dossiers.mjs, scripts/dossiers-stale.mjs) is proven on the data trees
// in scripts/fixtures/dossiers/: every way a dossier is judged, the breadth-first related entries,
// the batch, the policy's verdict, and each output of the script.
// The majordomus pin the workflows share (scripts/lib/pins.mjs) is proven on scripts/fixtures/pins/.
//
// usage: node scripts/check-derive.mjs     exit 0 when every assertion holds, 1 with each failure
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, clip, closed, cutAtWord, ended, finished, identity, languages, permalink, plural, readToml, roleNoun, searchTitle, slug, t } from './lib/derive.mjs';
import { addedBy, droppedSince, inferCategory, linksHome, matchKind, measureShare, ownerMatcher, paginate, primaryLanguage, publicRepo, ruleFindings, words } from './lib/repos.mjs';
import { batch, judge, refreshSubjects, shaOf, staleDossiers, verdict } from './lib/dossiers.mjs';
import { hireLead } from './lib/hire.mjs';
import { majordomusPin } from './lib/pins.mjs';
import { measuredNames, unexplained } from './lib/skills.mjs';
import { cliArgs } from './lib/cli.mjs';

cliArgs();

const FIX = join(ROOT, 'scripts/fixtures/derive');
const fixture = (name) => JSON.parse(readFileSync(join(FIX, name), 'utf8'));
const failures = [];
let passed = 0;
function check(what, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed += 1;
  else failures.push(`${what}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}

// The owner, from zola.toml [extra]: logins and both spellings of the name, never another person.
const me = identity();
const isOwner = ownerMatcher(me);
for (const c of [{ login: me.github }, { name: me.author }, { name: me.authorNative }, { name: me.author.split(' ').reverse().join(' ').toLowerCase() },
  { name: me.author.replace(' ', '.').toLowerCase() }, { name: `${me.author[0]}. ${me.author.split(' ').at(-1)}` }, { name: `${me.github} bot` }]) {
  check(`owner ${JSON.stringify(c)}`, isOwner(c), true);
}
for (const c of [{ login: 'someone' }, { name: `Petr ${me.author.split(' ').at(-1)}` }, { name: `${me.author.split(' ')[0]} Novak` }, { name: '' }, {}]) {
  check(`not owner ${JSON.stringify(c)}`, isOwner(c), false);
}

// A catalogued repository is measured only while it is public: a 404 (private to the refresh's
// token) and a private answer (the owner's token) are refused by name, any other error passes on.
const readAs = (answer) => {
  try { return publicRepo('r', answer).visibility; } catch (error) { return error.message.split(':')[0]; }
};
const answering = (stderr) => () => { throw Object.assign(new Error('gh failed'), { stderr }); };
check('a public repository is measured', readAs(() => ({ visibility: 'public' })), 'public');
check('a private one is refused', readAs(() => ({ visibility: 'private' })), 'r is not public');
check('a 404 is refused as not public', readAs(answering('gh: Not Found (HTTP 404)')), 'r is not public');
check('another failure stays itself', readAs(answering('gh: Bad gateway (HTTP 502)')), 'gh failed');

// A language without a glossary term stops a change that wrote it, never the refresh that measured
// it (2026-12-25: Latte, in a new repository, held all the data back).
const named = measuredNames({
  index: { languages: [{ name: 'Known' }, { name: 'Counted' }] },
  recent: { repos: [{ name: 'new-repo', languages: [{ name: 'Latte', share: 40 }, { name: 'Both', share: 5 }, { name: 'Stray', share: 0.2 }] }] },
  catalogue: { projects: [{ repo: 'new-repo', stack: ['Both', 'Typed'] }] },
  experience: { engagements: [] },
  dossiers: new Map([['a', ['Mined']], ['b', ['Mined', 'Once']]]),
});
const gaps = unexplained({ byName: new Map([['known', 'known']]) }, named);
check('a language only the measurement found', gaps.measured.map((m) => m.name), ['Counted', 'Latte']);
check('a name a person wrote or mined', gaps.written.map((m) => m.name), ['Both', 'Typed', 'Mined']);
check('a missing term says where the name comes from', gaps.measured[1].from, ['data/recent.json new-repo']);

// Contributors are read page by page to the end, not the first 10 or 20.
const pages = [1, 2, 3].map((n) => fixture(`github-contributors-${n}.json`));
const asked = [];
const all = await paginate(async (page) => { asked.push(page); return pages[page - 1] ?? []; }, { perPage: 100 });
check('paginate reads every page and stops at the short one', [all.length, asked], [237, [1, 2, 3]]);
check('paginate stops at maxPages', (await paginate(async () => pages[0], { perPage: 100, maxPages: 2 })).length, 200);
const list = all.map((c) => ({ login: c.login, name: c.name, count: c.contributions }));
const measured = await measureShare({ contributors: async () => list, isOwner });
check('share over every contributor', [measured.state, Math.round(measured.share * 1000) / 1000], ['measured', Math.round((524 / 736) * 1000) / 1000]);

// A declared fork is judged by what it adds: the upstream's history is nobody's share.
const added = await addedBy(async (page) => (page === 1 ? { commits: [
  { author: { login: me.github }, commit: { author: { name: 'x' } } }, { author: { login: me.github }, commit: { author: { name: 'x' } } },
  { author: null, commit: { author: { name: 'Petr Novak' } } },
] } : null));
check('a fork counts the commits it adds, per author', added, [{ login: me.github, name: 'x', count: 2 }, { login: undefined, name: 'Petr Novak', count: 1 }]);
check('a fork that adds nothing has no share', (await measureShare({ contributors: () => addedBy(async () => ({ commits: [] })), isOwner })).share, null);

// The whole measurement, against a `gh` and a `glab` that answer from a table and know nothing else:
// a declared fork is listed by the commits it adds, another fork is counted, an original is listed.
const declared = readToml('data/projects.toml').projects.find((p) => p.fork_of);
const repo = (name, fork) => ({
  name, fork, private: false, html_url: `https://github.com/${me.github}/${name}`, homepage: null, has_pages: false, description: name,
  language: 'C', topics: [], stargazers_count: 0, created_at: '2020-01-01T00:00:00Z', pushed_at: '2020-01-02T00:00:00Z', archived: false, default_branch: 'trunk',
});
const by = (login) => ({ author: { login }, commit: { author: { name: login } } });
function measure(commits) {
  const bin = mkdtempSync(join(tmpdir(), 'forge-'));
  try {
    const owner = `repos/${me.github}`;
    writeFileSync(join(bin, 'answers.json'), JSON.stringify({
      [`users/${me.github}/repos?type=owner&per_page=100&page=1`]: [repo('an-original', false), repo(declared.repo, true), repo('another-fork', true)],
      [`${owner}/an-original/contributors?per_page=100&anon=1&page=1`]: [{ login: me.github, contributions: 3 }, { login: 'someone', contributions: 1 }],
      [`${owner}/${declared.repo}/compare/${declared.fork_of.split('/')[0]}:trunk...trunk?per_page=100&page=1`]: { commits },
      [`users/${me.gitlab}/projects?visibility=public&per_page=100&page=1`]: [],
    }));
    writeFileSync(join(bin, 'answer.mjs'), `import { readFileSync } from 'node:fs';
      const path = process.argv.at(-1); const answers = JSON.parse(readFileSync(new URL('answers.json', import.meta.url), 'utf8'));
      if (path === 'status') process.exit(0);
      if (!(path in answers)) { console.error('gh: Not Found (HTTP 404) ' + path); process.exit(1); }
      process.stdout.write(JSON.stringify(answers[path]));`);
    for (const name of ['gh', 'glab']) writeFileSync(join(bin, name), `#!/bin/sh\nexec '${process.execPath}' '${join(bin, 'answer.mjs')}' "$@"\n`, { mode: 0o755 });
    const run = spawnSync(process.execPath, [join(ROOT, 'scripts/fetch-index.mjs'), '--stdout'], { encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
    if (run.status !== 0) throw new Error(`fetch-index --stdout ended with ${run.status}: ${run.stderr}`);
    const { repos, counts } = JSON.parse(run.stdout);
    return { listed: repos.map((r) => [r.name, r.share, r.fork_of ?? null]).sort(), forks: counts.forks, mirrors: counts.mirrors_measured };
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
}
const stored = readFileSync(join(ROOT, 'data/index.json'), 'utf8');
check('a declared fork is listed by what it adds, another fork is only counted', measure([by(me.github), by(me.github), by('someone')]),
  { listed: [['an-original', 0.75, null], [declared.repo, 0.67, declared.fork_of]].sort(), forks: 1, mirrors: 0 });
check('a declared fork whose additions are mostly someone else\'s is not listed', measure([by(me.github), by('someone'), by('someone')]),
  { listed: [['an-original', 0.75, null]], forks: 1, mirrors: 1 });
check('--stdout leaves the stored index as it was', readFileSync(join(ROOT, 'data/index.json'), 'utf8') === stored, true);

// A link into this site must be one Zola checks; the site of another project on this host is not one.
const sites = ['https://x.github.io/scanner/', 'https://x.github.io/', 'https://other.example/'];
for (const [target, home] of [
  ['https://x.github.io/work/scanner/', true], ['http://x.github.io', true], ['https://x.github.io/#top', true],
  ['https://x.github.io/scanner/', false], ['https://x.github.io/scanner', false], ['https://x.github.io/scanner/docs/#a', false],
  ['https://x.github.io/scanner-two/', true], ['https://x.github.io.evil.example/', false], ['https://other.example/a', false],
]) check(`${target} ${home ? 'is a page of this site' : 'is not a page of this site'}`, linksHome(target, 'x.github.io', sites), home);

// An unreadable list keeps the last measurement; without one it is an error, never "empty".
const failing = async () => { throw new Error('HTTP 502'); };
check('error keeps the last share', await measureShare({ contributors: failing, isOwner, previous: 0.9 }), { share: 0.9, state: 'kept' });
check('error without a last share', await measureShare({ contributors: failing, isOwner }), { share: null, state: 'error' });
check('an empty list is empty', await measureShare({ contributors: async () => [], isOwner, previous: 0.9 }), { share: null, state: 'measured' });
let rethrown = false;
try { await measureShare({ contributors: failing, isOwner, previous: 1, rethrow: () => true }); } catch { rethrown = true; }
check('a spent budget is rethrown', rethrown, true);

// GitLab's primary language from /projects/:id/languages.
check('GitLab primary language', primaryLanguage(fixture('gitlab-languages.json')), 'Ruby');
check('GitLab without languages', primaryLanguage({}), null);

// Own last time, empty now: reported; an unreadable list is not.
check('own -> empty is dropped', droppedSince([{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }],
  [{ name: 'a', share: null, state: 'measured' }, { name: 'b', share: null, state: 'error' }, { name: 'c', share: 0.2 }]),
  [{ name: 'a', now: 'empty' }, { name: 'c', now: 'mirror' }, { now: 'gone' }]);
// A GitLab twin that joined its GitHub repository is merged, by its forge URL or by its slug.
check('a twin is merged, not gone', droppedSince([{ name: 'lethe-it', hosts: { gitlab: 'g/lethe-it' } }, { name: 'gauc-ex' }],
  [{ name: 'lethe.it', share: 1, hosts: { github: 'h/lethe.it', gitlab: 'g/lethe-it' } }, { name: 'gauc.ex', share: 1, hosts: { github: 'h/gauc.ex' } }]),
  [{ name: 'lethe-it', now: 'merged', into: 'lethe.it' }, { name: 'gauc-ex', now: 'merged', into: 'gauc.ex' }]);

// Keyword matching: whole words, inflections, prefixes, words inside compounds, short keywords.
check('words split camelCase and separators', words('MinervaEye korczis.github-io'), ['minerva', 'eye', 'korczis', 'github', 'io']);
check('ai is not air', matchKind('ai', words('air quality')), null);
check('crawl inside microcrawler', matchKind('crawl', words('microcrawler')), 'inside');
check('sniff inflected', matchKind('sniff', words('packet sniffing')), 'word');
check('visuali is a stem', matchKind('visuali', words('visualisation')), 'prefix');
check('a phrase', matchKind('web framework', words('a light web framework')), 'word');

const categories = {
  a: { keywords: ['graph'], languages: [] },
  b: { keywords: ['gooddata', 'site'], languages: ['Elixir'] },
  c: { keywords: [], languages: [] },
};
const inference = { precedence: ['a', 'b', 'c'], fallback: 'c', short: 3, weights: { name: 3, topics: 2, description: 1 }, match: { word: 1, prefix: 0.75, inside: 0.5 } };
check('the name outweighs a prefix', inferCategory({ name: 'gooddata-graphql' }, categories, inference).category, 'b');
check('a tie goes to precedence', inferCategory({ name: 'graph-site' }, categories, inference).category, 'a');
check('precedence, not declaration order', inferCategory({ name: 'graph-site' }, categories, { ...inference, precedence: ['b', 'a', 'c'] }).category, 'b');
check('language without a keyword', inferCategory({ name: 'x', language: 'Elixir' }, categories, inference).category, 'b');
check('the declared fallback', inferCategory({ name: 'x' }, categories, inference).category, 'c');
check('rule findings', ruleFindings({ ...categories, c: { keywords: ['graph'], languages: ['Elixir'] } }, inference), [
  'categories.c.languages: Elixir is dead (the fallback category takes it anyway)',
  'categories.c.languages: Elixir is shadowed by categories.b',
  'categories.c.keywords: "graph" is shadowed by categories.a',
]);

// The shared helpers.
check('languages from zola.toml', languages()[0], 'en');
check('slug', slug('pdf_renderer.Ex'), 'pdf-renderer-ex');
check('clip', clip('one two three four', 12), 'one two…');
check('finished: whole when it fits', finished('One. Two', 20), 'One. Two');
check('finished: the last whole sentence', finished('One two. Three, four five', 18), 'One two.');
check('finished: else the last phrase, closed', finished('One two, three; four five six', 20, 5), 'One two, three.');
check('finished: the closed phrase stays within the limit', finished('One two, three', 8, 3), 'One two.');
check('finished: a short sentence is passed over', finished('Hi. One two, three four', 16, 6), 'Hi. One two.');
check('ended: a sentence, a quote, an ellipsis', [ended('One.'), ended('He said "no."'), ended('One (two.)'), ended('One…')], [true, true, true, true]);
check('closed: a title, a list opened, a sentence left alone', [closed('One two'), closed('Add it to mix.exs:'), closed('One.')], ['One two.', 'Add it to mix.exs.', 'One.']);
check('ended: a cut phrase and nothing', [ended('One, two'), ended('')], [false, false]);
check('finished: nothing long enough', finished('One two three four', 10, 3), null);
const page = (title, extra) => searchTitle({ title, extra }, 'Ann Lee', 30);
check('search title: the seo_title as written', page('Skills', { seo_title: 'Own', og_title: 'Skills: many' }), 'Own');
check('search title: the sharing title that says more, with the site', page('Skills', { og_title: 'Skills: many of them.' }), 'Skills: many of them · Ann Lee');
check('search title: without the site when both do not fit', page('Skills', { og_title: 'Skills: many of them, proven' }), 'Skills: many of them, proven');
check('search title: too long a sharing title is left out', page('Skills', { og_title: `Skills: ${'x'.repeat(40)}` }), 'Skills · Ann Lee');
check('search title: a sharing title that drops the name is left out', page('Skills', { og_title: 'Many of them' }), 'Skills · Ann Lee');
check('search title: no title is the site', page(undefined, {}), 'Ann Lee');
check('clip by width, between words', clip('one two, three four', 9, { measure: (x) => x.length }), 'one two…');
check('clip by width, a first word too wide', clip('abcdefghij', 5, { measure: (x) => x.length }), 'abcd…');
check('cutAtWord', [cutAtWord('one two three', 'one two…'), cutAtWord('one two three', 'one tw…'), cutAtWord('a b', 'a b')], [true, false, true]);
check('permalink', [
  permalink({ rel: '_index.md', lang: 'en', fm: {} }), permalink({ rel: '_index.cs.md', lang: 'cs', fm: {} }),
  permalink({ rel: 'work/x.cs.md', lang: 'cs', fm: {} }), permalink({ rel: 'glossary/_index.md', lang: 'en', fm: {} }),
  permalink({ rel: 'hire.cs.md', lang: 'cs', fm: { path: 'cs/hire' } }),
], ['/', '/cs/', '/cs/work/x/', '/glossary/', '/cs/hire/']);
check('roleNoun', [roleNoun('Staff engineer for AI agents, Rust'), roleNoun('Staff engineer pro AI agenty')], ['Staff engineer', 'Staff engineer']);
check('Czech plural', [1, 2, 5, 0].map((n) => plural('cs', n)), ['one', 'few', 'other', 'other']);

// The dossiers to re-mine: judged against the measured head, most recently active first, then
// the current dossiers the stale ones name (depth 1), and the policy's verdict.
check('sha of a GitHub and a GitLab commit URL', [shaOf(`https://github.com/x/y/commit/${'a'.repeat(40)}`),
  shaOf(`https://gitlab.com/x/y/-/commit/${'b'.repeat(40)}`), shaOf('https://github.com/x/y'), shaOf(undefined)],
  ['a'.repeat(40), 'b'.repeat(40), null, null]);
const measuredAt = '2026-06-10T06:00:00Z';
check('no commits, no read date: current', judge({ dossier: { sources: {} }, measured: { pushed_at: measuredAt }, measuredAt }).state, 'current');
check('missing with neither creation nor commits: since the push', judge({ dossier: null, measured: { pushed_at: measuredAt }, measuredAt }),
  { head: null, head_at: measuredAt, reason: 'missing', since: measuredAt });
const listed = { commits: [{ at: '2026-06-09T00:00:00Z', url: `u/${'c'.repeat(40)}` }, { at: '2026-01-01T00:00:00Z', url: `u/${'d'.repeat(40)}` }] };
check('unlisted without a read date: since the oldest listed commit', judge({ dossier: { sources: { commit: 'e'.repeat(40) } }, measured: listed, measuredAt }).since,
  '2026-01-01T00:00:00Z');
check('never pushed, never read: current', judge({ dossier: { sources: { read_at: '2026-06-01' } }, measured: {}, measuredAt }), { head: null, head_at: null, state: 'current' });
check('undated originals without hosts: missing, ordered by name', staleDossiers({ index: { repos: [{ name: 'y' }, { name: 'x' }] },
  recent: { generated_at: measuredAt, repos: [{ name: 'x' }, { name: 'y' }] }, dossiers: new Map() }).entries.map((e) => [e.repo, e.hosts, e.since, e.days]),
  [['x', {}, null, null], ['y', {}, null, null]]);
// A data refresh never makes a dossier stale: the subjects come from the refresh workflow itself.
const ignore = refreshSubjects(readFileSync(join(ROOT, '.github/workflows/refresh.yml'), 'utf8'));
check('the refresh commit subject is read from its workflow', ignore, ['chore(data): refresh the snapshot and the index']);
let noSubject = null;
try { refreshSubjects('steps:\n  - run: npm run refresh\n'); } catch (e) { noSubject = e.message; }
check('a refresh workflow without a commit step is refused', noSubject, 'the refresh workflow has no git commit -m "<subject>" step');
const refreshed = { commits: [{ at: '2026-06-09T00:00:00Z', message: `${ignore[0]}\n\nbody`, url: `u/${'c'.repeat(40)}` },
  { at: '2026-06-08T00:00:00Z', url: `u/${'f'.repeat(40)}` }, { at: '2026-06-01T00:00:00Z', message: 'feat: x', url: `u/${'d'.repeat(40)}` }] };
check('only data refreshes since the dossier: data-only', judge({ dossier: { sources: { commit: 'f'.repeat(40) } }, measured: refreshed, measuredAt, ignore }).state, 'data-only');
check('a commit without a message is a change', judge({ dossier: { sources: { commit: 'd'.repeat(40) } }, measured: refreshed, measuredAt, ignore }),
  { head: 'c'.repeat(40), head_at: '2026-06-09T00:00:00Z', reason: 'behind', behind: 1, since: '2026-06-08T00:00:00Z' });
check('without the subjects a refresh is a change', judge({ dossier: { sources: { commit: 'f'.repeat(40) } }, measured: refreshed, measuredAt }).behind, 1);
const FIXD = join(ROOT, 'scripts/fixtures/dossiers');
const tree = (name) => {
  const data = join(FIXD, name, 'data');
  const dir = join(data, 'dossiers');
  return {
    index: JSON.parse(readFileSync(join(data, 'index.json'), 'utf8')),
    recent: JSON.parse(readFileSync(join(data, 'recent.json'), 'utf8')),
    dossiers: new Map(readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).map((d) => [d.repo, d])),
    hidden: ['hidden-one'],
    ignore,
  };
};
const stale = staleDossiers(tree('pass'));
check('stale, most recently active first, then related breadth-first', stale.entries.map((e) => [e.repo, e.reason, e.depth, e.days]), [
  ['gamma', 'unlisted', 0, 40], ['beta', 'behind', 0, 0], ['eta', 'missing', 0, 5], ['epsilon', 'pushed-after-read', 0, 9],
  ['iota', 'unlisted', 0, 101], ['delta', 'related', 1, null], ['alpha', 'related', 1, null], ['zeta', 'related', 1, null]]);
check('behind counts the commits that change more than data and dates the oldest of them', stale.entries.find((e) => e.repo === 'beta'),
  { repo: 'beta', hosts: { github: 'https://github.com/example/beta' }, dossier_commit: 'd'.repeat(40), read_at: '2026-06-01',
    head: 'b'.repeat(40), head_at: '2026-06-09T10:00:00Z', reason: 'behind', behind: 1, since: '2026-06-09T10:00:00Z', days: 0, depth: 0 });
check('a GitLab head and a related entry says who named it', [stale.entries.find((e) => e.repo === 'iota').head, stale.entries.find((e) => e.repo === 'delta').via],
  ['3'.repeat(40), 'gamma']);
check('current, data-only, read after the measurement, unmeasured, hidden left out',
  [stale.current, stale['data-only'], stale.ahead, stale.unmeasured, stale.originals], [['alpha', 'zeta'], ['kappa'], ['delta'], ['theta'], 10]);
check('a batch is the first entries', batch(stale.entries, 3).map((e) => e.repo), ['gamma', 'beta', 'eta']);
check('within the policy', verdict(stale.entries, { stale_budget: 5, stale_max_days: 101 }), []);
check('over the budget and the days', verdict(stale.entries, { stale_budget: 4, stale_max_days: 40 }), [
  '5 stale dossiers, more than the budget of 4', 'iota is stale for 101 days (unlisted), more than 40']);
const script = (...args) => spawnSync('node', ['scripts/dossiers-stale.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });
const pass = script('--root', 'scripts/fixtures/dossiers/pass', '--check');
check('the script lists, explains and passes within the policy', [pass.status,
  /5 stale, 2 current, 1 behind only by data refreshes, 1 read after the measurement, 1 unmeasured/.test(pass.stdout), /beta: behind by 1 commit\(s\)/.test(pass.stdout),
  /delta: named by gamma/.test(pass.stdout), /read after the measurement \(.*\): delta/.test(pass.stdout),
  /not in data\/recent\.json .*: theta/.test(pass.stdout), /PASS/.test(pass.stdout)], [0, true, true, true, true, true, true]);
const json = script('--root', join(FIXD, 'pass'), '--json', '--batch');
check('the script prints one run as JSON', [json.status, JSON.parse(json.stdout).map((e) => e.repo)], [0, ['gamma', 'beta', 'eta']]);
const over = script('--root', 'scripts/fixtures/dossiers/fail', '--check');
check('the script fails over the policy, with no dossiers directory', [over.status, /alpha: missing/.test(over.stdout),
  /more than the budget of 0/.test(over.stderr), /alpha is stale for 7 days/.test(over.stderr)], [1, true, true, true]);
const invalid = script('--root', 'scripts/fixtures/dossiers/invalid');
check('the script refuses a catalogue without its policy', [invalid.status, /stale_budget must be a whole number/.test(invalid.stderr)], [1, true]);
const noCommit = script('--root', 'scripts/fixtures/dossiers/pass', '--workflow', join(FIXD, 'invalid/refresh.yml'));
check('the script refuses a refresh workflow without its commit subject', [noCommit.status, /no git commit -m/.test(noCommit.stderr)], [1, true]);
const report = script('--root', 'scripts/fixtures/dossiers/fail');
check('without --check the script only reports, over the policy too', [report.status, /1 stale/.test(report.stdout)], [0, true]);

// The hire lead (scripts/lib/hire.mjs) says when the owner can start in every form data/cv.toml
// [hire] start takes: immediately, a date, or nothing; and is no sentence at all while not available.
const cv = readToml('data/cv.toml');
const withStart = (start) => ({ ...cv, hire: { ...cv.hire, available: true, start } });
for (const lang of languages()) {
  check(`hire lead (${lang}) starts immediately`, hireLead(lang, withStart('immediately')).includes(t('hire_lead_now', lang)), true);
  check(`hire lead (${lang}) starts on a date`, hireLead(lang, withStart('2027-03-01')).includes(t('hire_lead_from', lang, { date: '2027-03-01' })), true);
  check(`hire lead (${lang}) with no start names none`, [t('hire_lead_now', lang), t('hire_lead_from', lang, { date: '' })]
    .some((x) => hireLead(lang, withStart(undefined)).includes(x)), false);
  check(`hire lead (${lang}) while not available`, hireLead(lang, { ...cv, hire: { ...cv.hire, available: false } }), null);
}

// The Monitor judges production by the commit it serves: read before the checkout, checked out, and
// read again when the audit fails, so a deploy under way is never a defect of the site.
{
  const job = readFileSync(join(ROOT, '.github/workflows/monitor.yml'), 'utf8').split(/\n  production:\n/)[1] ?? '';
  const order = ['id: served', 'actions/checkout@', 'ref: ${{ steps.served.outputs.commit }}', 'check-live.mjs --commits', 'audit-ui.mjs', '[ "$now" != "$SERVED" ] || exit 1'].map((s) => job.indexOf(s));
  check('the Monitor checks out what production serves before it judges it', order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), true);
}

// The majordomus pin (scripts/lib/pins.mjs): one version read from every workflow that installs it, refused when
// they differ or one pins none; the real tree agrees with itself.
const PINS = join(ROOT, 'scripts/fixtures/pins');
const pinOf = (dir) => { try { return majordomusPin(join(PINS, dir)); } catch (e) { return e.message; } };
check('the workflows agree on the pin', pinOf('same'), 'v1.5.0');
check('a differing pin is refused', pinOf('differ'),
  'MAJORDOMUS_VERSION differs: .github/workflows/ci.yml v1.5.0, .github/workflows/refresh.yml v1.0.1, .github/workflows/pages.yml v1.5.0');
check('a workflow without a pin is refused', pinOf('missing'), '.github/workflows/refresh.yml: no MAJORDOMUS_VERSION pin');
check('this tree pins one majordomus', /^v\d+\.\d+\.\d+$/.test(majordomusPin(ROOT)), true);

// No identity or URL literal in the derivation: the owner's logins, names, host and Majordomus
// URLs live in zola.toml [extra] only (audit F5). Schema ids ("korczis-hub-index/v1") are format
// names, not claims about the owner, and stay.
const LANE = [...readdirSync(join(ROOT, 'scripts')).filter((f) => /^(fetch|build)-.*\.mjs$/.test(f) && f !== 'build-i18n.mjs')
  .concat(['check-data.mjs', 'check-seo.mjs', 'check-front-matter.mjs', 'check-glossary.mjs', 'check-fresh.mjs', 'check-live.mjs'])
  .map((f) => `scripts/${f}`), ...['derive', 'terms', 'viz', 'gitlab', 'repos'].map((f) => `scripts/lib/${f}.mjs`), 'i18n/derive.toml'];
const literals = [me.github, me.gitlab, me.author, me.authorNative, me.host, me.majordomusUrl, me.majordomusBuild]
  .filter(Boolean).flatMap((l) => [l, l.normalize('NFD').replace(/\p{M}/gu, '')]);
const pattern = new RegExp([...new Set(literals)].map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
for (const file of LANE) {
  readFileSync(join(ROOT, file), 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.replace(/korczis-hub-[a-z]+\/v\d+/g, '').matchAll(pattern)) {
      failures.push(`${file}:${i + 1}: "${m[0]}" is typed; read it from zola.toml [extra] (derive.mjs identity())`);
    }
  });
}
passed += 1;

if (failures.length) {
  for (const f of failures) console.error(`✗ ${f}`);
  console.error(`derive: ${failures.length} of ${passed + failures.length} assertions failed`);
  process.exit(1);
}
console.log(`derive: ${passed} assertions over scripts/lib/repos.mjs, derive.mjs, dossiers.mjs and pins.mjs, PASS`);
