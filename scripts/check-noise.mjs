// Unit tests of scripts/lib/noise.mjs, the console errors the browser audit leaves out, on the
// messages Chrome writes: another origin failing is left out, anything of the site's own is not.
//
// usage: node --test scripts/check-noise.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { foreignFailure } from './lib/noise.mjs';

cliArgs();

const SITE = 'https://korczis.github.io';
const API = 'https://api.github.com/users/korczis/events/public?per_page=100';
const blocked = (url, why) => `Access to fetch at '${url}' from origin '${SITE}' has been blocked by CORS policy: ${why}`;
const DENIED = 'Permission was denied for this request to access the `unknown` address space.';

test('another origin that fails or is out of reach is left out', () => {
  assert.equal(foreignFailure('Failed to load resource: the server responded with a status of 403 ()', API, SITE), true);
  // Verify production of 73b9178d (2026-12-18): 16 page runs failed on this message alone.
  assert.equal(foreignFailure(blocked(API, DENIED), `${SITE}/`, SITE), true);
});

test('the site\'s own file that fails stays a finding', () => {
  assert.equal(foreignFailure('Failed to load resource: the server responded with a status of 404 ()', `${SITE}/js/a.js`, SITE), false);
  assert.equal(foreignFailure(blocked(`${SITE}/site.json`, DENIED), `${SITE}/`, SITE), false);
});

test('an address that only begins like the site is another origin', () => {
  assert.equal(foreignFailure('Failed to load resource: net::ERR_FAILED', `${SITE}.example/a.js`, SITE), true);
});

test('an API without a CORS header and an error of a script stay findings', () => {
  assert.equal(foreignFailure(blocked(API, "No 'Access-Control-Allow-Origin' header is present on the requested resource."), `${SITE}/`, SITE), false);
  assert.equal(foreignFailure('the visual did not draw', API, SITE), false);
});

test('a message without an address is judged as foreign only when it says so', () => {
  assert.equal(foreignFailure('Failed to load resource: net::ERR_FAILED', '', SITE), true);
  assert.equal(foreignFailure('', '', SITE), false);
});
