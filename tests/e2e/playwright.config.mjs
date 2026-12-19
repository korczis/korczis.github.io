// The browser suite of every route (rule project.every-route-tested): one test per route of the built
// site, derived at collection from the build (scripts/routes.mjs), so a new page has its test the moment
// it is built. Run from the repository's root:
//
//   npm run test:e2e                          every route of public/ (npm run build first)
//   npm run test:e2e -- --grep '^/about/$'    one route; the title of a test is its path
//   SITE_DIR=<dir> npm run test:e2e           another build (CI: the artifact it deploys)
//   BASE_URL=https://korczis.github.io/ SITE_DIR=site npm run test:e2e
//                                             production, after the deploy: the routes come from the
//                                             deployed artifact, the pages from the network
//   E2E_WORKERS=<n>                           browser workers (default: 4 in CI, half the cores here)
//
// Without BASE_URL nothing leaves the machine: the build is answered from disk as GitHub Pages answers
// it (scripts/routes.mjs answer) at the address it was built for, and every other host is refused.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const CI = Boolean(process.env.CI);
const LIVE = process.env.BASE_URL ? new URL(process.env.BASE_URL) : null;

// The phone a reader holds: every route is judged at 390 px.
export const CONTEXT = { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' };

export default defineConfig({
  testDir: '.',
  testMatch: /\.spec\.mjs$/,
  fullyParallel: true,
  forbidOnly: CI,
  // Production: GitHub Pages answers 502, 503 or 504 now and then, also for a page's stylesheet or
  // picture. A failed route is opened again up to twice there; one that passes only on a retry is
  // reported as flaky, so it is seen. A build on disk is never retried: it answers the same each time.
  retries: LIVE ? 2 : 0,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : CI ? 4 : '50%',
  timeout: 60_000,
  // The dot line ends with the count and the time it took; in CI each failure is also annotated.
  reporter: CI ? [['dot'], ['github']] : [['dot']],
  outputDir: join(tmpdir(), 'korczis-hub-e2e'),
  use: {
    browserName: 'chromium',
    ...CONTEXT,
    trace: 'off',
    // Against production every other host is refused by the resolver rather than by routing: routing
    // turns the browser's cache off, and each page would fetch every stylesheet, script and font again.
    launchOptions: LIVE ? { args: [`--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE ${LIVE.hostname}`] } : {},
  },
});
