/**
 * The boards that open a scene's locks: buttons in order, a flipping-lamps board,
 * turning rings, track switches with a riding cart, seats on a wheel and a torn
 * note. A board only shows and collects a try; the server decides if it opens.
 *
 * Every board gets the same helpers and returns { element, wrong }: `wrong` is
 * called when the server says no, so the board can wobble and start over.
 */

import { button, element, reducedMotion } from '../dom.js';
import { t } from '../i18n.js';
import { playSound } from '../sounds.js';

const SVG = 'http://www.w3.org/2000/svg';
const DEGREES = 360;
/** Pointer travel (px) before a press becomes a drag. */
const DRAG_THRESHOLD = 6;
/** Milliseconds per unit of track the cart rides. */
const CART_MS_PER_UNIT = 9;
/** How far a torn edge cuts into a scrap, in percent of its width. */
const TEAR_DEPTH = 7;
/** Rings: the inner disc's size as a share of the dial (matches .rings-inner's inset of 17%), and how far out its marks sit. */
const INNER_DISC = 0.66;
const MARK_RADIUS = 36;
const NUMBER_RADIUS = 42;

/**
 * @typedef {object} BoardHelpers
 * @property {(text: string) => Node} text   A game text with its pieces and items.
 * @property {(values: string[]) => Promise<boolean>} send   Tries the combination; true if the lock opened.
 * @property {() => void} close
 */

const svgNode = (tag, attributes = {}) => {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
};

function wobble(node) {
  if (reducedMotion()) return;
  node.classList.remove('shake');
  void node.offsetWidth; // restarts the animation
  node.classList.add('shake');
}

function closeButton(helpers) {
  return button('secondary', t('scene.lockClose'), () => helpers.close());
}

/**
 * Lets a chip be dragged onto a drop target ([data-drop] inside `area`), or picked
 * with a click and placed with a second click, which also works on touch screens.
 */
function draggable(chip, area, { onPick, onDrop }) {
  chip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragging = false;
    chip.setPointerCapture(event.pointerId);
    const move = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragging = true;
      chip.classList.add('dragging');
      chip.style.translate = `${dx}px ${dy}px`;
    };
    const up = (upEvent) => {
      chip.removeEventListener('pointermove', move);
      chip.removeEventListener('pointerup', up);
      chip.classList.remove('dragging');
      chip.style.translate = '';
      if (!dragging) {
        onPick();
        return;
      }
      chip.style.visibility = 'hidden';
      const below = document.elementFromPoint(upEvent.clientX, upEvent.clientY);
      chip.style.visibility = '';
      const target = below?.closest('[data-drop]');
      if (target && area.contains(target)) onDrop(target);
    };
    chip.addEventListener('pointermove', move);
    chip.addEventListener('pointerup', up);
  });
}

// ---- buttons into slots (the default) --------------------------------------------------

/**
 * The team fills the slots in any order: pick a slot (the first empty one is picked
 * for them), then an option. An option already in another slot moves; tapping a
 * picked, filled slot empties it. The try button sends once every slot is filled.
 * @param {BoardHelpers} helpers
 */
