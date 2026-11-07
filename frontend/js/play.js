/**
 * The shared-screen game page. The server holds the game; this page only draws
 * the state it receives and sends what the players do. The state arrives every
 * second (for the countdown), so the main area is redrawn only when the moment
 * really changes, otherwise a half-typed answer would be wiped.
 */

import { fetchApi } from './api.js';
import { isMuted, setMuted } from './audio.js';
import { format, initI18n, t } from './i18n.js';
import { renderLanguagePicker } from './languagePicker.js';
import { renderPuzzle } from './puzzles/registry.js';
import { playScene } from './scenePlayer.js';
import { renderSummary } from './summary.js';
import { connectSocket, EVENTS, send } from './socket.js';

const SECONDS_PER_MINUTE = 60;
const SCENE_PHASES = ['intro', 'arrival', 'departure', 'ending'];
const SESSION_ID = new URLSearchParams(location.search).get('session');

const stageElement = document.getElementById('stage');
const clockElement = document.getElementById('clock');
const stopElement = document.getElementById('stop-info');
const hintCounterElement = document.getElementById('hint-counter');
const connectionElement = document.getElementById('connection');
const muteButton = document.getElementById('mute-button');
const pickerElement = document.getElementById('language-picker');

let socket = null;
let state = null;
let mediaBaseUrl = '';
/** What the main area currently shows; it is redrawn only when this changes. */
let viewKey = '';
let stopScene = () => {};
/** Who the next answer is credited to. */
let answererId = '';
/** The parts of the puzzle view that change while the puzzle stays on screen. */
let hintsElement = null;
let drawnHintCount = 0;

/** A readable name for a player: children by name, adults by number. */
function nameOf(playerId) {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player?.name) return player.name;
  return format('play.adult', { n: playerId.split('-')[1] ?? playerId });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---- top bar -------------------------------------------------------------

function formatClock(totalSeconds) {
  const seconds = Math.abs(totalSeconds);
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  return `${minutes}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

function updateTopBar() {
  const remaining = state.secondsRemaining;
  if (remaining === undefined) {
    clockElement.textContent = '';
  } else {
    const over = remaining < 0;
    clockElement.textContent = `${t(over ? 'play.timeOver' : 'play.timeLeft')}: ${formatClock(remaining)}`;
    clockElement.dataset.over = String(over);
  }
  stopElement.textContent = state.stopTitle
    ? `${state.stopTitle} (${format('play.stop', { n: state.stopNumber, total: state.stopCount })})`
    : '';
  const { mode, maxHints } = state.hintPolicy;
  hintCounterElement.textContent = mode === 'off' ? '' : format('play.hint.used', { used: state.hintsUsed, max: maxHints });
}

function updateMuteButton() {
  muteButton.textContent = t(isMuted() ? 'play.unmute' : 'play.mute');
  muteButton.setAttribute('aria-pressed', String(isMuted()));
}

// ---- the main area -------------------------------------------------------

function drawMessage(key) {
  stageElement.replaceChildren(element('p', 'form-error', t(key)));
}

function drawLobby() {
  const children = state.players.filter((player) => player.role === 'child');
  const adults = state.players.filter((player) => player.role === 'adult');
  const list = element('ul', 'report');
  list.append(element('li', '', format('play.adultsCount', { n: adults.length })));
  if (children.length === 0) list.append(element('li', '', t('play.noChildren')));
  for (const child of children) list.append(element('li', '', child.name));

  const start = element('button', 'button', t('play.start'));
  start.type = 'button';
  start.addEventListener('click', async () => {
    start.disabled = true;
    const result = await send(socket, EVENTS.START);
    if (!result.ok) start.disabled = false;
  });
  stageElement.replaceChildren(element('h2', '', t('play.lobby.title')), list, start);
}

function drawScene() {
  stopScene = playScene(stageElement, state.scene, {
    mediaBaseUrl,
    onDone: () => send(socket, EVENTS.ADVANCE),
  });
}

function drawPuzzle() {
  const feedback = element('p', 'feedback');
  feedback.setAttribute('aria-live', 'polite');

  const intro = [];
  if (state.childId) {
    intro.push(element('p', 'child-call', format('play.childCall', { name: nameOf(state.childId) })));
  }
  intro.push(element('p', 'puzzle-meta', format('play.puzzle', { n: state.puzzleNumber, total: state.puzzleCount })));

  // The child whose turn it is answers by default; a group puzzle keeps the last choice.
  if (state.childId) answererId = state.childId;
  else if (!state.players.some((player) => player.id === answererId)) answererId = state.players[0].id;

  const answerArea = element('div', 'answer-area');
  async function submit(answer) {
    feedback.textContent = '';
    const result = await send(socket, EVENTS.ANSWER, { playerId: answererId, answer });
    if (!result.ok) feedback.textContent = t('play.error.generic');
    else if (!result.correct) feedback.textContent = t('play.answer.wrong');
  }
  const known = renderPuzzle(answerArea, state.puzzle, submit);
  if (!known) answerArea.textContent = t('play.error.unknownPuzzle');

  const select = document.createElement('select');
  for (const player of state.players) {
    const option = element('option', '', nameOf(player.id));
    option.value = player.id;
    option.selected = player.id === answererId;
    select.append(option);
  }
  select.addEventListener('change', () => { answererId = select.value; });
  const who = element('label', 'field');
  who.append(element('span', '', t('play.answerer')), select);

  hintsElement = element('div', 'hints');
  hintsElement.setAttribute('aria-live', 'polite');
  const extras = [];
  if (state.hintPolicy.mode === 'on-request') {
    const hintButton = element('button', 'secondary', t('play.hint.button'));
    hintButton.type = 'button';
    hintButton.addEventListener('click', async () => {
      const result = await send(socket, EVENTS.HINT);
      if (!result.ok) feedback.textContent = t('play.error.generic');
      else if (!result.granted) feedback.textContent = t(`hint.denied.${result.reason}`);
      else feedback.textContent = '';
    });
    extras.push(hintButton);
  }

  stageElement.replaceChildren(
    ...intro,
    element('h2', 'prompt', state.puzzle.prompt),
    answerArea,
    who,
    feedback,
    hintsElement,
    ...extras,
  );
  drawnHintCount = -1;
  updateHints();
}

/** Hints can appear while the puzzle stays on screen, so only this list is redrawn. */
function updateHints() {
  if (!hintsElement || drawnHintCount === state.hints.length) return;
  drawnHintCount = state.hints.length;
  hintsElement.replaceChildren(
    ...state.hints.map((hint) => element('p', 'hint', `${format('play.hint.number', { n: hint.hintNumber })} ${hint.text}`)),
  );
}

function drawFinished() {
  renderSummary(stageElement, state.summary, nameOf);
}

/** Draws the newest state. */
function render(newState) {
  state = newState;
  updateTopBar();

  const key = [state.phase, state.stopId, state.puzzle?.id].join('|');
  if (key === viewKey) {
    updateHints();
    return;
  }
  viewKey = key;
  stopScene();
  stopScene = () => {};
  hintsElement = null;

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
  mediaBaseUrl = (await fetchApi('/api/config')).mediaBaseUrl;
  renderLanguagePicker(pickerElement, languages, current, () => {
    // Only the interface language changes; the story keeps the language chosen at setup.
    updateMuteButton();
    if (state) {
      viewKey = '';
      render(state);
    }
  });
  updateMuteButton();
  muteButton.addEventListener('click', () => {
    setMuted(!isMuted());
    updateMuteButton();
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
