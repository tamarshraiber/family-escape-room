/**
 * Ordering renderer: items wait in a tray and go into numbered places, in any
 * order: tap an item and then the place for it, or drag it there (finger or
 * mouse). The answer is the item ids in place order.
 */

import { button, element } from '../dom.js';
import { format, t } from '../i18n.js';
import { draggable } from './drag.js';

/** The drop target value that stands for the tray. */
const TRAY = 'tray';
/** A picture standing for each kind of place. */
const PLACE_PICTURES = { horses: '🎠', levers: '🕹️', track: '🛤️' };

export const order = {
  type: 'order',

  /**
   * @param {HTMLElement} container
   * @param {{ items: { id: string, text: string, icon?: string, colour?: string }[], display?: { theme?: string } }} puzzle
   * @param {(answer: string) => void} submit
   */
  render(container, puzzle, submit) {
    const theme = puzzle.display?.theme ?? 'track';
    const itemById = new Map(puzzle.items.map((item) => [item.id, item]));
    /** @type {(string | null)[]} The item standing in each place. */
    const places = puzzle.items.map(() => null);
    /** @type {string | null} The tray item tapped and waiting for a place. */
    let selected = null;

    const placeRow = element('ol', `places theme-${theme}`);
    const tray = element('div', 'tray');
    tray.dataset.drop = TRAY;
    const check = button('primary', t('play.answer.submit'), () => submit(places.join()));
    const reset = button('quiet', t('order.reset'), () => {
      places.fill(null);
      selected = null;
      draw();
    });

    /** Puts an item in a place; whatever stood there changes places with it (or returns to the tray). */
    function move(id, target) {
      if (!itemById.has(id)) return;
      const from = places.indexOf(id);
      if (from >= 0) places[from] = target === null ? null : places[target];
      if (target !== null) places[target] = id;
      selected = null;
      draw(id);
    }

    function chip(id, onClick) {
      const item = itemById.get(id);
      const node = button('item', [], onClick);
      if (item.icon) node.append(element('span', 'item-icon', item.icon));
      node.append(element('span', '', item.text));
      if (item.colour) node.style.setProperty('--colour', item.colour);
      node.dataset.id = id;
      node.classList.toggle('selected', selected === id);
      node.setAttribute('aria-pressed', String(selected === id));
      draggable(node, container, {
        onDrop: (target) => move(id, target.dataset.drop === TRAY ? null : Number(target.dataset.drop)),
      });
      return node;
    }

    function place(id, index) {
      const node = element('li', 'place', [
        element('span', 'place-number', String(index + 1)),
        element('span', 'place-picture', PLACE_PICTURES[theme] ?? ''),
      ]);
      node.setAttribute('aria-label', format('order.place', { n: index + 1 }));
      node.dataset.filled = String(id !== null);
      node.dataset.drop = String(index);
      node.classList.toggle('waiting', selected !== null);
      // A tapped item goes to whichever place is tapped next, so places can be filled in any order.
      const putSelected = () => { if (selected !== null) move(selected, index); };
      node.addEventListener('click', putSelected);
      if (selected !== null) {
        node.tabIndex = 0;
        node.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          putSelected();
        });
      }
      // With an item waiting, a tap on a filled place is a tap on the place (the click goes on to it).
      if (id) node.append(chip(id, () => { if (selected === null) move(id, null); }));
      return node;
    }

    /** @param {string} [focusId] The item just moved keeps the keyboard focus. */
    function draw(focusId) {
      placeRow.replaceChildren(...places.map(place));
      const waiting = puzzle.items.filter((item) => !places.includes(item.id));
      tray.replaceChildren(...waiting.map((item) => chip(item.id, () => {
        selected = selected === item.id ? null : item.id;
        draw(item.id);
      })));
      check.disabled = places.includes(null);
      if (focusId) container.querySelector(`[data-id="${CSS.escape(focusId)}"]`)?.focus({ preventScroll: true });
    }

    container.replaceChildren(
      placeRow,
      tray,
      element('p', 'board-help', t('order.help')),
      element('div', 'board-actions', [check, reset]),
    );
    draw();
  },
};
