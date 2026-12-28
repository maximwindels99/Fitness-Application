// ==========================================================================
// STORAGE MODULE
// De schermen lezen uit een lokale kopie van de database. Wijzigingen gaan
// eerst in die kopie en in een wachtrij, en worden naar Supabase gestuurd
// zodra er verbinding is. Zo gaat een workout zonder internet niet verloren.
// ==========================================================================

import { supabase } from './supabase.js';
import { showAlert } from '../components/alert.js';

// Per tabel: de sleutelkolommen
const TABLES = {
  profiles: ['id'],
  exercises: ['owner_id', 'id'],
  favorite_exercises: ['user_id', 'exercise_id'],
  custom_categories: ['user_id', 'name'],
  templates: ['id'],
  workouts: ['id'],
  sessions: ['id'],
  master_templates: ['id']
};
const PAGE_SIZE = 1000;

let userId = null;
let cache = emptyCache();
let queue = [];
let flushing = null;
let onChange = null;

// Synchronisaties die bezig zijn, met de wijzigingen die ze nog kunnen missen
const runningSyncs = new Set();
let syncCount = 0;
let lastAppliedSync = 0;

function emptyCache() {
  return Object.fromEntries(Object.keys(TABLES).map(table => [table, []]));
}

function persist() {
  if (!userId) return;
  localStorage.setItem(`aqm_cache_${userId}`, JSON.stringify(cache));
  localStorage.setItem(`aqm_queue_${userId}`, JSON.stringify(queue));
}

/**
 * Opent de lokale kopie van de ingelogde gebruiker.
 */
export function openStore(id) {
  userId = id;
  cache = { ...emptyCache(), ...JSON.parse(localStorage.getItem(`aqm_cache_${id}`)) };
  queue = JSON.parse(localStorage.getItem(`aqm_queue_${id}`)) || [];
}

/**
 * Wist de lokale kopie. Niet-verzonden wijzigingen blijven bewaard,
 * tenzij het account verwijderd wordt.
 */
export function closeStore({ discardQueue = false } = {}) {
  if (userId) {
    localStorage.removeItem(`aqm_cache_${userId}`);
    if (discardQueue || queue.length === 0) localStorage.removeItem(`aqm_queue_${userId}`);
  }
  userId = null;
  cache = emptyCache();
  queue = [];
}

/**
 * Meldt wanneer een synchronisatie andere gegevens heeft opgehaald.
 */
export function onDataChanged(callback) {
  onChange = callback;
}

export function hasPendingChanges() {
  return queue.length > 0;
}

// --------------------------------------------------------------------------
// SYNCHRONISATIE
// --------------------------------------------------------------------------
const sameKey = (table, a, b) => TABLES[table].every(column => a[column] === b[column]);

function applyToCache({ table, type, row }) {
  const rows = cache[table];
  const index = rows.findIndex(existing => sameKey(table, existing, row));

  if (type === 'delete') {
    if (index !== -1) rows.splice(index, 1);
  } else if (index !== -1) {
    rows[index] = { ...rows[index], ...row };
  } else {
    rows.push({ ...row });
  }
}

function enqueue(type, table, row) {
  const op = { type, table, row };
  applyToCache(op);
  queue.push(op);
  runningSyncs.forEach(ops => ops.push(op));
  persist();
  flush();
}

/**
 * Verstuurt de wachtrij in volgorde.
 */
export function flush() {
  if (flushing) return flushing;

  flushing = (async () => {
    let rejected = false;

    while (userId && queue.length > 0) {
      const op = queue[0];
      const { type, table, row } = op;
      const request = type === 'delete'
        ? supabase.from(table).delete().match(row)
        : supabase.from(table).upsert(row, { onConflict: TABLES[table].join(',') });
      const { error, status } = await request;

      // Ondertussen uitgelogd of van account gewisseld: deze wachtrij is niet meer van ons
      if (queue[0] !== op) break;

      if (error) {
        // Geen verbinding of tijdelijke storing: later opnieuw proberen
        if (!status || status === 401 || status === 429 || status >= 500) break;
        console.error('Wijziging geweigerd:', table, error.message);
        rejected = true;
        runningSyncs.forEach(ops => {
          if (ops.includes(op)) ops.splice(ops.indexOf(op), 1);
        });
      }

      queue.shift();
      persist();
    }

    if (rejected) {
      showAlert('Niet Opgeslagen', 'Een wijziging werd geweigerd door de server. Herlaad de app om de actuele gegevens te zien.');
    }
  })().finally(() => { flushing = null; });

  return flushing;
}

async function fetchAll(table) {
  const rows = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from(table).select('*');
    TABLES[table].forEach(column => { query = query.order(column); });

    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) throw error;

    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/**
 * Stuurt eigen wijzigingen door en haalt daarna de actuele gegevens op.
 * Geeft false terug als dat niet lukt; de app werkt dan met de lokale kopie.
 */
