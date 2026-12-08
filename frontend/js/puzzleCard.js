/**
 * The puzzle card that floats over the ride's picture: the child call and the
 * child's question while a piece is locked, otherwise the group's puzzle with
 * its clues, board, hints and journey log.
 */

import { button, element, ownDirection } from './dom.js';
import { burst, shake } from './effects.js';
import { playSound } from './sounds.js';
import { format, t } from './i18n.js';
import { renderPuzzle } from './puzzles/registry.js';
import { contextOf, richText } from './richText.js';
import { readAloud } from './readAlong.js';

/** The child's name is spoken after the "your turn" chime, not over it. */
const CALL_CHIME_MS = 1300;

function clueList(clues, context) {
  return element('ol', 'clues', clues.map((clue) => ownDirection(element('li', '', element('span', '', richText(clue, context))))));
}

/** What the group's puzzle will say, shown under a child's question so everyone sees which part is being opened. */
function lockedPreview(puzzle, context) {
  const lines = puzzle.clues
    ?? [(puzzle.dials ?? []).map((dial) => dial.fixed ?? '?').join('  ·  ')];
  const list = clueList(lines, context);
  if (!puzzle.clues) list.dir = 'ltr';
  return element('section', 'preview', [element('h3', '', puzzle.title ?? t('lock.preview')), list]);
}

function journalSection(entries, openAtStart) {
  const list = entries.length > 0
    ? element('ul', '', entries.map((entry) => ownDirection(element('li', '', richText(entry)))))
    : element('p', '', t('journal.empty'));
  const details = element('details', 'journal', [element('summary', '', `📖 ${t('journal.title')}`), list]);
  details.open = openAtStart;
  return details;
}

/**
 * @param {any} state   The server's state in the puzzle phase.
 * @param {object} options
 * @param {(answer: string) => Promise<{ ok: boolean, correct?: boolean }>} options.answer
 * @param {() => Promise<{ ok: boolean, granted?: boolean, reason?: string }>} options.requestHint
 * @param {(playerId: string) => string} options.nameOf
 * @param {Set<string>} options.justOpened  Pieces that opened just now.
 * @returns {{ element: HTMLElement, updateHints: (state: any) => void }}
 */
