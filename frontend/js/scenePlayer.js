/**
 * One cinematic moment (intro, arrival, departure, ending): the story lines and
 * buttons over the backdrop. The text shows and is read while the clip plays,
 * and when the clip ends the game moves on by itself, as soon as the narrator is done reading. At a ride's
 * arrival the button stays for a silent reader, and with the narrator the puzzle starts by itself after the reading. Everything is skippable, obeys the
 * mute switch, and with reduced motion a clip does not start by itself. A scene
 * without media (or whose files cannot be loaded) shows its text over the night
 * sky with a continue button, since there was no clip to watch while reading.
 */

import { isNarratorMuted } from './audio.js';
import { button, element } from './dom.js';
import { t } from './i18n.js';
import { showClueCard } from './clueCard.js';
import { storyLines } from './storyLines.js';
import { isSpeaking, onSpeakingChange, stopSpeaking } from './speech.js';

/**
 * How each moment behaves.
 * - arrival: the ride stands still; one button starts the puzzles.
 * - intro / departure / ending: the clips play under the text; skipping leaves the scene.
 */
/** Over a playing clip the text clears this long after the narrator reads its last line, so the picture is left alone. */
const HIDE_TEXT_AFTER_NARRATION_MS = 500;

const STYLES = {
  arrival: { still: true, button: 'play.begin' },
  intro: {},
  departure: {},
  ending: {},
};

/**
 * @param {HTMLElement} container
 * @param {ReturnType<import('./backdrop.js').createBackdrop>} backdrop
 * @param {object} options
 * @param {keyof typeof STYLES} options.phase
 * @param {{ text: string, media: any[] }} options.scene
 * @param {any} [options.still]   What the backdrop shows behind an arrival.
 * @param {() => void} options.onDone
 */
export function playScene(container, backdrop, { phase, scene, still, onDone }) {
  const style = STYLES[phase];
  const story = storyLines(scene.text, scene.lineStarts);
  const extra = element('div', 'scene-extra');
  const action = button('primary');
  const box = element('div', 'story-card', [story.node, element('div', 'board-actions', [extra, action])]);
  container.replaceChildren(box);

  let finished = false;
  const putCardAway = scene.card ? showClueCard(scene.card, document.getElementById('map-button')) : () => {};
  /** Stops waiting for the narrator, if the scene is waiting for it. */
  let stopWaiting = () => {};
  let hideTimer;
  let stopHidingText = () => {};

  function leave() {
    if (finished) return;
    finished = true;
    stopWaiting();
    stopHidingText();
    clearTimeout(hideTimer);
    story.stop();
    putCardAway();
    action.disabled = true;
    stopSpeaking(); // a skipped moment stops talking too
    onDone();
  }

  /** The clip is over: move on at once, or as soon as the narrator finishes reading. */
  function leaveWhenQuiet() {
    if (!isSpeaking()) {
      leave();
      return;
    }
    stopWaiting = onSpeakingChange((speaking) => { if (!speaking) leave(); });
  }

  /** Nothing was watched (no clip, or a still): the family reads at its own pace and taps on. */
  function showContinue() {
    extra.replaceChildren();
    action.textContent = t(style.button ?? 'play.continue');
    action.focus({ preventScroll: true });
  }

  action.addEventListener('click', leave);
  story.start();

  if (style.still) {
    backdrop.showStill(still);
    showContinue();
    // The button stays for a silent reader; when the narrator reads, the puzzle starts by itself once it is done.
    stopWaiting = onSpeakingChange((speaking) => { if (!speaking && !isNarratorMuted()) leave(); });
    return;
  }
  stopHidingText = onSpeakingChange((speaking) => {
    if (speaking || !story.atEnd()) return;
    hideTimer = setTimeout(story.hide, HIDE_TEXT_AFTER_NARRATION_MS);
  });
  action.textContent = t('scene.skip');
  action.focus({ preventScroll: true });
  backdrop.play(scene.media, {
    onTime: story.reach,
    onEnd(played) {
      story.reach(Infinity); // no more clip to wait for
      if (played) leaveWhenQuiet();
      else showContinue();
    },
    onBlocked(start) {
      extra.replaceChildren(button('quiet', `▶ ${t('scene.play')}`, () => {
        extra.replaceChildren();
        start();
      }));
    },
  });
}
