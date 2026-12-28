// ==========================================================================
// CLIENT SESSIONS MODULE
// Geplande sessies van de sporter: eerst wat komt, daarna wat voorbij is
// ==========================================================================

import { escapeHtml, formatDateShortYY, splitSessions } from '../core/utils.js';
import { state } from '../core/state.js';
import { getSessions } from '../core/storage.js';

const sessionHtml = (s) => `
  <div class="session-card-item card">
    <strong style="font-size: 1.05rem; display: block; margin-bottom: 4px;">${escapeHtml(s.type)}</strong>
    <p style="margin: 0 0 10px 0; font-size: 0.85rem; color: var(--text-muted);">
      <i class="fa-solid fa-user-gear"></i> Coach: ${escapeHtml(s.coachName || 'Je Coach')}
    </p>
    <div style="display: flex; gap: 10px; font-size: 0.85rem; color: var(--gold-accent); font-weight: 600;">
      <div><i class="fa-regular fa-calendar"></i> ${escapeHtml(formatDateShortYY(s.date))}</div>
      <div><i class="fa-regular fa-clock"></i> ${escapeHtml(s.time)}</div>
    </div>
  </div>
`;

export function renderClientSessions() {
  const container = document.getElementById('clientSessionsList');
  if (!container || !state.currentUser) return;

  const mine = getSessions().filter(s => s.clientEmail === state.currentUser.email);
  const { upcoming, past } = splitSessions(mine);

  container.innerHTML = `
    ${upcoming.map(sessionHtml).join('') || `
      <div class="card empty-state-card">
        <div class="empty-state-icon"><i class="fa-regular fa-calendar-xmark"></i></div>
        <h4 style="margin: 0 0 6px 0; font-size: 1.1rem; font-weight: 700;">Geen Geplande Sessies</h4>
        <p style="color: var(--text-muted); font-size: 0.85rem; max-width: 280px; line-height: 1.4;">
          Je hebt momenteel geen afspraken met je coach.
        </p>
      </div>
    `}
    ${past.length ? `
      <details class="past-sessions">
        <summary>Voorbije sessies (${past.length})</summary>
        ${past.map(sessionHtml).join('')}
      </details>
    ` : ''}
  `;
}
