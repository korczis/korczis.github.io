// What a tag says about the pages that carry it (rule project.pages-are-papers), derived from the
// front matter of content/ alone: how many pages of each kind, the newest of them, the tags they
// share it with, and the glossary terms they build on, whose sources are the tag page's references.
//
//   profiles(pages, languages)  -> data/tags.json: { <lang>: { <tag>: profile } }, both sorted
const WITH = 12;
const TERMS = 8;

export const kindOf = (rel) => ({ work: 'projects', blog: 'posts', glossary: 'terms' })[rel.split('/')[0]] ?? 'others';

const byCount = (map, max) => [...map].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, max);

export function profiles(pages, languages) {
  const out = {};
  for (const lang of languages) {
    const mine = pages.filter((p) => p.lang === lang && p.fm);
    // A term is found by its title or an alias, a title before an alias of another term.
    const named = new Map();
    const terms = mine.filter((p) => p.fm.extra?.term).map((p) => p.fm);
    for (const fm of terms) for (const name of fm.extra.aliases ?? []) named.set(name, fm.extra.term);
    for (const fm of terms) named.set(fm.title, fm.extra.term);
    const tags = new Map();
    for (const { rel, fm } of mine) {
      const own = [...new Set(fm.taxonomies?.tags ?? [])];
      for (const tag of own) {
        if (!tags.has(tag)) tags.set(tag, { pages: 0, projects: 0, posts: 0, terms: 0, others: 0, newest: null, with: new Map(), builds: new Map() });
        const p = tags.get(tag);
        const day = String(fm.updated ?? fm.date ?? '').slice(0, 10);
        p.pages += 1;
        p[kindOf(rel)] += 1;
        if (day && (!p.newest || day > p.newest.day)) p.newest = { file: rel, day };
        for (const other of own) if (other !== tag) p.with.set(other, (p.with.get(other) ?? 0) + 1);
        for (const id of new Set([fm.extra?.term, ...(fm.extra?.terms ?? [])])) if (id) p.builds.set(id, (p.builds.get(id) ?? 0) + 1);
      }
    }
    out[lang] = Object.fromEntries([...tags].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([tag, { with: shared, builds, ...rest }]) => {
      // The term the tag is named after comes first, then those most of its pages build on.
      const self = named.get(tag);
      const first = [...new Set([...(self ? [self] : []), ...byCount(builds, TERMS).map(([id]) => id)])].slice(0, TERMS);
      return [tag, { ...rest, with: byCount(shared, WITH).map(([name, count]) => ({ name, pages: count })), builds_on: first }];
    }));
  }
  return out;
}
