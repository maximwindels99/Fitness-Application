import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProgress, getPerformedExercises, findRecords } from '../src/core/progress.js';

const now = new Date(2026, 11, 28);
const daysAgo = (n) => now.getTime() - n * 864e5;
const workout = (days, ...exercises) => ({
  date: `${days} dagen geleden`,
  timestamp: daysAgo(days),
  exercises: exercises.map(([exerciseId, ...sets]) => ({ exerciseId, sets: sets.map(([weight, reps]) => ({ weight, reps })) }))
});

test('toename is het record min de start', () => {
  const p = buildProgress([workout(1, ['a', [70, 5]]), workout(5, ['a', [80, 5]]), workout(9, ['a', [60, 5]])], 'a', { now });
  assert.deepEqual(p.points.map(x => x.value), [60, 80, 70]);
  assert.equal(p.stats.record.value, 80);
  assert.equal(p.stats.increase, 20);
  assert.equal(p.stats.increasePercent, 33.3);
});

test('volume en trainingen volgen de gekozen periode', () => {
  const workouts = [workout(200, ['a', [50, 10]]), workout(3, ['a', [60, 10]])];
  const month = buildProgress(workouts, 'a', { period: '1M', now });
  assert.equal(month.volume, 600);
  assert.equal(month.sessions, 1);
  assert.equal(buildProgress(workouts, 'a', { period: 'Alles', now }).volume, 1100);
});

test('oefening zonder gewicht toont herhalingen', () => {
  const p = buildProgress([workout(9, ['p', [0, 15], [0, 12]]), workout(2, ['p', [0, 20]])], 'p', { metric: 'weight', now });
  assert.equal(p.unit, 'reps');
  assert.equal(p.metric, 'reps');
  assert.deepEqual(p.points.map(x => x.value), [15, 20]);
  assert.equal(p.best.totalReps, 27);
  assert.equal(p.volume, 47);
});

test('dezelfde oefening twee keer in een workout telt samen', () => {
  const p = buildProgress([workout(1, ['a', [60, 8]], ['b', [10, 5]], ['a', [40, 12]])], 'a', { now });
  assert.equal(p.volume, 60 * 8 + 40 * 12);
  assert.equal(p.sessions, 1);
});

test('lege periode en 1RM zonder schatting geven geen cijfers', () => {
  assert.equal(buildProgress([workout(300, ['a', [60, 8]])], 'a', { period: '1M', now }).stats, null);
  assert.equal(buildProgress([workout(1, ['a', [20, 36]])], 'a', { metric: 'oneRM', now }).stats, null);
});

test('enkel echt uitgevoerde oefeningen staan in de lijst', () => {
  assert.deepEqual([...getPerformedExercises([workout(1, ['a', [0, 0]], ['b', [0, 5]], ['c'])]).keys()], ['b']);
});

test('records: enkel een verbetering van een bekende oefening', () => {
  const before = [workout(5, ['a', [60, 8]], ['p', [0, 15]], ['q', [40, 5]])];
  const { exercises } = workout(0, ['a', [62.5, 6], [50, 12]], ['p', [0, 18]], ['q', [40, 9]], ['nieuw', [99, 1]]);
  assert.deepEqual(findRecords(before, exercises), [
    { exerciseId: 'a', name: undefined, value: 62.5, increase: 2.5, unit: 'kg' },
    { exerciseId: 'p', name: undefined, value: 18, increase: 3, unit: 'reps' }
  ]);
});
