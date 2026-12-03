/** Small helpers for building page elements, shared by the play screen. */

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {string | Node | (string | Node)[]} [content]  Text is always inserted as text, never as HTML.
 */
export function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.append(...[content].flat());
  return node;
}

/** @param {() => void} onClick */
export function button(className, content, onClick) {
  const node = element('button', className, content);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

/** For game texts: their direction follows the text itself, not the interface language. */
export function ownDirection(node) {
  node.dir = 'auto';
  return node;
}

// The toolbar's switch, which starts from the computer's own setting.
export { isReducedMotion as reducedMotion } from './motion.js';
