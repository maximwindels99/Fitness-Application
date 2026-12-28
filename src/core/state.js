// ==========================================================================
// STATE MODULE
// Centrale reactieve applicatie-state (< 200 regels)
// ==========================================================================

export const state = {
  // Gebruiker & Rol
  currentUser: null,
  selectedClientEmail: null,

  // Actieve Live Workout (Client)
  activeWorkout: {
    template: null,
    templateId: null,
    timerSeconds: 0,
    intervalId: null,
    isTimerRunning: false,
    baseSeconds: 0,
    runningSince: null
  },

  // Coach Historie
  currentCoachHistoryLimit: 3,

  // Agenda Modus
  showAgendaHistory: false
};

/**
 * Reset de staat van een actieve workout.
 */
export function resetActiveWorkoutState() {
  if (state.activeWorkout.intervalId) {
    clearInterval(state.activeWorkout.intervalId);
  }

  state.activeWorkout = {
    template: null,
    templateId: null,
    timerSeconds: 0,
    intervalId: null,
    isTimerRunning: false,
    baseSeconds: 0,
    runningSince: null
  };
}
