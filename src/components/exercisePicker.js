// ==========================================================================
// COMPONENT: OEFENING KIEZEN
// Pop-up met een doorzoekbare lijst van alle oefeningen
// ==========================================================================

import { escapeHtml } from '../core/utils.js';
import { getFullExerciseDatabase } from '../data/exercisesData.js';

export function pickExercise(title, onPick) {
  const modal = document.getElementById('exercisePickerModal');
  const search = document.getElementById('exercisePickerSearch');
  const list = document.getElementById('exercisePickerList');
  const close = () => { modal.style.display = 'none'; };

  const exercises = getFullExerciseDatabase()
    .map(ex => ({ id: ex.id, name: ex.name, category: [].concat(ex.category || []).join(', ') }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const render = () => {
    const term = search.value.trim().toLowerCase();
    const found = exercises.filter(ex => `${ex.name} ${ex.category}`.toLowerCase().includes(term));
    list.innerHTML = found.map(ex => `
      <button type="button" data-id="${escapeHtml(ex.id)}">
        <span>${escapeHtml(ex.name)}</span>
        <span class="exercise-badge">${escapeHtml(ex.category)}</span>
      </button>
    `).join('') || '<p class="picker-empty">Geen oefening gevonden</p>';
  };

  document.getElementById('exercisePickerTitle').innerText = title;
  document.getElementById('exercisePickerCloseBtn').onclick = close;
  search.value = '';
  search.oninput = render;
  list.onclick = (e) => {
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    close();
    onPick(exercises.find(ex => String(ex.id) === id));
  };

  render();
  modal.style.display = 'flex';
  list.scrollTop = 0;
}
