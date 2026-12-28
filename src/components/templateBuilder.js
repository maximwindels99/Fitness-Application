// ==========================================================================
// COMPONENT: SCHEMABOUWER
// Het formulier met oefeningen en sets, gedeeld door sporterschema's,
// coachschema's en master schema's
// ==========================================================================

import { escapeHtml, safeUrl } from '../core/utils.js';
import { getFullExerciseDatabase, resolveExercise } from '../data/exercisesData.js';
import { makeSortable } from './dragSort.js';

// Klik buiten een oefening sluit haar keuzelijst
document.addEventListener('click', (e) => {
  document.querySelectorAll('.tmpl-ex-dropdown-list').forEach(list => {
    if (!list.closest('.template-exercise-item').contains(e.target)) list.style.display = 'none';
  });
});

/**
 * Maakt een schemabouwer die in het element met dit id werkt.
 */
export function createTemplateBuilder(containerId) {
  const container = () => document.getElementById(containerId);

  return {
    /** Voegt een leeg oefeningenblok toe. */
    add: () => addExercise(container()),

    /** Vult het formulier met oefeningen, of met één leeg blok. */
    load(exercises = []) {
      container().innerHTML = '';
      exercises.forEach(ex => addExercise(container(), ex.exerciseId, ex.sets, ex.name));
      if (exercises.length === 0) addExercise(container());
    },

    /** Leest de gekozen oefeningen; blokken zonder keuze tellen niet mee. */
    read: () => Array.from(container().querySelectorAll('.template-exercise-item'))
      .map(item => ({
        exerciseId: item.querySelector('.tmpl-ex-hidden-input').value,
        sets: Array.from(item.querySelectorAll('.tmpl-set-row-grid')).filter(isFilledIn).map(row => ({
          weight: parseFloat(row.querySelector('.tmpl-weight').value) || 0,
          reps: parseInt(row.querySelector('.tmpl-reps').value) || 0
        }))
      }))
      .filter(ex => ex.exerciseId)
  };
}

// Een set die met Enter is toegevoegd maar leeg bleef, telt niet mee
const isFilledIn = (row) => !row.dataset.auto
  || row.querySelector('.tmpl-weight').value || row.querySelector('.tmpl-reps').value;

function updateExerciseNumbers(container) {
  container.querySelectorAll('.exercise-num-label').forEach((label, i) => {
    label.innerText = `OEFENING ${i + 1}:`;
  });
}

/**
 * Voegt een oefeningenblok toe met aangepaste dropdown en info-kaart.
 */
