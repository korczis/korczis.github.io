#!/usr/bin/env node
// Derives static/llms.txt and static/llms-full.txt (https://llmstxt.org) from zola.toml, the
// front matter of the top-level pages, data/projects.toml and data/index.json, so a language model reading the site gets the same
// catalogue a person sees, in plain Markdown: the curated projects, then every original repository.
//
// The order is for a reader with a budget (an answer engine, a sourcing assistant): while
// data/cv.toml [hire] available is true, the summary blockquote starts with the owner's name and
// headline, then the workplace and regions and the /hire/ URL; the next paragraph is the lead
// sentence of /hire/ word for word (scripts/lib/hire.mjs), followed by the links to the page, its
// markdown twin, /hire/machines/ and resume.json; '## Hire' is the first section,
// and '## Skills' follows it, each skill measured in data/index.json (skills) with its evidence;
// after the experience come '## Services' and '## Case studies', one line per page of each section.
// With available = false the summary is the site's description and the Hire section is gone.
// llms-full.txt lists every original repository; one with a dossier (data/dossiers/<repo>.json)
// carries its summary, problem and solution on a line of its own, labelled inferred with the commit,
// date and confidence it was read at (rule project.dossiers-inferred), never as a measured fact.
//
// usage: node scripts/build-llms.mjs           write both files
//        node scripts/build-llms.mjs --check   exit 1 if either committed file is stale, or (while the
//                                              owner is available) if the summary does not start with
//                                              the name and the headline and name the /hire/ URL, if
//                                              the next paragraph is not the /hire/ lead sentence or
//                                              the twin, /hire/machines/ or resume.json is not linked
//                                              before the first section, if
//                                              '## Hire' is not the first section, or if a skill line
//                                              names no skill of data/index.json, or if a dossier is
//                                              missing from llms-full.txt or not labelled inferred
//                                              with its commit and date
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECK, ROOT, config as siteConfig, contentPages, defaultLanguage, identity, isDefault, languages, readJson, readToml, report, slug } from './lib/derive.mjs';
import { loadServices } from './lib/services.mjs';
import { loadGlossary } from './lib/terms.mjs';
import { hireLead } from './lib/hire.mjs';
import { cliArgs } from './lib/cli.mjs';

cliArgs({ '--check': true }, { derived: true });

const TARGET = join(ROOT, 'static/llms.txt');
const TARGET_FULL = join(ROOT, 'static/llms-full.txt');
const config = siteConfig();
const catalogue = readToml('data/projects.toml');
const me = identity();
const base = me.base;
const oneLine = (text) => text.replace(/\s+/g, ' ').trim();

// The site's top-level pages (the home page, every top-level page and section) from their own
// front matter in the default language, then each other language's home: nothing typed here.
const pages = contentPages().filter((p) => p.fm && isDefault(p.lang) && /^(_index|[^/]+|[^/]+\/_index)\.md$/.test(p.rel))
  .map((p) => ({ url: p.rel === '_index.md' ? `${base}/` : `${base}/${p.rel.replace(/(\/_index)?\.md$/, '')}/`, fm: p.fm }))
  .sort((x, y) => (x.url === `${base}/` ? -1 : y.url === `${base}/` ? 1 : x.url.localeCompare(y.url)));
const cv = readToml('data/cv.toml');
const h = cv.hire?.available ? cv.hire : null;
const github = readJson('data/github.json');
const index = readJson('data/index.json');
const and = (items) => new Intl.ListFormat('en', { type: 'conjunction' }).format(items);
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hireUrl = `${base}/hire/`;
const resumeUrl = `${base}/resume.json`;
const twinUrl = `${hireUrl}index.md`;
const machinesUrl = `${hireUrl}machines/`;
const lead = h ? hireLead(defaultLanguage(), cv) : null;

