/**
 * Reads texts that are on the screen aloud and marks the word being read with a
 * light background (the look is ::highlight(spoken) in base.css). The marking is
 * the browser's own highlighting, so the page's text and layout are not touched;
 * a browser without it simply reads without marking.
 */

import { speak } from './speech.js';

const HIGHLIGHT_NAME = 'spoken';
/** Texts from different places on the screen are read as separate sentences. */
const JOINER = '\n';

const canMark = typeof Highlight === 'function' && typeof CSS !== 'undefined' && 'highlights' in CSS;

/**
 * The range on the screen that covers positions start..end of the elements' joined text.
 * @param {Element[]} elements
 * @returns {Range | null}
 */
function rangeOf(elements, start, end) {
  let offset = 0;
  for (const element of elements) {
    const length = element.textContent.length;
    if (start < offset + length) return rangeInside(element, start - offset, end - offset);
    offset += length + JOINER.length;
  }
  return null;
}

/** Walks the element's text pieces to find where the two positions fall. */
function rangeInside(element, start, end) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let seen = 0;
  let started = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.data.length;
    if (!started && start < seen + length) {
      range.setStart(node, start - seen);
      started = true;
    }
    if (started && end <= seen + length) {
      range.setEnd(node, end - seen);
      return range;
    }
    seen += length;
  }
  return null;
}

/** Which of the elements holds this position of their joined text. */
function indexAt(elements, position) {
  let offset = 0;
  return elements.findIndex((element) => {
    offset += element.textContent.length + JOINER.length;
    return position < offset;
  });
}

function mark(range) {
  if (!canMark) return;
  if (range) CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(range));
  else CSS.highlights.delete(HIGHLIGHT_NAME);
}

/**
 * Reads the elements' texts aloud, one after the other, marking each word as it is read.
 * @param {...(Element | null | undefined)} elements
 */
export function readAloud(...elements) {
  readInTurn(elements.filter(Boolean));
}

/**
 * Like readAloud, and also tells which element is being read, for texts shown one at a time.
 * @param {Element[]} elements
 * @param {(index: number) => void} [onElement]
 */
export function readInTurn(elements, onElement) {
  const text = elements.map((element) => element.textContent).join(JOINER);
  speak(text, (place) => {
    if (place) onElement?.(indexAt(elements, place.start));
    mark(place && rangeOf(elements, place.start, place.end));
  });
}
