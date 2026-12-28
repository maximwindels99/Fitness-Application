// ==========================================================================
// MAIN ENTRY POINT MODULE (app.js)
// Centraliseert initialisatie, DOM-event listeners en window-bindings (< 200 regels)
// ==========================================================================

import { state } from './core/state.js';
import { 
  initAuth, login, register, logout, toggleAuth, 
  toggleProfileModal, saveProfileChanges, linkCoachByCode,
  requestPasswordReset, deleteAccount, refreshCurrentUser, updateProfileUI 
} from './core/auth.js';
import { onDataChanged } from './core/storage.js';

// Client Imports
import { switchClientTab } from './client/clientNav.js';
import { 
  renderTemplates, toggleNewTemplateForm, addExerciseToTemplate, 
  saveTemplate 
} from './client/clientTemplates.js';
import { startWorkoutFromTemplate, restoreActiveWorkout } from './client/workoutTracker.js';
import { 
  renderHistory, closeEditHistoryModal, saveHistoryEdits 
} from './client/clientHistory.js';
import { updateProgressChart } from './client/clientProgress.js';
import { renderClientSessions } from './client/clientSessions.js';

// Coach Imports
import { switchCoachTab, switchCoachClientSubTab } from './coach/coachNav.js';
import { renderCoachClientDropdown, renderCoachModalClientsList } from './coach/coachClients.js';
import { 
  renderCoachClientTemplates, toggleCoachNewTemplateForm, addExerciseToCoachTemplate, 
  saveCoachClientTemplate 
} from './coach/coachTemplates.js';
import { 
  renderCoachSessions, populateAgendaFilterClients, toggleCoachSessionForm, 
  saveCoachSession, toggleAgendaHistoryMode 
} from './coach/coachAgenda.js';
import { 
  renderCoachClientHistory, updateCoachProgressChart 
} from './coach/coachProgress.js';
import { 
  renderCoachExercisesList, toggleCoachNewExerciseForm, saveCoachCustomExercise 
} from './coach/coachExercises.js';
import { 
  renderCoachMasterTemplatesList, toggleCoachMasterTemplateForm, 
  addExerciseToMasterTemplate, saveCoachMasterTemplate 
} from './coach/coachMasterTemplates.js';

