/**
 * Dragging a chip onto a drop target with a finger or a mouse. Pointer events are
 * used (not the browser's own drag and drop) because those also work on touch screens.
 */

/** Pointer travel (px) before a press becomes a drag. */
const DRAG_THRESHOLD = 6;

/** Stops the click a browser may still fire at the end of a drag, so a drop is not also read as a tap. */
function swallowNextClick(chip) {
  const swallow = (event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  chip.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => chip.removeEventListener('click', swallow, { capture: true }), 0);
}

/**
 * Lets a chip be dragged onto a drop target ([data-drop] inside `area`). A press
 * that does not move calls `onPick`; a chip that is a button can leave it out and
 * use its own click, which also keeps it usable from the keyboard.
 * @param {HTMLElement} chip
 * @param {HTMLElement} area
 * @param {{ onPick?: () => void, onDrop: (target: HTMLElement) => void }} handlers
 */
export function draggable(chip, area, { onPick, onDrop }) {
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
        onPick?.();
        return;
      }
      swallowNextClick(chip);
      chip.style.visibility = 'hidden';
      const below = document.elementFromPoint(upEvent.clientX, upEvent.clientY);
      chip.style.visibility = '';
      const target = below?.closest('[data-drop]');
      if (target instanceof HTMLElement && area.contains(target)) onDrop(target);
    };
    chip.addEventListener('pointermove', move);
    chip.addEventListener('pointerup', up);
  });
}