export function buildPuzzleCard(state, { answer, requestHint, nameOf, justOpened, mediaUrl, sceneAct, callChild }) {
  const { puzzle, keyTurn } = state;
  const asked = keyTurn?.question ?? puzzle;
  const context = { ...contextOf(puzzle), justOpened, target: keyTurn?.pieceId };

  const card = element('article', 'panel puzzle-card');
  if (keyTurn) card.classList.add('child-turn');
  if (!keyTurn && puzzle.type === 'scene') card.classList.add('scene-puzzle');

  const feedback = element('p', 'feedback');
  feedback.setAttribute('aria-live', 'polite');
  const say = (text) => { feedback.textContent = text; };

  // ---- head ---------------------------------------------------------------
  // The card fills the screen; "exit" folds it into a small button so the ride behind is seen.
  const peek = button('peek', `✕ ${t('card.peek')}`, () => {
    const hidden = card.classList.toggle('peeking');
    peek.textContent = hidden ? `🧩 ${t('card.back')}` : `✕ ${t('card.peek')}`;
    peek.setAttribute('aria-pressed', String(hidden));
  });
  peek.setAttribute('aria-pressed', 'false');
  const badges = element('div', 'badges', [
    element('span', 'badge', format('play.puzzle', { n: state.puzzleNumber, total: state.puzzleCount })),
  ]);
  if (puzzle.tag) badges.append(element('span', 'badge tag', puzzle.tag));
  const actions = element('div', 'head-actions', peek);
  if (!keyTurn && state.hintPolicy.mode === 'on-request') {
    actions.prepend(button('quiet hint-button', `💡 ${t('play.hint.button')}`, async () => {
      const result = await requestHint();
      if (!result.ok) say(t('play.error.generic'));
      else say(result.granted ? '' : t(`hint.denied.${result.reason}`));
    }));
  }
  // A scene's title sits in the head row, so the picture gets the rest of the screen.
  if (!keyTurn && puzzle.type === 'scene' && puzzle.title) badges.append(ownDirection(element('h2', 'title', puzzle.title)));
  const head = element('header', 'card-head', [badges, actions]);

  const body = element('div', 'card-body');
  if (state.childId) {
    const call = element('div', 'child-call', [
      element('span', 'child-star', '⭐'),
      element('p', '', format('play.childCall', { name: nameOf(state.childId) })),
      element('span', 'child-star second', '⭐'),
    ]);
    if (keyTurn) playSound('call');
    if (keyTurn) {
      const { label } = context.locks.get(keyTurn.pieceId);
      call.append(element('small', '', format('lock.opening', { label, n: keyTurn.number, total: keyTurn.count })));
    }
    body.append(call);
  }

  // ---- the question -------------------------------------------------------
  // A scene tells its story through the narrator beside the picture instead.
  if (!keyTurn && puzzle.type !== 'scene') {
    if (puzzle.title) body.append(ownDirection(element('h2', 'title', puzzle.title)));
    body.append(ownDirection(element('p', 'prompt', richText(asked.prompt, context))));
  }
  if (keyTurn) {
    const childPrompt = ownDirection(element('p', 'prompt child-prompt', richText(asked.prompt, {})));
    body.append(childPrompt);
    // The child hears their name and question, so a child who cannot read yet knows it is their turn.
    const callLine = body.querySelector('.child-call p');
    setTimeout(() => { if (card.isConnected) readAloud(callLine, childPrompt); }, CALL_CHIME_MS);
  }
  if (!keyTurn && puzzle.clues) body.append(clueList(puzzle.clues, context));

  const board = element('div', 'board');
  let busy = false;
  async function submit(value) {
    if (busy) return; // a double tap must not answer the next question
    busy = true;
    say('');
    const result = await answer(value);
    busy = false;
    if (!result.ok) {
      say(t('play.error.generic'));
    } else if (!result.correct) {
      say(t('play.answer.wrong'));
      playSound('wrong');
      shake(board);
    } else {
      playSound('unlock');
      burst();
    }
  }
  if (!renderPuzzle(board, asked, submit, { context, mediaUrl, sceneAct, callChild })) board.textContent = t('play.error.unknownPuzzle');
  body.append(board, feedback);

  // A scene has no list of clues to preview: its texts appear in the scene itself.
  if (keyTurn && puzzle.type !== 'scene') body.append(lockedPreview(puzzle, context));

  // ---- hints and journey log ---------------------------------------------
  const hintList = element('div', 'hints');
  hintList.setAttribute('aria-live', 'polite');
  let drawnHints = -1;
  const updateHints = (latest) => {
    if (drawnHints === latest.hints.length) return;
    drawnHints = latest.hints.length;
    hintList.replaceChildren(...latest.hints.map((hint) => element('p', 'hint', [
      element('strong', '', `💡 ${format('play.hint.number', { n: hint.hintNumber })}`), ' ', element('bdi', '', hint.text),
    ])));
    hintList.lastElementChild?.scrollIntoView({ block: 'nearest' });
  };

  if (!keyTurn) {
    // In a scene the hints appear beside the picture, under the notebook.
    const side = board.querySelector('.scene-side');
    if (side) side.append(hintList);
    else {
      // The same log as on the park map, with the clue cards. A puzzle that needs it shows it open, above its board.
      const needed = puzzle.display?.showJournal === true;
      const log = journalSection((state.stops ?? []).filter((stop) => stop.journal.length > 0).map((stop) => `**${stop.title}** · ${stop.journal.at(-1)}`), needed);
      body.append(hintList);
      if (needed) board.before(log);
      else body.append(log);
    }
  }

  card.append(head, body);
  updateHints(state);
  return { element: card, updateHints };
}
