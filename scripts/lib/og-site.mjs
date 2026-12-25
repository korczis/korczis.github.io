// The social cards of a built site: every page of the sitemap has an og:image of its own that
// exists, and a title and description no other page has. build-og.mjs --check --site applies it.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const decode = (value) => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'");
const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

function pageFile(site, pathname) {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  return join(site, clean, 'index.html');
}

function assetFile(site, url) {
  let pathname;
  try {
    pathname = new URL(url, 'https://site.invalid').pathname;
  } catch {
    return null;
  }
  return join(site, pathname.replace(/^\/+/, ''));
}

// One built page names its card, and the address drawn on the card is the page's own. A page kept
// out of the index (a tag of one project) has no canonical URL by design; it can still be shared,
// so its card draws the address og:url states. card: { path, address, image }.
export function checkBuiltCard(html, card, label) {
  const tags = [...html.matchAll(/<(?:link|meta)\b[^>]*>/g)].map((match) => match[0]);
  const value = (name, key, of) => attribute(tags.find((tag) => attribute(tag, name) === key) ?? '', of);
  const unindexed = value('name', 'robots', 'content')?.startsWith('noindex');
  const source = unindexed ? 'og:url' : 'canonical URL';
  const own = unindexed ? value('property', 'og:url', 'content') : value('rel', 'canonical', 'href');
  const image = value('property', 'og:image', 'content');
  const findings = [];
  if (!own) findings.push(`${label}: the built page ${card.path} has no ${source}`);
  else if (own.replace(/^https?:\/\//, '') !== card.address) {
    findings.push(`${label}: the card draws ${card.address}, the built page's ${source} is ${own}`);
  }
  if (!image?.endsWith(`/${card.image}`)) {
    findings.push(`${label}: the built page ${card.path} names ${image ?? 'no og:image'}, not ${card.image}`);
  }
  return findings;
}

// Every sitemap page owns an existing, unique image and a unique title-description pair.
export function checkSiteMetadata(site) {
  const sitemap = join(site, 'sitemap.xml');
  if (!existsSync(sitemap)) return [`${sitemap}: built sitemap is missing`];
  const urls = [...readFileSync(sitemap, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => decode(match[1].trim()));
  if (!urls.length) return [`${sitemap}: the sitemap names no page, so no card was judged`];
  const pages = [];
  const findings = [];
  for (const url of urls) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      findings.push(`${url}: sitemap URL is invalid`);
      continue;
    }
    const file = pageFile(site, parsed.pathname);
    if (!existsSync(file)) {
      findings.push(`${parsed.pathname}: sitemap page is missing from the built site`);
      continue;
    }
    const html = readFileSync(file, 'utf8');
    const tags = [...html.matchAll(/<meta\b[^>]*>/g)].map((match) => match[0]);
    const meta = (property) => tags.find((tag) => attribute(tag, 'property') === property);
    const image = decode(attribute(meta('og:image') ?? '', 'content') ?? '');
    const title = decode(attribute(meta('og:title') ?? '', 'content') ?? '');
    const description = decode(attribute(meta('og:description') ?? '', 'content') ?? '');
    if (!image || !existsSync(assetFile(site, image) ?? '')) {
      findings.push(`${parsed.pathname}: og:image ${image || '(missing)'} `
        + 'does not exist in the built site');
    }
    pages.push({ path: parsed.pathname, image, title, description });
  }
  const images = new Map();
  const descriptions = new Map();
  for (const page of pages) {
    if (page.image) {
      const prior = images.get(page.image);
      if (prior) findings.push(`${page.path}: og:image ${page.image} is also used by ${prior}`);
      else images.set(page.image, page.path);
    }
    const pair = JSON.stringify([page.title, page.description]);
    const prior = descriptions.get(pair);
    if (prior) findings.push(`${page.path}: og:title and og:description also belong to ${prior}`);
    else descriptions.set(pair, page.path);
  }
  return findings;
}
