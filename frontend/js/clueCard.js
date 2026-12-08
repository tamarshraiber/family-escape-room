/**
 * A clue card found at the end of a ride: it appears over the picture, shows for a
 * moment, then flies into the map button, where the journey log keeps it.
 */

import { button, element, ownDirection, reducedMotion } from './dom.js';
import { richText } from './richText.js';

const APPEAR_AFTER_MS = 2000;
/** Half a second to be seen, after it has popped in. */
const STAY_MS = 950;
const FLY_MS = 900;

/**
 * @param {string} text
 * @param {Element | null} target  Where the card flies to.
 * @returns {() => void} puts the card away now (the moment was skipped)
 */
export function showClueCard(text, target) {
  const card = button('clue-card', [element('span', 'clue-icon', '✦🔎✦'), ownDirection(element('p', '', richText(text)))], () => putAway());
  let shown = false;
  let gone = false;
  let timer = setTimeout(() => {
    shown = true;
    document.body.append(card);
    timer = setTimeout(putAway, STAY_MS);
  }, APPEAR_AFTER_MS);

  function putAway() {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    // Skipped before it appeared: it still shows for a moment on its way to the log.
    if (!shown) document.body.append(card);
    if (reducedMotion() || !target) {
      card.remove();
      return;
    }
    const from = card.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const x = to.left + to.width / 2 - (from.left + from.width / 2);
    const y = to.top + to.height / 2 - (from.top + from.height / 2);
    card.animate([{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(0.05)` }], { duration: FLY_MS, easing: 'ease-in' })
      .finished.then(() => card.remove());
  }

  return putAway;
}
