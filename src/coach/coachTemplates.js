// ==========================================================================
// COACH TEMPLATES MODULE
// Beheert workout schema's en toewijzing voor sporters door coaches (< 200 regels)
// ==========================================================================

import { escapeHtml } from '../core/utils.js';
import { state } from '../core/state.js';
import { getTemplates, saveTemplates } from '../core/storage.js';
import { showAlert, showConfirm } from '../components/alert.js';
import { bindActionsDrawer, exerciseBadgesHtml, bindExerciseBadges } from '../components/cards.js';
import { createTemplateBuilder } from '../components/templateBuilder.js';

const builder = createTemplateBuilder('coachTemplateExercisesContainer');
export const addExerciseToCoachTemplate = builder.add;

/**
 * Rendert de lijst van workout schema's voor de momenteel geselecteerde sporter.
 */
export function renderCoachClientTemplates() {
  const container = document.getElementById('coachClientTemplatesList');
  if (!container || !state.selectedClientEmail) return;

  const templates = getTemplates();
  const clientTemplates = templates.filter(t => t.userEmail === state.selectedClientEmail);

  if (clientTemplates.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 35px 15px;">
        <i class="fa-regular fa-folder-open" style="font-size: 2.2rem; color: var(--gold-accent); margin-bottom: 12px; display: block; opacity: 0.8;"></i>
        <h4 style="margin: 0 0 6px 0; color: var(--white); font-size: 1rem;">Geen Workout Schema's</h4>
        
        <button type="button" id="coachEmptyStateCreateBtn" class="btn-primary" style="margin: 16px 0 14px 0; padding: 12px 22px; font-weight: 700; border-radius: 12px; width: 100%; max-width: 260px;">
          + Wijs een schema toe
        </button>

        <p style="color: var(--text-muted); font-size: 0.85rem; margin: 0; max-width: 280px; margin: 0 auto; line-height: 1.4;">
          Deze sporter heeft nog geen toegewezen workout schema's. Klik hierboven om er een aan te maken!
        </p>
      </div>
    `;

    document.getElementById('coachEmptyStateCreateBtn')?.addEventListener('click', toggleCoachNewTemplateForm);
    hideCoachFab();
    return;
  }

  container.innerHTML = `
    <!-- SUBTIELE BREDE KNOP BOVENAAN VOOR HET MAKEN VAN EEN NIEUW SCHEMA -->
    <button type="button" id="coachTopCreateTemplateBtn" class="outline full-width" style="margin-bottom: 14px; padding: 12px; border-radius: var(--pill-radius); font-weight: 700; font-size: 0.92rem;">
      + Nieuw Schema Maken
    </button>
  `;

  document.getElementById('coachTopCreateTemplateBtn')?.addEventListener('click', toggleCoachNewTemplateForm);

  clientTemplates.forEach(t => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.cssText = 'border-left: 4px solid var(--gold-accent) !important; margin-bottom: 12px; overflow: hidden;';

    card.innerHTML = `
      <h3 style="margin:0 0 10px 0; color:var(--white); font-size: 1.1rem;">${escapeHtml(t.name)}</h3>
      
      ${exerciseBadgesHtml(t.exercises)}

      <!-- SMOOTH SLIDING ACTIERIJ MET KOPIËREN, BEWERKEN EN VERWIJDEREN -->
      <div class="card-action-bar" style="display: flex; justify-content: flex-end; align-items: center; width: 100%;">
        <div class="sliding-actions-drawer" style="margin-left: auto;">
          <button type="button" class="btn-action-icon secondary btn-copy-coach-tmpl" title="Kopiëren"><i class="fa-regular fa-copy"></i></button>
          <button type="button" class="btn-action-icon secondary btn-edit-coach-tmpl" title="Bewerken"><i class="fa-solid fa-pen"></i></button>
          <button type="button" class="btn-action-icon btn-delete-tmpl-subtle btn-delete-coach-tmpl" title="Verwijderen"><i class="fa-solid fa-minus"></i></button>
        </div>

        <button type="button" class="btn-action-icon secondary btn-actions-toggle" title="Opties" style="margin-left: 8px;">
          <i class="fa-solid fa-ellipsis-vertical"></i>
        </button>
      </div>
    `;

    bindActionsDrawer(card);
    bindExerciseBadges(card);

    card.querySelector('.btn-copy-coach-tmpl').addEventListener('click', (e) => {
      e.stopPropagation();
      duplicateCoachClientTemplate(t.id);
    });

    card.querySelector('.btn-edit-coach-tmpl').addEventListener('click', (e) => {
      e.stopPropagation();
      editCoachClientTemplate(t.id);
    });

    card.querySelector('.btn-delete-coach-tmpl').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteCoachClientTemplate(t.id);
    });

    container.appendChild(card);
  });

  hideCoachFab();
}

/**
 * Dupliceert een bestaand schema voor de geselecteerde sporter.
 */
function duplicateCoachClientTemplate(id) {
  let templates = getTemplates();
  const templateToCopy = templates.find(t => t.id === id);

  if (!templateToCopy) return;

  const newTemplate = {
    ...JSON.parse(JSON.stringify(templateToCopy)),
    id: Date.now(),
    name: `${templateToCopy.name} (Kopie)`
  };

  templates.push(newTemplate);
  saveTemplates(templates);
  renderCoachClientTemplates();
}

/**
 * Verbergt de overbodige FAB knop op het coach-schemascherm.
 */
function hideCoachFab() {
  const fab = document.getElementById('floatingCoachAddTemplateBtn');
  if (fab) fab.style.display = 'none';
}

/**
 * Schakelt de weergave van het formulier voor een nieuw coach schema.
 */
export function toggleCoachNewTemplateForm() {
  const card = document.getElementById('coachNewTemplateCard');
  const templatesList = document.getElementById('coachClientTemplatesList');
  if (!card) return;

  const isHidden = card.style.display === 'none' || !card.style.display;
  card.style.display = isHidden ? 'block' : 'none';

  if (templatesList) {
    templatesList.style.display = isHidden ? 'none' : 'block';
  }

  if (isHidden) {
    document.getElementById('coachEditingTemplateId').value = "";
    document.getElementById('coachTemplateName').value = "";
    builder.load();
    card.scrollIntoView({ behavior: 'smooth' });
  }

  hideCoachFab();
}

/**
 * Slaat het schema op voor de geselecteerde sporter.
 */
export function saveCoachClientTemplate() {
  if (!state.selectedClientEmail) {
    showAlert("Geen Sporter", "Selecteer eerst een sporter om een schema voor aan te maken.");
    return;
  }

  const name = document.getElementById('coachTemplateName')?.value.trim();
  const editingId = document.getElementById('coachEditingTemplateId')?.value;

  if (!name) {
    showAlert("Naam Invoeren", "Vul a.u.b. een naam in voor het workout schema.");
    return;
  }

  const exercises = builder.read();

  if (exercises.length === 0) {
    showAlert("Geen Oefeningen", "Voeg minimaal één geldige oefening toe aan het schema.");
    return;
  }

  let templates = getTemplates();

  if (editingId) {
    const index = templates.findIndex(t => t.id == editingId);
    if (index !== -1) {
      templates[index].name = name;
      templates[index].exercises = exercises;
    }
  } else {
    templates.push({
      id: Date.now(),
      userEmail: state.selectedClientEmail,
      name,
      exercises
    });
  }

  saveTemplates(templates);
  toggleCoachNewTemplateForm();
  renderCoachClientTemplates();
}

export function editCoachClientTemplate(id) {
  const template = getTemplates().find(t => t.id === id);
  if (!template) return;

  document.getElementById('coachEditingTemplateId').value = template.id;
  document.getElementById('coachTemplateName').value = template.name;

  builder.load(template.exercises);

  const card = document.getElementById('coachNewTemplateCard');
  const templatesList = document.getElementById('coachClientTemplatesList');

  if (card) card.style.display = 'block';
  if (templatesList) templatesList.style.display = 'none';

  card?.scrollIntoView({ behavior: 'smooth' });
  hideCoachFab();
}

export function deleteCoachClientTemplate(id) {
  showConfirm("Schema Verwijderen", "Weet je zeker dat je dit schema wilt verwijderen voor deze sporter?", () => {
    let templates = getTemplates().filter(t => t.id !== id);
    saveTemplates(templates);
    renderCoachClientTemplates();
  });
}
