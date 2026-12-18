#!/usr/bin/env node
// Tests of the rule that says which console errors the browser audit excuses (scripts/lib/console.mjs):
// a refused request to another origin is, an error of the site itself never is.
//
// usage: node scripts/check-console.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, console-lib) runs it with line coverage of scripts/lib/console.mjs at 100 %.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { excusedError } from './lib/console.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const SITE = 'https://korczis.github.io';
const API = 'https://api.github.com/users/korczis/events/public?per_page=100';
const blocked = (url, why) => `Access to fetch at '${url}' from origin '${SITE}' has been blocked by CORS policy: ${why}`;
const LOCAL = 'Permission was denied for this request to access the `local` address space.';

test('a failed response is excused from another origin and counts from the site', () => {
  const text = 'Failed to load resource: the server responded with a status of 403 ()';
  assert.equal(excusedError(text, API, SITE), true);
  assert.equal(excusedError(text, `${SITE}/data/docs.json`, SITE), false);
});

test('the local-network refusal is excused for another origin and counts for the site', () => {
  assert.equal(excusedError(blocked(API, LOCAL), `${SITE}/`, SITE), true);
  assert.equal(excusedError(blocked(`${SITE}/site.json`, LOCAL), `${SITE}/`, SITE), false);
});

test('any other CORS refusal and any script error count', () => {
  assert.equal(excusedError(blocked(API, "No 'Access-Control-Allow-Origin' header is present on the requested resource."), `${SITE}/`, SITE), false);
  assert.equal(excusedError('TypeError: x is not a function', `${SITE}/js/site.js`, SITE), false);
});
