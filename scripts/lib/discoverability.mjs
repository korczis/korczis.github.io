// The discoverability of the site to answer engines, crawlers and sourcing tools, measured per
// channel on a built site (rule project.bot-discoverability). scripts/check-discoverability.mjs is
// the gate and the report; the quality ratchet imports metrics() from here.
//
// Every channel is a list of assertions on the build and the data, each passed or failed:
//   robots     every agent of data/crawlers.toml is named in robots.txt and may fetch every path of
//              its `paths` (RFC 9309 group selection and longest match; the evaluator is first run
//              on fixtures it must refuse), the Sitemap line names the sitemap, llms.txt is named;
//   sitemap    every lastmod is a valid date, none in the future; home, about and /hire/ of every
//              language carry one;
//   indexnow   the key of data/crawlers.toml [indexnow] is valid and served as /<key>.txt, and the
//              deploy submits after its production verify, never failing it (pages.yml); with
//              indexnowSelfTest(), scripts/indexnow.mjs is run on fixtures against a local endpoint;
//   head       per /hire/: the title and the description name the role, remote and availability,
//              the title the author; og:type profile, a canonical, the twin declared;
//   jsonld     per /hire/: ProfilePage whose mainEntity is the Person, jobTitle is the headline, and
//              every row of data/discoverability.toml [[parity]] present with its anchor on the page;
//   extractor  per /hire/: within the first [extractor] budget characters of the reader-mode text
//              (scripts/lib/extract.mjs) come the h1, the lead sentence, the availability and the
//              first [extractor] proof evidence links;
//   llms       llms.txt opens with the lead sentence after its summary and links the twin, the
//              machines page and resume.json before its first section;
//   twin       per /hire/: index.md exists, equals the page's extraction, opens with its h1;
//   resume     per language: resume.json basics carry the name, the headline, the lead sentence and
//              exactly the profiles of the JSON-LD sameAs;
//   entity     one name, one headline and one link set across the JSON-LD, llms.txt, resume.json,
//              the Open Graph profile tags, rel="me" and the measured GitHub profile name.
// A channel's value is the share of its assertions that pass (0-100, direction up); two continuous
// metrics ride along: where the lead sentence starts in the extraction and in llms.txt (down).
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, identity, isDefault, languages, local, readJson, readToml, roleNoun, t } from './derive.mjs';
import { decode, extract, norm, plainText, toMarkdown } from './extract.mjs';
import { hireLead } from './hire.mjs';

export const CHANNELS = ['robots', 'sitemap', 'indexnow', 'head', 'jsonld', 'extractor', 'llms', 'twin', 'resume', 'entity'];

