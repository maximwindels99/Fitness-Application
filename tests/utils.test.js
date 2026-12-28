import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate1RM, escapeHtml, keepCompletedSets, splitSessions, toLocalISODate, formatSet } from '../src/core/utils.js';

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

test('afronden bewaart enkel afgevinkte sets', () => {
  const result = keepCompletedSets([
    { exerciseId: 'a', name: 'A', sets: [
      { weight: '62.5', reps: '8', completed: true },
      { weight: '60', reps: '8', completed: false },
      { weight: '', reps: '12', completed: true }
    ] },
    { exerciseId: 'b', name: '', sets: [{ weight: '40', reps: '10', completed: false }] }
  ]);
  assert.deepEqual(result, [{ exerciseId: 'a', name: 'A', sets: [
    { weight: 62.5, reps: 8, completed: true },
    { weight: 0, reps: 12, completed: true }
  ] }]);
});

test('oefening met enkel een notitie blijft bewaard', () => {
  const result = keepCompletedSets([{ exerciseId: 'a', note: 'toestel bezet', sets: [{ weight: '40', reps: '10', completed: false }] }]);
  assert.deepEqual(result, [{ exerciseId: 'a', note: 'toestel bezet', sets: [] }]);
});

test('sessies: eerstvolgende bovenaan, voorbije apart', () => {
  const s = (date, time) => ({ date, time });
  const { upcoming, past } = splitSessions([s('2026-12-30', '09:00'), s('2026-12-01', '10:00'), s('2026-12-28', '18:00'), s('2026-12-20', '10:00'), s('2026-12-28', '08:00')], '2026-12-28');
  assert.deepEqual(upcoming.map(x => `${x.date} ${x.time}`), ['2026-12-28 08:00', '2026-12-28 18:00', '2026-12-30 09:00']);
  assert.deepEqual(past.map(x => x.date), ['2026-12-20', '2026-12-01']);
});

test('datum volgt de tijdzone van het toestel', () => {
  assert.equal(toLocalISODate(new Date(2026, 6, 1, 0, 30)), '2026-07-01');
});

test('set zonder gewicht toont enkel herhalingen', () => {
  assert.equal(formatSet({ weight: 62.5, reps: 8 }), '62,5kg × 8');
  assert.equal(formatSet({ weight: 0, reps: 20 }), '20 reps');
});
