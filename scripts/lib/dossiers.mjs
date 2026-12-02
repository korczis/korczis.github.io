// Which repository dossiers (data/dossiers/<repo>.json, rule project.dossiers-inferred) are behind
// their repository's measured head, as pure functions over the data, so that
// scripts/dossiers-stale.mjs and its fixtures (scripts/check-derive.mjs) judge the same way.
//
// The measured head of a repository is the newest commit data/recent.json read for it: the sha at
// the end of commits[0].url (GitHub /commit/<sha>, GitLab /-/commit/<sha>). A dossier is
//   current   its sources.commit is that head;
//   data-only its sources.commit is an older commit of the measured list and every commit after it
//             only refreshes data (its subject is one the refresh workflow commits with, read from
//             .github/workflows/refresh.yml by refreshSubjects): nothing the dossier read changed;
//   behind    its sources.commit is an older commit of the measured list and a commit after it does
//             more than refresh data: stale since the oldest such commit;
//   ahead     its sources.commit is not in the list but it was read on or after the day of the
//             measurement: the dossier is newer than the measurement, which the next refresh
//             settles (the commit then is the head, or an older commit of the list);
//   unlisted  its sources.commit is not in the list and it was read before the measurement: it was
//             read on another branch, or the head moved more than the list holds; stale since the
//             oldest listed commit, or the day it was read when that is later;
// and, for a repository whose commits were not read, by date: pushed-after-read when pushed_at is
// a later day than sources.read_at (stale since pushed_at), else current. An original with no
// dossier is missing, stale since the repository was created. An original that recent.json does
// not hold is unmeasured: reported, never judged.
const DAY = 86400000;
const SHA = /([0-9a-f]{40})$/;
const day = (iso) => (iso ? iso.slice(0, 10) : null);

export const shaOf = (url) => (typeof url === 'string' ? url.match(SHA)?.[1] ?? null : null);

// The subjects the refresh workflow commits with (every `git commit -m "<subject>"` of its YAML),
// so that a data refresh never makes a dossier stale. Throws when it has none: a renamed commit
// step would otherwise make every refresh count as a change.
export function refreshSubjects(yaml) {
  const subjects = [...yaml.matchAll(/git commit -m "([^"]+)"/g)].map((m) => m[1]);
  if (!subjects.length) throw new Error('the refresh workflow has no git commit -m "<subject>" step');
  return subjects;
}
const subjectOf = (message) => (message ?? '').split('\n')[0].trim();

// How one dossier stands against its repository's measurement: { state } when it is not stale
// (current, data-only, ahead), else { reason, since }. ignore: the subjects of data-only commits.
export function judge({ dossier, measured, measuredAt, ignore = [] }) {
  const commits = measured.commits ?? [];
  const head = shaOf(commits[0]?.url);
  const headAt = commits[0]?.at ?? measured.pushed_at ?? null;
  const base = { head, head_at: headAt };
  if (!dossier) return { ...base, reason: 'missing', since: measured.created_at ?? headAt };
  const own = dossier.sources?.commit ?? null;
  const readAt = dossier.sources?.read_at ?? null;
  if (!commits.length) {
    if (readAt && day(measured.pushed_at) > readAt) return { ...base, reason: 'pushed-after-read', since: measured.pushed_at };
    return { ...base, state: 'current' };
  }
  const at = commits.findIndex((c) => shaOf(c.url) === own);
  if (at === 0) return { ...base, state: 'current' };
  if (at > 0) {
    const real = commits.slice(0, at).filter((c) => !ignore.includes(subjectOf(c.message)));
    if (!real.length) return { ...base, state: 'data-only' };
    return { ...base, reason: 'behind', behind: real.length, since: real.at(-1).at };
  }
  if (readAt && readAt >= day(measuredAt)) return { ...base, state: 'ahead' };
  const oldest = commits.at(-1).at;
  const since = readAt && `${readAt}T00:00:00Z` > oldest ? `${readAt}T00:00:00Z` : oldest;
  return { ...base, reason: 'unlisted', since };
}

// Every stale dossier, most recently active first, then (breadth-first, depth 1) the current
// dossiers the stale ones name in related; with the originals counted by state.
export function staleDossiers({ index, recent, dossiers, hidden = [], ignore = [] }) {
  const hide = new Set(hidden.map((n) => n.toLowerCase()));
  const originals = index.repos.filter((r) => !hide.has(r.name.toLowerCase()));
  const measured = new Map(recent.repos.map((r) => [r.name, r]));
  const measuredAt = recent.generated_at;
  const now = Date.parse(measuredAt);
  const stale = [];
  const states = { current: [], 'data-only': [], ahead: [], unmeasured: [] };
  const entry = (repo, dossier, j) => ({
    repo: repo.name,
    hosts: repo.hosts ?? {},
    dossier_commit: dossier?.sources?.commit ?? null,
    read_at: dossier?.sources?.read_at ?? null,
    head: j.head,
    head_at: j.head_at,
  });
  for (const repo of originals) {
    const m = measured.get(repo.name);
    if (!m) { states.unmeasured.push(repo.name); continue; }
    const dossier = dossiers.get(repo.name) ?? null;
    const j = judge({ dossier, measured: m, measuredAt, ignore });
    if (j.state) { states[j.state].push(repo.name); continue; }
    const days = j.since ? Math.max(0, Math.floor((now - Date.parse(j.since)) / DAY)) : null;
    stale.push({ ...entry(repo, dossier, j), reason: j.reason, behind: j.behind ?? null, since: j.since ?? null, days, depth: 0 });
  }
  const recency = (e) => (e.head_at ? Date.parse(e.head_at) : 0);
  stale.sort((a, b) => recency(b) - recency(a) || a.repo.localeCompare(b.repo));
  const seen = new Set(stale.map((e) => e.repo));
  const byName = new Map(originals.map((r) => [r.name, r]));
  const related = [];
  for (const e of stale) {
    for (const name of dossiers.get(e.repo)?.related ?? []) {
      const repo = byName.get(name);
      if (!repo || seen.has(name) || !dossiers.has(name) || !measured.has(name)) continue;
      seen.add(name);
      const j = judge({ dossier: dossiers.get(name), measured: measured.get(name), measuredAt, ignore });
      related.push({ ...entry(repo, dossiers.get(name), j), reason: 'related', via: e.repo, behind: null, since: null, days: null, depth: 1 });
    }
  }
  return { measuredAt, originals: originals.length, entries: [...stale, ...related], ...states };
}

// What the policy refuses: more stale dossiers than the budget, or one stale longer than max days.
export function verdict(entries, { stale_budget: budget, stale_max_days: maxDays }) {
  const stale = entries.filter((e) => e.depth === 0);
  const problems = [];
  if (stale.length > budget) problems.push(`${stale.length} stale dossiers, more than the budget of ${budget}`);
  for (const e of stale.filter((x) => x.days !== null && x.days > maxDays)) {
    problems.push(`${e.repo} is stale for ${e.days} days (${e.reason}), more than ${maxDays}`);
  }
  return problems;
}

// The first `perRun` entries, stale ones first: one run of the re-mining job.
export const batch = (entries, perRun) => entries.slice(0, perRun);
