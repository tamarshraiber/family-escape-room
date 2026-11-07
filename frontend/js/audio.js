/**
 * Sound settings shared by every page. For now it only holds the mute switch,
 * which the scene player obeys; real sound effects and music will use the same switch.
 */

const MUTE_STORAGE_KEY = 'muted';

/** @type {Set<(muted: boolean) => void>} */
const listeners = new Set();

function readSaved() {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false; // storage can be blocked; sound simply starts on
  }
}

let muted = readSaved();

export const isMuted = () => muted;

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, String(value));
  } catch {
    // ignore: remembering the choice is only a convenience
  }
  for (const listener of listeners) listener(muted);
}

/** @returns {() => void} a function that stops listening */
export function onMuteChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