export async function sync() {
  const owner = userId;
  if (!owner) return false;

  const syncNumber = ++syncCount;
  let localOps = null;

  try {
    await flush();
    // Wat vanaf nu lokaal wijzigt, zit misschien niet in de antwoorden van de server
    localOps = [...queue];
    runningSyncs.add(localOps);

    const tables = Object.keys(TABLES);
    const results = await Promise.all(tables.map(fetchAll));
    if (userId !== owner) return false;

    // Een later gestarte synchronisatie was sneller: die gegevens zijn recenter
    if (syncNumber < lastAppliedSync) return true;
    lastAppliedSync = syncNumber;

    const before = JSON.stringify(cache);
    cache = Object.fromEntries(tables.map((table, i) => [table, results[i]]));
    localOps.forEach(applyToCache);
    persist();
    if (JSON.stringify(cache) !== before) onChange?.();
    return true;
  } catch (error) {
    console.warn('Synchroniseren niet gelukt:', error.message);
    return false;
  } finally {
    runningSyncs.delete(localOps);
  }
}

window.addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') sync();
});

// --------------------------------------------------------------------------
// VERTALING TUSSEN DATABASE EN APP
// --------------------------------------------------------------------------
const profileById = (id) => cache.profiles.find(p => p.id === id);
const emailById = (id) => profileById(id)?.email || '';
const idByEmail = (email) => cache.profiles.find(p => p.email.toLowerCase() === String(email || '').toLowerCase())?.id;
const fullName = (p) => p ? `${p.first_name} ${p.last_name}`.trim() : '';
const pad = (n) => String(n).padStart(2, '0');
const byCreation = (a, b) => String(a.created_at).localeCompare(String(b.created_at));
const isUuid = (id) => /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(String(id));

export function getUsers() {
  return cache.profiles.map(p => {
    const coach = p.coach_id ? profileById(p.coach_id) : null;
    return {
      id: p.id,
      email: p.email,
      firstName: p.first_name,
      lastName: p.last_name,
      name: fullName(p) || p.email,
      dob: p.dob || '',
      role: p.role,
      coachId: p.coach_code,
      linkedCoachId: coach?.coach_code || null,
      linkedCoachCode: coach?.coach_code || null,
      linkedCoachEmail: coach?.email || null
    };
  });
}

/**
 * Vergelijkt de nieuwe lijst van een scherm met de kopie en zet enkel
 * de verschillen in de wachtrij.
 */
function saveList(table, items, toApp, toRow) {
  const current = [...cache[table]];
  items.forEach(item => { if (!isUuid(item.id)) item.id = crypto.randomUUID(); });
  const keptIds = new Set(items.map(item => item.id));

  current.filter(row => !keptIds.has(row.id)).forEach(row => enqueue('delete', table, { id: row.id }));

  items.forEach(item => {
    const existing = current.find(row => row.id === item.id);
    const row = toRow(item, existing);
    if (existing && JSON.stringify(row) === JSON.stringify(toRow(toApp(existing), existing))) return;
    enqueue('upsert', table, row);
  });
}

const MAX_NOTE_LENGTH = 500;
const toNumber = (value) => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);

/**
 * Maakt oefeningen uit de database veilig: gewichten en herhalingen zijn altijd
 * getallen. De inhoud kan rechtstreeks via de API ingevuld zijn, dus vertrouw ze niet.
 */
function cleanExercises(exercises) {
  return (Array.isArray(exercises) ? exercises : []).filter(Boolean).map(ex => ({
    exerciseId: String(ex.exerciseId ?? ''),
    ...(ex.name && { name: String(ex.name) }),
    ...(ex.note && { note: String(ex.note).slice(0, MAX_NOTE_LENGTH) }),
    sets: (Array.isArray(ex.sets) ? ex.sets : []).filter(Boolean).map(s => ({
      weight: toNumber(s.weight),
      reps: toNumber(s.reps),
      ...(s.completed !== undefined && { completed: Boolean(s.completed) })
    }))
  }));
}

/**
 * Bewaart de naam van eigen oefeningen van een coach mee, zodat ze leesbaar
 * blijven nadat de coach ze verwijdert of de koppeling stopt.
 */
function withNames(exercises, existing) {
  const saved = cleanExercises(existing?.exercises);
  return cleanExercises(exercises).map(({ name, ...ex }) => {
    const known = cache.exercises.find(row => row.id === ex.exerciseId && !row.hidden)?.name
      || name
      || saved.find(old => old.exerciseId === ex.exerciseId)?.name;
    return { ...ex, ...(known && { name: known }) };
  });
}

// Schema's
const templateToApp = (row) => ({ id: row.id, userEmail: emailById(row.client_id), name: row.name, exercises: cleanExercises(row.exercises) });
const templateToRow = (t, existing) => ({
  id: t.id,
  client_id: idByEmail(t.userEmail) || existing?.client_id,
  name: t.name,
  exercises: withNames(t.exercises, existing),
  created_at: existing?.created_at || new Date().toISOString()
});

export function getTemplates() {
  return structuredClone([...cache.templates].sort(byCreation).map(templateToApp));
}

export function saveTemplates(templates) {
  saveList('templates', templates, templateToApp, templateToRow);
}