function buttonsBoard(lock, helpers) {
  /** @type {(string | null)[]} */
  const picked = Array(lock.length).fill(null);
  let chosen = 0;
  const coloured = lock.options.every((option) => option.colour);
  const slots = element('div', 'lock-slots');
  const options = element('div', coloured ? 'lock-options pad' : 'lock-options');
  const board = element('div', 'lock-board', [slots, options]);
  const tryButton = button('primary', lock.action ?? t('scene.lockTry'), async () => {
    if (picked.every(Boolean)) await helpers.send([...picked]);
  });

  /** The next empty slot after `from`, going round; stays put when all are full. */
  const nextEmpty = (from) => {
    for (let step = 1; step <= lock.length; step += 1) {
      const i = (from + step) % lock.length;
      if (!picked[i]) return i;
    }
    return from;
  };

  const redraw = () => {
    slots.replaceChildren(...picked.map((id, i) => {
      const option = lock.options.find((candidate) => candidate.id === id);
      const classes = ['lock-slot', 'choosable', option ? 'filled' : '', i === chosen ? 'chosen' : ''].filter(Boolean).join(' ');
      const slot = button(classes, option ? [option.icon, option.text].filter(Boolean).join(' ') : '?', () => {
        if (i === chosen && picked[i]) picked[i] = null;
        chosen = i;
        playSound('click');
        redraw();
      });
      if (option?.colour) slot.style.setProperty('--colour', option.colour);
      const label = lock.slotLabels?.[i];
      return label ? element('div', 'lock-slot-wrap', [element('span', 'lock-slot-label', helpers.text(label)), slot]) : slot;
    }));
    options.querySelectorAll('button').forEach((node) => node.classList.toggle('lit', picked.includes(node.dataset.option ?? '')));
    tryButton.disabled = !picked.every(Boolean);
  };
  const reset = () => {
    picked.fill(null);
    chosen = 0;
    redraw();
  };

  lock.options.forEach((option) => {
    const node = button('lock-option', coloured ? element('span', 'pad-label', option.text) : [option.icon, option.text].filter(Boolean).join(' '), () => {
      playSound('click');
      const was = picked.indexOf(option.id);
      if (was !== -1) picked[was] = null;
      picked[chosen] = option.id;
      chosen = nextEmpty(chosen);
      redraw();
    });
    node.dataset.option = option.id;
    if (option.colour) node.style.setProperty('--colour', option.colour);
    options.append(node);
  });
  redraw();
  return {
    element: board,
    actions: [tryButton, button('secondary', t('scene.lockClear'), reset), closeButton(helpers)],
    wrong: () => { wobble(board); setTimeout(reset, 500); },
  };
}

// ---- flipping lamps ------------------------------------------------------------------

function lightsBoard(lock, helpers) {
  const rows = lock.grid.length;
  const cols = lock.grid[0].length;
  const start = lock.grid.flatMap((line) => [...line].map((mark) => mark === '1'));
  let lamps = [...start];
  let presses = new Set();
  const grid = element('div', 'lights-board');
  grid.style.setProperty('--cols', String(cols));
  const neighbours = (cell) => {
    const row = Math.floor(cell / cols);
    const col = cell % cols;
    return [cell, row > 0 && cell - cols, row < rows - 1 && cell + cols, col > 0 && cell - 1, col < cols - 1 && cell + 1].filter((n) => n !== false);
  };
  const nodes = lamps.map((_, cell) => {
    const lamp = button('lamp', '', () => {
      playSound('flip');
      for (const n of neighbours(cell)) lamps[n] = !lamps[n];
      if (presses.has(cell)) presses.delete(cell); else presses.add(cell);
      draw();
      if (lamps.every(Boolean)) {
        grid.classList.add('won');
        helpers.send([...presses].sort((a, b) => a - b).map(String));
      }
    });
    lamp.addEventListener('pointerenter', () => neighbours(cell).forEach((n) => nodes[n].classList.add('will-flip')));
    lamp.addEventListener('pointerleave', () => nodes.forEach((node) => node.classList.remove('will-flip')));
    return lamp;
  });
  const counter = element('p', 'lights-count');
  function draw() {
    nodes.forEach((node, i) => node.classList.toggle('on', lamps[i]));
    counter.textContent = `💡 ${lamps.filter(Boolean).length} / ${lamps.length}`;
  }
  grid.append(...nodes);
  draw();
  const reset = () => { lamps = [...start]; presses = new Set(); grid.classList.remove('won'); draw(); };
  return {
    element: element('div', 'lock-board', [grid, counter]),
    actions: [button('secondary', t('scene.lockClear'), reset), closeButton(helpers)],
    wrong: () => { wobble(grid); reset(); },
  };
}

// ---- turning rings ------------------------------------------------------------------

