/**
 * Sound settings shared by every page: two separate switches, one for the music
 * (with the effects and the clips' sound) and one for the narrator's voice.
 * The music also has a volume (0-100). A mute choice lasts only while the tab is open, so every
 * new visit starts with sound and narration on; the volume is remembered for good.
 */

/** @param {string} storageKey */
function createSwitch(storageKey) {
  /** @type {Set<(muted: boolean) => void>} */
  const listeners = new Set();
  let muted = false;
  try {
    muted = sessionStorage.getItem(storageKey) === 'true';
  } catch {
    // storage can be blocked; sound simply starts on
  }

  return {
    isMuted: () => muted,
    setMuted(value) {
      muted = value;
      try {
        sessionStorage.setItem(storageKey, String(value));
      } catch {
        // ignore: remembering the choice is only a convenience
      }
      for (const listener of listeners) listener(muted);
    },
    /** @returns {() => void} a function that stops listening */
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const { isMuted, setMuted, onChange: onMuteChange } = createSwitch('muted');
export const {
  isMuted: isNarratorMuted,
  setMuted: setNarratorMuted,
  onChange: onNarratorMuteChange,
} = createSwitch('narratorMuted');

/** The middle of the slider is the volume the game was tuned for, so there is room both ways. */
export const DEFAULT_MUSIC_VOLUME = 50;
export const MAX_MUSIC_VOLUME = 100;
const VOLUME_KEY = 'musicVolume';

/** @type {Set<(volume: number) => void>} */
const volumeListeners = new Set();
let musicVolume = DEFAULT_MUSIC_VOLUME;

const clampVolume = (value) => Math.min(MAX_MUSIC_VOLUME, Math.max(0, Math.round(value)));

try {
  const stored = localStorage.getItem(VOLUME_KEY);
  if (stored !== null && Number.isFinite(Number(stored))) musicVolume = clampVolume(Number(stored));
} catch {
  // storage can be blocked; the music starts at the default volume
}

export const getMusicVolume = () => musicVolume;

export function setMusicVolume(value) {
  musicVolume = clampVolume(value);
  try {
    localStorage.setItem(VOLUME_KEY, String(musicVolume));
  } catch {
    // ignore: remembering the choice is only a convenience
  }
  for (const listener of volumeListeners) listener(musicVolume);
}

export function onMusicVolumeChange(listener) {
  volumeListeners.add(listener);
  return () => volumeListeners.delete(listener);
}
