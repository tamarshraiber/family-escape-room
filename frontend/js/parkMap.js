/**
 * The park map, opened from the 🗺️ button during a game. It shows every stop on a
 * path in play order: solved stops (✓) can be opened to look at their puzzles
 * again, the stop the players are at now leads back to the game, and the stops
 * still ahead are locked. Beside the map is the journey log of each solved stop.
 *
 * Looking back changes nothing in the game: the server sends a solved stop as it
 * was won (no answers), and the clock keeps running meanwhile. The map's look is
 * data: the story gives each stop an icon and a place, and may give a picture of
 * the park; without one the map draws a night park of its own.
 */

import { button, element, ownDirection } from './dom.js';
import { t } from './i18n.js';
import { renderPuzzle } from './puzzles/registry.js';
import { contextOf, richText } from './richText.js';
import { stopSpeaking } from './speech.js';

const STATUS_MARK = { done: '✓', now: '📍', ahead: '🔒' };

/** A stop's place on the map; a stop without one is spread along a line, so it still shows. */
function placeOf(stop, index, count) {
  return stop.spot ?? { icon: '⭐', x: ((index + 1) * 100) / (count + 1), y: 50 };
}

/** The dashed path that joins the stops in play order. */
function pathLine(stops) {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'map-path');
  svg.setAttribute('aria-hidden', 'true');
  const points = stops.map((stop, i) => placeOf(stop, i, stops.length));
  // Each part is drawn on its own, so the part already walked can glow.
  for (let i = 1; i < points.length; i += 1) {
    const line = document.createElementNS(svgNs, 'line');
    line.setAttribute('x1', String(points[i - 1].x));
    line.setAttribute('y1', String(points[i - 1].y));
    line.setAttribute('x2', String(points[i].x));
    line.setAttribute('y2', String(points[i].y));
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    if (stops[i].status !== 'ahead') line.classList.add('walked');
    svg.append(line);
  }
  return svg;
}

/** The journey log: what the team found at each stop they solved. */
function journeyLog(stops) {
  const solved = stops.filter((stop) => stop.journal.length > 0);
  const content = solved.length === 0
    ? [element('p', 'log-empty', t('journal.empty'))]
    : solved.map((stop) => element('section', 'log-stop', [
      element('h3', '', `${stop.spot?.icon ?? '⭐'} ${stop.title}`),
      element('ul', '', stop.journal.map((line) => ownDirection(element('li', '', richText(line))))),
    ]));
  return element('aside', 'journey-log', [element('h2', '', `📖 ${t('journal.title')}`), ...content]);
}

/** A solved puzzle that is not a scene: its texts with every piece open, and a "solved" mark. */
function solvedCard(question) {
  const context = contextOf(question);
  const card = element('section', 'review-puzzle');
  if (question.title) card.append(ownDirection(element('h3', '', question.title)));
  card.append(ownDirection(element('p', '', richText(question.prompt, context))));
  if (question.clues) {
    card.append(element('ol', 'clues', question.clues.map((clue) => ownDirection(element('li', '', richText(clue, context))))));
  }
  card.append(element('p', 'review-solved', `✓ ${t('map.solved')}`));
  return card;
}

/**
 * @param {object} options
 * @param {any[]} options.stops            The state's stops: id, title, status, journal and spot.
 * @param {{ path: string } | undefined} options.mapImage  The owner's picture of the park, if the story has one.
 * @param {(path: string) => string} options.mediaUrl
 * @param {(stopId: string) => Promise<{ ok: boolean, review?: any }>} options.review  Asks the server for a solved stop.
 */
export function openParkMap({ stops, mapImage, mediaUrl, review }) {
  const dialog = element('dialog', 'map-dialog');
  dialog.setAttribute('aria-labelledby', 'map-title');
  const title = element('h2', '', `🗺️ ${t('map.title')}`);
  title.id = 'map-title';
  const close = button('map-close', `✕ ${t('map.close')}`, () => dialog.close());
  const body = element('div', 'map-body');
  dialog.append(element('header', 'map-head', [title, close]), body);

  function showMap() {
    stopSpeaking();
    title.textContent = `🗺️ ${t('map.title')}`;
    const map = element('div', 'park-map');
    if (mapImage) {
      map.classList.add('has-picture');
      const url = mediaUrl(mapImage.path);
      map.style.backgroundImage = `url("${url}")`;
      // The stops are placed in percent of the picture, so the map takes its shape.
      const picture = new Image();
      picture.onload = () => { map.style.aspectRatio = `${picture.naturalWidth} / ${picture.naturalHeight}`; };
      picture.src = url;
    }
    map.append(pathLine(stops), ...stops.map((stop, i) => {
      const place = placeOf(stop, i, stops.length);
      const spot = button(`map-stop ${stop.status}`, [
        element('span', 'stop-icon', place.icon),
        element('span', 'stop-name', stop.title),
        element('span', 'stop-mark', STATUS_MARK[stop.status]),
      ], () => {
        if (stop.status === 'done') showStop(stop);
        else if (stop.status === 'now') dialog.close();
      });
      spot.style.left = `${place.x}%`;
      spot.style.top = `${place.y}%`;
      spot.disabled = stop.status === 'ahead';
      spot.setAttribute('aria-label', `${stop.title}: ${t(`map.status.${stop.status}`)}`);
      spot.dataset.tip = t(`map.status.${stop.status}`);
      return spot;
    }));
    body.replaceChildren(element('div', 'map-layout', [map, journeyLog(stops)]));
  }

  async function showStop(stop) {
    title.textContent = `${stop.spot?.icon ?? '⭐'} ${stop.title}`;
    const back = button('map-back', `🗺️ ${t('map.back')}`, showMap);
    body.replaceChildren(element('div', 'map-review', [back, element('p', '', t('status.connecting'))]));
    const result = await review(stop.id);
    if (!dialog.open) return;
    if (!result.ok) {
      body.replaceChildren(element('div', 'map-review', [back, element('p', 'form-error', t('map.error'))]));
      return;
    }
    const parts = result.review.puzzles.map(({ question, view, journal }) => {
      let shown;
      if (view && question.type === 'scene') {
        shown = element('div', 'board review-scene scene-puzzle');
        renderPuzzle(shown, question, () => {}, { context: contextOf(question), mediaUrl, review: view });
      } else {
        shown = solvedCard(question);
      }
      return element('div', 'review-part', [shown, ...(journal ? [ownDirection(element('p', 'review-journal', `📖 ${journal}`))] : [])]);
    });
    body.replaceChildren(element('div', 'map-review', [back, ...parts]));
  }

  dialog.addEventListener('close', () => {
    stopSpeaking();
    dialog.remove();
  });
  // A click on the dimmed area around the window closes it too.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  showMap();
  dialog.showModal();
}
