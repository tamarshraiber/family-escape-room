/**
 * The game-selection hub: one card per game, built from the backend's list.
 * Nothing here knows any particular game; a new game folder gives a new card.
 */

import { BACKEND_URL } from '../config.js';
import { t } from './i18n.js';
import { baseFor, mediaUrl } from './media.js';

const SETUP_PAGE = 'setup.html';

/** A game's title and description in the chosen language, or in its own default language if it lacks it. */
export function pickTexts(game, language) {
  return game.texts[language] ?? game.texts[game.defaultLanguage];
}

/**
 * @param {HTMLElement} container
 * @param {any[]} games  From GET /api/games.
 * @param {{ language: string, mediaConfig: object }} options
 */
export function renderHub(container, games, { language, mediaConfig }) {
  if (games.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = t('hub.empty');
    container.replaceChildren(empty);
    return;
  }
  container.replaceChildren(...games.map((game) => buildCard(game, language, mediaConfig)));
}

function buildCard(game, language, mediaConfig) {
  const { title, description } = pickTexts(game, language);
  const card = document.createElement('article');
  card.className = 'card';

  if (game.thumbnail) {
    const image = document.createElement('img');
    image.className = 'card-cover';
    image.src = mediaUrl(BACKEND_URL, baseFor(mediaConfig, game.thumbnail), game.thumbnail);
    image.alt = ''; // decorative: the title is right below it
    card.append(image);
  }

  const heading = document.createElement('h3');
  heading.textContent = title;
  const text = document.createElement('p');
  text.textContent = description;
  card.append(heading, text);

  if (game.playable) {
    const play = document.createElement('a');
    play.className = 'button';
    play.href = `${SETUP_PAGE}?game=${encodeURIComponent(game.id)}`;
    play.textContent = t('hub.play');
    card.append(play);
  } else {
    const soon = document.createElement('p');
    soon.className = 'card-soon';
    soon.textContent = t('hub.comingSoon');
    card.append(soon);
  }
  return card;
}
