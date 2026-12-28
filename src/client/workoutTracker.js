// ==========================================================================
// WORKOUT TRACKER MODULE
// Live workout uitvoeren, timerbeheer en set-registratie (< 200 regels)
// ==========================================================================

import { escapeHtml, safeUrl } from '../core/utils.js';
import { state, resetActiveWorkoutState } from '../core/state.js';
import { getWorkoutsHistory, saveWorkoutsHistory, getTemplates, getActiveWorkout, saveActiveWorkout, clearActiveWorkout } from '../core/storage.js';
import { resolveExercise } from '../data/exercisesData.js';
import { formatTimerTime, generateUniqueId, keepCompletedSets, formatSet } from '../core/utils.js';
import { renderTemplates } from './clientTemplates.js';
import { showConfirm } from '../components/alert.js';
import { startRest, stopRest } from './restTimer.js';
import { keepScreenOn, allowScreenOff } from './wakeLock.js';
import { pickExercise } from '../components/exercisePicker.js';
import { findRecords } from '../core/progress.js';

/**
 * Start of hervat de live workout-timer.
 */
export function startWorkoutTimer(templateId) {
  if (templateId) {
    state.activeWorkout.templateId = templateId;
  }
  state.activeWorkout.isTimerRunning = true;
  keepScreenOn();
  updateTimerUI();

  if (!state.activeWorkout.intervalId) {
    state.activeWorkout.baseSeconds = state.activeWorkout.timerSeconds;
    state.activeWorkout.runningSince = Date.now();
    state.activeWorkout.intervalId = setInterval(() => {
      syncTimer();
      updateTimerUI();
    }, 1000);
  }
}

/**
 * Berekent de verstreken tijd vanuit de klok in plaats van tikken te tellen.
 */
function syncTimer() {
  const { runningSince, baseSeconds } = state.activeWorkout;
  if (runningSince) {
    state.activeWorkout.timerSeconds = baseSeconds + Math.floor((Date.now() - runningSince) / 1000);
  }
}

/**
 * Schakelt de pauzestand van de workout-timer.
 */
export function togglePauseWorkoutTimer(e) {
  if (e && typeof e.stopPropagation === 'function') e.stopPropagation();

  if (state.activeWorkout.isTimerRunning) {
    syncTimer();
    clearInterval(state.activeWorkout.intervalId);
    state.activeWorkout.intervalId = null;
    state.activeWorkout.runningSince = null;
    state.activeWorkout.isTimerRunning = false;
    allowScreenOff();
  } else {
    const tmplId = state.activeWorkout.templateId || (state.activeWorkout.template ? state.activeWorkout.template.id : null);
    startWorkoutTimer(tmplId);
  }
  updateTimerUI();
  persistActiveWorkout();
}

/**
 * Leest de ingevulde sets van het scherm.
 */
function readActiveExercises() {
  return Array.from(document.querySelectorAll('#activeExercisesContainer .active-exercise-block')).map(block => ({
    exerciseId: block.dataset.exerciseId,
    name: block.dataset.exerciseName,
    note: block.querySelector('.exercise-note-input').value.trim(),
    sets: Array.from(block.querySelectorAll('.active-set-row-grid')).map(row => ({
      weight: row.querySelector('.act-weight').value,
      reps: row.querySelector('.act-reps').value,
      completed: row.querySelector('.btn-check-set').classList.contains('completed')
    }))
  }));
}

/**
 * Bewaart de lopende workout.
 */
function persistActiveWorkout() {
  const { template, timerSeconds, baseSeconds, runningSince } = state.activeWorkout;
  if (!template || !state.currentUser) return;

  saveActiveWorkout(state.currentUser.email, {
    templateId: template.id,
    name: template.name,
    exercises: readActiveExercises(),
    baseSeconds: runningSince ? baseSeconds : timerSeconds,
    runningSince
  });
}

/**
 * Zet een bewaarde workout terug na herladen of opnieuw inloggen.
 */
