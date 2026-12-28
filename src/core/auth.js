// ==========================================================================
// AUTHENTICATIE & PROFIEL MODULE
// Inloggen, registreren en profielbeheer via Supabase Auth
// ==========================================================================

import { state } from './state.js';
import { supabase, isPasswordRecovery, linkError } from './supabase.js';
import { openStore, closeStore, sync, flush, getUsers, hasPendingChanges, clearActiveWorkout } from './storage.js';
import { showAlert, showConfirm } from '../components/alert.js';
import { renderCoachModalClientsList } from '../coach/coachClients.js';

const LAST_USER_KEY = 'aqm_last_user_id';
const MIN_PASSWORD = 6;
const appUrl = () => location.origin + location.pathname;
const value = (id) => document.getElementById(id)?.value.trim() || '';

/**
 * Vertaalt de meest voorkomende foutmeldingen van Supabase.
 */
function explain(error) {
  const messages = {
    invalid_credentials: 'E-mailadres of wachtwoord klopt niet.',
    email_not_confirmed: 'Bevestig eerst je e-mailadres via de link die we je stuurden.',
    user_already_exists: 'Er bestaat al een account met dit e-mailadres.',
    email_exists: 'Er bestaat al een account met dit e-mailadres.',
    weak_password: `Kies een sterker wachtwoord van minstens ${MIN_PASSWORD} tekens.`,
    same_password: 'Kies een ander wachtwoord dan je huidige.',
    email_address_invalid: 'Dit e-mailadres wordt niet aanvaard.',
    email_address_not_authorized: 'Naar dit adres kan nog geen e-mail verstuurd worden.',
    over_email_send_rate_limit: 'Er zijn te veel e-mails verstuurd. Probeer het later opnieuw.'
  };
  if (!navigator.onLine || error.status === 0) return 'Geen verbinding. Controleer je internet en probeer opnieuw.';
  return messages[error.code] || error.message;
}

/**
 * Opent de app met de gegevens die op dit toestel staan.
 * Geeft false terug als die er (nog) niet zijn.
 */
function openApp(userId, callbacks) {
  const user = getUsers().find(u => u.id === userId);
  if (!user) return false;

  localStorage.setItem(LAST_USER_KEY, userId);
  state.currentUser = user;
  showAppUI();
  updateProfileUI();

  if (user.role === 'coach') callbacks.onCoachLogin?.();
  else callbacks.onClientLogin?.();
  return true;
}

/**
 * Opent de app meteen met de lokale kopie en werkt die op de achtergrond bij.
 * Zonder lokale kopie wachten we op de server.
 */
async function startSession(userId, callbacks) {
  if (state.currentUser?.id !== userId) {
    if (state.currentUser) {
      // Een ander account op dit toestel: herladen, zodat niets van het vorige blijft staan
      localStorage.removeItem(LAST_USER_KEY);
      closeStore();
      location.reload();
      return;
    }
    openStore(userId);

    if (!openApp(userId, callbacks)) {
      showLoading();
      const online = await sync();
      if (!openApp(userId, callbacks)) {
        if (online) await supabase.auth.signOut({ scope: 'local' });
        showAuthModal();
        showAlert('Niet Gelukt', 'Je gegevens konden niet geladen worden. Probeer opnieuw.');
      }
      return;
    }
  }

  sync().then(online => {
    const accountGone = online && state.currentUser?.id === userId && !getUsers().some(u => u.id === userId);
    if (accountGone) leave();
  });
}

export async function initAuth(callbacks = {}) {
  document.getElementById('btnUnlinkCoach')?.addEventListener('click', unlinkCoach);
  document.getElementById('closeLinkedClientsModalBtn')?.addEventListener('click', () => {
    document.getElementById('linkedClientsModal').style.display = 'none';
  });

  // Niet wachten op het netwerk: de aanmelding controleren kan op traag internet lang duren
  const lastUserId = localStorage.getItem(LAST_USER_KEY);
  if (lastUserId && !isPasswordRecovery) {
    openStore(lastUserId);
    openApp(lastUserId, callbacks);
  }

  const { data, error } = await supabase.auth.getSession();
  // Zonder verbinding kan een verlopen sessie niet vernieuwd worden: gebruik de lokale kopie
  const offline = !navigator.onLine || error?.name === 'AuthRetryableFetchError';
  const userId = data.session?.user.id || (offline && lastUserId);

  if (!userId) {
    if (state.currentUser) {
      await leave();
      return;
    }
    showAuthModal();
    if (linkError) showAlert('Link Niet Geldig', 'Deze link is verlopen of al gebruikt. Vraag een nieuwe aan.');
    return;
  }

  await startSession(userId, callbacks);

  if (isPasswordRecovery && state.currentUser) {
    toggleProfileModal();
    showAlert('Nieuw Wachtwoord', 'Vul onderaan een nieuw wachtwoord in en klik op Opslaan.');
  }
}

