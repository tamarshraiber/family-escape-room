/**
 * The toolbar's volume button: it opens a small box with a 0-100 slider for the
 * music. A click anywhere else, or Esc, closes it. While the music is muted the
 * slider shows 0, and dragging it up turns the music back on.
 */

import { getMusicVolume, isMuted, MAX_MUSIC_VOLUME, setMusicVolume, setMuted } from './audio.js';
import { button, element } from './dom.js';
import { t } from './i18n.js';

/**
 * @param {string} buttonClass  The look of the buttons on this page.
 * @param {() => void} onUnmute  Lets the toolbar redraw its music button.
 * @returns {{ element: HTMLElement, button: HTMLElement, update: () => void }}
 */
export function createVolumeControl(buttonClass, onUnmute) {
  const slider = document.createElement('input');
  slider.className = 'volume-slider';
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(MAX_MUSIC_VOLUME);
  const number = document.createElement('output');
  number.className = 'volume-number';
  const panel = element('div', 'volume-panel');
  panel.append(slider, number);
  panel.hidden = true;

  const openButton = button(buttonClass, '🎚️', () => toggle(panel.hidden));
  openButton.setAttribute('aria-expanded', 'false');
  const wrapper = element('div', 'volume-control');
  wrapper.append(openButton, panel);

  function show() {
    slider.value = String(isMuted() ? 0 : getMusicVolume());
    number.textContent = slider.value;
    slider.setAttribute('aria-label', t('toolbar.volume'));
  }

  const closeOutside = (event) => { if (!wrapper.contains(event.target)) toggle(false); };
  const closeOnEscape = (event) => { if (event.key === 'Escape') toggle(false); };

  function toggle(open) {
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
    const listen = open ? 'addEventListener' : 'removeEventListener';
    document[listen]('pointerdown', closeOutside);
    document[listen]('keydown', closeOnEscape);
    if (open) show();
  }

  slider.addEventListener('input', () => {
    setMusicVolume(Number(slider.value));
    number.textContent = slider.value;
    if (isMuted() && Number(slider.value) > 0) {
      setMuted(false);
      onUnmute();
    }
  });

  return { element: wrapper, button: openButton, update: show };
}
