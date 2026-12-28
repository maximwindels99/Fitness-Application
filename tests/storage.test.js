// Test de opslag met een nagemaakte server. Uitvoeren: node --test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const ME = '22222222-2222-4222-8222-222222222222';
const COACH = '11111111-1111-4111-8111-111111111111';
const T1 = '33333333-3333-4333-8333-000000000001';
const email = 'sporter@example.test';

let server;
let hold;        // laat het ophalen wachten, met de gegevens van bij de start
let rejectNext;

const from = (table) => ({
  select() {
    const query = {
      order: () => query,
      range: async () => {
        const data = structuredClone(server[table]);
        await hold;
        return { data };
      }
    };
    return query;
  },
  upsert: async (row) => {
    if (rejectNext) { rejectNext = false; return { error: { message: 'geweigerd' }, status: 403 }; }
    const index = server[table].findIndex(r => r.id === row.id);
    if (index < 0) server[table].push(structuredClone(row));
    else server[table][index] = structuredClone(row);
    return { status: 200 };
  },
  delete: () => ({ match: async ({ id }) => {
    server[table] = server[table].filter(r => r.id !== id);
    return { status: 200 };
  } })
});

const memory = new Map();
globalThis.localStorage = {
  getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k)
};
globalThis.location = { hash: '' };
globalThis.document = { addEventListener() {}, getElementById: () => null };
globalThis.window = { addEventListener() {}, supabase: { createClient: () => ({ from }) } };

const storage = await import('../src/core/storage.js');
const { resolveExercise } = await import('../src/data/exercisesData.js');

const template = (exercises) => ({ id: T1, client_id: ME, name: 'Push', exercises, created_at: '2026-01-01' });
const settle = () => new Promise(resolve => setTimeout(resolve, 10));

beforeEach(() => {
  storage.closeStore({ discardQueue: true });
  storage.onDataChanged(null);
  memory.clear();
  hold = undefined;
  rejectNext = false;
  server = {
    profiles: [
      { id: ME, email, first_name: 'Test', last_name: 'Sporter', role: 'client', coach_id: COACH },
      { id: COACH, email: 'coach@example.test', first_name: 'Test', last_name: 'Coach', role: 'coach', coach_code: 'X' }
    ],
    exercises: [], favorite_exercises: [], custom_categories: [],
    templates: [], workouts: [], sessions: [], master_templates: []
  };
  storage.openStore(ME);
});

test('waarden die geen getal zijn komen nooit op het scherm', async () => {
  const sets = [{ weight: '<img src=x onerror=alert(1)>', reps: '<b>5</b>' }, { weight: '62.5', reps: 8 }];
  server.templates = [template([{ exerciseId: 'a', sets }])];
  server.workouts = [{ id: T1, user_id: ME, name: 'W', performed_at: '2026-01-01', duration: '1', exercises: [{ exerciseId: 'a', sets }] }];
  await storage.sync();

  const expected = [{ weight: 0, reps: 0 }, { weight: 62.5, reps: 8 }];
  assert.deepEqual(storage.getTemplates()[0].exercises[0].sets, expected);
  assert.deepEqual(storage.getWorkoutsHistory()[0].exercises[0].sets, expected);
});

test('beschadigde oefeningen laten de app niet vastlopen', async () => {
  server.templates = [template(null)];
  await storage.sync();
  assert.deepEqual(storage.getTemplates()[0].exercises, []);
});

test('naam van een coachoefening blijft bewaard nadat ze verdwijnt', async () => {
  server.exercises = [{ owner_id: COACH, id: 'eigen', name: 'Coach Press', categories: [], hidden: false }];
  await storage.sync();
  storage.saveTemplates([{ id: T1, userEmail: email, name: 'Push', exercises: [{ exerciseId: 'eigen', sets: [] }] }]);
  await settle();

  server.exercises = [];
  await storage.sync();
  assert.equal(resolveExercise(storage.getTemplates()[0].exercises[0]).name, 'Coach Press');

  // Het formulier geeft geen naam mee bij het bewaren
  storage.saveTemplates([{ id: T1, userEmail: email, name: 'Push 2', exercises: [{ exerciseId: 'eigen', sets: [] }] }]);
  await settle();
  assert.equal(server.templates[0].exercises[0].name, 'Coach Press');
});

test('verborgen standaardoefening houdt haar naam', async () => {
  server.exercises = [{ owner_id: COACH, id: 'ex_barbell_bench_press', name: '', categories: [], hidden: true }];
  await storage.sync();
  assert.equal(resolveExercise({ exerciseId: 'ex_barbell_bench_press' }).name, 'Barbell Bench Press');
});

test('wijziging tijdens het synchroniseren blijft staan', async () => {
  let release;
  hold = new Promise(resolve => { release = resolve; });
  const syncing = storage.sync();
  await settle();
  storage.saveTemplates([{ id: T1, userEmail: email, name: 'Nieuw', exercises: [] }]);
  await settle();
  assert.equal(server.templates.length, 1);

  release();
  await syncing;
  assert.deepEqual(storage.getTemplates().map(t => t.name), ['Nieuw']);
});

test('geweigerde wijziging tijdens het synchroniseren verdwijnt weer', async () => {
  let release;
  hold = new Promise(resolve => { release = resolve; });
  const syncing = storage.sync();
  await settle();
  rejectNext = true;
  storage.saveTemplates([{ id: T1, userEmail: email, name: 'Mag niet', exercises: [] }]);
  await settle();
  release();
  await syncing;
  assert.equal(storage.getTemplates().length, 0);
});

test('trage oude synchronisatie overschrijft geen nieuwere gegevens', async () => {
  let release;
  hold = new Promise(resolve => { release = resolve; });
  const slow = storage.sync();
  await settle();
  hold = undefined;
  server.templates = [template([])];
  await storage.sync();
  release();
  await slow;
  assert.equal(storage.getTemplates().length, 1);
});

test('scherm krijgt enkel een melding bij nieuwe gegevens', async () => {
  let calls = 0;
  await storage.sync();
  storage.onDataChanged(() => { calls += 1; });
  await storage.sync();
  assert.equal(calls, 0);
  server.templates = [template([])];
  await storage.sync();
  assert.equal(calls, 1);
});

test('bewaren zonder verschil verstuurt niets', async () => {
  server.templates = [template([{ exerciseId: 'a', sets: [{ reps: 8, weight: 60 }] }])];
  await storage.sync();
  storage.saveTemplates(storage.getTemplates());
  assert.equal(storage.hasPendingChanges(), false);
});

test('notitie bij een oefening blijft bewaard', async () => {
  await storage.sync();
  storage.saveWorkoutsHistory([{ id: T1, userEmail: email, workoutName: 'W', timestamp: 1, duration: '1', exercises: [{ exerciseId: 'a', note: 'x'.repeat(600), sets: [] }] }]);
  await settle();
  assert.equal(server.workouts[0].exercises[0].note.length, 500);
  assert.equal(storage.getWorkoutsHistory()[0].exercises[0].note.length, 500);
});