// The summary: who, as what, where and how to hire, while the owner is available (ADR 0007).
const summary = h
  ? `${me.author}: ${h.headline}. ${capital(h.workplace)}, ${h.regions}. Available for ${and(h.engagement)} work: ${hireUrl}`
  : oneLine(config.description);
// While available, the hire summary is the very top (rule project.bot-discoverability): the lead
// sentence of /hire/ (scripts/lib/hire.mjs, the page's first paragraph word for word), then the
// links an assistant follows next: the page, its markdown twin, how machines read it, the CV as data.
const lines = [
  `# ${config.title}`,
  '',
  `> ${summary}`,
  '',
  ...(h ? [
    lead,
    '',
    `- [Hire page](${hireUrl}), also as [Markdown](${twinUrl})`,
    `- [How machines read the hire page](${machinesUrl}): robots.txt, JSON-LD, llms.txt and resume.json, each gated`,
    `- [CV as data](${resumeUrl}) (JSON Resume)`,
    ...(github.profile?.email ? [`- Contact: ${github.profile.email}`] : []),
    '',
    oneLine(config.description),
    '',
  ] : []),
];

// Availability for hire: the owner's facts in data/cv.toml (ADR 0004, 0007), the first section, so
// a language model asked about the owner reads them before the catalogue.
if (h) {
  lines.push(
    '## Hire',
    '',
    `${me.author} is available for hire: ${h.headline}. ${hireUrl}`,
    '',
    ...h.roles.map((r) => `- ${r}`),
    `- Engagement: ${h.engagement.join(', ')}; ${h.workplace}, ${h.regions}${h.since ? `; available since ${h.since}` : ''}`,
    ...(h.rate_from ? [`- Contract rate: from ${h.rate_currency} ${h.rate_from} per ${h.rate_unit}, B2B; full-time compensation by conversation`] : []),
    ...(github.profile?.email ? [`- Contact: ${github.profile.email}`] : []),
    ...Object.values(cv.links ?? {}).map((u) => `- Profile: ${u}`),
    `- CV as data: [JSON Resume](${resumeUrl}), also in Czech at ${base}/cs/resume.json`,
    '',
  );
}

// Skills with their evidence, measured in data/index.json: every language and technology that the
// glossary defines (a page that explains it), the count that measures it, and the work that shows it.
const glossary = loadGlossary(ROOT);
const termPages = new Set(contentPages().filter((p) => isDefault(p.lang) && p.rel.startsWith('glossary/')).map((p) => p.rel.replace(/^glossary\/|\.md$/g, '')));
const termUrl = (name) => {
  const id = glossary.byName.get(name.toLowerCase());
  return id && termPages.has(id) ? `${base}/glossary/${id}/` : null;
};
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const skillLines = [
  ...index.skills.languages.map((s) => ({ s, what: `primary language of ${count(s.repos, 'original repository', 'original repositories')}`, evidence: s.evidence.map((e) => `[${e.name}](${e.url})`) })),
  ...index.skills.technologies.map((s) => ({ s, what: `in the stack of ${count(s.projects, 'curated project', 'curated projects')}`, evidence: s.evidence.map((e) => `[${e.name}](${me.repoUrl(e.repo)})`) })),
].filter(({ s }) => termUrl(s.name))
  .map(({ s, what, evidence }) => `- [${s.name}](${termUrl(s.name)}): ${what}; evidence: ${evidence.join(', ')}`);
if (skillLines.length) {
  lines.push('## Skills', '', `Measured from every original public repository on GitHub and GitLab, derived ${index.generated_at}.`, '', ...skillLines, '');
}

if (cv.roles?.length) {
  lines.push('## Experience', '');
  for (const r of cv.roles) {
    const span = `${r.start} to ${r.end ?? 'present'}`;
    lines.push(`- ${r.title}, ${r.organisation} (${span})${r.summary ? `: ${oneLine(r.summary)}` : ''}`);
  }
  for (const e of cv.education ?? []) lines.push(`- Education: ${e.degree}, ${e.institution}${e.start ? ` (${e.start} to ${e.end ?? 'present'})` : ''}`);
  if (cv.languages?.length) lines.push(`- Languages: ${cv.languages.map((l) => `${l.name} (${l.level})`).join(', ')}`);
  lines.push('');
}