// Afgeronde workouts
function workoutToApp(row) {
  const d = new Date(row.performed_at);
  return {
    id: row.id,
    userEmail: emailById(row.user_id),
    workoutName: row.name,
    date: `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`,
    timeString: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    timestamp: d.getTime(),
    duration: row.duration,
    exercises: cleanExercises(row.exercises)
  };
}

const workoutToRow = (w, existing) => ({
  id: w.id,
  user_id: idByEmail(w.userEmail) || existing?.user_id,
  name: w.workoutName,
  performed_at: new Date(w.timestamp).toISOString(),
  duration: w.duration,
  exercises: withNames(w.exercises, existing)
});

export function getWorkoutsHistory() {
  return structuredClone(cache.workouts.map(workoutToApp).sort((a, b) => b.timestamp - a.timestamp));
}

export function saveWorkoutsHistory(history) {
  saveList('workouts', history, workoutToApp, workoutToRow);
}

// Sessies
function sessionToApp(row) {
  return {
    id: row.id,
    coachEmail: emailById(row.coach_id),
    coachName: fullName(profileById(row.coach_id)),
    clientEmail: emailById(row.client_id),
    clientName: fullName(profileById(row.client_id)) || 'Voormalige sporter',
    date: row.session_date,
    time: row.session_time.slice(0, 5),
    type: row.type
  };
}

const sessionToRow = (s, existing) => ({
  id: s.id,
  coach_id: idByEmail(s.coachEmail) || existing?.coach_id || userId,
  client_id: idByEmail(s.clientEmail) || existing?.client_id,
  session_date: s.date,
  session_time: s.time,
  type: s.type
});

export function getSessions() {
  return cache.sessions.map(sessionToApp);
}

export function saveSessions(sessions) {
  saveList('sessions', sessions, sessionToApp, sessionToRow);
}

// Master schema's (enkel die van de ingelogde coach)
const masterToApp = (row) => ({
  id: row.id,
  coachEmail: emailById(row.owner_id),
  coachId: profileById(row.owner_id)?.coach_code || '',
  sharedByCoachEmail: row.shared_by_name || undefined,
  sharedByCoachName: row.shared_by_name || undefined,
  name: row.name,
  exercises: cleanExercises(row.exercises)
});

const masterToRow = (t, existing) => ({
  id: t.id,
  owner_id: existing?.owner_id || userId,
  name: t.name,
  exercises: withNames(t.exercises, existing),
  shared_by_name: t.sharedByCoachName || null,
  created_at: existing?.created_at || new Date().toISOString()
});

export function getMasterTemplates() {
  return structuredClone([...cache.master_templates].sort(byCreation).map(masterToApp));
}

export function saveMasterTemplates(templates) {
  saveList('master_templates', templates, masterToApp, masterToRow);
}

// Oefeningen
export function getCustomExercises() {
  return cache.exercises.filter(row => !row.hidden).map(row => ({
    id: row.id,
    name: row.name,
    category: row.categories.join(', '),
    instructions: row.instructions,
    videoUrl: row.video_url
  }));
}

export function getHiddenExerciseIds() {
  return cache.exercises.filter(row => row.hidden).map(row => row.id);
}

export function saveExercise(ex) {
  enqueue('upsert', 'exercises', {
    owner_id: userId,
    id: String(ex.id),
    name: ex.name,
    categories: ex.category.split(',').map(c => c.trim()).filter(Boolean),
    instructions: ex.instructions || '',
    video_url: ex.videoUrl || '',
    hidden: false
  });
}

/**
 * Een standaardoefening wordt verborgen, een eigen oefening echt verwijderd.
 */
export function removeExercise(id, isStandard) {
  const key = { owner_id: userId, id: String(id) };
  if (isStandard) {
    enqueue('upsert', 'exercises', { ...key, name: '', categories: [], instructions: '', video_url: '', hidden: true });
  } else {
    enqueue('delete', 'exercises', key);
  }
}

export function getFavorites() {
  return cache.favorite_exercises.map(row => row.exercise_id);
}

export function setFavorite(exerciseId, isFavorite) {
  enqueue(isFavorite ? 'upsert' : 'delete', 'favorite_exercises', { user_id: userId, exercise_id: String(exerciseId) });
}

export function getCategories() {
  return cache.custom_categories.map(row => row.name);
}

export function addCategory(name) {
  enqueue('upsert', 'custom_categories', { user_id: userId, name });
}

// --------------------------------------------------------------------------
// LOPENDE WORKOUT (blijft enkel op dit toestel)
// --------------------------------------------------------------------------
const activeWorkoutKey = (email) => `aqm_active_workout_${email.toLowerCase()}`;

export function getActiveWorkout(email) {
  return JSON.parse(localStorage.getItem(activeWorkoutKey(email)));
}

export function saveActiveWorkout(email, workout) {
  localStorage.setItem(activeWorkoutKey(email), JSON.stringify(workout));
}

export function clearActiveWorkout(email) {
  localStorage.removeItem(activeWorkoutKey(email));
}
