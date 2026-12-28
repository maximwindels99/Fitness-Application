// ==========================================================================
// COMPONENT: KAARTEN
// Gedeelde onderdelen van schema- en historiekaarten: uitschuiflade met
// opties, oefeningbadges en de details van een afgeronde workout
// ==========================================================================

import { escapeHtml } from '../core/utils.js';
import { resolveExercise } from '../data/exercisesData.js';

const MAX_BADGES = 3;

function closeDrawers() {
  document.querySelectorAll('.sliding-actions-drawer.open').forEach(d => d.classList.remove('open'));
  document.querySelectorAll('.btn-actions-toggle.active').forEach(b => b.classList.remove('active'));
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.card-action-bar')) closeDrawers();
});

/**
 * Laat de knop met drie puntjes de lade met opties openen en sluiten.
 */
export function bindActionsDrawer(card) {
  const toggleBtn = card.querySelector('.btn-actions-toggle');
  const drawer = card.querySelector('.sliding-actions-drawer');

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !drawer.classList.contains('open');
    closeDrawers();
    drawer.classList.toggle('open', open);
    toggleBtn.classList.toggle('active', open);
  });
}

/**
 * Toont de namen van de oefeningen; vanaf de vierde achter een +X-knop.
 */
export function exerciseBadgesHtml(exercises) {
  const extraCount = Math.max(0, exercises.length - MAX_BADGES);
  const badges = exercises.map((ex, i) => {
    const hidden = i >= MAX_BADGES;
    return `<span class="exercise-badge${hidden ? ' extra-badge-item' : ''}"${hidden ? ' style="display: none;"' : ''}>${escapeHtml(resolveExercise(ex).name)}</span>`;
  }).join('');

  return `
    <div class="exercise-badges-container">
      ${badges}
      ${extraCount ? `<button type="button" class="exercise-badge btn-toggle-more" style="background: var(--bg-input); color: var(--gold-accent); border-color: var(--gold-accent); cursor: pointer;">+${extraCount}</button>` : ''}
    </div>
  `;
}

export function bindExerciseBadges(card) {
  const toggleBtn = card.querySelector('.btn-toggle-more');
  if (!toggleBtn) return;

  const extraItems = card.querySelectorAll('.extra-badge-item');
  let isOpen = false;

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    isOpen = !isOpen;
    extraItems.forEach(item => { item.style.display = isOpen ? 'inline-flex' : 'none'; });
    toggleBtn.innerText = isOpen ? '-' : `+${extraItems.length}`;
  });
}

/**
 * De oefeningen, sets en notities van een afgeronde workout.
 */
export function workoutDetailsHtml(workout) {
  return workout.exercises.map((ex, i) => `
    <div style="${i > 0 ? 'margin-top: 12px;' : ''}">
      <strong style="color: var(--white); font-size: 0.92rem; display: block;">${escapeHtml(resolveExercise(ex).name)}</strong>
      ${ex.sets.map((s, n) => `<div style="font-size: 0.82rem; color: var(--text-muted); padding-left: 10px; margin-top: 2px;">Set ${n + 1}: ${escapeHtml(s.weight)}kg - ${escapeHtml(s.reps)} reps</div>`).join('')}
      ${ex.note ? `<div class="exercise-note"><i class="fa-regular fa-note-sticky"></i> ${escapeHtml(ex.note)}</div>` : ''}
    </div>
  `).join('');
}
