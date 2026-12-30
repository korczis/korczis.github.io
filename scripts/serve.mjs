#!/usr/bin/env node
// Serves a built site on this machine as GitHub Pages serves it (scripts/routes.mjs answer: index
// files, the redirect to an address with its slash, 404.html), for the browser audit. It takes the
// place of `python3 -m http.server` (rule project.rust-core: no Python).
//
// usage: node scripts/serve.mjs --free-port              print a port that is free now
//        node scripts/serve.mjs --dir <site> --port <n>  serve until it is stopped; 0 picks a port
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { cliArgs } from './lib/cli.mjs';
import { answer } from './routes.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.pdf': 'application/pdf', '.wasm': 'application/wasm',
};

// Listens on 127.0.0.1 and answers { server, port }; without a site it answers every request 404.
export function serve(site, port = 0) {
  return new Promise((done, fail) => {
    const server = createServer((req, res) => {
      const base = `http://127.0.0.1:${server.address().port}/`;
      const url = URL.parse(base.slice(0, -1) + req.url);
      if (!url) return res.writeHead(400).end();
      const a = answer(site, base, url.href);
      if (a.location) return res.writeHead(a.status, { location: a.location }).end();
      // The length lets the audit weigh a page; a site without a 404 page answers one without a body.
      const size = a.path ? statSync(a.path, { throwIfNoEntry: false })?.size : undefined;
      if (size === undefined) return res.writeHead(a.status).end();
      res.writeHead(a.status, { 'content-type': TYPES[extname(a.path)] ?? 'application/octet-stream', 'content-length': size });
      return createReadStream(a.path).on('error', () => res.end()).pipe(res);
    });
    server.once('error', fail).listen(port, '127.0.0.1', () => done({ server, port: server.address().port }));
  });
}

if (process.argv[1] === import.meta.filename) {
  const opts = cliArgs({ '--free-port': true, '--dir': '<site>', '--port': '<n>' });
  if (opts.freePort) {
    const { server, port } = await serve('.');
    server.close();
    console.log(port);
  } else if (opts.dir) {
    const { server, port } = await serve(opts.dir, Number(opts.port ?? 0));
    process.once('SIGTERM', () => { server.close(); server.closeAllConnections(); });
    console.log(`serving ${opts.dir} at http://127.0.0.1:${port}/`);
  } else {
    console.error('serve: name --dir <site> or --free-port; run with --help');
    process.exit(2);
  }
}
