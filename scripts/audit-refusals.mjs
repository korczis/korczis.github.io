#!/usr/bin/env node
// The browser audit is proven against the build it must refuse (rule project.new-code-tested):
// it serves the built site (SITE_DIR) at BASE_URL, the address it was built for, with defects put
// into the pages as they leave the server, runs scripts/audit-ui.mjs over them with --only the checks
// those defects break, and requires exit 1 with each check failing by name. The build on disk is
// never written; only the bytes served differ.
//   hire-reader  every /hire/ page carries a text in <main> that is not rendered (a plain `hidden`)
//   flow         every work page's architecture island holds a flowchart that does not parse, so the
//                drawing never gets ready
//   footer       every landing (/ and /cs/) loses its reference column, the site column's heading
//                and the work column's first link, its columns are stacked and its links shrunk
//   readme       every work page folds a long README to one and a half screens, on paper too, and
//                prints the fade
//   production   the production page logs an error of its own to the console, which no excuse for another
//                origin's failure (scripts/lib/noise.mjs) may cover
//   drawer       the landing's drawer toggle is shrunk to 24 px, under the topbar's 44 px tap target
//   about        over half of the page's text is 12 and 13 px, under the 16 px a phone reads at, while 16 px
//                stays its most common size
//   stack        a button standing on its own is 24 px high, under the 44 px a thumb needs
// scripts/verify-all.sh runs it after the audit, with the same build on the port the audit's server
// let go, in npm run verify and in CI's audit step; under NODE_V8_COVERAGE the audit's refusal
// branches count as run.
//
// usage: BASE_URL=http://127.0.0.1:<free port>/ SITE_DIR=<built site> node scripts/audit-refusals.mjs
//        exit 0 when the audit refused every defect, 1 naming each it passed
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';