// The services and the anonymised case studies (scripts/build-services.mjs, build-cases.mjs), one
// line each from their own front matter, in their section's order: what a sourcing assistant asks
// first after the role ("what does he deliver, and where has he done it?").
// The blog's posts (rule project.blog-bilingual) follow, newest first, each with its date.
const sectionPages = (dir) => contentPages()
  .filter((p) => p.fm && isDefault(p.lang) && p.rel.startsWith(`${dir}/`) && !p.rel.endsWith('_index.md'))
  .sort((a, b) => (b.fm.date ?? '').localeCompare(a.fm.date ?? '') || (a.fm.weight ?? 0) - (b.fm.weight ?? 0) || a.rel.localeCompare(b.rel))
  .map((p) => `- [${p.fm.title}](${base}/${p.rel.replace(/\.md$/, '')}/)${p.fm.date ? ` (${p.fm.date})` : ''}: ${oneLine(p.fm.description)}`);
for (const [dir, heading, note] of [
  ['services', '## Services', `What I offer: each page says when the service fits, its method step by step, its sources, deliverables and limits, answers questions and links the evidence. In full: ${base}/llms-full.txt.`],
  ['cases', '## Case studies', 'Client work under confidentiality agreements, anonymised: sector and roles declared, period and scale measured and rounded, capabilities inferred (labelled so).'],
  ['academy', '## Academy', 'Lessons in English and Czech on how this site checks itself, each with a live demonstration, the code from the repository and tasks with answers.'],
  ['blog', '## Blog', `Short dated posts, each in English and Czech; Atom feeds ${base}/atom.xml and ${base}/cs/atom.xml.`],
]) {
  const list = sectionPages(dir);
  if (list.length) lines.push(heading, '', note, '', ...list, '');
}

lines.push(
  '## Pages',
  '',
  ...pages.map((p) => `- [${p.fm.title}](${p.url}): ${oneLine(p.fm.description)}`),
  ...languages().filter((l) => !isDefault(l)).map((l) => `- [${config.languages[l].title} (${l})](${base}/${l}/): ${oneLine(config.languages[l].description)}`),
  '',
);

for (const [key, category] of Object.entries(catalogue.categories)) {
  const projects = catalogue.projects.filter((p) => p.category === key);
  if (!projects.length) continue;
  lines.push(`## ${category.name}`, '', `${oneLine(category.description)} ${base}/projects/${key}/`, '');
  for (const p of projects) {
    const live = p.url ? ` Live: ${p.url}` : '';
    lines.push(
      `- [${p.name}](${me.repoUrl(p.repo)}): ${oneLine(p.tagline)}${live}`,
    );
  }
  lines.push('');
}

// The supervisory layer the site is built under, as the catalogue describes it.
const majordomus = me.majordomusUrl && catalogue.projects.find((p) => p.url?.replace(/\/$/, '') === me.majordomusUrl.replace(/\/$/, ''));
lines.push(
  '## Optional',
  '',
  ...(majordomus ? [`- [${majordomus.name}](${me.majordomusUrl}): ${oneLine(majordomus.tagline)}`] : []),
  `- [Full index for language models](${base}/llms-full.txt): every original repository with its links`,
  `- [GitHub profile](${me.githubUrl})`,
  `- [GitLab profile](${me.gitlabUrl})`,
  '',
);

const text = lines.join('\n');

