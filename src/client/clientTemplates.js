// ==========================================================================
// CLIENT TEMPLATES MODULE
// Schema's bouwen, bewerken en kopiëren voor sporters (< 200 regels)
// ==========================================================================

import { escapeHtml } from '../core/utils.js';
import { state } from '../core/state.js';
import { getTemplates, saveTemplates } from '../core/storage.js';
import { startWorkoutFromTemplate } from './workoutTracker.js';
import { showAlert, showConfirm } from '../components/alert.js';
import { bindActionsDrawer, exerciseBadgesHtml, bindExerciseBadges } from '../components/cards.js';
import { createTemplateBuilder } from '../components/templateBuilder.js';

const builder = createTemplateBuilder('templateExercisesContainer');
export const addExerciseToTemplate = builder.add;

/**
 * Rendert alle workout-schema's van de ingelogde sporter.
 */
export function renderTemplates() {
  const container = document.getElementById('templatesList');
  if (!container) return;

  const templates = getTemplates();
  const userTemplates = templates.filter(t => t.userEmail === state.currentUser?.email);

  if (userTemplates.length === 0) {
    container.innerHTML = `
      <div class="card empty-state-card">
        <div class="empty-state-icon">
          <i class="fa-solid fa-list-check"></i>
        </div>
        <h4 style="margin: 0 0 6px 0; color: var(--white); font-size: 1.1rem; font-weight: 700;">Geen Workoutschema's</h4>
        
        <button type="button" id="emptyStateCreateBtn" class="btn-primary" style="margin: 16px 0 14px 0; padding: 17px 24px; font-size: 1.08rem; font-weight: 700; border-radius: 14px; width: 100%; max-width: 320px;">
          + Maak zelf een schema
        </button>

        <p style="color: var(--text-muted); font-size: 0.82rem; margin: 0; max-width: 280px; line-height: 1.4;">
          Nog geen schema van je coach? Neem contact op of wacht op toewijzing.
        </p>
      </div>
    `;

    document.getElementById('emptyStateCreateBtn')?.addEventListener('click', toggleNewTemplateForm);
    return;
  }

  container.innerHTML = `
    <!-- SUBTIELE BREDE KNOP BOVENAAN VOOR HET MAKEN VAN EEN NIEUW SCHEMA -->
    <button type="button" id="topCreateTemplateBtn" class="outline full-width" style="margin-bottom: 14px; padding: 12px; border-radius: var(--pill-radius); font-weight: 700; font-size: 0.92rem;">
      + Nieuw Schema Maken
    </button>
  `;

  document.getElementById('topCreateTemplateBtn')?.addEventListener('click', toggleNewTemplateForm);

  userTemplates.forEach(t => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.cssText = 'border-left: 4px solid var(--gold-accent) !important; margin-bottom: 12px; overflow: hidden;';

    card.innerHTML = `
      <h3 style="margin:0 0 10px 0; color:var(--white); font-size: 1.1rem;">${escapeHtml(t.name)}</h3>
      
      ${exerciseBadgesHtml(t.exercises)}

      <!-- SMOOTH SLIDING ACTIERIJ -->
      <div class="card-action-bar">
        <button type="button" class="btn-primary btn-start-workout">
          <i class="fa-solid fa-play" style="margin-right: 6px;"></i> Start Workout
        </button>

        <div class="sliding-actions-drawer">
          <button type="button" class="btn-action-icon secondary btn-copy-tmpl" title="Kopiëren"><i class="fa-regular fa-copy"></i></button>
          <button type="button" class="btn-action-icon secondary btn-edit-tmpl" title="Bewerken"><i class="fa-solid fa-pen"></i></button>
          <button type="button" class="btn-action-icon btn-delete-tmpl-subtle" title="Verwijderen"><i class="fa-solid fa-minus"></i></button>
        </div>

        <button type="button" class="btn-action-icon secondary btn-actions-toggle" title="Opties">
          <i class="fa-solid fa-ellipsis-vertical"></i>
        </button>
      </div>
    `;

    bindActionsDrawer(card);
    bindExerciseBadges(card);

    card.querySelector('.btn-start-workout').addEventListener('click', (e) => {
      e.stopPropagation();
      startWorkoutFromTemplate(t.id, renderTemplates);
    });

    card.querySelector('.btn-copy-tmpl').addEventListener('click', (e) => {
      e.stopPropagation();
      duplicateTemplate(t.id, renderTemplates);
    });

    card.querySelector('.btn-edit-tmpl').addEventListener('click', (e) => {
      e.stopPropagation();
      editTemplate(t.id);
    });

    card.querySelector('.btn-delete-tmpl-subtle').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteTemplate(t.id, renderTemplates);
    });

    container.appendChild(card);
  });
}

/**
 * Dupliceert een bestaand schema.
 */
function duplicateTemplate(id, onDuplicatedCallback) {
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

  if (typeof onDuplicatedCallback === 'function') onDuplicatedCallback();
}

/**
 * Schakelt de weergave van het formulier voor een nieuw schema.
 */
export function toggleNewTemplateForm() {
  const card = document.getElementById('newTemplateCard');
  const templatesList = document.getElementById('templatesList');
  if (!card) return;

  const isHidden = card.style.display === 'none' || !card.style.display;
  
  card.style.display = isHidden ? 'block' : 'none';
  
  if (templatesList) {
    templatesList.style.display = isHidden ? 'none' : 'block';
  }

  if (isHidden) {
    document.getElementById('editingTemplateId').value = "";
    document.getElementById('templateName').value = "";
    builder.load();
    card.scrollIntoView({ behavior: 'smooth' });
  }
}

export function saveTemplate(onSavedCallback) {
  const name = document.getElementById('templateName')?.value.trim();
  const editingId = document.getElementById('editingTemplateId')?.value;

  if (!name) {
    showAlert("Invoer Onvolledig", "Vul a.u.b. een naam in voor je workout.");
    return;
  }

  const exercises = builder.read();

  if (exercises.length === 0) {
    showAlert("Invoer Onvolledig", "Selecteer bij alle toegevoegde oefeningen een geldige oefening.");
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
      userEmail: state.currentUser.email,
      name,
      exercises
    });
  }

  saveTemplates(templates);
  toggleNewTemplateForm();
  if (typeof onSavedCallback === 'function') onSavedCallback();
}

export function editTemplate(id) {
  const template = getTemplates().find(t => t.id === id);
  if (!template) return;

  document.getElementById('editingTemplateId').value = template.id;
  document.getElementById('templateName').value = template.name;

  builder.load(template.exercises);

  const card = document.getElementById('newTemplateCard');
  const templatesList = document.getElementById('templatesList');

  if (card) card.style.display = 'block';
  if (templatesList) templatesList.style.display = 'none';

  card?.scrollIntoView({ behavior: 'smooth' });
}

export function deleteTemplate(id, onDeletedCallback) {
  showConfirm("Workoutschema Verwijderen", "Weet je zeker dat je dit schema wilt verwijderen?", () => {
    let templates = getTemplates().filter(t => t.id !== id);
    saveTemplates(templates);
    if (typeof onDeletedCallback === 'function') onDeletedCallback();
  });
}