export function restoreActiveWorkout(onRenderTemplates) {
  if (!state.currentUser) return;
  const saved = getActiveWorkout(state.currentUser.email);
  if (!saved) return;

  resetActiveWorkoutState();
  state.activeWorkout.baseSeconds = saved.baseSeconds;
  state.activeWorkout.timerSeconds = saved.baseSeconds;

  if (saved.runningSince) {
    state.activeWorkout.baseSeconds += Math.floor((Date.now() - saved.runningSince) / 1000);
    state.activeWorkout.timerSeconds = state.activeWorkout.baseSeconds;
  }

  openWorkout(
    { id: saved.templateId, name: saved.name, exercises: saved.exercises },
    Boolean(saved.runningSince),
    onRenderTemplates
  );
}

function updateTimerUI() {
  const timerText = document.getElementById('activeWorkoutTimerText');
  const toggleBtn = document.getElementById('activeWorkoutPauseBtn');

  if (timerText) timerText.innerText = formatTimerTime(state.activeWorkout.timerSeconds);
  if (toggleBtn) {
    toggleBtn.innerHTML = state.activeWorkout.isTimerRunning ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
  }
}

/**
 * Telt de sets op het scherm en hoeveel daarvan afgevinkt zijn.
 */
function countSets() {
  const buttons = document.querySelectorAll('#activeExercisesContainer .btn-check-set');
  const done = document.querySelectorAll('#activeExercisesContainer .btn-check-set.completed');
  return { total: buttons.length, done: done.length };
}

/**
 * Bewaart de voortgang en licht de afrondknop op zodra er een set afgevinkt is.
 */
export function checkWorkoutCompletionState() {
  persistActiveWorkout();
  document.getElementById('activeWorkoutFinishBtn')?.classList.toggle('btn-finish-disabled', countSets().done === 0);
}

/**
 * Stopt de timer, schonkt de UI 100% op en herstelt de Start Workout knoppen.
 */
export function stopAndResetWorkoutUI(onRenderTemplates) {
  if (state.activeWorkout.intervalId) {
    clearInterval(state.activeWorkout.intervalId);
    state.activeWorkout.intervalId = null;
  }
  
  resetActiveWorkoutState();
  stopRest();
  allowScreenOff();
  if (state.currentUser) clearActiveWorkout(state.currentUser.email);

  const card = document.getElementById('activeWorkoutCard');
  const exercisesContainer = document.getElementById('activeExercisesContainer');
  const templatesList = document.getElementById('templatesList');

  if (card) card.style.display = 'none';
  if (exercisesContainer) exercisesContainer.innerHTML = '';
  if (templatesList) templatesList.style.display = 'block';

  renderTemplates((tmplId) => {
    startWorkoutFromTemplate(tmplId, () => stopAndResetWorkoutUI(onRenderTemplates));
  });

  if (typeof onRenderTemplates === 'function') {
    onRenderTemplates();
  }
}

/**
 * Annuleert de actieve workout via de Custom Confirm Modal.
 */
export function cancelActiveWorkout(onRenderTemplates) {
  showConfirm(
    "Workout Annuleren",
    "Weet je zeker dat je de huidige workout wilt sluiten? Je voortgang wordt niet opgeslagen.",
    () => stopAndResetWorkoutUI(onRenderTemplates)
  );
}

/**
 * Zoekt hoe een oefening de vorige keer ging. Staat ze meer dan eens in een
 * workout, dan wordt de zoveelste keer met dezelfde keer vergeleken.
 */
export function getLastPerformance(exerciseId, occurrence = 0) {
  const history = getWorkoutsHistory().filter(h => h.userEmail === state.currentUser?.email);
  for (const workout of history) {
    const match = workout.exercises.filter(ex => ex.exerciseId === exerciseId)[occurrence];
    if (match?.sets.length > 0) return match;
  }
  return null;
}

/**
 * Voegt een set toe aan dit oefeningenblok, ingevuld zoals de set erboven.
 */
function addSet(setsContainer, lastSets) {
  const count = setsContainer.children.length;
  const previousRow = setsContainer.lastElementChild;
  const set = {
    weight: previousRow?.querySelector('.act-weight').value ?? '',
    reps: previousRow?.querySelector('.act-reps').value ?? ''
  };

  setsContainer.appendChild(createActiveSetRow(count + 1, set, lastSets[count]));
  updateActiveSetRowsUI(setsContainer);
  checkWorkoutCompletionState();
}

/**
 * Werkt de nummers bij en plaatst ENKEL op de laatste set een min-knopje.
 */