function ringsBoard(lock, helpers) {
  const { inner, windows } = lock.face.ring;
  const count = lock.options.length;
  const step = DEGREES / count;
  let turn = 0; // the outer position the first inner mark sits under
  const markAt = (position) => inner[(position - turn + count * 2) % count];
  const positionOf = (id) => lock.options.findIndex((option) => option.id === id);

  const dial = element('div', 'rings');
  const disc = element('div', 'rings-inner');
  const placeAround = (node, index, radius) => {
    const radians = ((index * step - 90) * Math.PI) / 180;
    node.style.left = `${50 + radius * Math.cos(radians)}%`;
    node.style.top = `${50 + radius * Math.sin(radians)}%`;
  };
  lock.options.forEach((option, index) => {
    const number = element('span', 'rings-number', option.text);
    placeAround(number, index, NUMBER_RADIUS);
    const window = windows.find((candidate) => candidate.at === option.id);
    if (window) {
      number.classList.add('window');
      number.append(element('small', 'rings-stars', window.mark));
    }
    dial.append(number);
  });
  const innerMarks = inner.map((mark, index) => {
    const node = element('span', index === 0 ? 'rings-mark pointer' : 'rings-mark', mark);
    placeAround(node, index, MARK_RADIUS);
    disc.append(node);
    return node;
  });
  // The windows sit on the dial right above the marks: the disc is INNER_DISC of the dial's size.
  const holes = windows.map((window) => {
    const hole = element('span', 'rings-hole');
    placeAround(hole, positionOf(window.at), MARK_RADIUS * INNER_DISC);
    dial.append(hole);
    return hole;
  });
  dial.prepend(disc);

  const reading = element('div', 'rings-reading');
  function draw() {
    disc.style.rotate = `${turn * step}deg`;
    // The marks stay upright while the disc turns.
    innerMarks.forEach((node) => { node.style.rotate = `${-turn * step}deg`; });
    holes.forEach((hole, i) => { hole.textContent = markAt(positionOf(windows[i].at)); });
    reading.replaceChildren(...windows.map((window) => element('span', 'rings-letter', [
      element('small', '', window.mark), element('b', '', markAt(positionOf(window.at))),
    ])));
  }
  const turnBy = (delta) => {
    turn = (turn + delta + count) % count;
    playSound('click');
    draw();
  };

  // Turning by dragging round the centre: every step of the angle is one notch.
  disc.addEventListener('pointerdown', (event) => {
    const box = dial.getBoundingClientRect();
    const angleOf = (e) => (Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2)) * 180) / Math.PI;
    let last = angleOf(event);
    disc.setPointerCapture(event.pointerId);
    const move = (moveEvent) => {
      let delta = angleOf(moveEvent) - last;
      if (delta > 180) delta -= DEGREES;
      if (delta < -180) delta += DEGREES;
      if (Math.abs(delta) >= step / 2) {
        turnBy(Math.sign(delta));
        last += Math.sign(delta) * step;
      }
    };
    const up = () => {
      disc.removeEventListener('pointermove', move);
      disc.removeEventListener('pointerup', up);
    };
    disc.addEventListener('pointermove', move);
    disc.addEventListener('pointerup', up);
  });

  draw();
  const go = button('primary', lock.action ?? t('scene.lockTry'), () => helpers.send([lock.options[turn].id]));
  return {
    element: element('div', 'lock-board rings-board', [
      element('div', 'rings-row', [button('ring-turn', '⟲', () => turnBy(-1)), dial, button('ring-turn', '⟳', () => turnBy(1))]),
      reading,
    ]),
    actions: [go, closeButton(helpers)],
    wrong: () => wobble(dial),
  };
}

// ---- track switches and the cart -----------------------------------------------------------

