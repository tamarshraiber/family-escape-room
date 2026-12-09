/**
 * The story's text like a picture book: one line (a short paragraph) at a time,
 * so it does not hide the picture. The line follows the narrator; while nobody
 * reads, the lines turn by themselves at a reading pace. A tap turns the page.
 * A line may be held back until a moment of the clip (the lights going out).
 */

import { element, ownDirection } from './dom.js';
import { readInTurn } from './readAlong.js';
import { richText } from './richText.js';
import { isSpeaking, onSpeakingChange } from './speech.js';

/** Reading time of a silent line: a minimum, and more for every word. */
const BASE_MS = 2500;
const MS_PER_WORD = 450;

/**
 * @param {string} text  Lines are separated by line breaks.
 * @param {number[]} [lineStarts]  The clip second each line waits for, from the first line.
 * @returns {{ node: HTMLElement, start: () => void, reach: (seconds: number) => void, atEnd: () => boolean, hide: () => void, stop: () => void }}
 */
export function storyLines(text, lineStarts = []) {
  const lines = text.split('\n').filter(Boolean).map((line) => ownDirection(element('p', 'story-line', richText(line))));
  const node = element('div', 'scene-text', lines);
  let current = 0;
  /** How many lines may be shown so far; the rest wait for their moment. */
  let open = openAt(0);
  let timer;
  let stopListening = () => {};

  function openAt(seconds) {
    const held = lineStarts.findIndex((start) => start > seconds);
    return held === -1 ? lines.length : Math.min(held, lines.length);
  }

  /** Shows and reads the open lines from `from` on. */
  function readFrom(from) {
    show(from);
    readInTurn(lines.slice(from, open), (index) => show(from + index));
    schedule();
  }

  function show(index) {
    current = index;
    lines.forEach((line, i) => { line.hidden = i !== current; });
  }

  /** Waits a reading time and turns to the next line, unless the narrator is leading. */
  function schedule() {
    clearTimeout(timer);
    if (isSpeaking() || current >= open - 1) return;
    const words = lines[current].textContent.split(/\s+/).length;
    timer = setTimeout(() => {
      show(current + 1);
      schedule();
    }, BASE_MS + words * MS_PER_WORD);
  }

  node.addEventListener('click', () => {
    show((current + 1) % open);
    schedule();
  });
  show(0);

  return {
    node,
    start() {
      stopListening = onSpeakingChange(schedule);
      readFrom(0);
    },
    reach(seconds) {
      const next = openAt(seconds);
      if (next <= open) return;
      const from = open;
      open = next;
      readFrom(from);
    },
    /** True once every line has been released and the last one is the one on show. */
    atEnd: () => open === lines.length && current === lines.length - 1,
    hide() {
      node.hidden = true;
    },
    stop() {
      stopListening();
      clearTimeout(timer);
    },
  };
}
