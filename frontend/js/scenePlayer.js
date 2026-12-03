/**
 * One cinematic moment (intro, arrival, departure, ending): the caption and
 * buttons over the backdrop. Everything is skippable, obeys the mute switch,
 * and with reduced motion a clip does not start by itself. A scene without
 * media (or whose file cannot be loaded) shows its text over the night sky.
 */

import { button, element, ownDirection } from './dom.js';
import { t } from './i18n.js';
import { richText } from './richText.js';
import { readAloud } from './readAlong.js';
import { stopSpeaking } from './speech.js';

/**
 * How each moment behaves.
 * - arrival: the ride stands still; one button starts the puzzles.
 * - intro: the story is told while the clips play; skipping leaves the scene.
 * - departure / ending: the clip plays alone; skipping jumps to its end, where the text appears.
 */
const STYLES = {
  arrival: { still: true, button: 'play.begin' },
  intro: { skipLeaves: true },
  departure: { revealAtEnd: true, cardClass: 'reward' },
  ending: { revealAtEnd: true },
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
  const caption = ownDirection(element('p', 'scene-text', richText(scene.text)));
  const extra = element('div', 'scene-extra');
  const action = button('primary');
  const box = element('div', 'panel scene-card', [caption, element('div', 'board-actions', [extra, action])]);
  if (style.cardClass) box.classList.add(style.cardClass);
  container.replaceChildren(box);

  let finished = false;
  let playing = !style.still;
  let controls = null;
  let textRead = false;

  /** The text is read once, when it first shows on the screen. */
  function readOnce() {
    if (textRead) return;
    textRead = true;
    readAloud(caption);
  }

  function leave() {
    if (finished) return;
    finished = true;
    action.disabled = true;
    stopSpeaking(); // a skipped moment stops talking too
    onDone();
  }

  function showEnd() {
    playing = false;
    extra.replaceChildren();
    box.classList.remove('hidden-text');
    readOnce();
    action.textContent = t(style.button ?? 'play.continue');
    action.focus({ preventScroll: true });
  }

  action.addEventListener('click', () => {
    if (playing && !style.skipLeaves) controls.skipToEnd();
    else leave();
  });

  if (style.still) {
    backdrop.showStill(still);
    showEnd();
    return;
  }
  action.textContent = t('scene.skip');
  if (style.revealAtEnd && scene.media.length > 0) box.classList.add('hidden-text');
  else readOnce(); // the story is told while the clips play
  action.focus({ preventScroll: true });
  controls = backdrop.play(scene.media, {
    onEnd: showEnd,
    onBlocked(start) {
      box.classList.remove('hidden-text');
      readOnce();
      extra.replaceChildren(button('quiet', `▶ ${t('scene.play')}`, () => {
        extra.replaceChildren();
        if (style.revealAtEnd) box.classList.add('hidden-text');
        start();
      }));
    },
  });
}