function switchesBoard(lock, helpers) {
  const { track } = lock.face;
  const [left, right] = lock.options;
  const choices = track.switches.map(() => left.id);
  const map = svgNode('svg', { viewBox: '0 0 100 60', class: 'track-map', role: 'img' });

  const rail = (d, className) => svgNode('path', { d, class: className });
  map.append(rail(track.lead, 'rail lead'));
  const branches = track.switches.map((one) => ({
    left: map.appendChild(rail(one.left.path, 'rail')),
    right: map.appendChild(rail(one.right.path, 'rail')),
  }));
  for (const mark of [track.station, ...(track.marks ?? [])]) {
    const text = svgNode('text', { x: mark.x, y: mark.y, class: 'track-mark' });
    text.textContent = mark.icon;
    map.append(text);
  }
  const knobs = track.switches.map((one, index) => {
    const group = svgNode('g', { class: 'switch', tabindex: 0, role: 'button' });
    group.append(svgNode('circle', { cx: one.x, cy: one.y, r: 4.2 }));
    const label = svgNode('text', { x: one.x, y: one.y, class: 'switch-number' });
    label.textContent = String(index + 1);
    const arrow = svgNode('text', { x: one.x, y: one.y - 6.5, class: 'switch-arrow' });
    group.append(label, arrow);
    const flip = () => {
      choices[index] = choices[index] === left.id ? right.id : left.id;
      playSound('click');
      draw();
    };
    group.addEventListener('click', flip);
    group.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') flip(); });
    map.append(group);
    return { group, arrow };
  });
  const cart = svgNode('text', { class: 'track-cart', x: track.station.x, y: track.station.y });
  cart.textContent = '🚃';
  map.append(cart);

  function draw() {
    branches.forEach((branch, i) => {
      const goesLeft = choices[i] === left.id;
      branch.left.classList.toggle('chosen', goesLeft);
      branch.right.classList.toggle('chosen', !goesLeft);
      knobs[i].arrow.textContent = goesLeft ? left.icon ?? left.text : right.icon ?? right.text;
    });
  }

  /** The cart follows the chosen branches from the station until the track ends. */
  function route() {
    const parts = [track.lead];
    const visited = new Set();
    for (let at = 0; at !== undefined && !visited.has(at);) {
      visited.add(at);
      const branch = track.switches[at][choices[at] === left.id ? 'left' : 'right'];
      parts.push(branch.path);
      at = branch.next;
    }
    return parts.join(' ');
  }

  function ride() {
    const path = svgNode('path', { d: route(), class: 'rail ride' });
    map.insertBefore(path, cart);
    const length = path.getTotalLength();
    const duration = reducedMotion() ? 0 : length * CART_MS_PER_UNIT;
    playSound('ride');
    return new Promise((resolve) => {
      const started = performance.now();
      const frame = (now) => {
        const done = duration === 0 ? 1 : Math.min(1, (now - started) / duration);
        const point = path.getPointAtLength(done * length);
        cart.setAttribute('x', String(point.x));
        cart.setAttribute('y', String(point.y));
        if (done < 1) requestAnimationFrame(frame);
        else resolve(path);
      };
      requestAnimationFrame(frame);
    });
  }

  let riding = false;
  const go = button('primary', lock.action ?? t('scene.lockTry'), async () => {
    if (riding) return;
    riding = true;
    go.disabled = true;
    const path = await ride();
    await helpers.send([...choices]);
    path.remove();
    riding = false;
    go.disabled = false;
  });
  draw();
  return {
    element: element('div', 'lock-board track-board', map),
    actions: [go, closeButton(helpers)],
    wrong: () => {
      wobble(map);
      cart.setAttribute('x', String(track.station.x));
      cart.setAttribute('y', String(track.station.y));
    },
  };
}

// ---- seats on a wheel --------------------------------------------------------------

function seatsBoard(lock, helpers) {
  const count = lock.options.length;
  /** seat id for each name (slot), or undefined */
  const placed = Array.from({ length: lock.length }, () => undefined);
  let selected = null;
  const wheel = element('div', 'seats-wheel');
  const tray = element('div', 'seats-tray');
  tray.dataset.drop = 'tray';
  const area = element('div', 'lock-board seats-board', [wheel, tray]);

  const seats = lock.options.map((option, index) => {
    const seat = element('div', 'seat', element('span', 'seat-number', option.text));
    seat.dataset.drop = option.id;
    const radians = ((index * (DEGREES / count) - 90) * Math.PI) / 180;
    seat.style.left = `${50 + 40 * Math.cos(radians)}%`;
    seat.style.top = `${50 + 40 * Math.sin(radians)}%`;
    seat.addEventListener('click', () => { if (selected !== null) put(selected, option.id); });
    wheel.append(seat);
    return seat;
  });
  wheel.append(element('div', 'seats-hub', '🧸'));

  const chips = lock.slotLabels.map((label, slot) => {
    const chip = element('div', 'seat-chip', helpers.text(label));
    draggable(chip, area, {
      onPick: () => {
        selected = selected === slot ? null : slot;
        playSound('tap');
        draw();
      },
      onDrop: (target) => put(slot, target.dataset.drop === 'tray' ? undefined : target.dataset.drop),
    });
    return chip;
  });

  function put(slot, seatId) {
    // A seat holds one name: whoever sat there goes back to the tray.
    const other = placed.findIndex((id, i) => id === seatId && i !== slot);
    if (seatId !== undefined && other >= 0) placed[other] = undefined;
    placed[slot] = seatId;
    selected = null;
    playSound('click');
    draw();
    if (placed.every((id) => id !== undefined)) helpers.send([...placed]);
  }

  function draw() {
    chips.forEach((chip, slot) => {
      chip.classList.toggle('selected', selected === slot);
      const seat = seats.find((node) => node.dataset.drop === placed[slot]);
      (seat ?? tray).append(chip);
    });
    seats.forEach((seat) => seat.classList.toggle('waiting', selected !== null));
  }
  draw();
  const reset = () => { placed.fill(undefined); selected = null; draw(); };
  return {
    element: area,
    actions: [button('secondary', t('scene.lockClear'), reset), closeButton(helpers)],
    wrong: () => { wobble(wheel); setTimeout(reset, 700); },
  };
}

