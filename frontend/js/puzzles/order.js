/**
 * Ordering renderer: items wait in a tray and go into numbered places, by
 * tapping or by dragging. The answer is the item ids in place order.
 */

import { button, element } from '../dom.js';
import { format, t } from '../i18n.js';

const DRAG_TYPE = 'text/plain';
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

    const placeRow = element('ol', `places theme-${theme}`);
    const tray = element('div', 'tray');
    const check = button('primary', t('play.answer.submit'), () => submit(places.join()));
    const reset = button('quiet', t('order.reset'), () => {
      places.fill(null);
      draw();
    });

    /** Puts an item in a place; whatever stood there changes places with it (or returns to the tray). */
    function move(id, target) {
      if (!itemById.has(id)) return;
      const from = places.indexOf(id);
      if (from >= 0) places[from] = target === null ? null : places[target];
      if (target !== null) places[target] = id;
      draw(id);
    }

    function acceptDrop(node, target) {
      node.addEventListener('dragover', (event) => event.preventDefault());
      node.addEventListener('drop', (event) => {
        event.preventDefault();
        event.stopPropagation();
        move(event.dataTransfer.getData(DRAG_TYPE), target);
      });
    }

    function chip(id, onClick) {
      const item = itemById.get(id);
      const node = button('item', [], onClick);
      if (item.icon) node.append(element('span', 'item-icon', item.icon));
      node.append(element('span', '', item.text));
      if (item.colour) node.style.setProperty('--colour', item.colour);
      node.dataset.id = id;
      node.draggable = true;
      node.addEventListener('dragstart', (event) => event.dataTransfer.setData(DRAG_TYPE, id));
      return node;
    }

    /** @param {string} [focusId] The item just moved keeps the keyboard focus. */
    function draw(focusId) {
      placeRow.replaceChildren(...places.map((id, index) => {
        const place = element('li', 'place', [
          element('span', 'place-number', String(index + 1)),
          element('span', 'place-picture', PLACE_PICTURES[theme] ?? ''),
        ]);
        place.setAttribute('aria-label', format('order.place', { n: index + 1 }));
        place.dataset.filled = String(id !== null);
        if (id) place.append(chip(id, () => move(id, null)));
        acceptDrop(place, index);
        return place;
      }));
      const waiting = puzzle.items.filter((item) => !places.includes(item.id));
      tray.replaceChildren(...waiting.map((item) => chip(item.id, () => move(item.id, places.indexOf(null)))));
      check.disabled = places.includes(null);
      if (focusId) container.querySelector(`[data-id="${CSS.escape(focusId)}"]`)?.focus({ preventScroll: true });
    }

    acceptDrop(tray, null);
    container.replaceChildren(
      placeRow,
      tray,
      element('p', 'board-help', t('order.help')),
      element('div', 'board-actions', [check, reset]),
    );
    draw();
  },
};