function updateActiveSetRowsUI(setsContainer) {
  const rows = Array.from(setsContainer.children);

  rows.forEach((row, idx) => {
    const label = row.querySelector('.set-label');
    if (label) label.innerText = idx + 1;

    const actionCell = row.querySelector('.set-action-cell');
    if (actionCell) {
      actionCell.innerHTML = '';

      if (idx === rows.length - 1 && rows.length > 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = 'width: 34px; height: 32px; border-radius: 8px; background: transparent; border: 1px solid rgba(255, 69, 58, 0.5); color: var(--danger); display: flex; align-items: center; justify-content: center; font-size: 0.8rem; cursor: pointer; transition: var(--transition); box-sizing: border-box;';
        btn.title = 'Set verwijderen';
        btn.innerHTML = '<i class="fa-solid fa-minus"></i>';
        btn.onclick = (e) => {
          e.stopPropagation();
          row.remove();
          updateActiveSetRowsUI(setsContainer);
          checkWorkoutCompletionState();
        };
        actionCell.appendChild(btn);
      }
    }
  });
}

/**
 * Start een workout op basis van een template ID.
 */
export function startWorkoutFromTemplate(templateId, onRenderTemplates) {
  const template = getTemplates().find(t => t.id === templateId);
  if (!template) return;

  openWorkout(template, true, onRenderTemplates);
}