// ---- torn note -----------------------------------------------------------------------

/** Points (x offset into the scrap, y) along one torn side, from top to bottom. */
const TEARS = {
  straight: () => [[0, 0], [0, 100]],
  zigzag: () => Array.from({ length: 9 }, (_, i) => [i % 2 ? TEAR_DEPTH : 0, i * 12.5]),
  wave: () => Array.from({ length: 17 }, (_, i) => [(TEAR_DEPTH / 2) * (1 - Math.cos((i / 16) * Math.PI * 4)), i * 6.25]),
  steps: () => [[0, 0], [0, 25], [TEAR_DEPTH, 25], [TEAR_DEPTH, 50], [0, 50], [0, 75], [TEAR_DEPTH, 75], [TEAR_DEPTH, 100]],
};

/** A clip-path for a scrap: its start side and end side torn in the given shapes. */
function tornShape(edges, rtl) {
  const leftKind = rtl ? edges.end : edges.start;
  const rightKind = rtl ? edges.start : edges.end;
  const leftSide = TEARS[leftKind]().map(([x, y]) => [x, y]).reverse();
  const rightSide = TEARS[rightKind]().map(([x, y]) => [100 - x, y]);
  const points = [...rightSide, ...leftSide].map(([x, y]) => `${x}% ${y}%`);
  return `polygon(${points.join(', ')})`;
}

function tornBoard(lock, helpers) {
  const placed = Array.from({ length: lock.length }, () => undefined);
  let selected = null;
  const row = element('div', 'torn-row');
  const tray = element('div', 'torn-tray');
  tray.dataset.drop = 'tray';
  const area = element('div', 'lock-board torn-board', [row, tray]);
  const rtl = document.documentElement.dir === 'rtl';

  const slots = placed.map((_, i) => {
    const slot = element('div', 'torn-slot');
    slot.dataset.drop = String(i);
    slot.addEventListener('click', () => { if (selected !== null) put(selected, i); });
    row.append(slot);
    return slot;
  });
  const scraps = lock.options.map((option) => {
    const scrap = element('div', 'torn-scrap', element('span', '', helpers.text(option.text)));
    scrap.style.clipPath = tornShape(lock.face.edges[option.id], rtl);
    draggable(scrap, area, {
      onPick: () => {
        selected = selected === option.id ? null : option.id;
        playSound('tap');
        draw();
      },
      onDrop: (target) => put(option.id, target.dataset.drop === 'tray' ? undefined : Number(target.dataset.drop)),
    });
    return { id: option.id, node: scrap };
  });

  function put(id, slotIndex) {
    const from = placed.indexOf(id);
    if (from >= 0) placed[from] = undefined;
    if (slotIndex !== undefined) placed[slotIndex] = id;
    selected = null;
    playSound('whoosh');
    draw();
    if (placed.every((value) => value !== undefined)) helpers.send([...placed]);
  }

  function draw() {
    scraps.forEach(({ id, node }) => {
      node.classList.toggle('selected', selected === id);
      const at = placed.indexOf(id);
      (at >= 0 ? slots[at] : tray).append(node);
    });
  }
  draw();
  const reset = () => { placed.fill(undefined); selected = null; draw(); };
  return {
    element: area,
    actions: [button('secondary', t('scene.lockClear'), reset), closeButton(helpers)],
    wrong: () => { wobble(row); setTimeout(reset, 700); },
  };
}

const BOARDS = { buttons: buttonsBoard, rings: ringsBoard, switches: switchesBoard, seats: seatsBoard, torn: tornBoard };

/**
 * @param {any} lock  As the server sent it (no solution).
 * @param {BoardHelpers} helpers
 * @returns {{ element: HTMLElement, wrong: () => void, actions: HTMLElement[] }}
 */
export function drawBoard(lock, helpers) {
  if (lock.kind === 'lights') return lightsBoard(lock, helpers);
  return (BOARDS[lock.display] ?? buttonsBoard)(lock, helpers);
}

/** Boards that need the whole picture (the others leave the scene visible). */
export const isBigBoard = (lock) => lock.kind === 'lights' || ['rings', 'switches', 'seats', 'torn'].includes(lock.display);
