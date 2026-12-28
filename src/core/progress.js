// ==========================================================================
// PROGRESSIE BEREKENEN
// Eén berekening voor sporter en coach, zodat beiden dezelfde cijfers zien
// ==========================================================================

import { calculate1RM } from './utils.js';

export const PERIODS = ['10S', '1M', '6M', '1J', 'YTD', 'Alles'];

const isPerformed = (s) => s.weight > 0 || s.reps > 0;
const round = (n) => Math.round(n * 10) / 10;
const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);

/**
 * Alle oefeningen waarvoor minstens één echte set gelogd is, per id.
 */
export function getPerformedExercises(workouts) {
  const performed = new Map();
  workouts.forEach(w => w.exercises.forEach(ex => {
    if (ex.sets.some(isPerformed)) performed.set(ex.exerciseId, ex);
  }));
  return performed;
}

function periodStart(period, now) {
  const start = new Date(now);
  if (period === '1M') start.setMonth(now.getMonth() - 1);
  else if (period === '6M') start.setMonth(now.getMonth() - 6);
  else if (period === '1J') start.setFullYear(now.getFullYear() - 1);
  else if (period === 'YTD') return new Date(now.getFullYear(), 0, 1).getTime();
  else return 0;
  return start.getTime();
}

/**
 * Berekent de punten en statistieken van één oefening. Is er nooit gewicht
 * gebruikt (bijv. push-ups), dan gaat de progressie over herhalingen.
 */
export function buildProgress(workouts, exerciseId, { metric, period = '10S', now = new Date() } = {}) {
  const all = workouts.map(w => {
    // Een oefening kan twee keer in dezelfde workout staan: tel alle sets samen
    const sets = w.exercises.filter(ex => ex.exerciseId === exerciseId).flatMap(ex => ex.sets).filter(isPerformed);
    return sets.length === 0 ? null : {
      date: w.date,
      timestamp: w.timestamp,
      weight: Math.max(...sets.map(s => s.weight)),
      oneRM: Math.max(...sets.map(s => calculate1RM(s.weight, s.reps))),
      reps: Math.max(...sets.map(s => s.reps)),
      totalReps: sum(sets.map(s => s.reps)),
      volume: sum(sets.map(s => s.weight * s.reps))
    };
  }).filter(Boolean).sort((a, b) => a.timestamp - b.timestamp);

  const bodyweight = all.every(p => p.weight === 0);
  const metrics = bodyweight ? ['reps', 'totalReps'] : ['weight', 'oneRM'];
  const activeMetric = metrics.includes(metric) ? metric : metrics[0];

  const inPeriod = period === '10S' ? all.slice(-10) : all.filter(p => p.timestamp >= periodStart(period, now));
  // Zonder waarde (bijv. geen betrouwbare 1RM) telt een workout niet mee in de grafiek
  const points = inPeriod.filter(p => p[activeMetric] > 0).map(p => ({ date: p.date, value: p[activeMetric] }));

  let stats = null;
  if (points.length > 0) {
    const start = points[0];
    const record = points.reduce((best, p) => (p.value > best.value ? p : best));
    const increase = round(record.value - start.value);
    stats = {
      start,
      record,
      increase,
      increasePercent: round((increase / start.value) * 100),
      average: round(sum(points.map(p => p.value)) / points.length)
    };
  }

  return {
    metrics,
    metric: activeMetric,
    unit: bodyweight ? 'reps' : 'kg',
    best: Object.fromEntries(metrics.map(m => [m, Math.max(0, ...all.map(p => p[m]))])),
    points,
    stats,
    sessions: inPeriod.length,
    volume: round(sum(inPeriod.map(p => (bodyweight ? p.totalReps : p.volume))))
  };
}

/**
 * Zoekt de oefeningen waarvan deze workout het vorige record verbetert: meer
 * gewicht, of meer herhalingen als er nooit gewicht gebruikt is. De eerste keer
 * dat je een oefening doet, telt niet als record.
 */
export function findRecords(previousWorkouts, exercises) {
  const bestOf = (list, exerciseId, key) => Math.max(0, ...list
    .filter(ex => ex.exerciseId === exerciseId)
    .flatMap(ex => ex.sets)
    .map(s => s[key]));

  const previous = previousWorkouts.flatMap(w => w.exercises);
  const known = getPerformedExercises(previousWorkouts);
  // Eén keer per oefening, ook als ze twee keer in de workout staat
  const candidates = new Map(exercises.filter(ex => known.has(ex.exerciseId)).map(ex => [ex.exerciseId, ex.name]));

  return [...candidates].map(([exerciseId, name]) => {
    const weighted = bestOf(exercises, exerciseId, 'weight') > 0 || bestOf(previous, exerciseId, 'weight') > 0;
    const key = weighted ? 'weight' : 'reps';
    const value = bestOf(exercises, exerciseId, key);
    return { exerciseId, name, value, increase: round(value - bestOf(previous, exerciseId, key)), unit: weighted ? 'kg' : 'reps' };
  }).filter(record => record.increase > 0);
}
