// The blog as data, derived from its Markdown (rule project.blog-pictures): each post with the
// figure its text gives (scripts/lib/post-art.mjs), its day and topics in its language, and every
// page and commit it links. One module, so the social card, the cover, the alt text, the JSON Feed
// and the links back from a project or a term all state the same.
//
//   postOf(page)          -> the facts of one contentPages() entry of content/blog/
//   posts(pages)          -> every post, newest first: { slug, date, langs: { en: postOf(...), ... } }
//   catalogue(list)       -> data/posts.json: each post, and the posts that lead to each work page
//   feed(list, lang, me)  -> the JSON Feed 1.1 of one language
import { defaultLanguage, isDefault, languages, ogPrefix, permalink, t } from './derive.mjs';
import { accentOf, describe, figureOf } from './post-art.mjs';

const slugOf = (rel) => rel.replace(/^blog\//, '').replace(/(\.[a-z]{2})?\.md$/, '');
export const isPost = (page) => page.rel.startsWith('blog/') && Boolean(page.fm?.date);

// "17 December 2026" as the page writes it (i18n derive_date, derive_months).
export function dayIn(date, lang) {
  const [year, month, day] = date.split('-').map(Number);
  return t('derive_date', lang, { day, month: t('derive_months', lang).split(',')[month - 1], year });
}

// What the figure shows, for a reader who does not see it: its kind, title and first items.
export function altOf(figure, lang) {
  const { kind, title, items } = describe(figure);
  const shown = [];
  for (const item of items) {
    if ([...shown, item].join('; ').length > 220) break;
    shown.push(item);
  }
  const more = items.length - shown.length;
  return `${t(`figure_${kind}`, lang)}: ${title}${shown.length ? `. ${shown.join('; ')}` : ''}${more ? `; ${t('figure_more', lang, { count: more })}` : ''}.`;
}

export function postOf(page) {
  const { fm, body, lang, rel } = page;
  const figure = figureOf(body, { lang, title: fm.title, intro: t('figure_intro', lang) });
  const slug = slugOf(rel);
  const linked = (dir) => [...new Set([...body.matchAll(new RegExp(`\\]\\(@/${dir}/([a-z0-9-]+)(?:\\.[a-z]{2})?\\.md`, 'g'))].map((m) => m[1]))];
  return {
    slug,
    lang,
    title: fm.title,
    description: fm.description,
    path: permalink(page),
    date: fm.date,
    day: dayIn(fm.date, lang),
    tags: fm.taxonomies?.tags ?? [],
    card: fm.extra?.og_image,
    cover: `covers/${ogPrefix(lang)}${slug}.svg`,
    alt: altOf(figure, lang),
    figure,
    accent: accentOf(fm.extra?.terms?.find((x) => x !== 'blog') ?? slug),
    works: linked('work'),
    posts: linked('blog').filter((x) => x !== slug),
    commits: [...new Set([...body.matchAll(/\]\((https:\/\/(?:github|gitlab)\.com\/[^)\s]+\/commit\/[0-9a-f]{7,40})/g)].map((m) => m[1]))],
  };
}

export function posts(pages) {
  const by = new Map();
  for (const page of pages.filter(isPost)) {
    const post = postOf(page);
    if (!by.has(post.slug)) by.set(post.slug, { slug: post.slug, date: post.date, langs: {} });
    by.get(post.slug).langs[page.lang] = post;
  }
  return [...by.values()].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

export function catalogue(list) {
  const main = (post) => post.langs[defaultLanguage()] ?? Object.values(post.langs)[0];
  const works = {};
  for (const post of list) for (const work of main(post).works) (works[work] ??= []).push(post.slug);
  return {
    schema: 'korczis-hub-posts/v1',
    posts: Object.fromEntries(list.map((post) => [post.slug, {
      date: post.date, works: main(post).works, posts: main(post).posts, commits: main(post).commits, figure: main(post).figure.kind, accent: main(post).accent,
      langs: Object.fromEntries(Object.entries(post.langs).map(([lang, p]) => [lang, { path: p.path, title: p.title, cover: p.cover, card: p.card, alt: p.alt }])),
    }])),
    works: Object.fromEntries(Object.entries(works).sort(([a], [b]) => a.localeCompare(b))),
  };
}

export const feedPath = (lang) => `${isDefault(lang) ? '' : `${lang}/`}feed.json`;
export function feed(list, lang, me) {
  const home = `${me.base}${isDefault(lang) ? '' : `/${lang}`}`;
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: t('blog_feed_title', lang, { name: me.nameIn(lang) }),
    description: t('hint_blog', lang),
    home_page_url: `${home}/blog/`,
    feed_url: `${me.base}/${feedPath(lang)}`,
    language: lang,
    icon: `${me.base}/og/${ogPrefix(lang)}blog.png`,
    authors: [{ name: me.nameIn(lang), url: `${home}/about/` }],
    items: list.filter((p) => p.langs[lang]).map(({ langs }) => {
      const p = langs[lang];
      return {
        id: `${me.base}${p.path}`, url: `${me.base}${p.path}`, language: lang, title: p.title, summary: p.description, content_text: p.description,
        image: `${me.base}/${p.card}`, banner_image: `${me.base}/${p.cover}`, date_published: `${p.date}T00:00:00Z`, tags: p.tags,
        _korczis: {
          about: 'https://korczis.github.io/interfaces/', figure: p.figure.kind, image_alt: p.alt, commits: p.commits,
          works: p.works.map((w) => `${home}/work/${w}/`),
          translations: Object.fromEntries(languages().filter((l) => l !== lang && langs[l]).map((l) => [l, `${me.base}${langs[l].path}`])),
        },
      };
    }),
  };
}
