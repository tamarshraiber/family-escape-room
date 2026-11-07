/**
 * Plays one cinematic moment (intro, arrival, departure, ending). The owner's
 * clips and images are not here yet, so a scene without media, or whose file
 * cannot be loaded, shows a placeholder card with the story text; dropping a
 * real file at the story's media path replaces it with no code change.
 * Everything is skippable, obeys the mute switch, and with reduced motion a
 * clip does not start by itself.
 */

import { BACKEND_URL } from '../config.js';
import { isMuted, onMuteChange } from './audio.js';
import { t } from './i18n.js';
import { mediaUrl } from './media.js';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {HTMLElement} container
 * @param {{ text: string, media?: { type: 'video' | 'image', path: string } }} scene
 * @param {{ mediaBaseUrl: string, onDone: () => void }} options
 * @returns {() => void} cleanup: call it before drawing something else
 */
export function playScene(container, scene, { mediaBaseUrl, onDone }) {
  const frame = document.createElement('div');
  frame.className = 'scene-frame';
  const caption = document.createElement('p');
  caption.className = 'scene-caption';
  caption.textContent = scene.text;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button';

  let finished = false;
  let stopWatchingMute = () => {};

  function showPlaceholder() {
    stopWatchingMute();
    const card = document.createElement('div');
    card.className = 'scene-placeholder';
    card.textContent = t('scene.placeholder');
    frame.replaceChildren(card);
    button.textContent = t('play.continue');
  }

  function showMedia(media) {
    const source = mediaUrl(BACKEND_URL, mediaBaseUrl, media.path);
    if (media.type === 'image') {
      const image = document.createElement('img');
      image.alt = '';
      image.addEventListener('error', showPlaceholder);
      image.src = source;
      frame.replaceChildren(image);
      button.textContent = t('play.continue');
      return;
    }
    const video = document.createElement('video');
    video.playsInline = true;
    video.muted = isMuted();
    stopWatchingMute = onMuteChange((muted) => { video.muted = muted; });
    video.addEventListener('error', showPlaceholder);
    video.addEventListener('ended', () => { button.textContent = t('play.continue'); });
    video.src = source;
    frame.replaceChildren(video);
    button.textContent = t('scene.skip');
    if (reducedMotion()) {
      video.controls = true; // no autoplay: the viewer starts it if they want
    } else {
      video.play().catch(() => { video.controls = true; });
    }
  }

  button.addEventListener('click', () => {
    if (finished) return;
    finished = true;
    button.disabled = true;
    onDone();
  });

  if (scene.media) showMedia(scene.media);
  else showPlaceholder();

  container.replaceChildren(frame, caption, button);
  button.focus();
  return () => {
    stopWatchingMute();
    frame.querySelector('video')?.pause();
  };
}
