// The social cards of a built site: every page names a card of its own in every format, at the size it
// says, and a title and description no other page has. build-og.mjs --check --site applies it.
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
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

// The width and height a PNG file says it has, or null for a file that is none.
function sizeOf(file) {
  const head = Buffer.alloc(24);
  const fd = openSync(file, 'r');
  readSync(fd, head, 0, 24, 0);
  closeSync(fd);
  return head.toString('latin1', 1, 4) === 'PNG' ? [head.readUInt32BE(16), head.readUInt32BE(20)] : null;
}

const tagsOf = (html) => [...html.slice(0, html.indexOf('</head>') + 1 || undefined).matchAll(/<(?:link|meta)\b[^>]*>/g)].map((match) => match[0]);

// The pictures a page's head names, in order: Open Graph hangs the type, size and words that follow an
// og:image on that image.
export function imagesOf(html) {
  const images = [];
  for (const tag of tagsOf(html)) {
    const property = attribute(tag, 'property');
    const content = decode(attribute(tag, 'content') ?? '');
    if (property === 'og:image') images.push({ url: content });
    else if (property?.startsWith('og:image:') && images.length) images.at(-1)[property.slice(9)] = content;
  }
  return images;
}

// One page (its file in the site) names the card in every format, each a PNG of the size it states.
export function checkFormats(site, file, image, formats) {
  const images = imagesOf(readFileSync(join(site, file), 'utf8'));
  const findings = [];
  if (images.length !== formats.length) findings.push(`${file}: names ${images.length} pictures, not ${formats.length}`);
  for (const [i, { id, suffix, width, height }] of formats.entries()) {
    const want = image.replace(/\.png$/, `${suffix}.png`);
    const got = images[i] ?? {};
    if (!got.url?.endsWith(`/${want}`)) { findings.push(`${file}: og:image ${i + 1} is ${got.url ?? 'missing'}, not ${want} (${id})`); continue; }
    if (got.width !== String(width) || got.height !== String(height) || got.type !== 'image/png') findings.push(`${file}: ${want} is declared ${got.type} ${got.width}x${got.height}, not image/png ${width}x${height}`);
    if (!got.alt) findings.push(`${file}: ${want} has no og:image:alt`);
    const real = existsSync(join(site, want)) ? sizeOf(join(site, want)) : null;
    if (real?.[0] !== width || real[1] !== height) findings.push(`${file}: ${want} is ${real ? real.join('x') : 'no PNG of the build'}, not ${width}x${height}`);
  }
  return findings;
}

// One built page names its card, and the address drawn on the card is the page's own. A page kept
// out of the index (a tag of one project) has no canonical URL by design; it can still be shared,
// so its card draws the address og:url states. card: { path, address, image }.
export function checkBuiltCard(site, card, formats) {
  const file = join(card.path, 'index.html').replace(/^\/+/, '');
  if (!existsSync(join(site, file))) return [`${card.path}: the page is not in the build`];
  const tags = tagsOf(readFileSync(join(site, file), 'utf8'));
  const value = (name, key, of) => attribute(tags.find((tag) => attribute(tag, name) === key) ?? '', of);
  const unindexed = value('name', 'robots', 'content')?.startsWith('noindex');
  const source = unindexed ? 'og:url' : 'canonical URL';
  const own = unindexed ? value('property', 'og:url', 'content') : value('rel', 'canonical', 'href');
  const findings = checkFormats(site, file, card.image, formats);
  if (!own) findings.push(`${card.path}: the built page has no ${source}`);
  else if (own.replace(/^https?:\/\//, '') !== card.address) {
    findings.push(`${card.path}: the card draws ${card.address}, the built page's ${source} is ${own}`);
  }
  return findings;
}

// What the whole site weighs, in bytes.
export function siteBytes(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .reduce((sum, entry) => sum + (entry.isDirectory() ? siteBytes(join(dir, entry.name)) : statSync(join(dir, entry.name)).size), 0);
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
