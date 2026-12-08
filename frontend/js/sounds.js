/**
 * Sound effects and quiet background music, made by the browser's own synthesizer,
 * so the game needs no sound files. Everything obeys the mute button (audio.js).
 * A browser only plays sound after someone has clicked the page; until then the
 * sounds are simply silent.
 */

import { DEFAULT_MUSIC_VOLUME, getMusicVolume, isMuted, onMusicVolumeChange, onMuteChange } from './audio.js';
import { DUCKED_VOLUME, isSpeaking, onSpeakingChange } from './speech.js';

const MASTER_VOLUME = 0.5;
const MUSIC_VOLUME = 0.045;
/** How quickly the music fades down and back up around the narrator's words. */
const DUCK_SECONDS = 0.25;
/** How far ahead the music is scheduled, and how often the scheduler wakes up. */
const LOOKAHEAD_SECONDS = 0.5;
const SCHEDULER_MS = 120;
const NOTES_PER_BAR = 4;
const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_NAME = /^([A-G])(#?)(\d)$/;
const REST = '-';

let context = null;
let master = null;
/** The music has its own volume knob, so it can step back while the narrator speaks. */
let musicBus = null;

const musicLevel = () => (getMusicVolume() / DEFAULT_MUSIC_VOLUME) * (isSpeaking() ? DUCKED_VOLUME : 1);

function audio() {
  if (!context) {
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return null;
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(context.destination);
    musicBus = context.createGain();
    musicBus.gain.value = musicLevel();
    musicBus.connect(master);
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

// The first click anywhere wakes the sound up (browsers keep it asleep until then).
document.addEventListener('pointerdown', () => { if (context?.state === 'suspended') context.resume().catch(() => {}); });

/** @param {string} name like "C5" or "F#4" */
export function frequencyOf(name) {
  const match = NOTE_NAME.exec(name);
  if (!match) return null;
  const midi = 12 * (Number(match[3]) + 1) + SEMITONES[match[1]] + (match[2] ? 1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * One note with a soft start and a fading end.
 * @param {{ freq: number, at?: number, start?: number, length?: number, wave?: OscillatorType, volume?: number, slideTo?: number, music?: boolean }} note
 */
function tone({ freq, at, start = 0, length = 0.15, wave = 'sine', volume = 0.2, slideTo, music = false }) {
  const ac = audio();
  if (!ac) return;
  const time = (at ?? ac.currentTime) + start;
  const oscillator = ac.createOscillator();
  const gain = ac.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(freq, time);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, time + length);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
  oscillator.connect(gain).connect(music ? musicBus : master);
  oscillator.start(time);
  oscillator.stop(time + length + 0.05);
}

/** A soft rushing sound, like something flying past. */
function whoosh(length = 0.35, volume = 0.12) {
  const ac = audio();
  if (!ac) return;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * length), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(400, ac.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2400, ac.currentTime + length);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(volume, ac.currentTime + length / 3);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + length);
  source.connect(filter).connect(gain).connect(master);
  source.start();
}

const arpeggio = (freqs, gap, options) => freqs.forEach((freq, i) => tone({ freq, start: i * gap, ...options }));

const SOUNDS = {
  /** a tap on something in the picture */
  tap: () => tone({ freq: 880, length: 0.07, wave: 'triangle', volume: 0.1 }),
  /** one notch of a ring, a switch, a lever */
  click: () => tone({ freq: 1900, length: 0.035, wave: 'square', volume: 0.04 }),
  /** a lamp flips */
  flip: () => tone({ freq: 620, slideTo: 940, length: 0.09, wave: 'triangle', volume: 0.1 }),
  /** something flies into the bag */
  pick: () => { whoosh(0.3, 0.08); arpeggio([660, 990], 0.08, { length: 0.14, wave: 'triangle', volume: 0.14 }); },
  /** a new line in the notebook */
  found: () => arpeggio([784, 988, 1175, 1568], 0.06, { length: 0.35, volume: 0.09 }),
  /** a lock creaks open and rings */
  unlock: () => {
    tone({ freq: 150, slideTo: 95, length: 0.22, wave: 'sawtooth', volume: 0.035 });
    arpeggio([1046, 1318, 1568], 0.08, { start: 0.18, length: 0.4, volume: 0.12 });
  },
  /** "not yet": low and gentle, never scary */
  wrong: () => { tone({ freq: 330, slideTo: 247, length: 0.28, volume: 0.13 }); tone({ freq: 262, slideTo: 196, start: 0.16, length: 0.3, volume: 0.1 }); },
  /** the ride wakes up */
  win: () => {
    arpeggio([523, 659, 784, 1046, 1318, 1568], 0.09, { length: 0.5, wave: 'triangle', volume: 0.13 });
    [523, 659, 784, 1046].forEach((freq) => tone({ freq, start: 0.62, length: 1.4, volume: 0.07 }));
  },
  /** "the team needs you!" */
  call: () => {
    arpeggio([392, 523, 659, 784], 0.11, { length: 0.25, wave: 'triangle', volume: 0.14 });
    tone({ freq: 1046, start: 0.46, length: 0.8, wave: 'triangle', volume: 0.12 });
  },
  /** the lights flicker and the ride sighs to a stop */
  flicker: () => {
    tone({ freq: 70, length: 0.12, wave: 'square', volume: 0.04 });
    tone({ freq: 70, start: 0.25, length: 0.12, wave: 'square', volume: 0.04 });
    tone({ freq: 220, slideTo: 55, start: 0.45, length: 0.9, wave: 'sawtooth', volume: 0.03 });
  },
  /** the cart rolls along the track */
  ride: () => arpeggio([196, 220, 247, 262, 294, 330, 349, 392], 0.18, { length: 0.16, wave: 'square', volume: 0.025 }),
  whoosh: () => whoosh(),
};

/** @param {keyof typeof SOUNDS} name */
export function playSound(name) {
  if (isMuted()) return;
  SOUNDS[name]?.();
}

// ---- background music ------------------------------------------------------------

/** @type {{ notes: string[], beatsPerMinute: number, wave?: OscillatorType } | null} */
let tune = null;
let timer = null;

function pauseMusic() {
  clearInterval(timer);
  timer = null;
}

function playTune() {
  const ac = audio();
  if (!ac || !tune || timer) return;
  const beat = 60 / tune.beatsPerMinute;
  let nextTime = ac.currentTime + 0.1;
  let index = 0;
  timer = setInterval(() => {
    while (nextTime < ac.currentTime + LOOKAHEAD_SECONDS) {
      const name = tune.notes[index % tune.notes.length];
      const freq = name === REST ? null : frequencyOf(name);
      if (freq) {
        tone({ freq, at: nextTime, length: beat * 0.9, wave: tune.wave ?? 'sine', volume: MUSIC_VOLUME, music: true });
        // A low note on every bar's first beat gives the tune a floor.
        if (index % NOTES_PER_BAR === 0) tone({ freq: freq / 4, at: nextTime, length: beat * 2.5, volume: MUSIC_VOLUME * 0.9, music: true });
      }
      nextTime += beat;
      index += 1;
    }
  }, SCHEDULER_MS);
}

/** A game with music files plays those instead of the synthesizer's tunes. */
let hasMusicFiles = false;
export function useMusicFiles(value) {
  hasMusicFiles = value;
}

/** Starts a ride's tune in a loop (replacing any other). */
export function startMusic(newTune) {
  pauseMusic();
  tune = hasMusicFiles ? null : newTune ?? null;
  if (!isMuted()) playTune();
}

export function stopMusic() {
  pauseMusic();
  tune = null;
}

onMuteChange((muted) => (muted ? pauseMusic() : playTune()));

function applyMusicLevel() {
  if (!context) return; // no sound has been made yet; the music will start at the right level
  musicBus.gain.setTargetAtTime(musicLevel(), context.currentTime, DUCK_SECONDS / 3);
}

onSpeakingChange(applyMusicLevel);
onMusicVolumeChange(applyMusicLevel);