function addExercise(container, selectedExId = "", setsData = null, savedName = "") {
  const exerciseDiv = document.createElement('div');
  exerciseDiv.className = 'template-exercise-item';
  exerciseDiv.style.cssText = 'margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--glass-border);';

  const sortedDatabase = getFullExerciseDatabase().sort((a, b) => a.name.localeCompare(b.name));
  const selectedEx = selectedExId ? resolveExercise({ exerciseId: selectedExId, name: savedName }) : null;

  exerciseDiv.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
      <button type="button" class="drag-handle" title="Verslepen" aria-label="Volgorde wijzigen: versleep of gebruik de pijltjestoetsen"><i class="fa-solid fa-grip-vertical"></i></button>
      <label class="exercise-num-label" style="margin:0; flex: 1; font-size: 0.8rem; font-weight: 700; color: var(--gold-accent); text-transform: uppercase; letter-spacing: 0.5px;">OEFENING:</label>
      
      <div style="display: flex; align-items: center; gap: 6px;">
        <!-- INFO KNOP: Standaard verborgen als er nog geen oefening gekozen is -->
        <button type="button" class="btn-ex-info" style="background: transparent; border: 1px solid var(--glass-border); color: var(--gold-accent); font-size: 0.75rem; padding: 3px 10px; border-radius: 12px; cursor: pointer; display: ${selectedEx ? 'flex' : 'none'}; align-items: center; gap: 4px;">
          <i class="fa-solid fa-circle-info"></i> Info
        </button>

        <!-- SUBTIELE VERWIJDER KNOP (ENKEL EEN STREEPJE) -->
        <button class="btn-remove-ex-block" type="button" title="Oefening verwijderen" style="background: transparent; border: 1px solid rgba(255, 69, 58, 0.4); color: var(--danger); font-size: 0.75rem; font-weight: 600; padding: 3px 8px; border-radius: 12px; cursor: pointer; transition: var(--transition); display: flex; align-items: center; justify-content: center;">
          <i class="fa-solid fa-minus"></i>
        </button>
      </div>
    </div>

    <div class="client-select-wrapper-inline" style="position: relative; width: 100%; margin-bottom: 12px;">
      <input type="hidden" class="tmpl-ex-hidden-input" value="${escapeHtml(selectedEx ? selectedEx.id : '')}">
      <div class="inline-client-select tmpl-ex-trigger" style="width: 100%; display: flex; justify-content: space-between; align-items: center; cursor: pointer; background: var(--bg-input); padding: 12px 14px; border-radius: var(--pill-radius); border: 1px solid var(--glass-border);">
        <span class="tmpl-ex-trigger-label" style="font-size: 0.88rem; font-weight: 600; ${!selectedEx ? 'color: var(--text-muted);' : 'color: #fff;'}">
          ${escapeHtml(selectedEx ? selectedEx.name : '-- Kies Oefening --')}
        </span>
        <i class="fa-solid fa-chevron-down select-chevron-icon" style="font-size: 0.8rem; color: var(--text-muted);"></i>
      </div>
      
      <div class="tmpl-ex-dropdown-list" style="display: none; position: absolute; top: 100%; left: 0; right: 0; z-index: 150; background: #121927; border: 1px solid var(--glass-border); border-radius: 12px; max-height: 230px; overflow-y: auto; box-shadow: 0 12px 30px rgba(0,0,0,0.7); margin-top: 4px; padding: 8px;">
        <div style="padding-bottom: 6px; margin-bottom: 6px; border-bottom: 1px solid var(--glass-border);">
          <input type="text" class="ex-search-field" placeholder="Zoek oefening..." style="width: 100%; padding: 8px 12px; background: #1A2234; border: 1px solid var(--glass-border); color: #fff; border-radius: 8px; font-size: 0.85rem; outline: none;">
        </div>
        <div class="ex-items-container"></div>
      </div>
    </div>

    <!-- INFO BOX MET CATEGORIE-BADGE BOVENAAN EN VIDEOKNOP ONDERAAN -->
    <div class="tmpl-ex-info-box" style="display: none; background: rgba(255, 159, 10, 0.06); border: 1px solid rgba(255, 159, 10, 0.2); border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 0.82rem; color: var(--text-muted); line-height: 1.4;">
      <div class="info-ex-title" style="margin-bottom: 6px;"></div>
      <div class="info-ex-text"></div>
    </div>

    <div class="tmpl-sets-header" style="display: grid; grid-template-columns: 32px 1fr 1fr 32px; gap: 8px; align-items: center; font-size: 0.75rem; font-weight: 700; color: var(--text-muted); margin-bottom: 6px; text-align: center;">
      <span>SET</span>
      <span>KG</span>
      <span>REPS</span>
      <span></span>
    </div>

    <div class="tmpl-sets-rows"></div>

    <div style="display: flex; justify-content: flex-start; align-items: center; margin-top: 10px; padding-top: 4px;">
      <button class="btn-add-set" type="button" style="background: transparent; border: 1px solid var(--gold-accent); color: var(--gold-accent); font-size: 0.8rem; font-weight: 600; padding: 4px 10px; border-radius: 8px; cursor: pointer; transition: var(--transition);">
        + Set
      </button>
    </div>
  `;

  const trigger = exerciseDiv.querySelector('.tmpl-ex-trigger');
  const list = exerciseDiv.querySelector('.tmpl-ex-dropdown-list');
  const hiddenInput = exerciseDiv.querySelector('.tmpl-ex-hidden-input');
  const label = exerciseDiv.querySelector('.tmpl-ex-trigger-label');
  const searchInput = exerciseDiv.querySelector('.ex-search-field');
  const itemsContainer = exerciseDiv.querySelector('.ex-items-container');

  const infoBtn = exerciseDiv.querySelector('.btn-ex-info');
  const infoBox = exerciseDiv.querySelector('.tmpl-ex-info-box');
  const infoTitle = exerciseDiv.querySelector('.info-ex-title');
  const infoText = exerciseDiv.querySelector('.info-ex-text');

  infoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!hiddenInput.value) return;
    const isHidden = infoBox.style.display === 'none';
    
    if (isHidden) {
      const currentEx = resolveExercise({ exerciseId: hiddenInput.value });
      if (currentEx) {
        const catStr = Array.isArray(currentEx.category) ? currentEx.category.join(', ') : currentEx.category;
        
        infoTitle.innerHTML = `<span class="exercise-badge" style="font-size: 0.75rem; padding: 3px 8px; background: rgba(255, 159, 10, 0.12); border: 1px solid rgba(255, 159, 10, 0.3); color: var(--gold-accent); font-weight: 600; border-radius: 6px; display: inline-block;">${escapeHtml(catStr)}</span>`;
        
        const videoBtnHTML = currentEx.videoUrl ? `
          <div style="margin-top: 10px;">
            <a href="${safeUrl(currentEx.videoUrl)}" target="_blank" rel="noopener noreferrer" class="outline" style="display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; font-size: 0.8rem; text-decoration: none; border-radius: 8px;">
              <i class="fa-solid fa-play"></i> Video
            </a>
          </div>
        ` : '';

        infoText.innerHTML = `<div>${escapeHtml(currentEx.instructions || 'Geen specifieke instructies beschikbaar voor deze oefening.')}</div>${videoBtnHTML}`;
        infoBox.style.display = 'block';
      }
    } else {
      infoBox.style.display = 'none';
    }
  });

  function renderDropdownItems(filterText = "") {
    itemsContainer.innerHTML = "";
    
    const usedExIds = Array.from(container.querySelectorAll('.tmpl-ex-hidden-input'))
      .map(input => input.value)
      .filter(val => val !== "");

    const filtered = sortedDatabase.filter(ex => {
      const catStr = Array.isArray(ex.category) ? ex.category.join(' ').toLowerCase() : (ex.category || '').toLowerCase();
      return ex.name.toLowerCase().includes(filterText.toLowerCase()) || catStr.includes(filterText.toLowerCase());
    });

    if (filtered.length === 0) {
      itemsContainer.innerHTML = '<div style="padding: 10px; color: var(--text-muted); font-size: 0.82rem; text-align: center;">Geen oefening gevonden</div>';
      return;
    }

    filtered.forEach(ex => {
      const isAlreadyUsed = usedExIds.includes(ex.id) && ex.id !== hiddenInput.value;
      const catStr = Array.isArray(ex.category) ? ex.category.join(', ') : ex.category;

      const item = document.createElement('div');
      item.style.cssText = `padding: 8px 10px; color: #fff; font-size: 0.85rem; cursor: pointer; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; ${
        ex.id === hiddenInput.value ? 'background: rgba(255, 159, 10, 0.18); color: var(--gold-accent);' : ''
      } ${isAlreadyUsed ? 'opacity: 0.5;' : ''}`;

      const badgeText = isAlreadyUsed ? 'Al in schema' : catStr;
      const badgeStyle = isAlreadyUsed 
        ? 'font-size: 0.75rem; padding: 2px 6px; background: rgba(255,255,255,0.1); color: var(--text-muted);' 
        : 'font-size: 0.75rem; padding: 2px 6px; background: rgba(255, 255, 255, 0.06); border: 1px solid var(--glass-border); border-radius: 6px; color: var(--text-muted); font-weight: 500;';

      item.innerHTML = `
        <span>${escapeHtml(ex.name)}</span>
        <span class="exercise-badge" style="${badgeStyle}">${escapeHtml(badgeText)}</span>
      `;

      item.onclick = (e) => {
        e.stopPropagation();
        hiddenInput.value = ex.id;
        label.innerText = ex.name;
        label.style.color = '#ffffff';
        list.style.display = 'none';
        infoBox.style.display = 'none';
        
        infoBtn.style.display = 'flex';
      };

      item.onmouseenter = () => { if (ex.id !== hiddenInput.value) item.style.background = 'rgba(255, 255, 255, 0.06)'; };
      item.onmouseleave = () => { if (ex.id !== hiddenInput.value) item.style.background = 'transparent'; };

      itemsContainer.appendChild(item);
    });
  }

  renderDropdownItems();

  searchInput.addEventListener('input', (e) => {
    e.stopPropagation();
    renderDropdownItems(e.target.value);
  });

  searchInput.addEventListener('click', (e) => e.stopPropagation());

  trigger.onclick = (e) => {
    e.stopPropagation();
    const isHidden = list.style.display === 'none';
    container.querySelectorAll('.tmpl-ex-dropdown-list').forEach(l => l.style.display = 'none');
    list.style.display = isHidden ? 'block' : 'none';
    if (isHidden) {
      searchInput.value = "";
      renderDropdownItems();
      setTimeout(() => searchInput.focus(), 50);
    }
  };

  exerciseDiv.querySelector('.btn-remove-ex-block').addEventListener('click', (e) => {
    e.stopPropagation();
    exerciseDiv.remove();
    updateExerciseNumbers(container);
  });

  makeSortable(exerciseDiv, exerciseDiv.querySelector('.drag-handle'), () => updateExerciseNumbers(container));

  container.appendChild(exerciseDiv);
  updateExerciseNumbers(container);

  const rowsContainer = exerciseDiv.querySelector('.tmpl-sets-rows');
  if (setsData && setsData.length > 0) {
    setsData.forEach((s) => rowsContainer.appendChild(createTemplateSetRow(s.weight, s.reps)));
  } else {
    rowsContainer.appendChild(createTemplateSetRow("", ""));
  }

  updateSetRowsUI(rowsContainer);

  exerciseDiv.querySelector('.btn-add-set').addEventListener('click', (e) => {
    e.stopPropagation();
    rowsContainer.appendChild(createTemplateSetRow("", ""));
    updateSetRowsUI(rowsContainer);
  });
}

/**
 * Maakt een set-invoerrij aan met strak gecentreerde paddings.
 */
function createTemplateSetRow(weight, reps) {
  const row = document.createElement('div');
  row.className = 'tmpl-set-row-grid';
  row.style.cssText = 'display: grid; grid-template-columns: 32px 1fr 1fr 32px; gap: 8px; align-items: center; margin-bottom: 6px;';
  row.innerHTML = `
    <span class="set-label" style="text-align: center; font-size: 0.85rem; font-weight: 700; color: var(--text-muted);">1</span>
    <input type="number" class="tmpl-weight" placeholder="0" value="${escapeHtml(weight)}" min="0" style="padding: 10px 8px !important; height: 38px !important; line-height: 1; background: var(--bg-input); border: 1px solid var(--glass-border); color: #fff; border-radius: 8px; text-align: center; font-weight: 600; outline: none;">
    <input type="number" class="tmpl-reps" placeholder="0" value="${escapeHtml(reps)}" min="0" style="padding: 10px 8px !important; height: 38px !important; line-height: 1; background: var(--bg-input); border: 1px solid var(--glass-border); color: #fff; border-radius: 8px; text-align: center; font-weight: 600; outline: none;">
    <div class="set-action-cell" style="display: flex; justify-content: center; align-items: center; width: 32px; height: 38px;"></div>
  `;
  return row;
}

function updateSetRowsUI(rowsContainer) {
  const rows = Array.from(rowsContainer.children);
  
  rows.forEach((row, idx) => {
    const label = row.querySelector('.set-label');
    if (label) label.innerText = idx + 1;

    const actionCell = row.querySelector('.set-action-cell');
    if (actionCell) {
      actionCell.innerHTML = '';

      if (idx === rows.length - 1 && rows.length > 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = 'width: 32px; height: 38px; border-radius: 8px; background: transparent; border: 1px solid rgba(255, 69, 58, 0.5); color: var(--danger); display: flex; align-items: center; justify-content: center; font-size: 0.82rem; cursor: pointer; transition: var(--transition); box-sizing: border-box;';
        btn.title = 'Laatste set verwijderen';
        btn.innerHTML = '<i class="fa-solid fa-minus"></i>';
        btn.onclick = (e) => {
          e.stopPropagation();
          row.remove();
          updateSetRowsUI(rowsContainer);
        };
        actionCell.appendChild(btn);
      }
    }
  });
}
