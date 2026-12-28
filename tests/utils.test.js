import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate1RM, escapeHtml } from '../src/core/utils.js';

test('1RM: gewone sets krijgen een schatting', () => {
  assert.equal(calculate1RM(100, 1), 100);
  assert.equal(calculate1RM(60, 8), 74.5);
});

test('1RM: geen schatting boven 12 herhalingen', () => {
  assert.ok(calculate1RM(20, 12) > 20);
  for (const reps of [13, 30, 36, 37, 40]) assert.equal(calculate1RM(20, reps), 0);
});

test('escapeHtml maakt html onschadelijk', () => {
  assert.equal(escapeHtml('<img src="x">'), '&lt;img src=&quot;x&quot;&gt;');
});