function openWorkout(template, startTimer, onRenderTemplates) {
  state.activeWorkout.template = template;
  state.activeWorkout.templateId = template.id;

  if (startTimer && !state.activeWorkout.isTimerRunning) startWorkoutTimer(template.id);

  const activeCard = document.getElementById('activeWorkoutCard');
  const templatesList = document.getElementById('templatesList');

  if (templatesList) templatesList.style.display = 'none';
  if (activeCard) activeCard.style.display = 'block';

  const activeTitle = document.getElementById('activeWorkoutTitle');
  if (activeTitle) activeTitle.innerText = template.name;

  updateTimerUI();

  const timerBox = document.querySelector('.timer-display-box');
  if (timerBox) {
    timerBox.style.cursor = 'pointer';
    timerBox.onclick = togglePauseWorkoutTimer;

    Array.from(timerBox.children).forEach(child => {
      child.style.pointerEvents = 'none';
    });
  }

  const pauseBtn = document.getElementById('activeWorkoutPauseBtn');
  if (pauseBtn) {
    pauseBtn.onclick = togglePauseWorkoutTimer;
  }

  const finishBtn = document.getElementById('activeWorkoutFinishBtn');
  if (finishBtn) {
    finishBtn.onclick = () => {
      const { total, done } = countSets();
      if (done > 0 && done === total) finishWorkout(onRenderTemplates);
      else showNotFinishedModal(total, done, () => finishWorkout(onRenderTemplates));
    };
  }

  const cancelBtn = document.getElementById('activeWorkoutCancelBtn');
  if (cancelBtn) cancelBtn.onclick = () => cancelActiveWorkout(onRenderTemplates);

  const container = document.getElementById('activeExercisesContainer');
  if (!container) return;
  container.innerHTML = '';

  template.exercises.forEach(ex => {
    container.appendChild(createExerciseBlock(ex, findLastFor(ex.exerciseId)));
  });

  document.getElementById('addActiveExerciseBtn').onclick = () => {
    pickExercise('Oefening Toevoegen', (chosen) => {
      const block = createNewBlock(chosen);
      container.appendChild(block);
      checkWorkoutCompletionState();
      block.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  container.oninput = persistActiveWorkout;
  checkWorkoutCompletionState();
  activeCard?.scrollIntoView({ behavior: 'smooth' });
}

/**
 * De vorige prestatie voor het volgende blok van deze oefening op het scherm.
 */
function findLastFor(exerciseId, ignoredBlock = null) {
  const blocks = [...document.querySelectorAll('#activeExercisesContainer .active-exercise-block')];
  const occurrence = blocks.filter(b => b !== ignoredBlock && b.dataset.exerciseId === String(exerciseId)).length;
  return getLastPerformance(exerciseId, occurrence);
}

/**
 * Maakt een blok voor een oefening die niet in het schema stond, ingevuld zoals
 * de vorige keer. Zonder vorige keer komen er lege sets.
 */
function createNewBlock({ id, name }, setCount, replacedBlock) {
  const last = findLastFor(id, replacedBlock);
  const count = setCount || last?.sets.length || 1;
  const sets = Array.from({ length: count }, (_, i) => {
    const { weight = '', reps = '' } = last?.sets[i] || last?.sets.at(-1) || {};
    return { weight, reps };
  });
  return createExerciseBlock({ exerciseId: id, name, sets }, last);
}

/**
 * Vervangt een oefening. Sets die al afgevinkt zijn, blijven bij de oude
 * oefening staan; de nieuwe krijgt evenveel sets als er nog open stonden.
 */
function swapExercise(block, chosen) {
  const rows = [...block.querySelectorAll('.active-set-row-grid')];
  const openRows = rows.filter(row => !row.querySelector('.btn-check-set').classList.contains('completed'));
  const keepOld = openRows.length < rows.length;
  const newBlock = createNewBlock(chosen, openRows.length, keepOld ? null : block);

  block.after(newBlock);
  if (keepOld) {
    openRows.forEach(row => row.remove());
    updateActiveSetRowsUI(block.querySelector('.active-sets-list'));
  } else {
    block.remove();
  }
  checkWorkoutCompletionState();
}

/**
 * Bouwt het blok van een oefening met haar sets, vorige waarden en notitie.
 */
function createExerciseBlock(ex, last) {
  const exObj = resolveExercise(ex);
  const exName = exObj.name;
  const catStr = exObj ? (Array.isArray(exObj.category) ? exObj.category.join(', ') : exObj.category) : '';
  const lastSets = last?.sets || [];

  const exDiv = document.createElement('div');
  exDiv.className = 'active-exercise-block';
  exDiv.dataset.exerciseId = ex.exerciseId;
  exDiv.dataset.exerciseName = ex.name || '';
  exDiv.style.cssText = 'background: rgba(255, 255, 255, 0.02); border: 1px solid var(--glass-border); border-radius: 14px; padding: 14px; margin-bottom: 14px;';

  const setsContainer = document.createElement('div');
  setsContainer.className = 'active-sets-list';

  ex.sets.forEach((s, idx) => {
    setsContainer.appendChild(createActiveSetRow(idx + 1, s, lastSets[idx]));
  });

  const videoBtnHTML = exObj && exObj.videoUrl ? `
    <div style="margin-top: 10px;">
      <a href="${safeUrl(exObj.videoUrl)}" target="_blank" rel="noopener noreferrer" class="outline" style="display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; font-size: 0.8rem; text-decoration: none; border-radius: 8px;">
        <i class="fa-solid fa-play"></i> Video
      </a>
    </div>
  ` : '';

  exDiv.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
      <div style="display:flex; align-items:center; gap:8px;">
        <h4 style="margin:0; color:var(--white); font-size: 1.05rem; font-weight:700;">${escapeHtml(exName)}</h4>
        ${exObj ? `
          <button type="button" class="btn-ex-info" style="background: transparent; border: 1px solid var(--glass-border); color: var(--gold-accent); font-size: 0.75rem; padding: 3px 10px; border-radius: 12px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
            <i class="fa-solid fa-circle-info"></i> Info
          </button>
        ` : ''}
      </div>
      
      <div style="display: flex; gap: 6px;">
        <button type="button" class="btn-swap-active-ex" title="Andere oefening kiezen"><i class="fa-solid fa-right-left"></i></button>
        <button type="button" class="btn-remove-active-ex" title="Oefening verwijderen" style="background: transparent; border: 1px solid rgba(255, 69, 58, 0.4); color: var(--danger); font-size: 0.75rem; font-weight: 600; padding: 3px 8px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: var(--transition);">
        <i class="fa-solid fa-minus"></i>
      </button>
      </div>
    </div>

    <div class="active-ex-info-box" style="display: none; background: rgba(255, 159, 10, 0.06); border: 1px solid rgba(255, 159, 10, 0.2); border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 0.82rem; color: var(--text-muted); line-height: 1.4;">
      <div style="margin-bottom: 6px;">
        <span class="exercise-badge" style="font-size: 0.75rem; padding: 3px 8px; background: rgba(255, 159, 10, 0.12); border: 1px solid rgba(255, 159, 10, 0.3); color: var(--gold-accent); font-weight: 600; border-radius: 6px; display: inline-block;">${escapeHtml(catStr)}</span>
      </div>
      <div>${escapeHtml(exObj ? (exObj.instructions || 'Geen specifieke instructies beschikbaar voor deze oefening.') : '')}</div>
      ${videoBtnHTML}
    </div>
    
    <div class="active-set-header" style="display: grid; grid-template-columns: 28px 1fr 1fr 1fr 36px 34px; gap: 6px; align-items: center; font-size: 0.75rem; font-weight: 700; color: var(--text-muted); margin-bottom: 8px; text-align: center;">
      <span>SET</span>
      <span>KG</span>
      <span>REPS</span>
      <span>VORIGE</span>
      <span></span>
      <span></span>
    </div>
  `;

  const infoBtn = exDiv.querySelector('.btn-ex-info');
  const infoBox = exDiv.querySelector('.active-ex-info-box');

  if (infoBtn && infoBox) {
    infoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = infoBox.style.display === 'none';
      infoBox.style.display = isHidden ? 'block' : 'none';
    });
  }

  exDiv.querySelector('.btn-swap-active-ex').onclick = () => {
    pickExercise('Oefening Wisselen', (chosen) => swapExercise(exDiv, chosen));
  };

  exDiv.querySelector('.btn-remove-active-ex').onclick = (e) => {
    e.stopPropagation();
    exDiv.remove();
    checkWorkoutCompletionState();
  };

  exDiv.appendChild(setsContainer);
  updateActiveSetRowsUI(setsContainer);

  const addSetBtn = document.createElement('button');
  addSetBtn.type = 'button';
  addSetBtn.className = 'btn-add-set';
  addSetBtn.style.cssText = 'background: transparent; border: 1px solid var(--gold-accent); color: var(--gold-accent); font-size: 0.8rem; font-weight: 600; padding: 4px 10px; border-radius: 8px; cursor: pointer; margin-top: 8px; transition: var(--transition);';
  addSetBtn.innerText = '+ Set';
  addSetBtn.onclick = () => addSet(setsContainer, lastSets);

  exDiv.appendChild(addSetBtn);
  exDiv.insertAdjacentHTML('beforeend', `
    ${last?.note ? `<div class="exercise-note"><i class="fa-regular fa-note-sticky"></i> Vorige keer: ${escapeHtml(last.note)}</div>` : ''}
    <textarea class="exercise-note-input" rows="1" maxlength="500" placeholder="Notitie, bv. zitting op stand 4" aria-label="Notitie bij ${escapeHtml(exName)}">${escapeHtml(ex.note || '')}</textarea>
  `);
  return exDiv;
}

/**
 * Vraagt wat er moet gebeuren met sets die niet afgevinkt zijn.
 */
function showNotFinishedModal(total, done, onFinish) {
  const modal = document.getElementById('workoutNotFinishedModal');
  const finishBtn = document.getElementById('finishAnywayBtn');
  const skipped = total - done;

  document.getElementById('workoutNotFinishedTitle').innerText = done ? 'Workout Afronden?' : 'Nog Niets Afgevinkt';
  document.getElementById('workoutNotFinishedText').innerText = done
    ? `${skipped} van de ${total} sets ${skipped === 1 ? 'is' : 'zijn'} niet afgevinkt. Rond je nu af, dan ${skipped === 1 ? 'wordt die set' : 'worden die sets'} niet bewaard.`
    : 'Vink minstens één set af met het vinkje (✓) om je workout te bewaren.';

  finishBtn.style.display = done ? '' : 'none';
  modal.style.display = 'flex';

  document.getElementById('closeWorkoutNotFinishedBtn').onclick = () => { modal.style.display = 'none'; };
  finishBtn.onclick = () => {
    modal.style.display = 'none';
    onFinish();
  };
}

/**
 * Toont de persoonlijke succesmodal zonder feestmutsen.
 */
function showSuccessModal(durationText, workoutName, records, onClosed) {
  const modal = document.getElementById('workoutSuccessModal');
  const titleEl = document.getElementById('workoutSuccessUserTitle');
  const textEl = document.getElementById('workoutSuccessMessageText');
  const closeBtn = document.getElementById('closeWorkoutSuccessBtn');

  const userFirstName = state.currentUser?.firstName || 'Sporter';

  if (titleEl) titleEl.innerText = `Sterk werk, ${userFirstName}!`;
  if (textEl) textEl.innerText = `Je hebt ${workoutName} in ${durationText} afgerond. Weer een stap dichter bij je doel!`;

  document.getElementById('workoutSuccessRecords').innerHTML = records.length === 0 ? '' : `
    <strong>${records.length === 1 ? 'Nieuw record' : `${records.length} nieuwe records`}</strong>
    ${records.map(r => `
      <div>
        <span>${escapeHtml(resolveExercise(r).name)}</span>
        <span>${r.value.toLocaleString('nl-NL')} ${r.unit} <small>+${r.increase.toLocaleString('nl-NL')}</small></span>
      </div>
    `).join('')}
  `;

  if (modal) modal.style.display = 'flex';

  if (closeBtn) {
    closeBtn.onclick = () => {
      modal.style.display = 'none';
      if (typeof onClosed === 'function') onClosed();
    };
  }
}


/**
 * Maakt een enkele compacte set-rij aan. Een tik op "vorige" neemt die waarden over.
 */
function createActiveSetRow(setNum, { weight, reps, completed = false }, lastSet) {
  const row = document.createElement('div');
  row.className = 'active-set-row-grid';

  row.innerHTML = `
    <span class="set-label">${setNum}</span>
    <input type="number" class="act-weight" value="${escapeHtml(weight)}" placeholder="0" min="0" step="any" aria-label="Kg">
    <input type="number" class="act-reps" value="${escapeHtml(reps)}" placeholder="0" min="0" aria-label="Herhalingen">
    ${lastSet
      ? `<button type="button" class="btn-use-last" title="Vorige waarden overnemen">${escapeHtml(formatSet(lastSet))}</button>`
      : '<span class="no-last">-</span>'}
    <button type="button" class="btn-check-set ${completed ? 'completed' : ''}" title="Set afvinken"><i class="fa-solid fa-check"></i></button>
    <div class="set-action-cell" style="display: flex; justify-content: center; align-items: center;"></div>
  `;

  row.querySelector('.btn-use-last')?.addEventListener('click', () => {
    row.querySelector('.act-weight').value = lastSet.weight;
    row.querySelector('.act-reps').value = lastSet.reps;
    persistActiveWorkout();
  });

  const checkBtn = row.querySelector('.btn-check-set');
  checkBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isDone = checkBtn.classList.toggle('completed');
    checkWorkoutCompletionState();

    // Rusten heeft enkel zin als er nog een set komt
    const { total, done } = countSets();
    if (isDone && done < total) startRest();
    else stopRest();
  });

  return row;
}

/**
 * Voltooit de actieve workout. Enkel afgevinkte sets worden bewaard.
 */
export function finishWorkout(onRenderTemplates) {
  const loggedExercises = keepCompletedSets(readActiveExercises());

  syncTimer();
  const formattedDuration = formatTimerTime(state.activeWorkout.timerSeconds);
  const now = new Date();
  const timeString = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  const workoutName = state.activeWorkout.template ? state.activeWorkout.template.name : 'Workout';

  const completedWorkout = {
    id: generateUniqueId(),
    userEmail: state.currentUser.email,
    workoutName: workoutName,
    date: now.toLocaleDateString('nl-NL'),
    timeString,
    timestamp: now.getTime(),
    duration: formattedDuration,
    exercises: loggedExercises
  };

  const history = getWorkoutsHistory();
  const records = findRecords(history.filter(h => h.userEmail === state.currentUser.email), loggedExercises);
  history.unshift(completedWorkout);
  saveWorkoutsHistory(history);

  // Meteen wissen, anders komt de workout na herladen terug en wordt hij dubbel bewaard
  clearActiveWorkout(state.currentUser.email);
  clearInterval(state.activeWorkout.intervalId);
  resetActiveWorkoutState();
  stopRest();
  allowScreenOff();

  showSuccessModal(formattedDuration, workoutName, records, () => {
    stopAndResetWorkoutUI(onRenderTemplates);
  });
}