// llms-full.txt: the summary above, then every original repository, grouped by inferred category.
const recent = readJson('data/recent.json');
// Every original repository has its page (scripts/build-work.mjs), dated as measured: the first
// year (creation or the oldest commit read), the last commit, and recent (its period) or archive.
// Its page in every language: the default one at the root, every other under /<lang>/.
const workPages = (name) => languages().map((l) => `${isDefault(l) ? 'page' : `${l} page`} ${base}${isDefault(l) ? '' : `/${l}`}/work/${slug(name)}/`);
const workPage = new Set(recent.repos.map((r) => r.name));
const detail = new Map(recent.repos.map((r) => [r.name, r]));
const datesOf = (r) => {
  const d = detail.get(r.name);
  if (!d) return r.created_at.slice(0, 4);
  const first = Math.min(...[d.created_at, ...d.commits.map((c) => c.at)].filter(Boolean).map((x) => new Date(x).getUTCFullYear()));
  const last = new Date(d.last_commit ?? d.pushed_at).getUTCFullYear();
  return `${first < last ? `${first}–${last}` : last}, ${d.period ? `active within ${d.period} months` : 'archive'}`;
};
// The dossiers: what an agent inferred from each repository's files, with its provenance.
const dossiers = new Map(readdirSync(join(ROOT, 'data/dossiers')).filter((f) => f.endsWith('.json')).sort()
  .map((f) => readJson(`data/dossiers/${f}`)).map((d) => [d.repo, d]));
const dossierLabel = (d) => `Dossier, inferred from its files at commit ${d.sources.commit.slice(0, 8)} on ${d.sources.read_at}, confidence ${d.confidence} (not measured)`;
const dossierLine = (d) => `  - ${dossierLabel(d)}: ${oneLine(d.summary.en)} Problem: ${oneLine(d.problem.en)} Solution: ${oneLine(d.solution.en)}`;
// Every service with its words (data/services.toml): when it fits, the steps with their sources, what
// is delivered, what it is not, and the questions with their answers, as its page states them.
const services = loadServices().services;
const serviceText = (s) => [`### ${s.name}`, '', `${base}/services/${s.id}/`, '', oneLine(s.promise), '', `Problem: ${oneLine(s.problem)}`, `When to call: ${s.signals.map(oneLine).join(' ')}`, '',
  ...s.steps.map((x, i) => `${i + 1}. ${x.name}: ${oneLine(x.text)}${x.sources?.length ? ` Sources: ${x.sources.join(', ')}.` : ''}`), '',
  ...s.deliverables.map((d) => `- Deliverable, ${d.name}: ${oneLine(d.text)}`), ...s.limits.map((x) => `- Limit: ${oneLine(x)}`), '',
  ...s.questions.flatMap((x) => [`Q: ${oneLine(x.q)}`, `A: ${oneLine(x.a)}`, ''])];
const full = [text.trimEnd(), '', '## Services in full', '', ...services.flatMap(serviceText), '## Every original repository', '',
  `> ${index.counts.own} repositories on GitHub and GitLab where the owner wrote at least half of the commits,`,
  `> derived ${index.generated_at}. Forks and mirrors (${index.counts.forks + index.counts.mirrors}) are not listed.`, ''];
for (const [key, category] of Object.entries(catalogue.categories)) {
  const repos = index.repos.filter((r) => r.category === key);
  if (!repos.length) continue;
  full.push(`### ${category.name} (${repos.length})`, '');
  for (const r of repos) {
    const links = [...(workPage.has(r.name) ? workPages(r.name) : []), r.hosts.github && `GitHub ${r.hosts.github}`, r.hosts.gitlab && `GitLab ${r.hosts.gitlab}`, r.site && `site ${r.site}`].filter(Boolean).join('; ');
    const facts = [r.language, datesOf(r), r.stars ? `${r.stars} stars` : null, r.supervised ? 'supervised by Majordomus' : null].filter(Boolean).join(', ');
    full.push(`- ${r.name}${r.description ? `: ${oneLine(r.description)}` : ''} (${facts}). ${links}`);
    if (dossiers.has(r.name)) full.push(dossierLine(dossiers.get(r.name)));
  }
  full.push('');
}
const fullText = full.join('\n');

