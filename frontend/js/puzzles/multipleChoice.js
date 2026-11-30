/**
 * Multiple-choice renderer: one big button per option; the answer is the
 * option's id. With the "ring" theme the options are lamps around a wheel.
 */

import { button, element } from '../dom.js';

const DEGREES_PER_TURN = 360;
// The first lamp sits at the bottom of the wheel; the others follow clockwise.
const FIRST_ANGLE = 90;
/** Distance of the lamps from the centre, in percent of the wheel's size. */
const RING_RADIUS = 39;
const CENTRE = 50;

function optionContent(option) {
  const parts = [];
  if (option.icon) parts.push(element('span', 'option-icon', option.icon));
  parts.push(element('span', 'option-text', option.text));
  return parts;
}

function optionButton(option, className, submit) {
  const node = button(className, optionContent(option), () => submit(option.id));
  if (option.colour) node.style.setProperty('--colour', option.colour);
  return node;
}

function drawRing(puzzle, submit) {
  const ring = element('div', 'ring');
  const angleOf = (index) => FIRST_ANGLE + (DEGREES_PER_TURN / puzzle.options.length) * index;
  puzzle.options.forEach((option, index) => {
    const radians = (angleOf(index) * Math.PI) / (DEGREES_PER_TURN / 2);
    const lamp = optionButton(option, 'ring-lamp', submit);
    lamp.prepend(element('span', 'ring-number', option.id));
    lamp.style.setProperty('--x', `${CENTRE + RING_RADIUS * Math.cos(radians)}%`);
    lamp.style.setProperty('--y', `${CENTRE + RING_RADIUS * Math.sin(radians)}%`);
    ring.append(lamp);
  });
  const hub = element('div', 'ring-hub');
  const pointed = puzzle.options.findIndex((option) => option.id === puzzle.display.pointer);
  if (pointed >= 0) {
    const needle = element('div', 'ring-needle');
    needle.style.setProperty('--angle', `${angleOf(pointed)}deg`);
    ring.append(needle);
  }
  ring.append(hub);
  return ring;
}

export const multipleChoice = {
  type: 'multiple-choice',

  /**
   * @param {HTMLElement} container
   * @param {{ options: { id: string, text: string, icon?: string, colour?: string }[], display?: any }} puzzle  As the server sent it (no answers).
   * @param {(answer: string) => void} submit
   */
  render(container, puzzle, submit) {
    if (puzzle.display?.theme === 'ring') {
      container.replaceChildren(drawRing(puzzle, submit));
      return;
    }
    const list = element('div', 'choices');
    list.append(...puzzle.options.map((option) => optionButton(option, 'choice', submit)));
    container.replaceChildren(list);
  },
};