// --- robots.txt, as RFC 9309 reads it -----------------------------------------------------------
export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let rules = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      if (!current || rules) { current = { agents: [], rules: [] }; groups.push(current); rules = false; }
      current.agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      if (!current) continue;
      rules = true;
      if (value || key === 'allow') current.rules.push({ allow: key === 'allow', path: value });
    } else if (key === 'sitemap') sitemaps.push(value);
  }
  return { groups, sitemaps };
}
const pattern = (path) => new RegExp(`^${path.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$|\$$/, '$')}`);
// May this agent fetch this path? The groups naming its token, else the * groups; the longest
// matching rule wins, allow on a tie; no matching rule allows (RFC 9309 sections 2.2.1 and 2.2.2).
export function allowed({ groups }, ua, path) {
  const token = ua.toLowerCase();
  let chosen = groups.filter((g) => g.agents.includes(token));
  if (!chosen.length) chosen = groups.filter((g) => g.agents.includes('*'));
  let best = null;
  for (const r of chosen.flatMap((g) => g.rules)) {
    if (r.path === '' || !pattern(r.path).test(path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}
// The evaluator, proven against what it must refuse before it judges the build.
export function robotsSelfTest() {
  const cases = [
    ['User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n', 'GPTBot', '/hire/', false],
    ['User-agent: *\nDisallow: /hire/\n', 'ClaudeBot', '/hire/', false],
    ['User-agent: *\nDisallow: /\nAllow: /hire/\n', 'bingbot', '/hire/', true],
    ['User-agent: *\nDisallow: /*.md$\n', 'PerplexityBot', '/hire/index.md', false],
    ['User-agent: OAI-SearchBot\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: *\nDisallow: /\n', 'oai-searchbot', '/llms.txt', true],
  ];
  return cases.filter(([text, ua, path, want]) => allowed(parseRobots(text), ua, path) !== want)
    .map(([, ua, path, want]) => `the robots evaluator ${want ? 'refuses' : 'admits'} ${ua} on ${path} in its fixture`);
}

// --- helpers -------------------------------------------------------------------------------------
const read = (site, rel) => (existsSync(join(site, rel)) ? readFileSync(join(site, rel), 'utf8') : null);
const meta = (html, key) => {
  const m = html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`));
  return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'") : null;
};
const graphOf = (html) => {
  try {
    return JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '')['@graph'] ?? [];
  } catch { return []; }
};
const lower = (s) => norm(s).toLowerCase();

function channel(id) {
  const c = { id, passed: 0, total: 0, findings: [] };
  c.assert = (ok, what) => { c.total += 1; if (ok) c.passed += 1; else c.findings.push(what); return ok; };
  return c;
}

// --- the measurement -----------------------------------------------------------------------------
export function measure({ site = join(ROOT, 'public'), root = ROOT } = {}) {
  const me = identity();
  const cv = readToml('data/cv.toml');
  const crawlers = readToml('data/crawlers.toml');
  const conf = readToml('data/discoverability.toml');
  const langs = languages();
  const hiring = cv.hire?.available === true;
  const prefix = (lang) => (isDefault(lang) ? '' : `${lang}/`);
  const url = (lang, path = '') => `${me.base}/${prefix(lang)}${path}`;
  const out = Object.fromEntries(CHANNELS.map((id) => [id, channel(id)]));
  const numbers = {};

  // robots
  const robots = out.robots;
  for (const f of robotsSelfTest()) robots.assert(false, f);
  const rtext = read(site, 'robots.txt');
  if (robots.assert(rtext !== null, 'robots.txt is not in the build')) {
    const parsed = parseRobots(rtext);
    const named = new Set(parsed.groups.flatMap((g) => g.agents));
    for (const c of crawlers.crawlers) {
      const refused = crawlers.paths.filter((p) => !allowed(parsed, c.ua, p));
      robots.assert(named.has(c.ua.toLowerCase()) && !refused.length,
        `${c.ua} (${c.vendor}) is ${named.has(c.ua.toLowerCase()) ? `refused ${refused.join(', ')}` : 'not named in robots.txt'}`);
    }
    robots.assert(parsed.sitemaps.includes(`${me.base}/sitemap.xml`), `robots.txt names no Sitemap ${me.base}/sitemap.xml`);
    // a project's own sitemap is read only when the robots.txt of the host root names it
    const projectMaps = parsed.sitemaps.filter((s) => s !== `${me.base}/sitemap.xml`).sort();
    const own = readToml('data/projects.toml').projects.filter((p) => p.sitemap).map((p) => `${p.url}sitemap.xml`).sort();
    robots.assert(projectMaps.join() === own.join(), `robots.txt names the project sitemaps ${projectMaps.join(', ') || 'none'}, data/projects.toml says ${own.join(', ') || 'none'}`);
    robots.assert(rtext.includes(`${me.base}/llms.txt`), 'robots.txt does not point at llms.txt');
    numbers.admitted = crawlers.crawlers.length - robots.findings.filter((f) => / \(.*\) is /.test(f)).length;
  }

  // sitemap
  const sm = out.sitemap;
  const stext = read(site, 'sitemap.xml') ?? '';
  const entries = [...stext.matchAll(/<url>\s*<loc>([^<]*)<\/loc>(?:\s*<lastmod>([^<]*)<\/lastmod>)?/g)].map((m) => ({ loc: m[1], lastmod: m[2] }));
  const tomorrow = Date.now() + 86400000;
  const bad = entries.filter((e) => e.lastmod && (Number.isNaN(Date.parse(e.lastmod)) || Date.parse(e.lastmod) > tomorrow || Date.parse(e.lastmod) < Date.parse('2000-01-01')));
  sm.assert(entries.length > 0 && !bad.length, `sitemap.xml: ${entries.length ? `${bad.length} lastmod not a past date (${bad.slice(0, 3).map((e) => e.loc).join(', ')})` : 'no entries'}`);
  for (const lang of langs) {
    for (const path of ['', 'about/', ...(hiring ? ['hire/'] : [])]) {
      const e = entries.find((x) => x.loc === url(lang, path));
      sm.assert(Boolean(e?.lastmod), `sitemap.xml: ${url(lang, path)} has no lastmod`);
    }
  }
  numbers.lastmodShare = entries.length ? Math.round((entries.filter((e) => e.lastmod).length / entries.length) * 1000) / 10 : 0;

  // indexnow
  const ix = out.indexnow;
  const key = crawlers.indexnow?.key ?? '';
  ix.assert(/^[A-Za-z0-9-]{8,128}$/.test(key), `data/crawlers.toml [indexnow] key "${key}" is not 8-128 letters, digits or dashes`);
  ix.assert(read(site, `${key}.txt`)?.trim() === key, `/${key}.txt is not in the build with the key as its content`);
  const pages = existsSync(join(root, '.github/workflows/pages.yml')) ? readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8') : '';
  const verifyJob = pages.split(/\n {2}verify:\n/)[1] ?? '';
  const step = verifyJob.split(/\n {6}- /).find((s) => s.includes('scripts/indexnow.mjs')) ?? '';
  ix.assert(Boolean(step) && verifyJob.indexOf('scripts/indexnow.mjs') > verifyJob.indexOf('scripts/audit-ui.mjs'),
    'pages.yml: the verify job does not run scripts/indexnow.mjs after the production audit');
  ix.assert(/continue-on-error:\s*true/.test(step), 'pages.yml: the IndexNow step can fail the deploy (continue-on-error: true)');

  const hirePages = {};
  if (hiring) {
    for (const lang of langs) {
      const rel = `${prefix(lang)}hire/index.html`;
      const html = read(site, rel);
      const head = out.head;
      if (!head.assert(html !== null, `${rel} is not in the build`)) continue;
      const headline = local(cv.hire, 'headline', lang) ?? cv.hire.headline;
      const role = lower(roleNoun(headline));
      const avail = lower(t('hire_status', lang));
      const remote = lower(t('hire_workplace_remote', lang));
      const title = norm(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
      const desc = norm(meta(html, 'description') ?? '');
      const name = me.nameIn(lang);
      head.assert(title.includes(name), `${rel}: the title "${title}" does not name ${name}`);
      for (const [what, text] of [['title', title], ['description', desc]]) {
        for (const [word, label] of [[role, 'the role'], [remote, 'remote'], [avail, 'availability']]) {
          head.assert(lower(text).includes(word), `${rel}: the ${what} "${text}" does not name ${label} ("${word}")`);
        }
      }
      head.assert(meta(html, 'og:type') === 'profile', `${rel}: og:type is not profile`);
      head.assert(/<link rel="canonical" href="[^"]+\/hire\/">/.test(html), `${rel}: no canonical /hire/ URL`);
      head.assert(html.includes(`<link rel="alternate" type="text/markdown" href="${url(lang, 'hire/index.md')}"`), `${rel}: the markdown twin is not declared`);
      head.assert(/og\/(cs-)?hire\.png/.test(meta(html, 'og:image') ?? ''), `${rel}: og:image is not the hire card`);

      // jsonld
      const jl = out.jsonld;
      const graph = graphOf(html);
      const person = graph.find((n) => n['@type'] === 'Person');
      const pageNode = graph.find((n) => n['@type'] === 'ProfilePage');
      jl.assert(Boolean(person && pageNode && pageNode.mainEntity?.['@id'] === person['@id']), `${rel}: no ProfilePage whose mainEntity is the Person`);
      jl.assert(person?.jobTitle === headline, `${rel}: jobTitle "${person?.jobTitle}" is not the headline`);
      for (const row of conf.parity ?? []) {
        const node = graph.find((n) => n['@type'] === row.node);
        const value = node?.[row.property];
        jl.assert(value !== undefined && !(Array.isArray(value) && !value.length), `${rel}: ${row.node}.${row.property} is not in the JSON-LD`);
        jl.assert(html.includes(`id="${row.anchor}"`), `${rel}: ${row.node}.${row.property} has no visible twin #${row.anchor}`);
      }

      // extractor
      const ex = out.extractor;
      const blocks = extract(html);
      const text = plainText(blocks);
      const budget = conf.extractor.budget;
      const first = norm(text.slice(0, budget));
      const lead = norm(hireLead(lang, cv));
      const h1 = norm(blocks.find((b) => b.tag === 'h1')?.text);
      ex.assert(h1.includes(me.author) && h1.includes(norm(headline)), `${rel}: the extracted h1 "${h1}" lacks the author or the headline`);
      ex.assert(first.includes(h1), `${rel}: the h1 is not within the first ${budget} extracted characters`);
      const shown = norm(decode((html.match(/<p\b[^>]*data-hire-lead[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '').replace(/<[^>]+>/g, ' ')));
      ex.assert(shown === lead, `${rel}: the visible lead "${shown.slice(0, 60)}" is not the lead sentence of data/cv.toml and i18n hire_lead`);
      ex.assert(first.includes(lead), `${rel}: the lead sentence is not within the first ${budget} extracted characters`);
      ex.assert(lower(first).includes(lower(t('hire_status', lang))), `${rel}: availability is not within the first ${budget} extracted characters`);
      const proof = [...html.matchAll(/data-proof="([^"]+)"[^>]*>\s*<p><a [^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].slice(0, conf.extractor.proof);
      ex.assert(proof.length === conf.extractor.proof, `${rel}: ${proof.length} proof items, [extractor] proof asks for ${conf.extractor.proof}`);
      for (const [, repo, , label] of proof) ex.assert(first.includes(norm(decode(label))), `${rel}: the proof link ${repo} is not within the first ${budget} extracted characters`);
      if (isDefault(lang)) numbers.extractorLeadOffset = norm(text).indexOf(lead);

      // twin
      const tw = out.twin;
      const twin = read(site, `${prefix(lang)}hire/index.md`);
      if (tw.assert(twin !== null, `${prefix(lang)}hire/index.md is not in the build (scripts/build-twins.mjs)`)) {
        const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
        tw.assert(twin === toMarkdown(blocks, canonical), `${prefix(lang)}hire/index.md differs from the page's extraction`);
        tw.assert(norm(twin.split('\n').find((l) => l.startsWith('# '))) === `# ${h1}`, `${prefix(lang)}hire/index.md does not open with the h1`);
        tw.assert(norm(twin).indexOf(lead) > -1 && norm(twin).indexOf(lead) < 600, `${prefix(lang)}hire/index.md does not carry the lead within its first 600 characters`);
        tw.assert(!twin.includes('<!--'), `${prefix(lang)}hire/index.md carries an HTML comment`);
      }
      hirePages[lang] = { html, person, h1, lead };
    }
  }

  // llms
  const ll = out.llms;
  const llms = read(site, 'llms.txt') ?? '';
  if (hiring) {
    const lead = hireLead(langs[0], cv);
    const top = llms.split('\n## ')[0];
    const para = top.split('\n\n').map((x) => x.trim()).filter(Boolean)[2] ?? '';
    ll.assert(para === lead, 'llms.txt: the first paragraph after the summary is not the /hire/ lead sentence');
    for (const u of [`${me.base}/hire/index.md`, `${me.base}/hire/machines/`, `${me.base}/resume.json`]) ll.assert(top.includes(`(${u})`), `llms.txt: ${u} is not linked before the first section`);
    ll.assert(llms.split('\n').find((l) => l.startsWith('## ')) === '## Hire', 'llms.txt: ## Hire is not the first section');
    ll.assert((read(site, 'llms-full.txt') ?? '').startsWith(llms.trimEnd()), 'llms-full.txt does not open with llms.txt');
    numbers.llmsLeadOffset = llms.indexOf(lead);
  }

  // resume and entity
  const rs = out.resume;
  const en = out.entity;
  const sameAs = new Set(hirePages[langs[0]]?.person?.sameAs ?? []);
  const unclaimed = new Set(readToml('data/glossary.toml').terms.filter((g) => g.claimed === false).map((g) => g.term));
  for (const lang of langs) {
    const r = (() => { try { return JSON.parse(read(site, `${prefix(lang)}resume.json`) ?? 'null'); } catch { return null; } })();
    if (!rs.assert(Boolean(r?.basics), `${prefix(lang)}resume.json is not in the build`)) continue;
    rs.assert(r.basics.name === me.nameIn(lang), `${prefix(lang)}resume.json: basics.name "${r.basics.name}" is not ${me.nameIn(lang)}`);
    const named = (r.skills ?? []).map((s) => s.name).filter((name) => unclaimed.has(name));
    rs.assert(!named.length, `${prefix(lang)}resume.json: skills the owner does not claim: ${named.join(', ')}`);
    if (hiring) {
      rs.assert(r.basics.label === (local(cv.hire, 'headline', lang) ?? cv.hire.headline), `${prefix(lang)}resume.json: basics.label is not the headline`);
      rs.assert(norm(r.basics.summary) === norm(hirePages[lang]?.lead), `${prefix(lang)}resume.json: basics.summary is not the /hire/ lead sentence`);
      const profiles = new Set(r.basics.profiles.map((p) => p.url));
      rs.assert(profiles.size === sameAs.size && [...profiles].every((u) => sameAs.has(u)), `${prefix(lang)}resume.json: the profiles differ from the JSON-LD sameAs`);
    }
  }
  const github = readJson('data/github.json');
  en.assert(!github.profile?.name || github.profile.name === me.author, `data/github.json: the GitHub name "${github.profile?.name}" is not ${me.author}`);
  en.assert(llms.startsWith(`# ${me.author}\n`), `llms.txt: the title is not "# ${me.author}"`);
  for (const [lang, p] of Object.entries(hirePages)) {
    en.assert(p.person?.name === me.author, `${prefix(lang)}hire/: the JSON-LD name "${p.person?.name}" is not ${me.author}`);
    en.assert(`${meta(p.html, 'profile:first_name')} ${meta(p.html, 'profile:last_name')}` === me.author, `${prefix(lang)}hire/: profile:first_name and last_name are not ${me.author}`);
    const me1 = new Set([...p.html.matchAll(/<link rel="me" href="([^"]*)"/g)].map((m) => m[1]));
    en.assert(me1.size === sameAs.size && [...me1].every((u) => sameAs.has(u)), `${prefix(lang)}hire/: rel="me" differs from the JSON-LD sameAs`);
    en.assert(p.h1 === `${me.author} · ${norm(local(cv.hire, 'headline', lang) ?? cv.hire.headline)}`, `${prefix(lang)}hire/: the h1 is not the author and the headline`);
  }
  if (hiring) {
    const quote = llms.split('\n').find((l) => l.startsWith('> ')) ?? '';
    en.assert(quote.startsWith(`> ${me.author}: ${cv.hire.headline}`), 'llms.txt: the summary does not open with the name and the headline');
    for (const u of sameAs) en.assert(llms.includes(u), `llms.txt does not name the profile ${u}`);
  }

  const channels = CHANNELS.map((id) => {
    const c = out[id];
    return { id, passed: c.passed, total: c.total, value: c.total ? Math.round((c.passed / c.total) * 1000) / 10 : 100, findings: c.findings };
  });
  return { channels, numbers };
}

// The metrics the quality ratchet (scripts/quality.mjs) reads: [{ id, value, direction, tolerance }].
export function metrics(result = measure()) {
  const list = result.channels.map((c) => ({ id: `discoverability.${c.id}`, value: c.value, direction: 'up', tolerance: 0 }));
  const n = result.numbers;
  if (n.admitted !== undefined) list.push({ id: 'discoverability.robots.admitted', value: n.admitted, direction: 'up', tolerance: 0 });
  if (n.extractorLeadOffset !== undefined) list.push({ id: 'discoverability.extractor.lead_offset', value: n.extractorLeadOffset, direction: 'down', tolerance: 40 });
  if (n.llmsLeadOffset !== undefined) list.push({ id: 'discoverability.llms.lead_offset', value: n.llmsLeadOffset, direction: 'down', tolerance: 40 });
  list.push({ id: 'discoverability.sitemap.lastmod_share', value: n.lastmodShare ?? 0, direction: 'up', tolerance: 5 });
  return list;
}

// Days since the crawler list and the curated note were last checked against the vendors' pages.
export function freshness(now = Date.now()) {
  const crawlers = readToml('data/crawlers.toml');
  const note = readFileSync(join(ROOT, '.ai/repo/knowledge/curated/ai-readers-and-sourcing-tools.md'), 'utf8');
  const noteDate = note.match(/^Verified against the vendors' pages: (\d{4}-\d{2}-\d{2})\./m)?.[1] ?? null;
  const age = (d) => (d ? Math.floor((now - Date.parse(`${d}T00:00:00Z`)) / 86400000) : Infinity);
  return { max: crawlers.max_age_days, crawlers: { date: crawlers.verified, age: age(crawlers.verified) }, note: { date: noteDate, age: age(noteDate) } };
}

// scripts/indexnow.mjs runs only after a deploy, so the gate runs it here on fixtures against a local
// endpoint: it must submit exactly the new and the changed pages with the key and its location,
// send nothing on --dry-run, and exit 0 when the endpoint refuses, is unreachable, or the site has no
// sitemap or no key file. Returns the findings (empty when every case holds).
export async function indexnowSelfTest(root = ROOT) {
  const { key } = readToml('data/crawlers.toml').indexnow;
  const base = identity().base;
  const dir = mkdtempSync(join(tmpdir(), 'indexnow-'));
  const map = (rows) => `<?xml version="1.0"?><urlset>${rows.map(([u, d]) => `<url><loc>${base}/${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('')}</urlset>`;
  const site = join(dir, 'site');
  const bare = join(dir, 'bare');
  for (const d of [site, bare, join(dir, 'empty')]) mkdirSync(d);
  writeFileSync(join(site, 'sitemap.xml'), map([['same/', '2026-11-01'], ['moved/', '2026-12-01'], ['new/', '']]));
  writeFileSync(join(bare, 'sitemap.xml'), map([['only/', '']]));
  writeFileSync(join(site, `${key}.txt`), key);
  writeFileSync(join(dir, 'previous.xml'), map([['same/', '2026-11-01'], ['moved/', '2026-11-20']]));

  const received = [];
  let status = 200;
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { received.push(JSON.parse(body)); res.writeHead(status); res.end(status === 200 ? '' : 'refused'); });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const live = `http://127.0.0.1:${server.address().port}/indexnow`;
  const run = (args) => new Promise((ok) => execFile(process.execPath, [join(root, 'scripts/indexnow.mjs'), ...args], { cwd: root },
    (error, stdout) => ok({ code: error?.code ?? 0, out: stdout })));
  const findings = [];
  const expect = (cond, what) => { if (!cond) findings.push(`scripts/indexnow.mjs self-test: ${what}`); };
  try {
    let r = await run(['--site', site, '--previous', join(dir, 'previous.xml'), '--endpoint', live]);
    const sent = received.shift();
    expect(r.code === 0 && /answered 200/.test(r.out), `a 200 is not logged with exit 0 (${r.code}: ${r.out.trim().split('\n').pop()})`);
    expect(sent && JSON.stringify(sent.urlList) === JSON.stringify([`${base}/moved/`, `${base}/new/`]), `submitted ${JSON.stringify(sent?.urlList)}, not the moved and the new page`);
    expect(sent?.key === key && sent?.keyLocation === `${base}/${key}.txt` && sent?.host === identity().host, 'the key, its location or the host are not the configured ones');
    r = await run(['--site', site, '--previous', join(dir, 'previous.xml'), '--endpoint', live, '--dry-run']);
    expect(r.code === 0 && received.length === 0 && /2 of 3 pages changed/.test(r.out), '--dry-run sent a request or miscounted');
    status = 422;
    r = await run(['--site', site, '--endpoint', live]);
    expect(r.code === 0 && /answered 422/.test(r.out) && received.shift()?.urlList?.length === 3, 'a refusal fails the run, or no previous sitemap does not submit every page');
    server.close();
    r = await run(['--site', site, '--endpoint', live]);
    expect(r.code === 0 && /unreachable/.test(r.out), 'an unreachable endpoint fails the run');
    r = await run(['--site', bare, '--endpoint', live]);
    expect(r.code === 0 && /key file .* is not in/.test(r.out), 'a site without the key file is not refused quietly');
    r = await run(['--site', join(dir, 'empty'), '--endpoint', live]);
    expect(r.code === 0 && /does not exist, nothing submitted/.test(r.out), 'a site without a sitemap is not skipped quietly');
    r = await run(['--site', join(dir, 'empty'), '--previous', join(dir, 'previous.xml'), '--endpoint', live, '--dry-run']);
    expect(r.code === 0, '--dry-run without a sitemap fails');
    writeFileSync(join(site, 'sitemap.xml'), map([['same/', '2026-11-01']]));
    r = await run(['--site', site, '--previous', join(dir, 'previous.xml'), '--endpoint', live]);
    expect(r.code === 0 && /0 of 1 pages changed/.test(r.out), 'an unchanged sitemap is submitted');
    writeFileSync(join(site, 'sitemap.xml'), map(Array.from({ length: 25 }, (_, i) => [`p${i}/`, ''])));
    r = await run(['--site', site, '--endpoint', live, '--dry-run']);
    expect(r.code === 0 && /and 5 more/.test(r.out), 'a long list is not shortened in the log');
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
  return findings;
}

