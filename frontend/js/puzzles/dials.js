/**
 * Number-dials renderer: lamps, lanterns or a combination lock. The team sets a number
 * on every dial that is not fixed, with the arrows or by typing. In the lock look the
 * riddles stand in a numbered list beside a padlock, and each number matches its square.
 */

import { button, element } from '../dom.js';
import { format, t } from '../i18n.js';
import { contextOf, richText } from '../richText.js';

/** Number sequences and codes read left to right in every language. */
const LEFT_TO_RIGHT_THEMES = ['lanterns', 'lock'];

export const dials = {
  type: 'dials',

  /**
   * @param {HTMLElement} container
   * @param {{ dials: any[], locks?: any[], display?: { theme?: string } }} puzzle
   * @param {(answer: string) => void} submit
   * @param {{ context?: import('../richText.js').TextContext }} [helpers]
   */
  render(container, puzzle, submit, { context = contextOf(puzzle) } = {}) {
    const theme = puzzle.display?.theme ?? 'lamps';
    const open = puzzle.dials.filter((dial) => dial.fixed === undefined);
    const inputs = [];
    const check = element('button', 'primary', t('play.answer.submit'));
    check.type = 'submit';

    const refresh = () => { check.disabled = inputs.some((input) => input.value === ''); };

    function adjuster(dial) {
      const input = element('input', 'dial-value');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.autocomplete = 'off';
      input.maxLength = String(dial.max).length;
      input.placeholder = '?';
      input.setAttribute('aria-label', dial.text ?? format('dials.number', { n: open.indexOf(dial) + 1 }));
      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '');
        refresh();
      });
      inputs.push(input);

      // The arrows wrap around, like a real combination lock.
      const step = (by) => {
        const span = dial.max - dial.min + 1;
        const current = input.value === '' ? (by > 0 ? dial.min - 1 : dial.max + 1) : Number(input.value);
        input.value = String(((((current + by - dial.min) % span) + span) % span) + dial.min);
        refresh();
      };
      const up = button('step', '▲', () => step(1));
      up.setAttribute('aria-label', t('dials.up'));
      const down = button('step', '▼', () => step(-1));
      down.setAttribute('aria-label', t('dials.down'));
      return [up, input, down];
    }

    const asLock = theme === 'lock';
    const cells = puzzle.dials.map((dial, index) => {
      const cell = element('div', 'dial');
      if (dial.colour) cell.style.setProperty('--colour', dial.colour);
      if (asLock) cell.append(element('span', 'dial-number', String(index + 1)));
      else if (dial.text) cell.append(element('span', 'dial-name', dial.text));
      if (dial.fixed === undefined) {
        cell.classList.add('open');
        cell.append(...adjuster(dial));
      } else {
        cell.append(element('span', 'dial-value fixed', richText(dial.fixed, context)));
      }
      return cell;
    });

    const board = element('div', `dials theme-${theme}`, cells);
    if (LEFT_TO_RIGHT_THEMES.includes(theme)) board.dir = 'ltr';
    const riddles = element('ol', 'lock-riddles', puzzle.dials.map((dial, index) => element('li', '', [
      element('span', 'riddle-number', String(index + 1)),
      element('span', 'riddle-text', [element('b', '', `${format('dials.number', { n: index + 1 })}: `), dial.text ?? '']),
    ])));
    const padlock = element('div', 'padlock', [element('div', 'padlock-shackle'), board]);
    const face = asLock ? element('div', 'lock-door', [riddles, padlock]) : board;
    const form = element('form', 'dial-form', [face, element('div', 'board-actions', check)]);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (inputs.every((input) => input.value !== '')) submit(inputs.map((input) => input.value).join());
    });
    container.replaceChildren(form);
    refresh();
  },
};
