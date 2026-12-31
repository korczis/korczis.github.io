#!/usr/bin/env node
// Every gate is proven against the build it must refuse (rule project.new-code-tested): each case
// below puts one defect into a copy of the built site (public/, or SITE_DIR) or of the dossiers,
// runs the gate over that copy, and requires exit 1 with the gate naming that defect. A gate that
// passes a broken input is itself broken, and this gate fails then. The defects are mutations of the
// real build and data, derived (the first dossier with related work, the newest #latest entry), so
// they follow the site rather than a fixture that drifts from it. A mode of a gate that only
// reports, or that judges the calendar (--freshness, as of the day the list was verified), is run
// once on the real build and must answer (exit 0 and its verdict).
//
// The copy of the site is linked file by file into a scratch directory (copied where a link cannot
// be made); a mutated file replaces its link and is put back after its case, so the build itself is
// never written. Every gate runs as its own process: under NODE_V8_COVERAGE (npm run verify, CI)
// their refusal branches count as run.
//
// usage: npm run build && node scripts/check-refusals.mjs
//        exit 0 when every gate refused its defect, 1 naming each that did not
import { spawnSync } from 'node:child_process';
import {
  copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, slug } from './lib/derive.mjs';
import { freshness } from './lib/discoverability.mjs';
import { cliArgs } from './lib/cli.mjs';

cliArgs();
const SITE = process.env.SITE_DIR || join(ROOT, 'public');
const DOSSIERS = join(ROOT, 'data/dossiers');

if (!existsSync(join(SITE, 'index.html'))) { console.error(`✗ ${SITE}/index.html does not exist: run npm run build first`); process.exit(1); }

const dossiers = readdirSync(DOSSIERS).filter((f) => f.endsWith('.json')).sort()
  .map((f) => ({ file: f, data: JSON.parse(readFileSync(join(DOSSIERS, f), 'utf8')) }));
const related = dossiers.find((d) => d.data.related?.length);
const page = (d) => `work/${slug(d.data.repo)}/index.html`;

// Every JSON-LD block of a page, each passed through edit(json) and written back.
const editJsonLd = (html, edit) => html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g,
  (_, open, body, close) => `${open}${JSON.stringify(edit(JSON.parse(body)))}${close}`);
const walk = (node, visit) => {
  if (Array.isArray(node)) node.forEach((n) => walk(n, visit));
  else if (node && typeof node === 'object') { visit(node); Object.values(node).forEach((v) => walk(v, visit)); }
  return node;
};
const verified = (() => { const f = freshness(); return [f.crawlers.date, f.note.date].sort().at(-1); })();
const broken = (d, mermaid) => JSON.stringify({ ...d.data, architecture: { ...d.data.architecture, mermaid } }, null, 2);

