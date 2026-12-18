// What the owner offers (data/services.toml: the words only) and the skills it draws on (the
// capabilities of data/experience-rules.toml), with every piece of evidence derived: the public
// repositories that show a skill (inferred from their own words, name, description, topics, README
// and recent commits, by the experience inference with its public threshold, the same engine and
// keywords that infer the experience section; plus data/experience.json public_work), the client
// engagements reduced to use cases (sector and roles, never a name, date or number: ADR 0006),
// and the languages and technologies all of these use (scripts/lib/skills.mjs). Read by
// scripts/build-services.mjs (the pages, their articles and data/services.json) and its gate.
import { readToml, slug } from './derive.mjs';
import { infer } from './experience.mjs';
import { skillEvidence } from './skills.mjs';

export const loadServices = () => readToml('data/services.toml');
export const loadSourceRegister = () => readToml('data/sources.toml').sources;


const rank = (map, g) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id, n]) => ({ id, name: g.byId.get(id).term, n }));

// What is wrong with the words, as a list of sentences (empty when nothing is): every text in both
// languages, every step on skills of its own service and sources of the register, every skill of a
// service practised in a step, every source read by one, and the parts a service page is made of.
const PARTS = ['signals', 'limits', 'steps', 'deliverables', 'questions', 'cases'];
export function serviceFaults(services, register, isTerm = () => true) {
  const out = [];
  const twins = (where, o, keys) => {
    for (const k of keys) {
      for (const f of [k, `${k}_cs`]) if (!o[f]?.length) out.push(`${where}: no ${f}`);
      if (Array.isArray(o[k]) && o[k].length !== o[`${k}_cs`]?.length) out.push(`${where}: ${k} and ${k}_cs differ in length`);
    }
  };
  const known = new Set();
  for (const s of register) {
    const where = `data/sources.toml "${s.name}"`;
    if (known.has(s.name)) out.push(`${where}: listed twice`);
    known.add(s.name);
    twins(where, s, ['text']);
    if (Boolean(s.url) === Boolean(s.term)) out.push(`${where}: give it either a url or a term`);
    if (s.url && !s.url.startsWith('https://')) out.push(`${where}: the url is not https`);
    if (s.term && !isTerm(s.term)) out.push(`${where}: no glossary term "${s.term}"`);
  }
  const read = new Set();
  const ids = new Set();
  for (const s of services) {
    const at = `data/services.toml ${s.id}`;
    if (ids.has(s.id)) out.push(`${at}: listed twice`);
    ids.add(s.id);
    for (const part of PARTS) if (!s[part]?.length) out.push(`${at}: no ${part}`);
    twins(at, s, ['name', 'promise', 'problem', 'principle', 'signals', 'limits']);
    const practised = new Set();
    for (const [i, x] of (s.steps ?? []).entries()) {
      twins(`${at} step ${i + 1}`, x, ['name', 'text']);
      if (!x.skills?.length) out.push(`${at} step ${i + 1}: practises no skill`);
      for (const k of x.skills ?? []) {
        practised.add(k);
        if (!s.skills.includes(k)) out.push(`${at} step ${i + 1}: "${k}" is not a skill of the service`);
      }
      for (const n of x.sources ?? []) {
        read.add(n);
        if (!known.has(n)) out.push(`${at} step ${i + 1}: source "${n}" is not in data/sources.toml`);
      }
    }
    for (const k of s.skills) if (!practised.has(k)) out.push(`${at}: no step practises "${k}"`);
    for (const [i, x] of (s.deliverables ?? []).entries()) twins(`${at} deliverable ${i + 1}`, x, ['name', 'text']);
    for (const [i, x] of (s.questions ?? []).entries()) twins(`${at} question ${i + 1}`, x, ['q', 'a']);
  }
  for (const n of known) if (!read.has(n)) out.push(`data/sources.toml "${n}": no step reads it`);
  return out;
}

