// ==========================================================================
// COACH MASTER TEMPLATES MODULE
// Beheert de centrale master-schema bibliotheek, filtering en toewijzen/delen (< 200 regels)
// ==========================================================================

import { escapeHtml } from '../core/utils.js';
import { state } from '../core/state.js';
import { getTemplates, saveTemplates, getMasterTemplates, saveMasterTemplates, flush } from '../core/storage.js';
import { supabase } from '../core/supabase.js';
import { resolveExercise } from '../data/exercisesData.js';
import { showAlert, showConfirm } from '../components/alert.js';
import { bindActionsDrawer, exerciseBadgesHtml, bindExerciseBadges } from '../components/cards.js';
import { createTemplateBuilder } from '../components/templateBuilder.js';
import { getLoadedClients } from './coachClients.js';

const builder = createTemplateBuilder('masterTemplateExercisesContainer');
export const addExerciseToMasterTemplate = builder.add;

let masterTemplates = [];

function saveMasterTemplatesToStorage() {
  saveMasterTemplates(masterTemplates);
}

/**
 * Initialiseert de event listeners voor het zoekveld en het herkomst-filter.
 */
function initMasterTemplatesFilterListeners() {
  const searchInput = document.getElementById('masterTemplateSearchInput');
  const originFilterInput = document.getElementById('masterTemplateOriginFilterInput');
  const originDropdownList = document.getElementById('customMasterTemplateOriginDropdownList');
  const hiddenOriginInput = document.getElementById('masterTemplateOriginFilter');

  if (searchInput && !searchInput.dataset.filterBound) {
    searchInput.dataset.filterBound = 'true';
    searchInput.addEventListener('input', () => renderCoachMasterTemplatesList());
  }

  if (originFilterInput && originDropdownList && !originFilterInput.dataset.filterBound) {
    originFilterInput.dataset.filterBound = 'true';

    originFilterInput.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = originDropdownList.style.display === 'none';
      originDropdownList.style.display = isHidden ? 'block' : 'none';
    });

    document.querySelectorAll('.master-origin-filter-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = item.getAttribute('data-value');
        const text = item.innerText;

        document.querySelectorAll('.master-origin-filter-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');

        if (hiddenOriginInput) hiddenOriginInput.value = val;
        if (originFilterInput) originFilterInput.value = text;
        originDropdownList.style.display = 'none';

        renderCoachMasterTemplatesList();
      });
    });

    document.addEventListener('click', (e) => {
      if (originDropdownList && !originFilterInput.contains(e.target)) {
        originDropdownList.style.display = 'none';
      }
    });
  }
}

/**
 * Rendert het overzicht van master-schema's op basis van de actieve filters.
 */
