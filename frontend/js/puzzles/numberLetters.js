/**
 * Numbers that turn into letters. Every step is a line with a box for its number;
 * the number shows its letter at once (a place in the alphabet), and the letters
 * are then put in order in the empty squares to make the secret word: tap a letter
 * and then a square, or drag it there. The answer is the numbers in step order, a
 * bar, and the word built: "8,4,2,10|ביחד".
 */

import { button, element } from '../dom.js';
import { format, t } from '../i18n.js';
import { contextOf, richText } from '../richText.js';
import { draggable } from './drag.js';

/** The drop target value that stands for the tray. */
const TRAY = 'tray';
const NUMBER_FORMAT = /^\d{1,3}$/;

export const numberLetters = {
  type: 'number-letters',

  /**
   * @param {HTMLElement} container
   * @param {{ steps: string[], alphabet: string }} puzzle  As the server sent it (no answers).
   * @param {(answer: string) => void} submit
   * @param {{ context?: import('../richText.js').TextContext }} [helpers]
   */
  render(container, puzzle, submit, { context = contextOf(puzzle) } = {}) {
    const alphabet = [...puzzle.alphabet];
    /** What was typed for each step. */
    const typed = puzzle.steps.map(() => '');
    /** The step whose letter stands in each square, or null. */
    const squares = puzzle.steps.map(() => null);
    /** @type {number | null} The letter tapped and waiting for a square. */
    let selected = null;

    /** The letter of a step's number, or undefined while the number is not a place in the alphabet. */
    const letterOf = (step) => (NUMBER_FORMAT.test(typed[step]) ? alphabet[Number(typed[step]) - 1] : undefined);

    const check = button('primary', t('play.answer.submit'), () => {
      submit(`${typed.join()}|${squares.map(letterOf).join('')}`);
    });
    const reset = button('quiet', t('order.reset'), () => {
      squares.fill(null);
      selected = null;
      draw();
    });

    // ---- the steps, each with its number box and the letter it makes -------------------------
    const letterBadges = puzzle.steps.map(() => element('span', 'step-letter'));
    const rows = puzzle.steps.map((text, step) => {
      const input = element('input', 'step-number');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.autocomplete = 'off';
      input.maxLength = 3;
      input.dir = 'ltr';
      input.placeholder = '?';
      input.setAttribute('aria-label', format('dials.number', { n: step + 1 }));
      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '');
        typed[step] = input.value;
        // A number that no longer makes a letter takes its letter out of the squares.
        if (letterOf(step) === undefined && squares.includes(step)) squares[squares.indexOf(step)] = null;
        draw();
      });
      return element('li', 'letter-step', [
        element('span', 'step-text', richText(text, context)),
        input,
        letterBadges[step],
      ]);
    });

    // ---- the squares and the letters waiting beside them ------------------------------------
    const squareRow = element('div', 'letter-squares');
    const tray = element('div', 'tray letter-tray');
    tray.dataset.drop = TRAY;

    /** Puts a letter in a square; the letter that stood there changes places with it (or returns to the tray). */
    function move(step, target) {
      const from = squares.indexOf(step);
      if (from >= 0) squares[from] = target === null ? null : squares[target];
      if (target !== null) squares[target] = step;
      selected = null;
      draw(step);
    }

    function chip(step, onClick) {
      const node = button('tile letter-chip', letterOf(step), onClick);
      node.dataset.step = String(step);
      node.classList.toggle('selected', selected === step);
      node.setAttribute('aria-pressed', String(selected === step));
      draggable(node, container, {
        onDrop: (target) => move(step, target.dataset.drop === TRAY ? null : Number(target.dataset.drop)),
      });
      return node;
    }

    function square(step, index) {
      const node = element('div', 'letter-square');
      node.dataset.drop = String(index);
      node.dataset.filled = String(step !== null);
      node.setAttribute('aria-label', format('numberLetters.square', { n: index + 1 }));
      node.classList.toggle('waiting', selected !== null);
      node.addEventListener('click', () => { if (selected !== null) move(selected, index); });
      // With a letter waiting, a tap on a filled square is a tap on the square (the click goes on to it).
      if (step !== null) node.append(chip(step, () => { if (selected === null) move(step, null); }));
      return node;
    }

    /** @param {number} [focusStep] The letter just moved keeps the keyboard focus. */
    function draw(focusStep) {
      puzzle.steps.forEach((_, step) => {
        letterBadges[step].textContent = letterOf(step) ?? '';
        letterBadges[step].classList.toggle('empty', letterOf(step) === undefined);
      });
      squareRow.replaceChildren(...squares.map(square));
      const waiting = puzzle.steps.map((_, step) => step).filter((step) => letterOf(step) !== undefined && !squares.includes(step));
      tray.replaceChildren(...waiting.map((step) => chip(step, () => {
        selected = selected === step ? null : step;
        draw(step);
      })));
      check.disabled = puzzle.steps.some((_, step) => letterOf(step) === undefined) || squares.includes(null);
      if (focusStep !== undefined) container.querySelector(`[data-step="${focusStep}"]`)?.focus({ preventScroll: true });
    }

    container.replaceChildren(
      element('ol', 'letter-steps', rows),
      tray,
      squareRow,
      element('p', 'board-help', t('numberLetters.help')),
      element('div', 'board-actions', [check, reset]),
    );
    draw();
  },
};
