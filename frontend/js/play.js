/**
 * The shared-screen game page. The server holds the game; this page only draws
 * the state it receives and sends what the players do. The state arrives every
 * second (for the countdown), so the main area is redrawn only when the moment
 * really changes, otherwise a half-typed answer would be wiped.
 */

import { BACKEND_URL } from '../config.js';
import { fetchApi } from './api.js';
import { isMuted, setMuted } from './audio.js';
import { createBackdrop } from './backdrop.js';
import { button, element } from './dom.js';
import { format, initI18n, t } from './i18n.js';
import { renderLanguagePicker } from './languagePicker.js';
import { mediaUrl } from './media.js';
import { buildPuzzleCard } from './puzzleCard.js';
import { playScene } from './scenePlayer.js';
import { stopMusic } from './sounds.js';
import { renderSummary } from './summary.js';
import { connectSocket, EVENTS, send } from './socket.js';

const SECONDS_PER_MINUTE = 60;
const SCENE_PHASES = ['intro', 'arrival', 'departure', 'ending'];
const SESSION_ID = new URLSearchParams(location.search).get('session');

const stageElement = document.getElementById('stage');
const backdropElement = document.getElementById('backdrop');
const clockElement = document.getElementById('clock');
const stopElement = document.getElementById('stop-info');
const progressElement = document.getElementById('progress');
const hintCounterElement = document.getElementById('hint-counter');
const connectionElement = document.getElementById('connection');
const muteButton = document.getElementById('mute-button');
const fullscreenButton = document.getElementById('fullscreen-button');
const homeButton = document.getElementById('home-button');
const HOME_PAGE = 'index.html';
const pickerElement = document.getElementById('language-picker');

let socket = null;
let state = null;
let backdrop = null;
/** Where media lives (from the backend config); known once start-up has asked for it. */
let mediaBaseUrl = '';
/** What the main area currently shows; it is redrawn only when this changes. */
let viewKey = '';
/** The puzzle card on screen, whose hints change while it stays. */
let card = null;
/** The open pieces already shown, to animate only the new ones. */
let seenPieces = new Set();

/** A readable name for a player: children by name, adults by number. */
function nameOf(playerId) {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player?.name) return player.name;
  return format('play.adult', { n: playerId.split('-')[1] ?? playerId });
}

// ---- top bar -------------------------------------------------------------

