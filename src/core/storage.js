// ==========================================================================
// STORAGE MODULE (VOLLEDIG BESTAND)
// Beheert alle LocalStorage lees- en schrijfacties (< 200 regels)
// ==========================================================================

const USERS_KEY = 'aqm_users';
const CURRENT_USER_KEY = 'aqm_current_user_email';
const HISTORY_KEY = 'aqm_workouts_history';
const TEMPLATES_KEY = 'aqm_workout_templates';
const SESSIONS_KEY = 'aqm_coach_sessions';
const CUSTOM_EXERCISES_KEY = 'aqm_custom_exercises';

/**
 * Gebruikers opslaan en ophalen
 */
export function getUsers() {
  return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
}

export function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

/**
 * Zet alle gegevens die aan een e-mailadres hangen over naar het nieuwe adres.
 */
export function renameUserEmail(oldEmail, newEmail) {
  const oldLower = oldEmail.toLowerCase();

  const migrate = (key, fields) => {
    const items = JSON.parse(localStorage.getItem(key)) || [];
    items.forEach(item => {
      fields.forEach(field => {
        if (item[field] && item[field].toLowerCase() === oldLower) item[field] = newEmail;
      });
    });
    localStorage.setItem(key, JSON.stringify(items));
  };

  migrate(USERS_KEY, ['linkedCoachEmail']);
  migrate(HISTORY_KEY, ['userEmail']);
  migrate(TEMPLATES_KEY, ['userEmail']);
  migrate(SESSIONS_KEY, ['clientEmail', 'coachEmail']);
  migrate('aqm_master_templates', ['coachEmail', 'sharedByCoachEmail']);

  const workout = getActiveWorkout(oldEmail);
  if (workout) {
    saveActiveWorkout(newEmail, workout);
    clearActiveWorkout(oldEmail);
  }

  const categories = localStorage.getItem(`aqm_custom_categories_${oldEmail}`);
  if (categories) {
    localStorage.setItem(`aqm_custom_categories_${newEmail}`, categories);
    localStorage.removeItem(`aqm_custom_categories_${oldEmail}`);
  }
}

/**
 * Huidig ingelogde e-mail opslaan en ophalen
 */
export function getCurrentUserEmail() {
  return localStorage.getItem(CURRENT_USER_KEY) || '';
}

export function setCurrentUserEmail(email) {
  if (email) {
    localStorage.setItem(CURRENT_USER_KEY, email);
  } else {
    localStorage.removeItem(CURRENT_USER_KEY);
  }
}

// Alias voor backwards compatibility
export const saveCurrentUserEmail = setCurrentUserEmail;

/**
 * Workout historie opslaan en ophalen
 */
export function getWorkoutsHistory() {
  return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
}

export function saveWorkoutsHistory(history) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

/**
 * Workout schema templates opslaan en ophalen
 */
export function getTemplates() {
  return JSON.parse(localStorage.getItem(TEMPLATES_KEY)) || [];
}

export function saveTemplates(templates) {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
}

/**
 * Coach ingeplande sessies opslaan en ophalen
 */
export function getSessions() {
  return JSON.parse(localStorage.getItem(SESSIONS_KEY)) || [];
}

export function saveSessions(sessions) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

/**
 * Custom oefeningen opslaan en ophalen
 */
export function getCustomExercises() {
  return JSON.parse(localStorage.getItem(CUSTOM_EXERCISES_KEY)) || [];
}

export function saveCustomExercises(exercises) {
  localStorage.setItem(CUSTOM_EXERCISES_KEY, JSON.stringify(exercises));
}

/**
 * Lopende workout per gebruiker, zodat herladen niets wist
 */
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