cliArgs();

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = resolve(process.env.SITE_DIR || join(ROOT, 'public'));
const BASE = new URL((process.env.BASE_URL || 'http://127.0.0.1:1111/').replace(/\/?$/, '/'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};
// The defects: the check of the audit each breaks, the failure and finding it must cause, and what
// it does to a served page (null: left alone).
const DEFECTS = [
  {
    check: 'hire-reader',
    fails: 'FAIL /hire/ as a reader extracts it',
    finding: 'text in <main> is not rendered: p "an unrendered text"',
    breaks: (path, html) => (/(^|\/)hire\/index\.html$/.test(path) ? html.replace(/<main\b[^>]*>/, '$&<p class="hidden">an unrendered text</p>') : null),
  },
  {
    check: 'flow',
    fails: 'FAIL work page architecture (flow)',
    finding: 'the architecture is error, not ready',
    breaks: (path, html) => (html.includes('id="architecture-data"')
      ? html.replace(/("mermaid":\s*)"(?:[^"\\]|\\.)*"/, '$1"flowchart LR\\n  a[an unclosed label --> b"') : null),
  },
  {
    check: 'footer',
    fails: 'FAIL footer link columns (1280 px, then 390 px)',
    finding: 'columns work,evidence,site, data says work,evidence,reference,site',
    breaks: (path, html) => (/^(cs\/)?index\.html$/.test(path) && html.includes('id="footer-reference"')
      ? html
        .replace(/<nav aria-labelledby="footer-reference">[\s\S]*?<\/nav>/, '')
        .replace(/(<h2 id="footer-site"[^>]*>)[^<]*/, '$1')
        .replace(/(<nav aria-labelledby="footer-work">[\s\S]*?<ul[^>]*>)\s*<li>[\s\S]*?<\/li>/, '$1')
        .replace('<div class="grid gap-6 sm:grid-cols-2 lg:flex', '<div style="display:block" class="grid gap-6 sm:grid-cols-2 lg:flex')
        .replaceAll('class="inline-flex min-h-11 items-center hover:underline"', 'style="display:inline;min-height:0" class="hover:underline"')
      : null),
  },
  {
    check: 'readme',
    fails: 'FAIL README of a work page (390 px, then 1440 px)',
    finding: ['390 px: the long README is not folded', '390 px: the folded README prints cut off', '390 px: the README prints 1 of its screen controls'],
    breaks: (path, html) => (html.includes('data-readme-body') ? html
      .replace(`:class="folded && 'max-h-[75vh] overflow-hidden'"`, `:style="folded && 'max-height:150vh;overflow:hidden'"`)
      .replace('from-white dark:from-gray-800 print:hidden', 'from-white dark:from-gray-800') : null),
  },
  {
    check: 'production',
    fails: 'FAIL /production/ (production, 375/light)',
    finding: 'console: planted',
    breaks: (path, html) => (path === 'production/index.html' ? html.replace('</body>', '<script>console.error("planted")</script></body>') : null),
  },
  {
    check: 'drawer',
    fails: 'FAIL drawer (375 px, then 1280 px)',
    finding: 'topbar controls under 44x44 at 375 px',
    breaks: (path, html) => (path === 'index.html' && html.includes('id="toggleSidebarMobile"')
      ? html.replace('id="toggleSidebarMobile"', 'id="toggleSidebarMobile" style="width:24px;height:24px;min-width:0;min-height:0;padding:0;overflow:hidden"') : null),
  },
  {
    check: 'about',
    fails: 'FAIL /about/ (about, 375/light)',
    finding: 'half the text is 13 px or smaller, a phone reads at 16 px',
    breaks: (path, html) => (path === 'about/index.html' ? html.replace(/<main\b[^>]*>/, `$&<p style="font-size:12px">${'small text '.repeat(1800)}</p><p style="font-size:13px">${'small text '.repeat(1800)}</p><p style="font-size:16px">${'plain text '.repeat(2000)}</p>`) : null),
  },
  {
    check: 'stack',
    fails: 'FAIL /stack/ (stack, 375/light)',
    finding: 'tap targets under 44x44 px: 1x button "Planted" 80x24',
    breaks: (path, html) => (path === 'stack/index.html' ? html.replace(/<main\b[^>]*>/, '$&<button type="button" style="width:80px;height:24px">Planted</button>') : null),
  },
];

const broken = new Set();
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, BASE).pathname).slice(BASE.pathname.length - 1);
  let file = normalize(join(SITE, path));
  if (!file.startsWith(SITE)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404, { 'content-type': TYPES['.html'] }).end(existsSync(join(SITE, '404.html')) ? readFileSync(join(SITE, '404.html')) : ''); return; }
  let body = readFileSync(file);
  if (extname(file) === '.html') {
    for (const d of DEFECTS) {
      const out = d.breaks(file.slice(SITE.length + 1), body.toString('utf8'));
      if (out !== null) { body = Buffer.from(out); broken.add(d.check); }
    }
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
});
await new Promise((ok) => server.listen(Number(BASE.port), BASE.hostname, ok));
const only = `^(${DEFECTS.map((d) => d.check).join('|')})$`;
// The audit runs beside the server, in this process's event loop: never synchronously.
const audit = spawn(process.execPath, [join(ROOT, 'scripts/audit-ui.mjs'), '--only', only], {
  cwd: ROOT, env: { ...process.env, BASE_URL: BASE.href, SITE_DIR: SITE }, stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
audit.stdout.on('data', (b) => { out += b; });
audit.stderr.on('data', (b) => { out += b; });
const status = await new Promise((ok) => audit.on('close', ok));
server.close();
const failures = [];
if (status !== 1) failures.push(`the audit over the broken build exited ${status}, not 1`);
for (const d of DEFECTS) {
  if (!broken.has(d.check)) failures.push(`${d.check}: no served page had what the defect breaks: the site changed, so must this case`);
  else if (![d.fails, ...[d.finding].flat()].every((said) => out.includes(said))) failures.push(`${d.check}: the audit did not refuse the defect put in (no "${d.fails}" naming "${[d.finding].flat().join('", "')}")`);
  else console.log(`ok   ${d.check}: the audit refused the defect put in`);
}
if (failures.length) console.error(`${failures.map((f) => `✗ ${f}`).join('\n')}\n--- the audit said:\n${out}`);
console.log(`audit refusals: ${DEFECTS.length - failures.length} of ${DEFECTS.length} defects refused, ${failures.length ? 'FAIL' : 'PASS'}`);
process.exit(failures.length ? 1 : 0);
