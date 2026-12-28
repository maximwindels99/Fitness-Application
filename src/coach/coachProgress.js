// ==========================================================================
// COACH PROGRESS MODULE
// Progressie en historie van de geselecteerde sporter
// ==========================================================================

import { escapeHtml } from '../core/utils.js';
import { state } from '../core/state.js';
import { getWorkoutsHistory } from '../core/storage.js';
import { workoutDetailsHtml } from '../components/cards.js';
import { createProgressView } from '../components/progressView.js';

export const updateCoachProgressChart = createProgressView(
  'coachClientChartView',
  () => getWorkoutsHistory().filter(h => h.userEmail === state.selectedClientEmail),
  'Deze sporter heeft nog geen workouts gelogd.'
);

/**
 * Rendert de afgeronde workout-historie van de geselecteerde sporter.
 */
export function renderCoachClientHistory() {
  const container = document.getElementById('coachClientHistoryList');
  if (!container || !state.selectedClientEmail) return;

  const history = getWorkoutsHistory();
  const clientHistory = history.filter(h => h.userEmail === state.selectedClientEmail);
  clientHistory.sort((a, b) => (b.timestamp || b.id) - (a.timestamp || a.id));

  if (clientHistory.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 35px 15px;">
        <i class="fa-solid fa-clock-rotate-left" style="font-size: 2.2rem; color: var(--gold-accent); margin-bottom: 12px; display: block; opacity: 0.8;"></i>
        <h4 style="margin: 0 0 6px 0; color: var(--white); font-size: 1rem;">Geen Workout Historie</h4>
        <p style="color: var(--text-muted); font-size: 0.85rem; margin: 0; max-width: 280px; margin: 0 auto; line-height: 1.4;">
          Deze sporter heeft nog geen afgeronde workouts gelogd.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = '';
  const visible = clientHistory.slice(0, state.currentCoachHistoryLimit || 3);

  visible.forEach(h => {
    const item = document.createElement('div');
    item.className = 'workout-item card-glass';

    const detailsHTML = workoutDetailsHtml(h);
    const durationInfo = h.duration ? `<span style="font-size:0.85rem; color:var(--gold-accent); font-weight:700;"><i class="fa-regular fa-clock"></i> ${escapeHtml(h.duration)}</span>` : '';

    item.innerHTML = `
      <div style="margin-bottom: 8px;">
        <h3 style="margin: 0; font-size: 1.1rem; color: var(--white);">${escapeHtml(h.workoutName)}</h3>
      </div>
      <div class="coach-history-details-container" style="display: none; margin-bottom: 10px; padding-top: 8px; border-top: 1px solid var(--glass-border);">${detailsHTML}</div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, 0.05);">
        <div style="display: flex; gap: 12px; align-items: center;">${durationInfo}<span style="font-size: 0.85rem; font-weight: 700; color: var(--gold-accent);">${escapeHtml(h.date)}</span></div>
        <button type="button" class="btn-action-icon secondary btn-toggle-coach-det" title="Bekijk details" style="width: 32px !important; height: 32px !important; padding: 0 !important; min-width: 32px;">
          <i class="fa-solid fa-eye" style="font-size: 0.85rem;"></i>
        </button>
      </div>
    `;

    item.querySelector('.btn-toggle-coach-det').addEventListener('click', (e) => {
      e.stopPropagation();
      const det = item.querySelector('.coach-history-details-container');
      const isHidden = det.style.display === 'none';
      det.style.display = isHidden ? 'block' : 'none';
      e.currentTarget.innerHTML = isHidden ? '<i class="fa-solid fa-chevron-up" style="font-size: 0.85rem;"></i>' : '<i class="fa-solid fa-eye" style="font-size: 0.85rem;"></i>';
    });

    container.appendChild(item);
  });

  if ((state.currentCoachHistoryLimit || 3) < clientHistory.length) {
    const loadMoreBtn = document.createElement('button');
    loadMoreBtn.className = 'outline full-width';
    loadMoreBtn.type = 'button';
    loadMoreBtn.style.cssText = 'margin-top: 14px; margin-bottom: 8px; font-weight: 700; width: 100%; border-radius: var(--pill-radius); padding: 12px; font-size: 0.9rem; text-align: center;';
    loadMoreBtn.innerText = 'Zie Meer Workouts (+5)';
    loadMoreBtn.onclick = (e) => {
      e.stopPropagation();
      state.currentCoachHistoryLimit = (state.currentCoachHistoryLimit || 3) + 5;
      renderCoachClientHistory();
    };
    container.appendChild(loadMoreBtn);
  }
}