// What the order promises, asserted on the text (the committed file must equal it).
function promises(body) {
  const found = [];
  if (!h) return found;
  const quote = body.split('\n').find((l) => l.startsWith('> ')) ?? '';
  if (!quote.startsWith(`> ${me.author}: ${h.headline}`)) found.push(`static/llms.txt: the summary does not start with the name and the headline ("${quote.slice(0, 80)}")`);
  for (const part of [h.workplace, hireUrl]) if (!quote.toLowerCase().includes(part.toLowerCase())) found.push(`static/llms.txt: the summary does not name ${part}`);
  // The hire summary opens the file: the first paragraph after the blockquote is the lead sentence
  // of /hire/, and the twin and the machines page are linked before the first section.
  const top = body.split('\n## ')[0];
  const para = top.split('\n\n').map((x) => x.trim()).filter(Boolean)[2] ?? '';
  if (para !== lead) found.push(`static/llms.txt: the first paragraph is "${para.slice(0, 60)}", not the /hire/ lead sentence`);
  for (const u of [twinUrl, machinesUrl, resumeUrl]) if (!top.includes(`(${u})`)) found.push(`static/llms.txt: ${u} is not linked before the first section`);
  const first = body.split('\n').find((l) => l.startsWith('## '));
  if (first !== '## Hire') found.push(`static/llms.txt: the first section is "${first}", not "## Hire"`);
  const names = new Set([...index.skills.languages, ...index.skills.technologies].map((x) => x.name));
  const section = body.split('\n## Skills\n')[1]?.split('\n## ')[0];
  if (!section) found.push('static/llms.txt: no "## Skills" section');
  for (const l of (section ?? '').split('\n').filter((x) => x.startsWith('- '))) {
    const name = l.match(/^- \[([^\]]+)\]/)?.[1];
    if (!names.has(name)) found.push(`static/llms.txt: the skill line "${l.slice(0, 60)}" names no skill of data/index.json`);
  }
  return found;
}

// Every dossier of an original repository is in llms-full.txt, under its repository, labelled.
function promisesFull(body) {
  const found = [];
  const lines = body.split('\n');
  const listed = new Set(index.repos.map((r) => r.name));
  for (const s of services) if (!body.includes(serviceText(s).join('\n'))) found.push(`static/llms-full.txt: the service ${s.id} is not written in full`);
  for (const [repo, d] of dossiers) {
    if (!listed.has(repo)) continue;
    const at = lines.findIndex((l) => l.startsWith(`- ${repo}:`) || l.startsWith(`- ${repo} (`));
    const line = lines[at + 1] ?? '';
    if (at === -1 || !line.startsWith(`  - ${dossierLabel(d)}: `)) found.push(`static/llms-full.txt: ${repo} lacks its dossier labelled "${dossierLabel(d)}"`);
    else if (!line.includes(oneLine(d.summary.en))) found.push(`static/llms-full.txt: ${repo}'s dossier line is not its summary`);
  }
  return found;
}

const outputs = [[TARGET, text], [TARGET_FULL, fullText]];
if (CHECK) {
  const stale = outputs.filter(([path, content]) => {
    try {
      return readFileSync(path, 'utf8') !== content;
    } catch {
      return true;
    }
  });
  const findings = [...stale.map(([path]) => `${path.slice(ROOT.length + 1)} is stale`), ...promises(readFileSync(TARGET, 'utf8')), ...promises(text),
    ...promisesFull(readFileSync(TARGET_FULL, 'utf8')), ...promisesFull(fullText)];
  report([...new Set(findings)], `static/llms.txt and llms-full.txt are current${h ? '; the summary names the owner, the headline and /hire/, Hire is the first section, every skill is measured' : ''}; `
    + `${dossiers.size} dossiers labelled inferred with commit and date`);
} else {
  for (const [path, content] of outputs) writeFileSync(path, content);
  console.log('static/llms.txt and llms-full.txt written');
}
