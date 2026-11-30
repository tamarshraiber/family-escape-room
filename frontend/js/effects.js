/** Little celebrations. All of them are skipped when the viewer asks for reduced motion. */

import { element, reducedMotion } from './dom.js';

const SPARKS = ['✨', '⭐', '🎉', '💛'];
const SPARK_COUNT = 28;
const SPARK_MS = 1400;

/** Sparkles flying out of the middle of the screen after a correct answer. */
export function burst() {
  if (reducedMotion()) return;
  const layer = element('div', 'burst');
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < SPARK_COUNT; i += 1) {
    const spark = element('span', '', SPARKS[i % SPARKS.length]);
    const angle = (Math.PI * 2 * i) / SPARK_COUNT;
    const distance = 25 + Math.random() * 30;
    spark.style.setProperty('--x', `${Math.cos(angle) * distance}vmin`);
    spark.style.setProperty('--y', `${Math.sin(angle) * distance}vmin`);
    layer.append(spark);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), SPARK_MS);
}

/** A friendly "not yet" wobble. @param {HTMLElement} node */
export function shake(node) {
  if (reducedMotion()) return;
  node.classList.remove('shake');
  void node.offsetWidth; // restarts the animation if it is already there
  node.classList.add('shake');
}
