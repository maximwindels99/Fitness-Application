// ==========================================================================
// SCHERM AAN HOUDEN
// Voorkomt dat de telefoon vergrendelt zolang de workout-timer loopt.
// Toestellen die dit niet ondersteunen, vergrendelen gewoon zoals anders.
// ==========================================================================

let wanted = false;
let lock = null;

export function keepScreenOn() {
  wanted = true;
  request();
}

export function allowScreenOff() {
  wanted = false;
  lock?.release();
  lock = null;
}

async function request() {
  if (!navigator.wakeLock || lock || document.hidden) return;
  try {
    const newLock = await navigator.wakeLock.request('screen');
    if (!wanted || lock) {
      newLock.release();
      return;
    }
    lock = newLock;
    lock.addEventListener('release', () => { if (lock === newLock) lock = null; });
  } catch {
    // Bijvoorbeeld geweigerd bij een bijna lege batterij
  }
}

// Het toestel laat het scherm weer los zodra je naar een andere app gaat
document.addEventListener('visibilitychange', () => { if (wanted) request(); });
