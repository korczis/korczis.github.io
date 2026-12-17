#!/usr/bin/env node
// Tests of the worker pool the browser audit walks its pages with (scripts/lib/pool.mjs): results
// keep the items' order whatever order the work finishes in, no more than `size` items run at once,
// each worker gets what open() gave it and closes its context, an error stops the other workers and
// is thrown, and AUDIT_POOL sets the size (an invalid value keeps the default).
//
// usage: node scripts/check-pool.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, pool-lib) runs it under node --test with line coverage of
// scripts/lib/pool.mjs at 100 %: a line of the pool that no test runs fails the gate.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { pooled, poolSize } from './lib/pool.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('results keep the order of the items, not the order the work finished in', async () => {
  const out = await pooled([30, 5, 20, 1, 10], async (ms) => { await sleep(ms); return ms * 2; }, { size: 3 });
  assert.deepEqual(out, [60, 10, 40, 2, 20]);
});

test('no more than size items run at once, and size workers do run at once', async () => {
  let running = 0;
  let peak = 0;
  await pooled(Array.from({ length: 9 }, (_, i) => i), async () => {
    running += 1;
    peak = Math.max(peak, running);
    await sleep(5);
    running -= 1;
  }, { size: 3 });
  assert.equal(peak, 3);
});

test('each worker holds what open() gave it and closes its context when done', async () => {
  const opened = [];
  const closed = [];
  const open = async () => {
    const id = opened.length;
    opened.push(id);
    return { page: `page ${id}`, context: { close: async () => { closed.push(id); } } };
  };
  const seen = await pooled(['a', 'b', 'c', 'd'], async (item, held) => `${item}@${held.page}`, { size: 2, open });
  assert.equal(opened.length, 2);
  assert.deepEqual(closed.sort(), [0, 1]);
  assert.ok(seen.every((s) => /^[a-d]@page [01]$/.test(s)), seen.join(', '));
});

test('without open() a worker holds nothing, and an empty list runs nothing', async () => {
  assert.deepEqual(await pooled([1, 2], async (n, held) => [n, held], { size: 4 }), [[1, {}], [2, {}]]);
  assert.deepEqual(await pooled([], async () => assert.fail('ran')), []);
});

test('the first error stops the other workers from taking items, closes every context and is thrown', async () => {
  const done = [];
  let closes = 0;
  const open = async () => ({ context: { close: async () => { closes += 1; } } });
  await assert.rejects(pooled([1, 2, 3, 4, 5, 6], async (n) => {
    if (n === 2) throw new Error('item 2 broke');
    await sleep(5);
    done.push(n);
  }, { size: 2, open }), /item 2 broke/);
  await sleep(20);
  assert.deepEqual(done, [1]);
  assert.equal(closes, 2);
});

test('AUDIT_POOL sets the size; a missing, zero or invalid value keeps the default', () => {
  assert.equal(poolSize({ AUDIT_POOL: '1' }), 1);
  assert.equal(poolSize({ AUDIT_POOL: '6' }), 6);
  assert.equal(poolSize({}), 3);
  assert.equal(poolSize({ AUDIT_POOL: '0' }), 3);
  assert.equal(poolSize({ AUDIT_POOL: 'many' }, 2), 2);
  assert.equal(poolSize(), 3);
});
