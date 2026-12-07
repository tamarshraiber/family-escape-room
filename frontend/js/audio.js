/**
 * Sound settings shared by every page: two separate switches, one for the music
 * (with the effects and the clips' sound) and one for the narrator's voice.
 * Each choice is remembered in the browser.
 */

/** @param {string} storageKey */
function createSwitch(storageKey) {
  /** @type {Set<(muted: boolean) => void>} */
  const listeners = new Set();
  let muted = false;
  try {
    muted = localStorage.getItem(storageKey) === 'true';
  } catch {
    // storage can be blocked; sound simply starts on
  }

  return {
    isMuted: () => muted,
    setMuted(value) {
      muted = value;
      try {
        localStorage.setItem(storageKey, String(value));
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