function formatClock(totalSeconds) {
  const seconds = Math.abs(totalSeconds);
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  return `${minutes}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

function updateTopBar() {
  const remaining = state.secondsRemaining;
  clockElement.hidden = remaining === undefined;
  if (remaining !== undefined) {
    const over = remaining < 0;
    clockElement.textContent = `⏳ ${t(over ? 'play.timeOver' : 'play.timeLeft')}: ${formatClock(remaining)}`;
    clockElement.dataset.over = String(over);
  }
  stopElement.textContent = state.stopTitle
    ? `${state.stopTitle} (${format('play.stop', { n: state.stopNumber, total: state.stopCount })})`
    : '';
  stopElement.parentElement.hidden = !state.stopTitle;
  progressElement.replaceChildren(...Array.from({ length: state.stopCount ?? 0 }, (_, i) => {
    const dot = element('li');
    if (i + 1 < state.stopNumber) dot.className = 'done';
    if (i + 1 === state.stopNumber) dot.className = 'now';
    return dot;
  }));
  const { mode, maxHints } = state.hintPolicy;
  hintCounterElement.textContent = mode === 'off' ? '' : `💡 ${format('play.hint.used', { used: state.hintsUsed, max: maxHints })}`;
  hintCounterElement.hidden = mode === 'off';
}

function updateButtons() {
  muteButton.textContent = isMuted() ? '🔇' : '🔊';
  muteButton.setAttribute('aria-label', t(isMuted() ? 'play.unmute' : 'play.mute'));
  muteButton.title = muteButton.getAttribute('aria-label');
  muteButton.setAttribute('aria-pressed', String(isMuted()));
  fullscreenButton.setAttribute('aria-label', t('play.fullscreen'));
  fullscreenButton.title = t('play.fullscreen');
  homeButton.setAttribute('aria-label', t('play.home'));
  homeButton.title = t('play.home');
}

// ---- the main area -------------------------------------------------------

function drawMessage(key) {
  stageElement.replaceChildren(element('div', 'panel scene-card', element('p', 'scene-text', t(key))));
}

function drawLobby() {
  const children = state.players.filter((player) => player.role === 'child');
  const adults = state.players.filter((player) => player.role === 'adult');
  const chips = element('ul', 'players', [
    element('li', '', `🧑 ${format('play.adultsCount', { n: adults.length })}`),
    ...(children.length === 0 ? [element('li', '', t('play.noChildren'))] : children.map((child) => element('li', 'child', `⭐ ${child.name}`))),
  ]);
  const start = button('primary big', `🎡 ${t('play.start')}`, async () => {
    start.disabled = true;
    const result = await send(socket, EVENTS.START);
    if (!result.ok) start.disabled = false;
  });
  backdrop.showStill(state.backdrop);
  stageElement.replaceChildren(element('div', 'panel lobby', [element('h1', '', t('play.lobby.title')), chips, start]));
}

function drawScene() {
  playScene(stageElement, backdrop, {
    phase: state.phase,
    scene: state.scene,
    still: state.backdrop,
    onDone: () => send(socket, EVENTS.ADVANCE),
  });
}

/** Which of the open pieces were not open on the previous screen. */
function newlyOpened() {
  const open = (state.puzzle.locks ?? []).filter((lock) => lock.value !== undefined);
  const fresh = new Set(open.filter((lock) => !seenPieces.has(`${state.puzzle.id}:${lock.id}`)).map((lock) => lock.id));
  for (const lock of open) seenPieces.add(`${state.puzzle.id}:${lock.id}`);
  return fresh;
}

function drawPuzzle() {
  backdrop.showStill(state.backdrop);
  card = buildPuzzleCard(state, {
    nameOf,
    justOpened: newlyOpened(),
    answer: (value) => send(socket, EVENTS.ANSWER, { answer: value }),
    requestHint: () => send(socket, EVENTS.HINT),
    mediaUrl: (path) => mediaUrl(BACKEND_URL, mediaBaseUrl, path),
    callChild: (pieceId) => send(socket, EVENTS.CALL, { pieceId }),
    sceneAct: (log) => send(socket, EVENTS.SCENE, { log }).then((result) => ({ ok: result.ok, view: result.view })),
  });
  stageElement.replaceChildren(card.element);
}

function drawFinished() {
  backdrop.showStill(state.backdrop);
  const panel = element('div', 'panel summary');
  renderSummary(panel, state.summary, nameOf);
  stageElement.replaceChildren(panel);
}

/** Draws the newest state. */
function render(newState) {
  state = newState;
  updateTopBar();

  const key = [state.phase, state.stopId, state.puzzle?.id, state.keyTurn?.question.id].join('|');
  if (key === viewKey) {
    card?.updateHints(state);
    return;
  }
  viewKey = key;
  card = null;
  // A ride's tune belongs to its scene; the scene starts it again when it is drawn.
  stopMusic();

  if (state.phase === 'lobby') drawLobby();
  else if (SCENE_PHASES.includes(state.phase)) drawScene();
  else if (state.phase === 'puzzle') drawPuzzle();
  else drawFinished();
}

// ---- start-up ------------------------------------------------------------

async function join() {
  const result = await send(socket, EVENTS.JOIN, { sessionId: SESSION_ID });
  if (!result.ok) {
    drawMessage(result.error === 'unknown-session' ? 'play.error.noSession' : 'play.error.generic');
    return;
  }
  render(result.state);
}

try {
  if (!SESSION_ID) throw new Error('no session in the address');
  const { languages, current } = await initI18n();
  ({ mediaBaseUrl } = await fetchApi('/api/config'));
  backdrop = createBackdrop(backdropElement, (path) => mediaUrl(BACKEND_URL, mediaBaseUrl, path));
  renderLanguagePicker(pickerElement, languages, current, () => {
    // Only the interface language changes; the story keeps the language chosen at setup.
    updateButtons();
    if (state) {
      viewKey = '';
      render(state);
    }
  });
  updateButtons();
  muteButton.addEventListener('click', () => {
    setMuted(!isMuted());
    updateButtons();
  });
  homeButton.addEventListener('click', () => {
    // The clock belongs to the game on the server and keeps running, so leaving needs a deliberate yes.
    if (confirm(t('play.homeConfirm'))) location.href = HOME_PAGE;
  });
  fullscreenButton.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  });

  socket = await connectSocket();
  socket.on('connect', () => {
    connectionElement.textContent = '';
    join();
  });
  socket.on('disconnect', () => { connectionElement.textContent = t('play.reconnecting'); });
  socket.on(EVENTS.STATE, render);
  connectionElement.textContent = t('play.connecting');
} catch {
  drawMessage('play.error.noSession');
}