// Event Handlers Binder
document.addEventListener('DOMContentLoaded', () => {
  
  // ------------------------------------------------------------------------
  // AUTH & REGISTRATIE HANDLERS
  // ------------------------------------------------------------------------
  document.getElementById('loginFormContainer')?.addEventListener('submit', (e) => {
    e.preventDefault();
    bootAuth('login');
  });

  document.getElementById('registerFormContainer')?.addEventListener('submit', (e) => {
    e.preventDefault();
    bootAuth('register');
  });

  document.getElementById('toRegisterLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    toggleAuth('register');
  });

  document.getElementById('toLoginLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    toggleAuth('login');
  });

  // ------------------------------------------------------------------------
  // PROFIEL MODAL & HEADER HANDLERS
  // ------------------------------------------------------------------------
  const profileTrigger = document.getElementById('profileModalTrigger');
  if (profileTrigger) {
    profileTrigger.addEventListener('click', () => {
      toggleProfileModal();
      if (state.currentUser?.role === 'coach') renderCoachModalClientsList();
    });
  }

  document.getElementById('closeProfileModalBtn')?.addEventListener('click', toggleProfileModal);
  document.getElementById('saveProfileBtn')?.addEventListener('click', saveProfileChanges);
  document.getElementById('btnLinkCoachCode')?.addEventListener('click', linkCoachByCode);
  initNumberFieldNavigation();
  document.getElementById('activeWorkoutReturnBtn')?.addEventListener('click', () => document.getElementById('tabTemplatesBtn').click());

  document.getElementById('inputCoachCode')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') linkCoachByCode();
  });
  document.getElementById('logoutBtn')?.addEventListener('click', logout);
  document.getElementById('deleteAccountBtn')?.addEventListener('click', deleteAccount);
  document.getElementById('forgotPasswordLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    requestPasswordReset();
  });

  // ------------------------------------------------------------------------
  // CLIENT NAVIGATION & ACTIONS
  // ------------------------------------------------------------------------
  document.getElementById('tabTemplatesBtn')?.addEventListener('click', () => switchClientTab('templates', { renderTemplates: () => renderTemplates(id => startWorkoutFromTemplate(id, () => renderTemplates())) }));
  document.getElementById('tabHistoryBtn')?.addEventListener('click', () => switchClientTab('history', { onHistoryActive: renderHistory }));
  document.getElementById('tabProgressBtn')?.addEventListener('click', () => switchClientTab('progress', { onProgressActive: updateProgressChart }));
  document.getElementById('tabSessionsBtn')?.addEventListener('click', () => switchClientTab('sessions', { onSessionsActive: renderClientSessions }));

  document.getElementById('floatingAddTemplateBtn')?.addEventListener('click', toggleNewTemplateForm);
  document.getElementById('addExerciseToTemplateBtn')?.addEventListener('click', () => addExerciseToTemplate());
  document.getElementById('saveTemplateBtn')?.addEventListener('click', () => saveTemplate(() => renderTemplates(id => startWorkoutFromTemplate(id, () => renderTemplates()))));
  document.getElementById('cancelTemplateBtn')?.addEventListener('click', toggleNewTemplateForm);

  // Edit History Modal Controls
  document.getElementById('closeEditHistoryModalBtn')?.addEventListener('click', closeEditHistoryModal);
  document.getElementById('cancelHistoryEditsBtn')?.addEventListener('click', closeEditHistoryModal);
  document.getElementById('saveHistoryEditsBtn')?.addEventListener('click', () => saveHistoryEdits(renderHistory));

  // ------------------------------------------------------------------------
  // COACH NAVIGATION & ACTIONS
  // ------------------------------------------------------------------------
  document.getElementById('coachTabClientsBtn')?.addEventListener('click', () => switchCoachTab('clients', { onClientsActive: () => renderCoachClientDropdown(onCoachClientSelected) }));
  document.getElementById('coachTabAgendaBtn')?.addEventListener('click', () => switchCoachTab('agenda', { onAgendaActive: () => { populateAgendaFilterClients(); renderCoachSessions(); } }));
  document.getElementById('coachTabExercisesBtn')?.addEventListener('click', () => switchCoachTab('exercises', { onExercisesActive: renderCoachExercisesList }));
  document.getElementById('coachTabMasterTemplatesBtn')?.addEventListener('click', () => switchCoachTab('masterTemplates', { onMasterTemplatesActive: renderCoachMasterTemplatesList }));

  document.getElementById('coachClientSubTabHistBtn')?.addEventListener('click', (e) => switchCoachClientSubTab('history', e, { onSubHistory: renderCoachClientHistory }));
  document.getElementById('coachClientSubTabChartBtn')?.addEventListener('click', (e) => switchCoachClientSubTab('chart', e, { onSubChart: updateCoachProgressChart }));
  document.getElementById('coachClientSubTabTmplBtn')?.addEventListener('click', (e) => switchCoachClientSubTab('templates', e, { onSubTemplates: renderCoachClientTemplates }));

  document.getElementById('floatingCoachAddTemplateBtn')?.addEventListener('click', toggleCoachNewTemplateForm);
  document.getElementById('addExerciseToCoachTemplateBtn')?.addEventListener('click', () => addExerciseToCoachTemplate());
  document.getElementById('saveCoachTemplateBtn')?.addEventListener('click', saveCoachClientTemplate);
  document.getElementById('cancelCoachTemplateBtn')?.addEventListener('click', toggleCoachNewTemplateForm);

  // Master Templates
  document.getElementById('topCreateMasterTemplateBtn')?.addEventListener('click', toggleCoachMasterTemplateForm);
  document.getElementById('addExerciseToMasterTemplateBtn')?.addEventListener('click', () => addExerciseToMasterTemplate());
  document.getElementById('saveMasterTemplateBtn')?.addEventListener('click', saveCoachMasterTemplate);
  document.getElementById('cancelMasterTemplateBtn')?.addEventListener('click', toggleCoachMasterTemplateForm);

  document.getElementById('floatingCoachAddSessionBtn')?.addEventListener('click', () => { populateAgendaFilterClients(); toggleCoachSessionForm(); });
  document.getElementById('saveSessionBtn')?.addEventListener('click', saveCoachSession);
  document.getElementById('cancelSessionBtn')?.addEventListener('click', toggleCoachSessionForm);
  document.getElementById('btnToggleAgendaHistory')?.addEventListener('click', toggleAgendaHistoryMode);

  document.getElementById('floatingCoachAddExerciseBtn')?.addEventListener('click', toggleCoachNewExerciseForm);
  document.getElementById('saveCustomExBtn')?.addEventListener('click', saveCoachCustomExercise);
  document.getElementById('cancelCustomExBtn')?.addEventListener('click', toggleCoachNewExerciseForm);

  document.getElementById('agendaFilterClientSelect')?.addEventListener('change', renderCoachSessions);
  document.getElementById('agendaFilterDate')?.addEventListener('change', renderCoachSessions);
  document.getElementById('coachExerciseCategoryFilter')?.addEventListener('change', renderCoachExercisesList);

  // Offline gebruik en installeren op de telefoon
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js');
  }

  onDataChanged(refreshScreen);

  // App opstarten met authenticatiecontrole
  initAuth(authCallbacks);
});