// The services whose skills a piece of client work covers best: at least half of a service's
// skills, or the two best when none reaches half; each with its overlap, so the claim is exactly
// as strong as the data. Read by the case studies, and inverted by the services.
export function servicesCovered(services, caps) {
  const ranked = services.map((s) => ({ s, hit: s.skills.filter((k) => caps.includes(k)).length, of: s.skills.length }))
    .filter((x) => x.hit > 0).sort((a, b) => b.hit / b.of - a.hit / a.of || b.hit - a.hit);
  const half = ranked.filter((x) => x.hit * 2 >= x.of);
  return half.length ? half : ranked.slice(0, 2);
}

// The case studies there are: an engagement with a sector and at least one inferred capability.
export const caseStudies = (experience) => experience.engagements.filter((e) => e.sector && e.capabilities.length > 0);

// What a service leads on to, from one declaration each way: the three services that share most
// of its skills, the case studies that cover it, the posts about its concepts (a concept
// few posts name weighs more), and its sources with the steps that read them.
export function serviceLinks(s, services, { experience, posts = [], concepts }) {
  const related = services.filter((o) => o.id !== s.id)
    .map((o) => ({ id: o.id, shared: s.skills.filter((k) => o.skills.includes(k)) }))
    .filter((x) => x.shared.length)
    .sort((a, b) => b.shared.length - a.shared.length || services.findIndex((x) => x.id === a.id) - services.findIndex((x) => x.id === b.id))
    .slice(0, 3);
  const cases = caseStudies(experience)
    .map((e) => ({ slug: e.sector, ...servicesCovered(services, e.capabilities.map((c) => c.key)).find((x) => x.s.id === s.id) }))
    .filter((x) => x.hit).map(({ slug: id, hit, of }) => ({ slug: id, hit, of }));
  const naming = (id) => posts.filter((p) => p.terms.includes(id)).length;
  const written = posts.map((p) => ({ slug: p.slug, date: p.date, about: p.terms.filter((id) => concepts.has(id)) }))
    .map((p) => ({ ...p, score: p.about.reduce((sum, id) => sum + 1 / naming(id), 0) }))
    .filter((p) => p.about.length).sort((a, b) => b.score - a.score || b.date.localeCompare(a.date))
    .slice(0, 3).map(({ slug: id, about }) => ({ slug: id, about }));
  const read = new Map();
  s.steps.forEach((x, i) => (x.sources ?? []).forEach((n) => read.set(n, [...(read.get(n) ?? []), i + 1])));
  return { related, cases, posts: written, sources: [...read].map(([name, steps]) => ({ name, steps })) };
}

