// What a shared link of every page shows (rule project.seo-derived), derived from the page and data/:
// the card crates/social-card draws (title, description, pills, scene), the words for its picture and
// the facts under it. Pure: scripts/build-og.mjs reads the data and hands it in.
//
//   taxonomyPages(pages, site)     the tag pages Zola makes, as pages with front matter
//   cardOf(page, data)             { name, path, card, alt, facts } of one page
//   lostCard(data)                 the same for 404.html
//   checkCard(entry, data)         what is wrong with one, as findings
import { isDefault, defaultLanguage, ogPrefix, permalink, PROFILE_SCHEMAS, slug, t } from './derive.mjs';
import { draw } from './post-art.mjs';
import { cardArt } from './pf.mjs';
import { postOf } from './posts.mjs';

const MOST = 3; // names a fact lists before it stops
const ALT_MAX = 420; // characters X reads of an alt text

// The tag pages of every language, with the slug and texts templates/partials/seo.html gives them.
export function taxonomyPages(pages, { languages }) {
  const grouped = new Map();
  for (const page of pages) {
    for (const name of page.fm?.taxonomies?.tags ?? []) {
      const key = `${page.lang}\0${name}`;
      if (!grouped.has(key)) grouped.set(key, { name, lang: page.lang, n: 0 });
      grouped.get(key).n += 1;
    }
  }
  const make = (lang, tag, extra, title, description, image) => {
    const path = `${isDefault(lang) ? '' : `${lang}/`}tags${tag}`;
    return { rel: `taxonomy:/${path}/`, path: `/${path}/`, lang, fm: { path, title, description, extra: { ...extra, og_image: `og/${ogPrefix(lang)}${image}.png` } } };
  };
  const tags = [...grouped.values()].map(({ name, lang, n }) => {
    const id = slug(name.normalize('NFD').replace(/\p{M}/gu, ''));
    return make(lang, `/${id}`, { schema: 'tag', count: n }, t('tagged', lang, { tag: name }), t('tag_description', lang, { tag: name, n }), `tag-${id}`);
  });
  const lists = languages.map((lang) => make(lang, '', { schema: 'tag-list', count: tags.filter((x) => x.lang === lang).length },
    t('tags_title', lang), t('tags_description', lang), 'tags'));
  return [...tags, ...lists];
}

// The kind of a page: a key of [scenes] in data/social.toml. A list of things looks like the things.
const SECTIONS = { glossary: 'term', skills: 'skill', services: 'service', cases: 'case', work: 'repository', projects: 'category', repositories: 'category', academy: 'lesson', tags: 'tag' };
export function kindOf({ fm }, path) {
  if (fm.template === 'pf.html') return 'greeting';
  const { schema, category } = fm.extra;
  if (schema === 'project') return 'repository';
  if (category) return 'category';
  if (['term', 'tag', 'skill', 'service', 'case', 'lesson', 'post'].includes(schema)) return schema;
  return SECTIONS[path.split('/').at(-2)] ?? 'page';
}

const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
const names = (list) => list.slice(0, MOST).join(', ');

// The state of a repository: active within its period, or archive with its years.
export function stateOf(r, lang) {
  if (r.period) return t('og_pill_active', lang, { period: r.period });
  const years = [r.created_at, ...r.commits.map((c) => c.at)].filter(Boolean).map((x) => new Date(x).getUTCFullYear());
  const first = Math.min(...years);
  const last = new Date(r.last_commit ?? r.pushed_at).getUTCFullYear();
  return t('og_pill_archive', lang, { years: first < last ? `${first}–${last}` : String(last) });
}