// A case: the gate's argv ({work}: the scratch directory, {dossiers}: the case's dossiers), the
// site files it mutates ({ rel: text => text }), the dossier directory it is handed ({ omit: [files],
// put: { file: text } }, copied from data/dossiers otherwise), its environment, the exit status it
// must give (1 unless said) and the texts its output must hold.
const CASES = [
  // A language only the measurement found: the refresh lands with a warning, the monitor refuses it.
  {
    id: 'glossary-measured-language-warns',
    gate: ['scripts/check-glossary.mjs', '--recent', '{unknown}'],
    status: 0,
    expect: ['Unheardof (data/recent.json', 'has no term in data/glossary.toml', 'PASS'],
  },
  {
    id: 'glossary-measured-language-strict',
    gate: ['scripts/check-glossary.mjs', '--strict', '--recent', '{unknown}'],
    expect: ['✗ Unheardof (data/recent.json', 'glossary: 1 finding(s), FAIL'],
  },
  // "44 003 příspěvků" is one number: its last group is no count of three. A true three is one.
  {
    id: 'numerals-grouped-number',
    gate: ['scripts/check-numerals.mjs'],
    site: { 'cs/index.html': (html) => html.replace('</main>', '<p>44\u00a0003 příspěvků</p></main>') },
    status: 0,
    expect: ['every count agrees with its word'],
  },
  {
    id: 'numerals-disagree',
    gate: ['scripts/check-numerals.mjs'],
    site: { 'cs/index.html': (html) => html.replace('</main>', '<p>3 příspěvků</p></main>') },
    expect: ['3 příspěvků', 'disagree with the word after them'],
  },
  {
    id: 'landing-latest',
    gate: ['scripts/check-landing.mjs'],
    site: { 'index.html': (html) => html.replace(/(<li\b[^>]*\sdata-latest=")[^"]*"/, '$1refused-repository"') },
    expect: ['#latest lists [refused-repository'],
  },
  {
    id: 'landing-selected',
    gate: ['scripts/check-landing.mjs'],
    site: {
      'index.html': (html) => html.replace(/(<article\b[^>]*\sdata-selected=")[^"]*"/, '$1refused-repository"'),
      'cs/index.html': (html) => html.replace(/(<a href=")[^"]*("[^>]*\sdata-selected-work)/, '$1https://korczis.github.io/work/$2'),
    },
    expect: ['#instruments shows [refused-repository', 'the title links https://korczis.github.io/work/, not its page'],
  },
  {
    id: 'landing-spotlight-picture',
    gate: ['scripts/check-landing.mjs'],
    site: { 'index.html': (html) => html.replace('<img src="https://korczis.github.io/spotlight/en.png"', '<img src="https://korczis.github.io/grand-finale/social/en/page-home.png"') },
    expect: ['#spotlight shows https://korczis.github.io/grand-finale/social/en/page-home.png, not the measured Open Graph image https://korczis.github.io/spotlight/en.png'],
  },
  {
    id: 'pictures-dead',
    gate: ['scripts/pictures.mjs', '--site', '{work}/site'],
    site: { 'about/index.html': (html) => html.replace('</main>', '<img src="https://korczis.github.io/og/not-built.png" alt=""></main>') },
    expect: ['about/index.html: img src https://korczis.github.io/og/not-built.png is not a file this build serves', 'FAIL'],
  },
  {
    // The counts move with the build: a page dropped from the sitemap is no longer indexable.
    id: 'routes-stale',
    gate: ['scripts/routes.mjs', '--check', '--site', '{work}/site'],
    site: { 'sitemap.xml': (xml) => xml.replace(/<url>\s*<loc>https:\/\/korczis\.github\.io\/about\/<\/loc>[\s\S]*?<\/url>/, '') },
    expect: ['data/routes.json does not count this build: run node scripts/routes.mjs --write, then build again'],
  },
  {
    id: 'moved-stopped',
    gate: ['scripts/build-moved.mjs', '--check', '--site', '{work}/site'],
    site: {
      'weapon/index.html': (html) => html.replace(' + location.search', ''),
      '404.html': (html) => html.replace('["/weapon/", ', '["/weapons/", '),
    },
    expect: ['/weapon/ is not the page scripts/build-moved.mjs writes', '404.html does not lead /weapon/ on to https://weaponized.dev/'],
  },
  {
    // The browser suite itself, on one route of the real build with defects put in.
    id: 'e2e-route',
    gate: ['node_modules/@playwright/test/cli.js', 'test', '-c', 'tests/e2e', '--grep', ' /about/$', '--reporter=line'],
    // Without coverage (empty, which Node does not overwrite): Playwright loads scripts/routes.mjs
    // through its own transform, so offsets it recorded would not be the file's (see listTests).
    env: { BASE_URL: '', NODE_V8_COVERAGE: '' },
    site: {
      'about/index.html': (html) => html
        .replace('<meta property="og:image" content="https://korczis.github.io/og/about.png">', '<meta property="og:image" content="https://korczis.github.io/og/home.png">')
        .replace('</main>', '<h1>A second title</h1><img src="https://korczis.github.io/og/not-built.png" alt=""><div style="width:2000px">wide</div></main>'),
    },
    expect: ['the picture https://korczis.github.io/og/not-built.png does not load', '2 rendered h1 elements, not one',
      'px wider than the phone viewport', 'og:image https://korczis.github.io/og/home.png is not this page\'s own: 1 other page(s) name it too', '1 failed'],
  },
  {
    id: 'landing-production',
    gate: ['scripts/check-landing.mjs'],
    site: {
      'index.html': (html) => html.replace(/(data-production="[\s\S]*?): [^<]*(<\/a>)/, '$1$2').replace(/(<time datetime="[^"]*" class="tabular">)[^<]*/, '$1measured 1 Jan 2020'),
      'cs/index.html': (html) => html.replace(/<p\b([^>]*)\sdata-production="/, '<p$1 data-was-production="'),
    },
    expect: ['its production does not say "Production serves ', 'its production does not say "measured ', 'does not show its production ([data-production])'],
  },
  {
    id: 'seo-abstract',
    gate: ['scripts/check-seo.mjs'],
    site: { [page(dossiers[0])]: (html) => editJsonLd(html, (ld) => walk(ld, (n) => { if (n.abstract !== undefined) delete n.subjectOf; })) },
    expect: ['has an abstract no CreativeWork labels'],
  },
  {
    id: 'seo-service-question',
    gate: ['scripts/check-seo.mjs'],
    site: { 'services/due-diligence/index.html': (html) => html.replace('data-faq-item', 'data-was-a-question') },
    expect: ['services/due-diligence/index.html: FAQPage question "', 'is not a visible <summary>'],
  },
  {
    id: 'seo-unfinished-description',
    gate: ['scripts/check-seo.mjs'],
    site: { 'about/index.html': (html) => html.replace(/(<meta (?:name="description"|property="og:description") content="[^"]*?)[.!?…]"/g, '$1 and"') },
    expect: ['about/index.html: description stops in the middle of a thought', 'about/index.html: og:description stops in the middle of a thought'],
  },
  {
    // A shared link that says less than its page: a bare title, a picture without its own words, X
    // telling another story, no fact, no shape for search, an article tag on a page that is none.
    id: 'seo-social',
    gate: ['scripts/check-seo.mjs'],
    site: { 'about/index.html': (html) => html
      .replace(/<title>[^<]*/, '<title>About')
      .replace(/(<meta name="twitter:title" content=")[^"]*/, '$1Another')
      .replace(/<meta name="twitter:(?:label|data)1"[^>]*>/g, '')
      .replace('</head>', '<meta property="article:author" content="x"></head>')
      .replace(/"image": \[[^\]]*\]/, '"image": []') },
    expect: ['about/index.html: title is 5 characters, not 25-65', 'twitter:title is not og:title', 'no twitter:label1',
      'og:type is profile, but article: tags are on the page', 'JSON-LD image holds 0 of the 3 shapes'],
  },
  {
    // One format gone from the head, another said at a size it is not.
    id: 'og-site-formats',
    gate: ['scripts/build-og.mjs', '--check', '--site', '{work}/site'],
    site: { 'about/index.html': (html) => html.replace(/<meta property="og:image" content="[^"]*about-2x3\.png">/, '').replace(/(about-1x1\.png">\s*<meta property="og:image:type" content="image\/png">\s*<meta property="og:image:width" content=")1200/, '$1600') },
    expect: ['about/index.html: names 4 pictures, not 5', 'og/about-1x1.png is declared image/png 600x1200, not image/png 1200x1200'],
  },
  {
    id: 'og-site-no-build',
    gate: ['scripts/build-og.mjs', '--check', '--site', '{work}/no-build'],
    status: 2,
    expect: ['build-og.mjs: no built site at '],
  },
  {
    id: 'work-pages-related',
    gate: ['scripts/check-work-pages.mjs'],
    site: { [page(related)]: (html) => html.replace(/<a href="[^"]*"[^>]*\sdata-related="[^"]*"[^>]*>/, '<a>') },
    expect: [`sidebar related work is [`],
  },
  {
    id: 'work-pages-integration-missing',
    gate: ['scripts/check-work-pages.mjs'],
    site: { 'work/waveglass/index.html': (html) => html.replace('data-integration="waveglass-library-algoglyph"', '') },
    expect: ['work/waveglass/', 'shows the integrations [], data/integrations.json proves [waveglass-library-algoglyph]'],
  },
  {
    id: 'work-pages-integration-proof',
    gate: ['scripts/check-work-pages.mjs'],
    site: { 'cs/work/waveglass/index.html': (html) => html.replace(/(href="[^"]*native\/Cargo\.toml)#L\d+"/, '$1"') },
    expect: ['cs/work/waveglass/', 'integration waveglass-library-algoglyph does not link'],
  },
  {
    id: 'work-pages-live-site',
    gate: ['scripts/check-work-pages.mjs'],
    site: { 'work/grand-finale/index.html': (html) => html.replaceAll('href="https://ifever.dev/en/"', 'href="https://ifever.dev/"') },
    expect: ['work/grand-finale/', 'does not link the live site https://ifever.dev/en/'],
  },
  {
    id: 'work-pages-no-dossier',
    gate: ['scripts/check-work-pages.mjs', '--dossiers', '{dossiers}'],
    dossiers: { omit: [dossiers[0].file] },
    expect: ['JSON-LD has an abstract but the repository has no dossier'],
  },
  {
    id: 'dossiers-parse',
    gate: ['scripts/check-dossiers.mjs', '--dir', '{dossiers}'],
    dossiers: { put: { [dossiers[0].file]: broken(dossiers[0], 'flowchart LR\n  a[an unclosed label --> b') } },
    expect: ['architecture.mermaid does not parse ('],
  },
  {
    id: 'flowchart',
    gate: ['scripts/check-flowchart.mjs', '--dir', '{dossiers}', '--bundle', '{skewed}'],
    dossiers: {
      put: {
        [dossiers[0].file]: broken(dossiers[0], 'flowchart LR\n  a[an unclosed label --> b'),
        [dossiers[1].file]: broken(dossiers[1], 'flowchart LR\n  a --> b\n  b --> c'),
      },
    },
    expect: [`/${dossiers[0].file}: does not parse (`, `/${dossiers[1].file}: 4 to 12 nodes: got false`,
      `/${dossiers[2].file}: the browser bundle parses or lays it out differently`, 'flowchart: '],
  },
  {
    id: 'twins-stale',
    gate: ['scripts/build-twins.mjs', '--check'],
    site: { 'hire/index.md': (md) => `${md}\nA line the page does not have.\n` },
    expect: ["hire/index.md differs from its page's extraction"],
  },
  {
    id: 'twins-no-build',
    gate: ['scripts/build-twins.mjs', '--check', '--site', '{work}/no-build'],
    expect: ['no-build does not exist: run zola build first'],
  },
  {
    id: 'discoverability-robots',
    gate: ['scripts/check-discoverability.mjs', '--check'],
    site: { 'robots.txt': () => 'User-agent: *\nDisallow: /\n' },
    expect: ['✗ robots: '],
  },
  {
    id: 'discoverability-project-sitemap',
    gate: ['scripts/check-discoverability.mjs', '--check'],
    site: { 'robots.txt': (t) => t.replace(/^Sitemap: https:\/\/[^/\s]+\/\S+\/sitemap\.xml$/gm, '') },
    expect: ['✗ robots: robots.txt names the project sitemaps none'],
  },
  {
    id: 'discoverability-no-build',
    gate: ['scripts/check-discoverability.mjs', '--check'],
    env: { SITE_DIR: '{work}/no-build' },
    expect: ['no-build/index.html does not exist: run npm run build first'],
  },
  {
    id: 'crawlers-stale',
    gate: ['scripts/check-discoverability.mjs', '--freshness', '--at', '2999-01-01'],
    expect: ['data/crawlers.toml verified ', 'days old (at most'],
  },
  {
    id: 'crawlers-fresh',
    gate: ['scripts/check-discoverability.mjs', '--freshness', '--at', verified],
    status: 0,
    expect: ['crawlers: the list', 'PASS'],
  },
  {
    id: 'discoverability-report',
    gate: ['scripts/check-discoverability.mjs', '--report'],
    status: 0,
    expect: ['discoverability, per channel', 'weakest: ', 'next strategy (', 'crawler list verified '],
  },
  {
    id: 'discoverability-report-weakest',
    gate: ['scripts/check-discoverability.mjs', '--report'],
    site: { 'robots.txt': () => 'User-agent: *\nDisallow: /\n' },
    status: 0,
    expect: ['weakest: robots (', 'sourcing-tools.md): `robots`'],
  },
];

// The site's files linked into dir (copied where the file system refuses a link).
function mirror(from, to) {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const [a, b] = [join(from, e.name), join(to, e.name)];
    if (e.isDirectory()) mirror(a, b);
    else {
      try { linkSync(a, b); } catch { copyFileSync(a, b); }
    }
  }
}
// A file of the copy replaced by new text (never written through its link), and put back.
function replace(file, text) {
  unlinkSync(file);
  writeFileSync(file, text);
}
function restore(file, original) {
  unlinkSync(file);
  try { linkSync(original, file); } catch { copyFileSync(original, file); }
}

const work = mkdtempSync(join(tmpdir(), 'refusals-'));
const failures = [];
let passed = 0;
try {
  const site = join(work, 'site');
  mirror(SITE, site);
  // The browser's copy of the flowchart module, skewed: it parses every architecture to nothing.
  const skewed = join(work, 'skewed.js');
  writeFileSync(skewed, 'var KorczisFlowchart = { parse: () => ({ nodes: [], edges: [], groups: [] }), layout: () => ({ nodes: [] }),'
    + ' trace: () => ({}), neighbours: () => new Map(), FlowchartError: function FlowchartError() {} };\n');
  // The measurement with one more language in its first repository, which no glossary term names.
  const unknown = join(work, 'recent-unknown.json');
  const recent = JSON.parse(readFileSync(join(ROOT, 'data/recent.json'), 'utf8'));
  recent.repos[0].languages.push({ name: 'Unheardof', share: 50 });
  writeFileSync(unknown, JSON.stringify(recent));
  for (const c of CASES) {
    const dir = join(work, `dossiers-${c.id}`);
    if (c.dossiers) {
      mkdirSync(dir);
      for (const { file } of dossiers) {
        if ((c.dossiers.omit ?? []).includes(file)) continue;
        if (c.dossiers.put?.[file] !== undefined) writeFileSync(join(dir, file), c.dossiers.put[file]);
        else copyFileSync(join(DOSSIERS, file), join(dir, file));
      }
    }
    const changed = Object.entries(c.site ?? {}).map(([rel, mutate]) => {
      const file = join(site, rel);
      const was = readFileSync(file, 'utf8');
      const now = mutate(was);
      if (now === was) failures.push(`${c.id}: the mutation of ${rel} changed nothing: the site no longer has what it breaks`);
      replace(file, now);
      return [file, join(SITE, rel)];
    });
    const fill = (a) => a.replace('{dossiers}', dir).replace('{skewed}', skewed).replace('{unknown}', unknown).replace('{work}', work);
    const argv = c.gate.map(fill);
    const env = Object.fromEntries(Object.entries(c.env ?? {}).map(([k, v]) => [k, fill(v)]));
    const r = spawnSync(process.execPath, argv, { cwd: ROOT, env: { ...process.env, SITE_DIR: site, ...env }, encoding: 'utf8' });
    for (const [file, original] of changed) restore(file, original);
    const out = `${r.stdout}${r.stderr}`;
    const missing = c.expect.filter((t) => !out.includes(t));
    const status = c.status ?? 1;
    const held = r.status === status && !missing.length;
    if (held) { passed += 1; console.log(`ok   ${c.id}: ${argv[0]} ${status ? 'refused it' : 'answered'}`); }
    if (!held) failures.push(`${c.id}: ${argv.join(' ')} exited ${r.status} (expected ${status})${missing.length ? `, without ${missing.map((t) => JSON.stringify(t)).join(', ')}` : ''}\n${out.split('\n').slice(-15).join('\n')}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
for (const f of failures) console.error(`✗ ${f}`);
console.log(`refusals: ${passed} of ${CASES.length} cases held (${CASES.filter((c) => (c.status ?? 1) === 1).length} defects put in, each to be refused), ${failures.length ? 'FAIL' : 'PASS'}`);
process.exit(failures.length ? 1 : 0);
