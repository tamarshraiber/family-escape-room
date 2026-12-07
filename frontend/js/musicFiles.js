/**
 * The game's music files: one looping track at a time, chosen by the screen.
 * It obeys the music button and steps back while the narrator speaks. A browser
 * only plays sound after a click, so a refused track starts at the next one.
 */

import { isMuted, onMuteChange } from './audio.js';
import { DUCKED_VOLUME, isSpeaking, onSpeakingChange } from './speech.js';

const VOLUME = 0.25;

const player = new Audio();
player.loop = true;
let currentUrl = '';

const level = () => VOLUME * (isSpeaking() ? DUCKED_VOLUME : 1);

function resume() {
  if (!currentUrl || isMuted() || !player.paused) return;
  player.volume = level();
  player.play().catch(() => {}); // refused until a click, or the file is missing: the game goes on quietly
}

/** Plays this track in a loop; the same track just goes on. No address means silence. */
export function playTrack(url = '') {
  if (url !== currentUrl) {
    currentUrl = url;
    player.pause();
    if (url) player.src = url;
  }
  resume();
}

document.addEventListener('pointerdown', resume);
onMuteChange((muted) => (muted ? player.pause() : resume()));
onSpeakingChange(() => { player.volume = level(); });