// What each kind of page is told by: { facts: [[label, value], ...], open, chips, count, shares,
// tone, figures, alt }. `facts` stand under a preview and, their values, as pills on the card.
const TOLD = {
  repository({ page, lang, data }) {
    const r = data.repos.get(page.fm.extra.repo);
    if (!r) return { ...TOLD.page({ page, lang, data }), alt: ['repository_plain'] };
    const languages = r.languages.map((l) => l.name);
    const built = data.stacks.get(r.name) ?? languages;
    const list = languages.slice(0, MOST);
    return {
      facts: [...(built.length ? [[t('social_built', lang), names(built), 'quiet']] : []), [t('social_state', lang), stateOf(r, lang)]],
      open: r.site ? [t('og_pill_live', lang)] : [],
      chips: [...(r.supervised ? [t('og_pill_supervised', lang)] : []), ...built.slice(0, 4)],
      shares: r.languages.slice(0, MOST).map((l) => l.share / 100),
      tone: data.social.tones.categories[r.category],
      alt: list.length ? ['repository', { list: list.join(', ') }] : ['repository_plain'],
    };
  },
  term({ page, lang, data }) {
    const { kind, pages } = page.fm.extra;
    if (!kind) return TOLD.page({ page, lang, data });
    return {
      facts: [[t('social_kind', lang), t(`kind_term_${kind}`, lang)], [t('social_used', lang), t('social_n_pages', lang, { n: pages.length })]],
      count: pages.length, tone: data.social.tones.terms[kind],
    };
  },
  tag({ page, lang }) {
    const { count, schema } = page.fm.extra;
    return { facts: [[t('social_pages', lang), t(schema === 'tag' ? 'social_n_pages' : 'social_n_tags', lang, { n: count })]], count };
  },
  skill({ page, lang, data }) {
    const skill = data.services.skills[page.fm.extra.skill];
    if (!skill) return TOLD.page({ page, lang, data });
    const built = skill.technologies.map((x) => data.termName(x.id ?? x, lang));
    return {
      facts: [[t('social_services', lang), t('social_n_services', lang, { n: skill.services.length })], ...(built.length ? [[t('social_technologies', lang), names(built), 'quiet']] : [])],
      chips: built.slice(0, 3), count: built.length,
    };
  },
  service({ page, lang, data }) {
    const n = data.deliverables.get(page.fm.extra.service);
    if (!n) return TOLD.page({ page, lang, data });
    return {
      facts: [[t('service_deliverables', lang), t('social_n_deliverables', lang, { n })], ...(data.available ? [[t('social_engagement', lang), t('hero_hire', lang), 'quiet']] : [])],
      open: data.available ? [t('hero_hire', lang)] : [], count: n,
    };
  },
  case({ page, lang, data }) {
    const fields = (page.fm.taxonomies?.tags ?? []).slice(1);
    if (!fields.length) return TOLD.page({ page, lang, data });
    return { facts: [[t('social_domains', lang), names(fields), 'quiet']], chips: [t('cases_title', lang), ...fields] };
  },
  category({ page, lang, data }) {
    const key = page.fm.extra.category;
    const n = key ? data.index.by_category[key] ?? 0 : data.index.counts.own;
    const live = data.live.filter((p) => !key || p.category === key).length;
    return {
      facts: [[t('social_repositories', lang), t('social_n_repositories', lang, { n })], ...(live ? [[t('social_live', lang), t('social_n_live', lang, { n: live })]] : [])],
      count: n, tone: data.social.tones.categories[key],
    };
  },
  lesson({ page, lang, data }) {
    const { minutes, terms } = page.fm.extra;
    if (!minutes) return TOLD.page({ page, lang, data });
    const built = terms.map((id) => data.termName(id, lang));
    return { facts: [[t('social_time', lang), t('social_n_minutes', lang, { n: minutes })], [t('social_technologies', lang), names(built), 'quiet']], chips: built.slice(0, 4) };
  },
  post({ page, lang }) {
    const post = postOf(page);
    const figure = (w, h) => ({ svg: draw(post.figure, { x: 0, y: 0, w, h }, post.accent), x: 0, y: 0, w, h });
    return {
      facts: [[t('blog_published', lang), post.day], [t('blog_topics', lang), names(post.tags), 'quiet']],
      chips: post.tags, figures: [figure(400, 520), figure(960, 420)], words: post.alt,
    };
  },
  greeting({ lang, data }) {
    const { year, fireworks: list } = data.greeting;
    return { facts: [[t('social_year', lang), String(year)]], figures: [{ svg: cardArt({ list, year }), x: 820, y: 20, w: 380, h: 600 }], alt: ['greeting'] };
  },
  // Any other page: how much it lists, when it lists something, and what the site measures.
  page({ page, lang, data, path }) {
    const members = path ? data.members.get(path) : data.members.get(permalink(page));
    const owner = PROFILE_SCHEMAS.includes(page.fm.extra.schema);
    return {
      facts: [
        ...(members ? [[t('social_pages', lang), t('social_n_pages', lang, { n: members })]] : []),
        [t('social_repositories', lang), t('social_n_repositories', lang, { n: data.index.counts.own })],
        ...(members ? [] : [[t('social_live', lang), t('social_n_live', lang, { n: data.live.length })]]),
      ],
      open: owner && data.available ? [t('hero_hire', lang)] : [], count: members,
    };
  },
};

