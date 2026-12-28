// ==========================================================================
// COMPONENT: PROGRESSIE
// Grafiek en statistieken per oefening, gedeeld door sporter en coach
// ==========================================================================

import { escapeHtml } from '../core/utils.js';
import { PERIODS, getPerformedExercises, buildProgress } from '../core/progress.js';
import { resolveExercise } from '../data/exercisesData.js';

const METRIC_LABELS = {
  weight: 'MAX GEWICHT',
  oneRM: '1RM MAX',
  reps: 'MEESTE REPS',
  totalReps: 'REPS PER TRAINING'
};

document.addEventListener('click', (e) => {
  document.querySelectorAll('.progress-ex-menu').forEach(menu => {
    if (!menu.parentElement.contains(e.target)) menu.style.display = 'none';
  });
});

/**
 * @param {string} containerId - Element waarin de progressie getoond wordt
 * @param {Function} getWorkouts - Geeft de workouts van de getoonde sporter
 * @param {string} emptyText - Uitleg zolang er niets gelogd is
 */
export function createProgressView(containerId, getWorkouts, emptyText) {
  let exerciseId = null;
  let metric = 'weight';
  let period = '10S';
  let chart = null;

  function render() {
    const container = document.getElementById(containerId);
    if (!container) return;

    chart?.destroy();
    chart = null;

    const workouts = getWorkouts();
    const performed = getPerformedExercises(workouts);

    if (performed.size === 0) {
      container.innerHTML = `
        <div class="card empty-state-card">
          <div class="empty-state-icon"><i class="fa-solid fa-chart-line"></i></div>
          <h4 style="margin: 0 0 6px 0; font-size: 1.1rem; font-weight: 700;">Nog Geen Progressie</h4>
          <p style="color: var(--text-muted); font-size: 0.85rem; max-width: 280px; line-height: 1.4;">${escapeHtml(emptyText)}</p>
        </div>
      `;
      return;
    }

    const exercises = [...performed.values()].map(ex => resolveExercise(ex)).sort((a, b) => a.name.localeCompare(b.name));
    if (!performed.has(exerciseId)) exerciseId = exercises[0].id;

    const progress = buildProgress(workouts, exerciseId, { metric, period });
    const { stats, unit } = progress;
    const amount = (n) => `${n.toLocaleString('nl-NL')} ${unit}`;

    const statBox = (label, value, detail = '', gold = false) => `
      <div class="progress-stat${gold ? ' gold' : ''}">
        <span>${label}</span>
        <strong>${value}</strong>
        ${detail ? `<small>${escapeHtml(detail)}</small>` : ''}
      </div>
    `;

    container.innerHTML = `
      <div class="card progress-card">
        <h3 style="font-size: 1.1rem; font-weight: 700;">Progressie Per Oefening</h3>

        <div class="progress-ex-select">
          <button type="button" class="progress-ex-trigger">
            <span>${escapeHtml(exercises.find(ex => ex.id === exerciseId).name)}</span>
            <i class="fa-solid fa-chevron-down"></i>
          </button>
          <div class="progress-ex-menu" style="display: none;">
            <input type="text" placeholder="Zoek oefening..." aria-label="Zoek oefening">
            <div class="progress-ex-list">
              ${exercises.map(ex => `
                <button type="button" class="${ex.id === exerciseId ? 'active' : ''}" data-id="${escapeHtml(ex.id)}">
                  <span>${escapeHtml(ex.name)}</span>
                  <span class="exercise-badge">${escapeHtml([].concat(ex.category).join(', '))}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="progress-metrics">
          ${progress.metrics.map(m => `
            <button type="button" class="progress-stat gold stat-box-fine${m === progress.metric ? ' active' : ''}" data-metric="${m}">
              <span>${METRIC_LABELS[m]}</span>
              <strong>${progress.best[m] > 0 ? amount(progress.best[m]) : '-'}</strong>
            </button>
          `).join('')}
        </div>

        <div class="timeline-filter-bar">
          ${PERIODS.map(p => `<button type="button" class="timeline-btn${p === period ? ' active' : ''}" data-period="${p}">${p}</button>`).join('')}
        </div>

        <div style="position: relative; height: 220px;">
          ${stats ? '<canvas></canvas>' : '<p class="progress-no-data">Geen gegevens in deze periode.</p>'}
        </div>

        <div class="progress-stats">
          ${statBox('START', stats ? amount(stats.start.value) : '-', stats?.start.date)}
          ${statBox('RECORD', stats ? amount(stats.record.value) : '-', stats?.record.date, true)}
          ${statBox('TOENAME', stats ? `+${stats.increasePercent.toLocaleString('nl-NL')}%` : '-', stats ? `+${amount(stats.increase)}` : '', true)}
          ${statBox('VOLUME', amount(progress.volume))}
          ${statBox('TRAININGEN', progress.sessions)}
          ${statBox('GEMIDDELDE', stats ? amount(stats.average) : '-')}
        </div>
      </div>
    `;

    bind(container);
    if (stats) chart = drawChart(container.querySelector('canvas'), progress);
  }

  function bind(container) {
    const menu = container.querySelector('.progress-ex-menu');
    const search = menu.querySelector('input');
    const items = [...menu.querySelectorAll('[data-id]')];

    container.querySelector('.progress-ex-trigger').onclick = () => {
      const open = menu.style.display === 'none';
      menu.style.display = open ? 'block' : 'none';
      if (open) search.focus();
    };
    search.oninput = () => {
      const term = search.value.trim().toLowerCase();
      items.forEach(item => { item.style.display = item.innerText.toLowerCase().includes(term) || !term ? 'flex' : 'none'; });
    };
    items.forEach(item => { item.onclick = () => { exerciseId = item.dataset.id; render(); }; });
    container.querySelectorAll('[data-metric]').forEach(btn => { btn.onclick = () => { metric = btn.dataset.metric; render(); }; });
    container.querySelectorAll('[data-period]').forEach(btn => { btn.onclick = () => { period = btn.dataset.period; render(); }; });
  }

  return render;
}

function drawChart(canvas, { points, metric, unit }) {
  const axis = { color: '#8E8E93', font: { size: 12 } };
  const grid = { color: 'rgba(255, 255, 255, 0.05)' };

  return new Chart(canvas, {
    type: 'line',
    data: {
      labels: points.map(p => p.date.split('-').slice(0, 2).join('/')),
      datasets: [{
        label: `${METRIC_LABELS[metric]} (${unit})`,
        data: points.map(p => p.value),
        borderColor: '#FF9F0A',
        borderWidth: 1.8,
        backgroundColor: ({ chart }) => {
          const gradient = chart.ctx.createLinearGradient(0, 0, 0, 180);
          gradient.addColorStop(0, 'rgba(255, 159, 10, 0.25)');
          gradient.addColorStop(1, 'rgba(255, 159, 10, 0)');
          return gradient;
        },
        fill: true,
        tension: 0.35,
        pointBackgroundColor: '#FF9F0A',
        pointBorderColor: '#121927',
        pointBorderWidth: 1.5,
        pointRadius: 3,
        pointHoverRadius: 5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { title: ([item]) => points[item.dataIndex]?.date } }
      },
      scales: {
        x: { ticks: { ...axis, maxTicksLimit: 6 }, grid },
        y: { ticks: { ...axis, precision: 0, maxTicksLimit: 7 }, grid }
      }
    }
  });
}
