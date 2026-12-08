/**
 * The narrator's voice: the browser's own speech, in the page's language.
 * It obeys its own on/off button, a new sentence stops the one before, and when the
 * computer has no voice for the language nothing is read (a Hebrew text in an
 * English voice would be gibberish). Others can listen for "speaking now" to
 * turn their own sound down meanwhile, and the caller of speak() can follow
 * which word is being read (see readAlong.js).
 */

import { isNarratorMuted, onNarratorMuteChange } from './audio.js';

/** How loud the music and the clips stay while the narrator speaks (1 = unchanged). */
export const DUCKED_VOLUME = 0.3;

/** Chrome stops a long text after about 15 seconds, so it is read sentence by sentence. */
const SENTENCE_END = /(?<=[.!?…:])\s+|\n+/gu;
/** Emoji are read out by name ("red heart"), so they are left out of the spoken text. */
const NOT_SPOKEN = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
/** Some voices give a word's start but not its length; the word then runs to the next space. */
const WORD = /\S+/u;
/** Old systems still name Hebrew by its former code. */
const LANGUAGE_ALIASES = { iw: 'he' };

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** @typedef {{ start: number, end: number }} Place  A part of the text, by character positions. */
/** @typedef {(place: Place | null) => void} Follower  Told what is being read now; null when it stops. */

/** @type {{ lang: string, rate?: number, pitch?: number } | null} */
let settings = null;
/** @type {SpeechSynthesisVoice | null} */
let voice = null;
/** Each new text gets a new number, so the events of an older one are ignored. */
let currentId = 0;
/** A text that arrived before the computer finished listing its voices. @type {{ text: string, onPlace?: Follower } | null} */
let waiting = null;
let speaking = false;
/** Whether this voice tells where each word starts; until it does, whole sentences are marked. */
let reportsWords = false;
/** @type {Follower | null} */
let follower = null;
/** The text of this moment, read again if the narrator is switched back on. @type {{ text: string, onPlace?: Follower } | null} */
let latest = null;

/** @type {Set<(speaking: boolean) => void>} */
const listeners = new Set();

function setSpeaking(value) {
  if (speaking === value) return;
  speaking = value;
  for (const listener of listeners) listener(speaking);
}

/** "he-IL", "he_IL" and "iw-IL" all become ["he", "il"]. */
function languageParts(code) {
  const [language, region = ''] = code.toLowerCase().replace('_', '-').split('-');
  return [LANGUAGE_ALIASES[language] ?? language, region];
}

/** The best voice for the language: the exact region first, then any voice of that language. */
function chooseVoice() {
  if (!synth || !settings) return null;
  const [language, region] = languageParts(settings.lang);
  const matching = synth.getVoices().filter((candidate) => languageParts(candidate.lang)[0] === language);
  return matching.find((candidate) => languageParts(candidate.lang)[1] === region) ?? matching[0] ?? null;
}

function voicesReady() {
  voice = chooseVoice();
  if (waiting !== null) {
    const { text, onPlace } = waiting;
    waiting = null;
    speak(text, onPlace);
  }
}

// Most browsers list their voices only a moment after the page opens.
synth?.addEventListener?.('voiceschanged', voicesReady);

/** Emoji become spaces rather than being cut out, so every position in the text stays where it was. */
const withoutEmoji = (text) => text.replace(NOT_SPOKEN, (match) => ' '.repeat(match.length));

/**
 * Where each sentence sits in the text, so the places a voice reports can be found in it again.
 * @param {string} text
 * @returns {Place[]}
 */
export function sentencesOf(text) {
  const clean = withoutEmoji(text);
  const sentences = [];
  let from = 0;
  for (const gap of [...clean.matchAll(SENTENCE_END), { index: clean.length, 0: '' }]) {
    const piece = clean.slice(from, gap.index);
    const start = from + (piece.length - piece.trimStart().length);
    const end = from + piece.trimEnd().length;
    if (end > start) sentences.push({ start, end });
    from = gap.index + gap[0].length;
  }
  return sentences;
}

/**
 * Sets the language the narrator speaks (from the locale file).
 * @param {{ lang: string, rate?: number, pitch?: number } | undefined} speech
 */
export function setSpeechLanguage(speech) {
  settings = speech ?? null;
  voice = chooseVoice();
}

/** Stops whatever is being read, for good: the moment it belongs to is over. */
export function stopSpeaking() {
  latest = null;
  silence();
}

function silence() {
  currentId += 1;
  waiting = null;
  synth?.cancel();
  setSpeaking(false);
  const last = follower;
  follower = null;
  last?.(null);
}

/**
 * Reads a text aloud, instead of anything still being read.
 * @param {string} text
 * @param {Follower} [onPlace]  Told which word is being read (or which sentence, when the voice does not report words).
 */
export function speak(text, onPlace) {
  silence();
  latest = { text, onPlace };
  if (!synth || !settings || isNarratorMuted()) return;
  const clean = withoutEmoji(text);
  const sentences = sentencesOf(text);
  if (sentences.length === 0) return;
  if (!voice) {
    // The list of voices may still be on its way; if it never brings one, the text is simply not read.
    if (synth.getVoices().length === 0) waiting = { text, onPlace };
    return;
  }
  const id = currentId;
  follower = onPlace ?? null;
  const show = (place) => { if (id === currentId) follower?.(place); };

  sentences.forEach((sentence, index) => {
    const spoken = clean.slice(sentence.start, sentence.end);
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = settings.rate ?? 1;
    utterance.pitch = settings.pitch ?? 1;
    utterance.addEventListener('start', () => {
      if (id !== currentId) return;
      setSpeaking(true);
      if (!reportsWords) show(sentence);
    });
    utterance.addEventListener('boundary', (event) => {
      if (event.name !== 'word') return;
      reportsWords = true;
      const length = event.charLength || (WORD.exec(spoken.slice(event.charIndex))?.[0].length ?? 0);
      if (length > 0) show({ start: sentence.start + event.charIndex, end: sentence.start + event.charIndex + length });
    });
    if (index === sentences.length - 1) {
      const finish = () => {
        if (id !== currentId) return;
        setSpeaking(false);
        show(null);
        follower = null;
      };
      utterance.addEventListener('end', finish);
      utterance.addEventListener('error', finish);
    }
    synth.speak(utterance);
  });
}

/** @returns {() => void} a function that stops listening */
export function onSpeakingChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isSpeaking = () => speaking;

onNarratorMuteChange((muted) => {
  if (muted) silence();
  else if (latest) speak(latest.text, latest.onPlace);
});