export function serviceEvidence(g, sources, services = loadServices(), posts = []) {
  const rules = readToml('data/experience-rules.toml');
  const { index, recent, catalogue, experience } = sources;
  const recentOf = new Set(recent.repos.map((r) => r.name));
  const curatedOf = new Map(catalogue.projects.map((p) => [p.repo, p]));
  const terms = skillEvidence(g, sources);
  // repository -> the language and technology terms it uses (the inverse of the term evidence).
  const termsOf = new Map();
  for (const [id, ev] of Object.entries(terms)) for (const r of ev.repos) termsOf.set(r.name, [...(termsOf.get(r.name) ?? []), id]);
  const repoOf = new Map(index.repos.map((r) => [r.name, r]));
  const servicesOf = (cap) => services.services.filter((s) => s.skills.includes(cap)).map((s) => s.id);

  // Every public repository read for the capabilities its own words show (the experience
  // inference at its public threshold): capability -> [{ name, score }].
  const shown = new Map();
  const rcOf = new Map(recent.repos.map((r) => [r.name, r]));
  for (const r of index.repos) {
    const rc = rcOf.get(r.name);
    const p = curatedOf.get(r.name);
    const found = infer(rules, {
      commits: (rc?.commits ?? []).map((c) => c.message),
      headings: [r.name, r.description, rc?.readme, p?.tagline, p?.summary, ...(r.topics ?? [])].filter(Boolean),
      paths: [],
    }, rules.inference.public_threshold, 0);
    for (const f of found) shown.set(f.key, [...(shown.get(f.key) ?? []), { name: r.name, score: f.score }]);
  }
  for (const [cap, names] of Object.entries(experience.public_work ?? {})) {
    for (const name of names) if (!(shown.get(cap) ?? []).some((x) => x.name === name)) shown.set(cap, [...(shown.get(cap) ?? []), { name, score: 0 }]);
  }

  const skills = {};
  for (const [cap, c] of Object.entries(rules.capabilities)) {
    // Public work: the repositories whose own words show the skill, the strongest first.
    const repos = (shown.get(cap) ?? []).filter((x) => repoOf.has(x.name)).map(({ name, score }) => {
      const r = repoOf.get(name);
      return {
        name,
        title: curatedOf.get(name)?.name ?? name,
        score,
        // The work page's slug (scripts/build-work.mjs names it so), when the repository has one.
        slug: recentOf.has(name) ? slug(name) : null,
        url: r.hosts.github ?? r.hosts.gitlab,
        description: r.description ?? null,
        category: r.category,
        site: r.site ?? null,
        pushed: r.pushed_at.slice(0, 10),
      };
    }).sort((a, b) => b.score - a.score || b.pushed.localeCompare(a.pushed));
    const engagements = experience.engagements
      .filter((e) => e.capabilities.some((x) => x.key === cap))
      .map((e) => ({ id: e.id, sector: e.sector, roles: e.roles, with: e.capabilities.map((x) => x.key).filter((k) => k !== cap).slice(0, 4) }));
    const tech = new Map();
    const count = (id) => { if (id && terms[id]) tech.set(id, (tech.get(id) ?? 0) + 1); };
    for (const r of repos) for (const id of termsOf.get(r.name) ?? []) count(id);
    for (const e of experience.engagements.filter((x) => x.capabilities.some((y) => y.key === cap))) {
      for (const n of e.technologies) count(g.byName.get(n.toLowerCase()));
    }
    skills[cap] = {
      domain: c.domain,
      term: c.term ?? null,
      services: servicesOf(cap),
      repos,
      engagements,
      technologies: rank(tech, g).slice(0, 16),
    };
  }

  const out = {};
  for (const s of services.services) {
    const repos = new Map();
    const tech = new Map();
    const engagements = new Map();
    for (const cap of s.skills) {
      const k = skills[cap];
      if (!k) continue;
      for (const r of k.repos) if (!repos.has(r.name) || repos.get(r.name).score < r.score) repos.set(r.name, { ...r, skill: cap });
      for (const t of k.technologies) tech.set(t.id, (tech.get(t.id) ?? 0) + t.n);
      for (const e of k.engagements) {
        const known = engagements.get(e.id) ?? { id: e.id, sector: e.sector, roles: e.roles, skills: [] };
        known.skills.push(cap);
        engagements.set(e.id, known);
      }
    }
    // The stack the service is declared to be built with leads; the measured technologies follow.
    const declared = (s.stack ?? []).map((n) => g.byName.get(n.toLowerCase())).filter(Boolean);
    const measured = rank(tech, g).filter((x) => !declared.includes(x.id));
    out[s.id] = {
      stack: declared.map((id) => ({ id, name: g.byId.get(id).term, n: tech.get(id) ?? 0, declared: true })),
      skills: s.skills,
      // A repository that says what it is comes before one that leaves the reader to guess.
      repos: [...repos.values()].sort((a, b) => Number(Boolean(b.description)) - Number(Boolean(a.description)) || b.score - a.score || b.pushed.localeCompare(a.pushed)),
      engagements: [...engagements.values()],
      technologies: measured.slice(0, 16),
      ...serviceLinks(s, services.services, { experience, posts, concepts: new Set(s.skills.map((k) => rules.capabilities[k]?.term).filter(Boolean)) }),
    };
  }
  return { services: out, skills };
}

// <title> is "<name> · <author>" (templates/partials/seo.html). A service whose name is too long for
// the schema's seo_title limit is titled by its short name instead (`short`, `short_cs` in
// data/services.toml); a long name without one, or a short one still too long, is refused, never
// cut. Returns the seo_title, or null when the name fits.
export function shortTitle({ id, name, short, field, by, max }) {
  if (name.length + by.length <= max) return null;
  if (!short) throw new Error(`data/services.toml ${id}: "${name}${by}" is ${name.length + by.length} > ${max} characters; give it ${field}`);
  if (short.length + by.length > max) throw new Error(`data/services.toml ${id}: "${short}${by}" is ${short.length + by.length} > ${max} characters; shorten ${field}`);
  return `${short}${by}`;
}
