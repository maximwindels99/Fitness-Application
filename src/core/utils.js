// ==========================================================================
// UTILS MODULE
// Datumformattering, ID generatie en 1RM Brzycki formule (< 200 regels)
// ==========================================================================

/**
 * Genereert een unieke ID string op basis van timestamp en willekeurige tekens.
 */
export function generateUniqueId() {
  return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// Boven dit aantal wordt de formule onbetrouwbaar (en vanaf 37 herhalingen negatief)
const MAX_REPS_FOR_1RM = 12;

/**
 * Berekent het geschatte 1Rep Max (1RM) via de Brzycki-formule: Weight / (1.0278 - 0.0278 * Reps)
 * @param {number} weight - Gewicht in kg
 * @param {number} reps - Aantal herhalingen
 * @returns {number} Geschat 1RM afgerond op 1 decimaal, of 0 als er geen betrouwbare schatting is
 */
export function calculate1RM(weight, reps) {
  const w = parseFloat(weight) || 0;
  const r = parseInt(reps) || 0;
  
  if (w <= 0 || r <= 0 || r > MAX_REPS_FOR_1RM) return 0;
  if (r === 1) return w;

  const oneRm = w / (1.0278 - (0.0278 * r));
  return Math.round(oneRm * 10) / 10;
}

/**
 * Houdt enkel de afgevinkte sets over, met getallen in plaats van ingevulde tekst.
 * Oefeningen zonder afgevinkte sets vallen weg, tenzij er een notitie bij staat.
 */
export function keepCompletedSets(exercises) {
  return exercises
    .map(ex => ({
      ...ex,
      sets: ex.sets.filter(s => s.completed).map(s => ({
        weight: parseFloat(s.weight) || 0,
        reps: parseInt(s.reps) || 0,
        completed: true
      }))
    }))
    .filter(ex => ex.sets.length > 0 || ex.note);
}

/**
 * Toont een set als "62,5kg × 8", of als "20 reps" wanneer er geen gewicht is.
 */
export function formatSet({ weight, reps }) {
  return weight > 0 ? `${weight.toLocaleString('nl-NL')}kg × ${reps}` : `${reps} reps`;
}

/**
 * Formatteert seconden naar MM:SS string voor de live workout timer.
 */
export function formatTimerTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * De datum als YYYY-MM-DD in de tijdzone van het toestel (toISOString geeft UTC,
 * en dat is 's nachts nog de vorige dag).
 */
export function toLocalISODate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Splitst sessies in komende (eerstvolgende eerst) en voorbije (recentste eerst).
 */
export function splitSessions(sessions, today = toLocalISODate()) {
  const key = (s) => `${s.date}T${s.time}`;
  const sorted = [...sessions].sort((a, b) => key(a).localeCompare(key(b)));
  return {
    upcoming: sorted.filter(s => s.date >= today),
    past: sorted.filter(s => s.date < today).reverse()
  };
}

/**
 * Formatteert een ISO datumstring (YYYY-MM-DD) naar DD-MM.
 */
export function formatDateDDMM(dateString) {
  if (!dateString) return '';
  const parts = dateString.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}`;
  }
  return dateString;
}

/**
 * Formatteert een ISO datumstring (YYYY-MM-DD) naar DD-MM-YY.
 */
export function formatDateShortYY(dateString) {
  if (!dateString) return '';
  const parts = dateString.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0].slice(-2)}`;
  }
  return dateString;
}

/**
 * Maakt ingevoerde tekst veilig om binnen innerHTML te tonen.
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Laat enkel gewone weblinks door (geen javascript: of andere schema's).
 */
export function safeUrl(url) {
  return /^https?:\/\//i.test(String(url ?? '').trim()) ? escapeHtml(url.trim()) : '#';
}
