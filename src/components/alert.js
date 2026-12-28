// ==========================================================================
// COMPONENT: MELDINGEN
// Alle meldingen en bevestigingsvragen lopen via dezelfde pop-up
// ==========================================================================

const el = (id) => document.getElementById(id);

function openModal(title, text, { okText, showCancel, onOk }) {
  const modal = el('customConfirmModal');
  if (!modal) return;
  const close = () => { modal.style.display = 'none'; };

  el('confirmModalTitle').innerText = title;
  el('confirmModalText').innerText = text;
  el('confirmModalCancelBtn').style.display = showCancel ? 'inline-block' : 'none';
  el('confirmModalCancelBtn').onclick = close;
  el('confirmModalOkBtn').innerText = okText;
  el('confirmModalOkBtn').onclick = () => {
    close();
    // De pop-up wordt ook door andere vragen gebruikt: laat hem netjes achter
    el('confirmModalCancelBtn').style.display = 'inline-block';
    el('confirmModalOkBtn').innerText = 'Verder';
    onOk?.();
  };
  modal.style.display = 'flex';
}

export function showAlert(title, text) {
  openModal(title, text, { okText: 'OK', showCancel: false });
  el('confirmModalOkBtn')?.focus();
}

export function showConfirm(title, text, onConfirm) {
  openModal(title, text, { okText: 'Verder', showCancel: true, onOk: onConfirm });
}
