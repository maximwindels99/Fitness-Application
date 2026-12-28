// ==========================================================================
// RUSTTIMER
// Telt af na een afgevinkte set. De gekozen rusttijd blijft op dit toestel bewaard.
// ==========================================================================

import { formatTimerTime } from '../core/utils.js';

const STORAGE_KEY = 'aqm_rest_seconds';
const DEFAULT_SECONDS = 90;
const MIN_SECONDS = 15;
const MAX_SECONDS = 600;
const DONE_MESSAGE_MS = 5000;

let endsAt = null;
let intervalId = null;
let hideId = null;
let audio = null;

const el = (id) => document.getElementById(id);
const clamp = (seconds) => Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, seconds));
const restSeconds = () => clamp(Number(localStorage.getItem(STORAGE_KEY)) || DEFAULT_SECONDS);

export function startRest() {
  stopRest();
  endsAt = Date.now() + restSeconds() * 1000;

  // Geluid mag van de browser enkel starten na een tik, dus nu al klaarzetten
  audio ??= window.AudioContext ? new AudioContext() : null;
  audio?.resume();

  el('restTimer').classList.remove('done');
  el('restTimer').style.display = 'flex';
  el('restMinusBtn').onclick = () => adjust(-15);
  el('restPlusBtn').onclick = () => adjust(15);
  el('restStopBtn').onclick = stopRest;

  // Vanuit de klok berekend, dus ook juist nadat het scherm uit stond
  intervalId = setInterval(tick, 250);
  tick();
}

export function stopRest() {
  clearInterval(intervalId);
  clearTimeout(hideId);
  endsAt = null;
  const bar = el('restTimer');
  if (bar) bar.style.display = 'none';
}

function adjust(change) {
  const before = restSeconds();
  const after = clamp(before + change);
  localStorage.setItem(STORAGE_KEY, after);
  if (endsAt) endsAt += (after - before) * 1000;
  if (endsAt) tick();
}

function tick() {
  const left = Math.ceil((endsAt - Date.now()) / 1000);
  if (left > 0) {
    el('restTimerText').innerText = `Rust ${formatTimerTime(left)}`;
    return;
  }

  clearInterval(intervalId);
  endsAt = null;
  el('restTimer').classList.add('done');
  el('restTimerText').innerText = 'Rust voorbij';
  navigator.vibrate?.([200, 100, 200]);
  beep();
  hideId = setTimeout(stopRest, DONE_MESSAGE_MS);
}

function beep() {
  if (audio?.state !== 'running') return;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = 880;
  volume.gain.setValueAtTime(0.2, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.5);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.5);
}
