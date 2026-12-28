// ==========================================================================
// COMPONENT: MELDING
// Toont een korte melding met één knop in de bestaande pop-up
// ==========================================================================

export function showAlert(title, text) {
  const modal = document.getElementById('customConfirmModal');
  if (!modal) return;

  const cancelBtn = document.getElementById('confirmModalCancelBtn');
  const okBtn = document.getElementById('confirmModalOkBtn');

  document.getElementById('confirmModalTitle').innerText = title;
  document.getElementById('confirmModalText').innerText = text;
  cancelBtn.style.display = 'none';
  okBtn.innerText = 'OK';
  modal.style.display = 'flex';
  okBtn.focus();

  okBtn.onclick = () => {
    modal.style.display = 'none';
    cancelBtn.style.display = 'inline-block';
    okBtn.innerText = 'Verder';
  };
}

export function showConfirm(title, text, onConfirm) {
  const modal = document.getElementById('customConfirmModal');
  if (!modal) return;

  document.getElementById('confirmModalTitle').innerText = title;
  document.getElementById('confirmModalText').innerText = text;
  document.getElementById('confirmModalCancelBtn').style.display = 'inline-block';
  modal.style.display = 'flex';

  document.getElementById('confirmModalCancelBtn').onclick = () => {
    modal.style.display = 'none';
  };
  document.getElementById('confirmModalOkBtn').onclick = () => {
    modal.style.display = 'none';
    onConfirm();
  };
}