export function updateProfileUI() {
  const nameSpan = document.getElementById('userHeaderFirstName');
  if (nameSpan) nameSpan.innerText = state.currentUser?.firstName || 'Sporter';
}

export async function login(callbacks = {}) {
  const email = value('loginEmail').toLowerCase();
  const password = value('loginPassword');

  if (!email || !password) {
    showAlert('Gegevens Ontbreken', 'Vul je e-mailadres en wachtwoord in.');
    return;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    showAlert('Inloggen Mislukt', explain(error));
    return;
  }

  document.getElementById('loginEmail').value = '';
  document.getElementById('loginPassword').value = '';
  await startSession(data.user.id, callbacks);
}

export async function register(callbacks = {}) {
  const firstName = value('regFirstName');
  const lastName = value('regLastName');
  const dob = value('regDob');
  const email = value('regEmail').toLowerCase();
  const password = value('regPassword');
  const role = document.querySelector('input[name="regRoleRadio"]:checked')?.value || 'client';

  if (!firstName || !lastName || !dob || !email || !password) {
    showAlert('Gegevens Ontbreken', 'Vul alle velden in om een account te maken.');
    return;
  }
  if (!document.getElementById('regEmail').validity.valid) {
    showAlert('Ongeldig E-mailadres', 'Controleer of je e-mailadres juist geschreven is.');
    return;
  }
  if (password.length < MIN_PASSWORD) {
    showAlert('Wachtwoord Te Kort', `Kies een wachtwoord van minstens ${MIN_PASSWORD} tekens.`);
    return;
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: appUrl(),
      data: { first_name: firstName, last_name: lastName, dob, role }
    }
  });

  if (error) {
    showAlert('Registreren Mislukt', explain(error));
    return;
  }

  if (data.session) {
    await startSession(data.user.id, callbacks);
    return;
  }

  toggleAuth('login');
  showAlert('Bevestig Je E-mailadres', `We stuurden een link naar ${email}. Klik erop en log daarna in. Heb je al een account met dit adres, dan krijg je geen nieuwe mail.`);
}

export async function requestPasswordReset() {
  const email = value('loginEmail').toLowerCase();
  if (!email) {
    showAlert('E-mailadres Nodig', 'Vul eerst je e-mailadres in en klik dan opnieuw op "Wachtwoord vergeten?".');
    return;
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
  if (error) showAlert('Niet Gelukt', explain(error));
  else showAlert('Controleer Je Mail', 'Als er een account bestaat met dit adres, krijg je een link om een nieuw wachtwoord te kiezen.');
}

async function leave(options) {
  localStorage.removeItem(LAST_USER_KEY);
  closeStore(options);
  await supabase.auth.signOut({ scope: 'local' });
  location.reload();
}

export async function logout() {
  await flush();

  if (hasPendingChanges()) {
    showConfirm('Nog Niet Verzonden', 'Sommige wijzigingen zijn nog niet verzonden. Ze blijven op dit toestel tot je opnieuw inlogt.', () => leave());
    return;
  }
  await leave();
}

export function deleteAccount() {
  showConfirm('Account Verwijderen', 'Je account en al je gegevens worden definitief gewist. Dit kan niet ongedaan gemaakt worden.', async () => {
    const email = state.currentUser.email;
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      showAlert('Niet Gelukt', explain(error));
      return;
    }
    clearActiveWorkout(email);
    await leave({ discardQueue: true });
  });
}

export function toggleAuth(targetView) {
  document.getElementById('loginCard').style.display = targetView === 'register' ? 'none' : 'block';
  document.getElementById('registerCard').style.display = targetView === 'register' ? 'block' : 'none';
}

function showLoading() {
  document.getElementById('loadingSection').style.display = 'flex';
  document.getElementById('authSection').style.display = 'none';
  document.getElementById('appSection').style.display = 'none';
}

export function showAuthModal() {
  document.getElementById('loadingSection').style.display = 'none';
  document.getElementById('authSection').style.display = 'flex';
  document.getElementById('appSection').style.display = 'none';
}

export function showAppUI() {
  const isCoach = state.currentUser?.role === 'coach';
  document.getElementById('loadingSection').style.display = 'none';
  document.getElementById('authSection').style.display = 'none';
  document.getElementById('appSection').style.display = 'block';
  document.getElementById('coachView').style.display = isCoach ? 'block' : 'none';
  document.getElementById('clientView').style.display = isCoach ? 'none' : 'block';
}

