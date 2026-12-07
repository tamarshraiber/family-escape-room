/**
 * The story's text like a picture book: one line (a short paragraph) at a time,
 * so it does not hide the picture. The line follows the narrator; while nobody
 * reads, the lines turn by themselves at a reading pace. A tap turns the page.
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
 * @returns {{ node: HTMLElement, start: () => void, stop: () => void }}
 */
export function storyLines(text) {
  const lines = text.split('\n').filter(Boolean).map((line) => ownDirection(element('p', 'story-line', richText(line))));
  const node = element('div', 'scene-text', lines);
  let current = 0;
  let timer;
  let stopListening = () => {};

  function show(index) {
    current = index;
    lines.forEach((line, i) => { line.hidden = i !== current; });
  }

  /** Waits a reading time and turns to the next line, unless the narrator is leading. */
  function schedule() {
    clearTimeout(timer);
    if (isSpeaking() || current >= lines.length - 1) return;
    const words = lines[current].textContent.split(/\s+/).length;
    timer = setTimeout(() => {
      show(current + 1);
      schedule();
    }, BASE_MS + words * MS_PER_WORD);
  }

  node.addEventListener('click', () => {
    show((current + 1) % lines.length);
    schedule();
  });
  show(0);

  return {
    node,
    start() {
      stopListening = onSpeakingChange(schedule);
      readInTurn(lines, show);
      schedule();
    },
    stop() {
      stopListening();
      clearTimeout(timer);
    },
  };
}
