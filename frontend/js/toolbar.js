/**
 * The same row of buttons on every page: home, how to play, music, music volume, narrator, less motion and full screen.
 * Each page only says where the row goes and whether leaving needs a "yes".
 */

import { isMuted, isNarratorMuted, setMuted, setNarratorMuted } from './audio.js';
import { button } from './dom.js';
import { t } from './i18n.js';
import { isReducedMotion, setReducedMotion } from './motion.js';
import { openRules } from './rules.js';
import { createVolumeControl } from './volumeControl.js';

const HOME_PAGE = 'index.html';

/**
 * Text for screen readers and the bubble shown on hover (drawn by CSS from data-tip).
 * No `title`: the browser's own tooltip is slow to appear and would show a second time.
 */
export function describeButton(node, key) {
  node.setAttribute('aria-label', t(key));
  node.dataset.tip = t(key);
}

/**
 * @param {HTMLElement} container
 * @param {{ home?: boolean, confirmHome?: boolean, buttonClass?: string }} [options]
 *   home: show the home button (the home page itself has none);
 *   confirmHome: ask before leaving, because a running game's clock keeps going;
 *   buttonClass: the look of the buttons on this page.
 */
export function renderToolbar(container, { home = true, confirmHome = false, buttonClass = 'tool' } = {}) {
  const homeButton = button(buttonClass, '🏠', () => {
    if (!confirmHome || confirm(t('play.homeConfirm'))) location.href = HOME_PAGE;
  });
  const rulesButton = button(buttonClass, '📖', openRules);
  const muteButton = button(buttonClass, '', () => {
    setMuted(!isMuted());
    update();
  });
  const volume = createVolumeControl(buttonClass, () => update());
  const narratorButton = button(buttonClass, '', () => {
    setNarratorMuted(!isNarratorMuted());
    update();
  });
  const motionButton = button(buttonClass, '', () => {
    setReducedMotion(!isReducedMotion());
    update();
  });
  const fullscreenButton = button(buttonClass, '⛶', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  });

  function update() {
    muteButton.textContent = isMuted() ? '🔇' : '🎵';
    muteButton.setAttribute('aria-pressed', String(isMuted()));
    describeButton(muteButton, isMuted() ? 'toolbar.unmute' : 'toolbar.mute');
    describeButton(volume.button, 'toolbar.volume');
    volume.update();
    narratorButton.textContent = isNarratorMuted() ? '🤐' : '🗣️';
    narratorButton.setAttribute('aria-pressed', String(isNarratorMuted()));
    describeButton(narratorButton, isNarratorMuted() ? 'toolbar.narratorOn' : 'toolbar.narratorOff');
    motionButton.textContent = isReducedMotion() ? '🐢' : '✨';
    motionButton.setAttribute('aria-pressed', String(isReducedMotion()));
    describeButton(motionButton, isReducedMotion() ? 'toolbar.fullMotion' : 'toolbar.reduceMotion');
    describeButton(homeButton, 'toolbar.home');
    describeButton(rulesButton, 'toolbar.rules');
    describeButton(fullscreenButton, document.fullscreenElement ? 'toolbar.exitFullscreen' : 'toolbar.fullscreen');
  }

  // Esc also leaves full screen, so the button's explanation follows the browser, not only the clicks.
  document.addEventListener('fullscreenchange', update);
  update();
  container.replaceChildren(...(home ? [homeButton] : []), rulesButton, muteButton, volume.element, narratorButton, motionButton, fullscreenButton);
}