/**
 * Leest de eigen gegevens opnieuw uit de lokale kopie.
 */
export function refreshCurrentUser() {
  state.currentUser = getUsers().find(u => u.id === state.currentUser.id) || state.currentUser;
  return state.currentUser;
}

function fillProfileModal() {
  const user = refreshCurrentUser();
  const isCoach = user.role === 'coach';
  const set = (id, text) => { document.getElementById(id).innerText = text; };

  document.getElementById('profFirstName').value = user.firstName;
  document.getElementById('profLastName').value = user.lastName;
  document.getElementById('profEmail').value = user.email;
  document.getElementById('profDob').value = user.dob;
  document.getElementById('profPassword').value = '';
  set('modalUserName', user.name);
  set('modalUserRoleBadge', isCoach ? 'Coach' : 'Sporter (Client)');
  document.getElementById('modalClientSection').style.display = isCoach ? 'none' : 'block';
  document.getElementById('modalCoachSection').style.display = isCoach ? 'block' : 'none';

  if (isCoach) {
    set('modalCoachIdDisplay', user.coachId || 'Geen ID');
    document.getElementById('btnOpenLinkedClientsModal').onclick = () => {
      renderCoachModalClientsList();
      document.getElementById('linkedClientsModal').style.display = 'flex';
    };
    return;
  }

  const coach = getUsers().find(u => u.role === 'coach' && u.coachId === user.linkedCoachId);
  document.getElementById('clientUnlinkedBox').style.display = coach ? 'none' : 'block';
  document.getElementById('clientLinkedBox').style.display = coach ? 'block' : 'none';
  if (coach) {
    set('linkedCoachNameDisplay', coach.name);
    set('linkedCoachCodeDisplay', coach.coachId);
  }
}

export function toggleProfileModal() {
  const modal = document.getElementById('profileModal');
  const isHidden = modal.style.display === 'none' || !modal.style.display;
  modal.style.display = isHidden ? 'flex' : 'none';
  if (isHidden && state.currentUser) fillProfileModal();
}

export async function saveProfileChanges() {
  if (!state.currentUser) return;

  const firstName = value('profFirstName');
  const lastName = value('profLastName');
  const email = value('profEmail').toLowerCase();
  const dob = value('profDob');
  const password = value('profPassword');

  if (!firstName || !lastName || !email) {
    showAlert('Gegevens Ontbreken', 'Voornaam, achternaam en e-mailadres zijn verplicht.');
    return;
  }
  if (password && password.length < MIN_PASSWORD) {
    showAlert('Wachtwoord Te Kort', `Kies een wachtwoord van minstens ${MIN_PASSWORD} tekens.`);
    return;
  }

  const { error } = await supabase.from('profiles')
    .update({ first_name: firstName, last_name: lastName, dob: dob || null })
    .eq('id', state.currentUser.id);
  if (error) {
    showAlert('Niet Opgeslagen', explain(error));
    return;
  }

  const emailChanged = email !== state.currentUser.email.toLowerCase();
  if (emailChanged || password) {
    const changes = {};
    if (emailChanged) changes.email = email;
    if (password) changes.password = password;

    const { error: authError } = await supabase.auth.updateUser(changes, { emailRedirectTo: appUrl() });
    if (authError) {
      showAlert('Niet Opgeslagen', explain(authError));
      return;
    }
  }

  await sync();
  refreshCurrentUser();
  updateProfileUI();
  toggleProfileModal();
  if (emailChanged) {
    showAlert('Bevestig Je Nieuwe Adres', 'Je e-mailadres wijzigt pas nadat je de link in de mail hebt aangeklikt. Kijk ook in de mailbox van je oude adres.');
  }
}

export async function linkCoachByCode() {
  const code = value('inputCoachCode').toUpperCase();
  if (!code) return;

  const { data, error } = await supabase.rpc('link_coach', { code });
  if (error) {
    showAlert('Niet Gelukt', explain(error));
    return;
  }
  if (!data) {
    showAlert('Coach Niet Gevonden', 'Er is geen coach met deze ID. Controleer de code en probeer opnieuw.');
    return;
  }

  document.getElementById('inputCoachCode').value = '';
  await sync();
  fillProfileModal();
}

export function unlinkCoach() {
  showConfirm('Coach Verwijderen', 'Je coach kan je gegevens dan niet meer bekijken en je geplande sessies vervallen. Je schema\'s en workouts blijven staan.', confirmUnlinkCoach);
}

async function confirmUnlinkCoach() {
  const { error } = await supabase.rpc('unlink_coach');
  if (error) {
    showAlert('Niet Gelukt', explain(error));
    return;
  }
  await sync();
  fillProfileModal();
}
