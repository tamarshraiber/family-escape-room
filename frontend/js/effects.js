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

const CONFETTI_COLOURS = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#c77dff', '#ff9f1c', '#ffffff'];
const CONFETTI_COUNT = 140;

/** A never-ending rain of confetti for the end of the game, until the layer is taken away. @returns {() => void} a function that stops it */
export function confettiRain() {
  if (reducedMotion()) return () => {};
  const layer = element('div', 'confetti');
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < CONFETTI_COUNT; i += 1) {
    const piece = element('span', i % 3 === 0 ? 'round' : '');
    piece.style.setProperty('--left', `${Math.random() * 100}%`);
    piece.style.setProperty('--size', `${0.5 + Math.random() * 0.6}rem`);
    piece.style.setProperty('--colour', CONFETTI_COLOURS[i % CONFETTI_COLOURS.length]);
    piece.style.setProperty('--delay', `-${(Math.random() * 7).toFixed(2)}s`);
    piece.style.setProperty('--duration', `${(4 + Math.random() * 4).toFixed(2)}s`);
    piece.style.setProperty('--spin', `${360 + Math.random() * 720}deg`);
    piece.style.setProperty('--sway', `${(Math.random() * 12 - 6).toFixed(1)}vw`);
    layer.append(piece);
  }
  document.body.append(layer);
  return () => layer.remove();
}

/** A friendly "not yet" wobble. @param {HTMLElement} node */
export function shake(node) {
  if (reducedMotion()) return;
  node.classList.remove('shake');
  void node.offsetWidth; // restarts the animation if it is already there
  node.classList.add('shake');
}
