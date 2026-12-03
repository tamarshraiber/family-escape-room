/**
 * The "less motion" switch shared by every page. It starts from the computer's own
 * setting, and a press on the toolbar button overrides it and is remembered. The
 * page's <html> gets data-motion="reduce" or "full", so the CSS calms animations
 * from that one attribute instead of from the computer's setting.
 */

const MOTION_STORAGE_KEY = 'reducedMotion';

function readSaved() {
  try {
    const saved = localStorage.getItem(MOTION_STORAGE_KEY);
    return saved === null ? null : saved === 'true';
  } catch {
    return null; // storage can be blocked; the computer's setting is used
  }
}

let reduced = readSaved() ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function apply() {
  document.documentElement.dataset.motion = reduced ? 'reduce' : 'full';
}

apply();

export const isReducedMotion = () => reduced;

/** @param {boolean} value */
export function setReducedMotion(value) {
  reduced = value;
  try {
    localStorage.setItem(MOTION_STORAGE_KEY, String(value));
  } catch {
    // ignore: remembering the choice is only a convenience
  }
  apply();
}
