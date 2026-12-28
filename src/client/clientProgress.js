// ==========================================================================
// CLIENT PROGRESS MODULE
// Progressie van de ingelogde sporter
// ==========================================================================

import { state } from '../core/state.js';
import { getWorkoutsHistory } from '../core/storage.js';
import { createProgressView } from '../components/progressView.js';

export const updateProgressChart = createProgressView(
  'tabProgress',
  () => getWorkoutsHistory().filter(h => h.userEmail === state.currentUser?.email),
  'Rond je eerste workout af om hier je vooruitgang te zien.'
);