const authCallbacks = {
  onClientLogin: () => {
    switchClientTab('templates', { renderTemplates: () => renderTemplates(id => startWorkoutFromTemplate(id, () => renderTemplates())) });
    restoreActiveWorkout(renderTemplates);
  },
  onCoachLogin: () => switchCoachTab('clients', { onClientsActive: () => renderCoachClientDropdown(onCoachClientSelected) })
};

/**
 * Toont nieuwe gegevens op het open tabblad. Wie aan het typen is, wordt niet
 * onderbroken: dan gebeurt het zodra het invoerveld verlaten wordt.
 */
function refreshScreen() {
  if (!state.currentUser) return;
  refreshCurrentUser();
  updateProfileUI();

  const field = document.activeElement;
  if (field?.matches('input, textarea, select')) {
    field.addEventListener('blur', () => setTimeout(refreshScreen, 300), { once: true });
    return;
  }

  const nav = document.getElementById(state.currentUser.role === 'coach' ? 'coachBottomNav' : 'bottomNav');
  nav?.querySelector('.bottom-nav-btn.active')?.click();
}

function bootAuth(type) {
  if (type === 'login') login(authCallbacks);
  if (type === 'register') register(authCallbacks);
}

function onCoachClientSelected(clientEmail) {
  renderCoachClientHistory();
  updateCoachProgressChart();
  renderCoachClientTemplates();
}

/**
 * Voegt een set toe als dit de ingevulde reps van de laatste set zijn.
 */
function addSetAfter(field) {
  if (!field.matches('.act-reps, .tmpl-reps') || !(Number(field.value) > 0)) return;

  const row = field.closest('.active-set-row-grid, .tmpl-set-row-grid');
  if (row.nextElementSibling) return;

  row.closest('.active-exercise-block, .template-exercise-item').querySelector('.btn-add-set').click();
  // Blijft deze set leeg, dan slaat de schemabouwer ze niet op
  row.nextElementSibling.dataset.auto = 'true';
}

/**
 * Enter in een getalveld springt naar het volgende getalveld. Bij de reps van
 * de laatste set van een oefening komt er eerst een nieuwe set bij.
 */
function initNumberFieldNavigation() {
  const numberField = 'input[type="number"]';

  // Toont "volgende" op de entertoets van het gsm-toetsenbord
  document.addEventListener('focusin', (e) => {
    if (e.target.matches(numberField)) e.target.enterKeyHint = 'next';
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches(numberField)) return;
    e.preventDefault();
    addSetAfter(e.target);

    const area = e.target.closest('.modal-card, .card, main') || document;
    const fields = [...area.querySelectorAll(numberField)].filter(field => field.offsetParent && !field.disabled);
    const next = fields[fields.indexOf(e.target) + 1];

    if (next) {
      next.focus();
      next.select();
    } else {
      e.target.blur();
    }
  });
}
