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
