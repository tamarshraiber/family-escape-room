/**
 * The picture behind the whole play screen. It shows a clip frozen on its first
 * frame (the stalled ride) and later plays that same clip, so the ride comes
 * alive with no visible jump. A new file fades in over the old one. A missing
 * file leaves the painted night sky from the stylesheet.
 */

import { isMuted, onMuteChange } from './audio.js';
import { element, reducedMotion } from './dom.js';
import { setVideoSource } from './videoSource.js';
import { DUCKED_VOLUME, isSpeaking, onSpeakingChange } from './speech.js';

const FADE_MS = 700;

/**
 * @param {HTMLElement} root
 * @param {(path: string) => string} urlOf  Turns a story's relative media path into an address.
 */
export function createBackdrop(root, urlOf) {
  /** @type {{ path: string, node: HTMLVideoElement | HTMLImageElement, failed: boolean } | null} */
  let current = null;
  /** Cancels the listeners of the playback in progress. */
  let playback = new AbortController();

  onMuteChange((muted) => {
    if (current?.node instanceof HTMLVideoElement) current.node.muted = muted;
  });

  // The clip keeps its own sound, but steps back while the narrator speaks.
  const clipVolume = () => (isSpeaking() ? DUCKED_VOLUME : 1);
  onSpeakingChange(() => {
    if (current?.node instanceof HTMLVideoElement) current.node.volume = clipVolume();
  });

  function clear() {
    current = null;
    root.replaceChildren();
    root.dataset.empty = 'true';
  }

  /** Makes `media` the shown file; the same file is kept as it is. */
  function load(media) {
    if (current?.path === media.path) return current;
    const isVideo = media.type === 'video';
    const node = isVideo ? element('video') : element('img');
    const entry = { path: media.path, node, failed: false };
    const url = urlOf(media.path);
    // Before any other "error" listener: a blocked partial request is retried as a whole download.
    if (isVideo) setVideoSource(node, url);
    if (isVideo) {
      node.playsInline = true;
      node.preload = 'auto';
      node.muted = isMuted();
      node.volume = clipVolume();
    } else {
      node.alt = '';
    }
    const older = [...root.children];
    const reveal = () => {
      node.classList.add('visible');
      setTimeout(() => older.forEach((child) => child.remove()), FADE_MS);
    };
    node.addEventListener(isVideo ? 'loadeddata' : 'load', reveal, { once: true });
    node.addEventListener('error', () => {
      entry.failed = true;
      node.remove();
      older.forEach((child) => child.remove());
      if (current === entry) root.dataset.empty = 'true';
    }, { once: true });
    if (!isVideo) node.src = url;
    root.append(node);
    root.dataset.empty = 'false';
    current = entry;
    return entry;
  }

  /** Freezes a clip on its first frame (or shows an image). Without media, the night sky. */
  function showStill(media) {
    playback.abort();
    if (!media) {
      clear();
      return;
    }
    const { node } = load(media);
    if (node instanceof HTMLVideoElement) {
      node.pause();
      if (node.currentTime > 0) node.currentTime = 0;
    }
    node.style.setProperty('--brightness', String(media.stillBrightness ?? 1));
  }

  /**
   * Plays the clips one after the other and stays on the last frame.
   * @param {{ type: string, path: string }[]} list
   * @param {object} events
   * @param {(played: boolean) => void} events.onEnd       Nothing more will move. `played`: at least one clip
   *   really ran to its end (false when every file was missing, so there was nothing to watch).
   * @param {(seconds: number) => void} [events.onTime]    How far into the running clip we are.
   * @param {(start: () => void) => void} events.onBlocked Playing needs a tap (reduced motion, or the browser refused).
   */
  function play(list, { onEnd, onTime, onBlocked }) {
    playback.abort();
    playback = new AbortController();
    const { signal } = playback;
    let ended = false;
    let played = false;

    const end = () => {
      if (ended || signal.aborted) return;
      ended = true;
      onEnd(played);
    };

    function playFrom(index, autoplay) {
      const media = list[index];
      if (!media) {
        end();
        return;
      }
      const entry = load(media);
      entry.node.style.setProperty('--brightness', '1');
      const next = () => playFrom(index + 1, true);
      if (entry.failed) {
        next();
        return;
      }
      entry.node.addEventListener('error', next, { once: true, signal });
      if (!(entry.node instanceof HTMLVideoElement)) {
        next();
        return;
      }
      const video = entry.node;
      video.addEventListener('timeupdate', () => onTime?.(video.currentTime), { signal });
      video.addEventListener('ended', () => {
        played = true;
        next();
      }, { once: true, signal });
      const start = () => video.play().catch(() => {
        // Browsers refuse sound without a tap (for example after reloading the page): try silently.
        if (signal.aborted) return;
        video.muted = true;
        video.play().catch(() => onBlocked(start));
      });
      if (autoplay) start();
      else onBlocked(start);
    }

    if (list.length === 0) queueMicrotask(end);
    else playFrom(0, !reducedMotion());
  }

  clear();
  return { showStill, play };
}