export function renderCoachMasterTemplatesList() {
  const container = document.getElementById('coachMasterTemplatesList');
  if (!container) return;

  initMasterTemplatesFilterListeners();
  masterTemplates = getMasterTemplates();

  const currentCoachEmail = state.currentUser?.email || '';
  const currentCoachId = state.currentUser?.coachId || '';

  const searchQuery = (document.getElementById('masterTemplateSearchInput')?.value || '').toLowerCase().trim();
  const originFilter = document.getElementById('masterTemplateOriginFilter')?.value || 'all';

  // 1. Haal alle master templates op die bestemd zijn voor deze coach
  let accessibleTemplates = masterTemplates.filter(t => {
    if (!t.coachEmail && !t.coachId) return true;
    return t.coachEmail === currentCoachEmail || (currentCoachId && t.coachId === currentCoachId);
  });

  // 2. Filter op Herkomst (Mijn Schema's vs Gedeeld met mij)
  if (originFilter === 'mine') {
    accessibleTemplates = accessibleTemplates.filter(t => !t.sharedByCoachEmail);
  } else if (originFilter === 'shared') {
    accessibleTemplates = accessibleTemplates.filter(t => !!t.sharedByCoachEmail);
  }

  // 3. Filter op zoekopdracht
  if (searchQuery) {
    accessibleTemplates = accessibleTemplates.filter(t => {
      const matchName = t.name.toLowerCase().includes(searchQuery);
      const matchEx = t.exercises.some(e => {
        const exObj = resolveExercise(e);
        return exObj.name.toLowerCase().includes(searchQuery);
      });
      return matchName || matchEx;
    });
  }

  if (accessibleTemplates.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 35px 15px;">
        <i class="fa-solid fa-folder-plus" style="font-size: 2.2rem; color: var(--gold-accent); margin-bottom: 12px; display: block; opacity: 0.8;"></i>
        <h4 style="margin: 0 0 6px 0; color: var(--white); font-size: 1rem;">Geen Master Schema's</h4>
        <p style="color: var(--text-muted); font-size: 0.85rem; margin: 0 auto; max-width: 280px; line-height: 1.4;">
          ${searchQuery ? 'Geen schema\'s gevonden die voldoen aan je zoekopdracht.' : 'Geen schema\'s gevonden in deze categorie.'}
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = '';

  accessibleTemplates.forEach(t => {
    const card = document.createElement('div');
    card.className = 'card card-glass';
    card.style.cssText = 'border-left: 4px solid var(--gold-accent) !important; margin-bottom: 12px; position: relative; overflow: visible !important;';

    let creatorSubtitle = '';
    if (t.sharedByCoachEmail) {
      const creatorName = t.sharedByCoachName || t.sharedByCoachEmail;
      creatorSubtitle = `
        <div style="font-size: 0.8rem; color: var(--gold-accent); font-weight: 600; margin-top: 2px; margin-bottom: 10px;">
          Door: ${escapeHtml(creatorName)}
        </div>
      `;
    }

    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: ${t.sharedByCoachEmail ? '0px' : '10px'};">
        <h3 style="margin:0; color:var(--white); font-size: 1.1rem; font-weight: 700;">${escapeHtml(t.name)}</h3>
      </div>
      
      ${creatorSubtitle}

      ${exerciseBadgesHtml(t.exercises)}

      <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; gap: 10px;">
        <button type="button" class="btn-primary btn-assign-master" style="padding: 8px 14px; font-size: 0.82rem; border-radius: var(--pill-radius); display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; transition: var(--transition);">
          <i class="fa-solid fa-user-plus"></i>
          <span class="btn-assign-text" style="transition: all 0.25s ease; max-width: 100px; overflow: hidden; display: inline-block;">Toewijzen</span>
        </button>

        <div class="card-action-bar" style="display: flex; align-items: center; margin-left: auto;">
          <div class="sliding-actions-drawer">
            <button type="button" class="btn-action-icon secondary btn-share-master" title="Delen met Coach"><i class="fa-solid fa-share-nodes"></i></button>
            <button type="button" class="btn-action-icon secondary btn-copy-master" title="Kopiëren"><i class="fa-regular fa-copy"></i></button>
            <button type="button" class="btn-action-icon secondary btn-edit-master" title="Bewerken"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="btn-action-icon btn-delete-tmpl-subtle btn-delete-master" title="Verwijderen"><i class="fa-solid fa-minus"></i></button>
          </div>

          <button type="button" class="btn-action-icon secondary btn-actions-toggle" title="Opties" style="margin-left: 8px;">
            <i class="fa-solid fa-ellipsis-vertical"></i>
          </button>
        </div>
      </div>
    `;

    bindActionsDrawer(card);
    bindExerciseBadges(card);

    card.querySelector('.btn-assign-master').addEventListener('click', (e) => {
      e.stopPropagation();
      openAssignMasterModal(t);
    });

    card.querySelector('.btn-share-master').addEventListener('click', (e) => {
      e.stopPropagation();
      openShareMasterModal(t);
    });

    card.querySelector('.btn-copy-master').addEventListener('click', (e) => {
      e.stopPropagation();
      duplicateMasterTemplate(t.id);
    });

    card.querySelector('.btn-edit-master').addEventListener('click', (e) => {
      e.stopPropagation();
      editMasterTemplate(t.id);
    });

    card.querySelector('.btn-delete-master').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteMasterTemplate(t.id);
    });

    container.appendChild(card);
  });
}

/**
 * Schakelt de weergave van het formulier voor een nieuw Master Template.
 */
export function toggleCoachMasterTemplateForm() {
  const card = document.getElementById('coachMasterTemplateFormCard');
  const container = document.getElementById('coachMasterTemplatesContainer');
  const nameLabel = document.querySelector('label[for="masterTemplateName"]');
  if (!card) return;

  if (nameLabel) {
    nameLabel.innerText = "Naam schema";
  }

  const isVisible = card.style.display !== 'none';

  if (isVisible) {
    card.style.display = 'none';
    if (container) container.style.display = 'block';
  } else {
    card.style.display = 'block';
    if (container) container.style.display = 'none';

    document.getElementById('editingMasterTemplateId').value = '';
    document.getElementById('masterTemplateName').value = '';
    builder.load();
    card.scrollIntoView({ behavior: 'smooth' });
  }
}

/**
 * Slaat een nieuw of bewerkt Master Template op.
 */
export function saveCoachMasterTemplate() {
  const name = document.getElementById('masterTemplateName')?.value.trim();
  const editingId = document.getElementById('editingMasterTemplateId')?.value;

  if (!name) {
    showAlert("Invoer Onvolledig", "Vul a.u.b. een naam in voor het master schema.");
    return;
  }

  const exercises = builder.read();

  if (exercises.length === 0) {
    showAlert("Invoer Onvolledig", "Voeg minimaal één geldige oefening toe aan het schema.");
    return;
  }

  const coachEmail = state.currentUser?.email || '';
  const coachId = state.currentUser?.coachId || '';

  masterTemplates = getMasterTemplates();

  if (editingId) {
    const index = masterTemplates.findIndex(t => String(t.id) === String(editingId));
    if (index !== -1) {
      masterTemplates[index].name = name;
      masterTemplates[index].exercises = exercises;
      masterTemplates[index].coachEmail = coachEmail;
      masterTemplates[index].coachId = coachId;
    }
  } else {
    masterTemplates.push({
      id: Date.now(),
      coachEmail,
      coachId,
      name,
      exercises
    });
  }

  saveMasterTemplatesToStorage();
  toggleCoachMasterTemplateForm();
  renderCoachMasterTemplatesList();
}

/**
 * Opent een pop-up om het master template toe te wijzen aan meerdere geselecteerde sporters.
 */
function openAssignMasterModal(template) {
  const myClients = getLoadedClients();

  if (myClients.length === 0) {
    showAlert("Geen Sporters Gekoppeld", `Je hebt nog geen sporters. Deel jouw code: ${state.currentUser?.coachId || 'zie je profiel'}`);
    return;
  }

  const modal = document.getElementById('customConfirmModal');
  const modalCard = modal?.querySelector('.modal-card') || modal?.querySelector('.card-glass') || modal?.querySelector('.modal-content') || modal?.firstElementChild;
  const titleEl = document.getElementById('confirmModalTitle');
  const textEl = document.getElementById('confirmModalText');
  const cancelBtn = document.getElementById('confirmModalCancelBtn');
  const okBtn = document.getElementById('confirmModalOkBtn');

  if (!modal) return;

  let selectedEmails = [];

  const originalStyles = [modalCard, titleEl, textEl, okBtn].map(el => [el, el?.getAttribute('style') || '']);
  const restoreModal = () => {
    originalStyles.forEach(([el, style]) => el?.setAttribute('style', style));
    if (okBtn) okBtn.innerText = 'Verder';
  };

  if (modalCard) {
    modalCard.style.cssText = 'max-height: 82vh !important; display: flex !important; flex-direction: column !important; overflow: hidden !important; width: 92% !important; max-width: 420px !important; padding: 20px 16px !important; border-radius: 18px !important;';
  }

  if (titleEl) {
    titleEl.innerText = `Schema Toewijzen`;
    titleEl.style.cssText = 'flex-shrink: 0; margin-bottom: 8px;';
  }

  function updateOkButtonState() {
    if (!okBtn) return;
    const count = selectedEmails.length;
    if (count === 0) {
      okBtn.innerText = "Kies min. 1 sporter";
      okBtn.style.opacity = '0.5';
      okBtn.style.cursor = 'not-allowed';
    } else if (count === 1) {
      okBtn.innerText = "Toewijzen aan 1 sporter";
      okBtn.style.opacity = '1';
      okBtn.style.cursor = 'pointer';
    } else {
      okBtn.innerText = `Toewijzen aan ${count} sporters`;
      okBtn.style.opacity = '1';
      okBtn.style.cursor = 'pointer';
    }
  }

  if (textEl) {
    textEl.style.cssText = 'display: flex; flex-direction: column; flex: 1; overflow: hidden; margin-bottom: 12px;';
    textEl.innerHTML = `
      <p style="margin-bottom: 12px; color: var(--text-muted); font-size: 0.88rem; flex-shrink: 0;">
        Selecteer de sporters aan wie je "<strong>${escapeHtml(template.name)}</strong>" wilt toewijzen:
      </p>

      <!-- SCROLLBARE MULTI-SELECT SPORTERSLIJST -->
      <div id="assignClientDropdownList" style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding-right: 4px; margin-bottom: 8px;">
        ${myClients.map(c => {
          const clientName = c.name;

          return `
            <div class="assign-client-item" data-email="${escapeHtml(c.email)}" data-name="${escapeHtml(clientName)}" style="padding: 12px 14px; border-radius: 12px; font-size: 0.88rem; color: #fff; cursor: pointer; background: var(--bg-input); border: 1px solid var(--glass-border); display: flex; justify-content: space-between; align-items: center; transition: var(--transition);">
              <div style="display: flex; flex-direction: column; text-align: left;">
                <span class="item-name" style="font-weight: 700; color: #ffffff;">${escapeHtml(clientName)}</span>
                <span style="color: var(--text-muted); font-size: 0.8rem; font-weight: 400; margin-top: 2px;">${escapeHtml(c.email)}</span>
              </div>
              <i class="fa-solid fa-check item-check-icon" style="font-size: 0.9rem; color: var(--gold-accent); display: none;"></i>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  setTimeout(() => {
    const items = document.querySelectorAll('.assign-client-item');

    items.forEach(item => {
      item.onclick = (e) => {
        e.stopPropagation();
        const email = item.getAttribute('data-email');
        const checkIcon = item.querySelector('.item-check-icon');
        const nameSpan = item.querySelector('.item-name');

        if (selectedEmails.includes(email)) {
          selectedEmails = selectedEmails.filter(e => e !== email);
          item.style.background = 'var(--bg-input)';
          item.style.borderColor = 'var(--glass-border)';
          if (nameSpan) nameSpan.style.color = '#ffffff';
          if (checkIcon) checkIcon.style.display = 'none';
        } else {
          selectedEmails.push(email);
          item.style.background = 'rgba(255, 159, 10, 0.15)';
          item.style.borderColor = 'var(--gold-accent)';
          if (nameSpan) nameSpan.style.color = 'var(--gold-accent)';
          if (checkIcon) checkIcon.style.display = 'inline-block';
        }

        updateOkButtonState();
      };
    });

    updateOkButtonState();
  }, 50);

  if (cancelBtn) cancelBtn.style.display = 'inline-block';
  modal.style.display = 'flex';

  cancelBtn.onclick = () => {
    modal.style.display = 'none';
    restoreModal();
  };

  okBtn.onclick = () => {
    if (selectedEmails.length === 0) return;

    let templates = getTemplates();

    selectedEmails.forEach(email => {
      templates.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        userEmail: email,
        name: template.name,
        exercises: JSON.parse(JSON.stringify(template.exercises))
      });
    });

    saveTemplates(templates);
    modal.style.display = 'none';
    restoreModal();

    const msg = selectedEmails.length === 1 
      ? `Schema "${template.name}" is succesvol toegewezen!` 
      : `Schema "${template.name}" is succesvol toegewezen aan ${selectedEmails.length} sporters!`;

    showAlert("Schema Toegewezen", msg);
  };
}

function openShareMasterModal(template) {
  const modal = document.getElementById('customConfirmModal');
  const titleEl = document.getElementById('confirmModalTitle');
  const textEl = document.getElementById('confirmModalText');
  const cancelBtn = document.getElementById('confirmModalCancelBtn');
  const okBtn = document.getElementById('confirmModalOkBtn');

  if (!modal) return;

  if (titleEl) titleEl.innerText = `Master Schema Delen`;
  if (textEl) {
    textEl.innerHTML = `
      <p style="margin-bottom: 12px; color: var(--text-muted); font-size: 0.88rem;">Vul de <strong>Coach ID</strong> of het <strong>e-mailadres</strong> in van de collega-coach:</p>
      <div class="floating-group" style="margin-bottom: 0;">
        <input type="text" id="targetCoachIdentifierInput" placeholder=" " autocomplete="off" style="text-transform: uppercase;">
        <label for="targetCoachIdentifierInput">Coach ID of E-mailadres</label>
      </div>
    `;
  }

  if (cancelBtn) cancelBtn.style.display = 'inline-block';
  modal.style.display = 'flex';

  cancelBtn.onclick = () => {
    modal.style.display = 'none';
  };

  okBtn.onclick = async () => {
    const recipient = document.getElementById('targetCoachIdentifierInput')?.value.trim();
    if (!recipient) {
      showAlert("Ongeldige Invoer", "Vul a.u.b. een Coach ID of e-mailadres in.");
      return;
    }

    // Het schema moet eerst op de server staan voor het gedeeld kan worden
    await flush();
    const { data, error } = await supabase.rpc('share_master_template', { template: template.id, recipient });
    modal.style.display = 'none';

    if (error) {
      showAlert("Niet Gelukt", "Delen is niet gelukt. Controleer je verbinding en probeer opnieuw.");
    } else if (!data) {
      showAlert("Coach Niet Gevonden", "Geen andere coach gevonden met deze Coach-ID of dit e-mailadres.");
    } else {
      showAlert("Schema Gedeeld", `Een kopie van "${template.name}" is succesvol gedeeld!`);
    }
  };
}

function duplicateMasterTemplate(id) {
  masterTemplates = getMasterTemplates();
  const target = masterTemplates.find(t => String(t.id) === String(id));
  if (!target) return;

  masterTemplates.push({
    ...JSON.parse(JSON.stringify(target)),
    id: Date.now(),
    coachEmail: state.currentUser?.email || '',
    coachId: state.currentUser?.coachId || '',
    sharedByCoachEmail: undefined,
    sharedByCoachName: undefined,
    name: `${target.name.replace(/\s*\(Kopie\)/gi, '')} (Kopie)`
  });

  saveMasterTemplatesToStorage();
  renderCoachMasterTemplatesList();
}

function editMasterTemplate(id) {
  masterTemplates = getMasterTemplates();
  const target = masterTemplates.find(t => String(t.id) === String(id));
  if (!target) return;

  toggleCoachMasterTemplateForm();
  document.getElementById('editingMasterTemplateId').value = target.id;
  document.getElementById('masterTemplateName').value = target.name;

  builder.load(target.exercises);
}

function deleteMasterTemplate(id) {
  showConfirm("Master Schema Verwijderen", "Weet je zeker dat je dit master schema wilt verwijderen uit je bibliotheek?", () => {
    masterTemplates = getMasterTemplates().filter(t => String(t.id) !== String(id));
    saveMasterTemplatesToStorage();
    renderCoachMasterTemplatesList();
  });
}