function entry({ name, path, lang, title, description, kind, told, data, base }) {
  const { scene, tone } = data.social.scenes[kind];
  const pages = data.social.tones.pages;
  const quiet = (f) => f[2] === 'quiet';
  const seen = new Set();
  const pills = [
    ...(told.open ?? []).map((text) => ({ text, tone: 'open' })),
    ...told.facts.filter((f) => !quiet(f)).map(([, text]) => ({ text, tone: 'fact' })),
    ...(told.chips ?? []).map((text) => ({ text, tone: 'chip' })),
  ].filter((p) => !seen.has(p.text) && seen.add(p.text));
  const [alt, vars] = told.alt ?? [scene];
  return {
    name, path,
    alt: told.words ? `${title.replace(/[.]+$/, '')}. ${told.words}` : t(`social_alt_${alt}`, lang, { title: title.replace(/[.]+$/, ''), ...vars }),
    facts: told.facts.map(([label, value]) => [label, value]),
    card: {
      name, lang, author: data.author(lang), address: `${data.host}${path}`, title, description, pills,
      scene: {
        kind: scene, seed: base, tone: told.tone ?? (kind === 'page' ? pages[hash(base) % pages.length] : tone),
        count: told.count ?? 0, shares: told.shares ?? [], figures: told.figures ?? [],
      },
    },
  };
}

// A project, a term and a skill are named by their title; every other page by its sharing title.
const NAMED = ['project', 'term', 'skill'];
export function cardOf(page, data) {
  const { fm, lang } = page;
  const path = permalink(page);
  const kind = kindOf(page, path);
  const plain = NAMED.includes(fm.extra.schema);
  return entry({
    name: fm.extra.og_image.replace(/^og\/|\.png$/g, ''), path, lang, kind, data,
    title: (!plain && fm.extra.og_title) || fm.title,
    description: (!plain && fm.extra.og_description) || fm.description,
    told: TOLD[kind]({ page, lang, data, path }),
    // A translation keeps the picture of its original.
    base: isDefault(lang) ? path : path.replace(`/${lang}/`, '/'),
  });
}

export function lostCard(data) {
  const lang = defaultLanguage();
  const page = { fm: { extra: {} } };
  return entry({
    name: '404', path: '/404.html', lang, kind: 'lost', data, base: '/404.html',
    title: t('social_lost_title', lang), description: t('social_lost_description', lang), told: TOLD.page({ page, lang, data, path: '/404.html' }),
  });
}

// A card says something of its own, in its own language, and its picture can be read aloud.
export function checkCard({ name, path, alt, facts, card }, { fixed }) {
  const found = [];
  if (!facts.length || facts.some(([label, value]) => !label || !value)) found.push(`${path}: a fact of its preview is empty`);
  if (alt.length > ALT_MAX) found.push(`${path}: the words for its picture take ${alt.length} characters, over ${ALT_MAX}`);
  if (/(?<!\{)\{\w+\}(?!\})|\bundefined\b/.test([alt, card.title, card.description, ...card.pills.map((p) => p.text), ...facts.flat()].join(' '))) found.push(`${path}: a text of ${name} is not filled in`);
  if (/…$/.test(card.title) || /…$/.test(card.description)) found.push(`${path}: the card cuts its text ("${card.title}" / "${card.description}")`);
  // The words every card of a language shares, in the default language on a card of another.
  if (!isDefault(card.lang)) {
    for (const p of card.pills) if (fixed.has(p.text)) found.push(`${path}: a ${card.lang} card carries the ${defaultLanguage()} text "${p.text}"`);
  }
  return found;
}
