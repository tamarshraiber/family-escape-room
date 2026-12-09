/**
 * Scene renderer (a digital escape-room scene): the ride's picture with things to
 * tap, a bag of items, a notebook and locks. It holds no rules: every step goes to
 * the server as the full list of what the team did, and the server answers with
 * what is on the screen now (see backend/src/puzzles/scene.js).
 *
 * Items with powers change the pointer:
 *   light  a flashlight: the picture goes dark except a circle around the pointer,
 *          where "secret" things glimmer.
 *   mirror a mirror frame: writing painted back to front reads right inside it.
 * The ride wakes up a little with every solved lock (brighter picture, lamps on
 * the top edge), and a "dark" view turns the lights out until a flashlight is used.
 */

import { button, element, ownDirection, reducedMotion } from '../dom.js';
import { burst } from '../effects.js';
import { format, t } from '../i18n.js';
import { contextOf, richText } from '../richText.js';
import { setVideoSource } from '../videoSource.js';
import { playSound, startMusic } from '../sounds.js';
import { readAloud } from '../readAlong.js';
import { drawBoard, isBigBoard } from './sceneLocks.js';

/** How long the win is celebrated before the answer is sent. */
const WIN_PAUSE_MS = 3200;
const ENTER_MS = 1800;
const FLY_MS = 750;
const ACTION_SEPARATOR = ';';
/** Where the torch sits before the pointer has moved: far outside the picture. */
const OFF_SCREEN = '-999px';
/** The picture starts dim and reaches its full brightness when the last lock opens. */
const DIM_START = 0.5;
/** A thing this close (in % of the picture) to the top shows its explanation below it, and this close to a side, toward the middle, so the picture's edge never cuts it. */
const TIP_TOP_EDGE = 25;
const TIP_SIDE_EDGE = 18;
/** A team that has done nothing for this long gets a gentle nudge: the things it has not checked yet pulse. */
const NUDGE_AFTER_MS = 30000;
/** How long the things pulse. */
const NUDGE_SHOW_MS = 4000;

/** The object an action was done to (a tap, or an item used on it), or null for a lock try. */
function actedOn(action) {
  if (action.startsWith('t:')) return action.slice(2);
  if (action.startsWith('u:')) return action.slice(2, action.indexOf('+'));
  return null;
}

/**
 * The explanation bubble on hover, drawn by CSS from data-tip. No `title`: the
 * browser's own tooltip is plain, slow to appear and would show a second time.
 */
function describeObject(node, object) {
  node.dataset.tip = object.text;
  if (object.y < TIP_TOP_EDGE) node.dataset.tipBelow = '';
  if (object.x < TIP_SIDE_EDGE) node.dataset.tipSide = 'left';
  else if (object.x > 100 - TIP_SIDE_EDGE) node.dataset.tipSide = 'right';
}

export const scene = {
  type: 'scene',

  /**
   * @param {HTMLElement} container
   * @param {{ id: string, prompt: string, scene: any }} puzzle
   * @param {(answer: string) => void} submit
   * @param {object} helpers
   * @param {import('../richText.js').TextContext} [helpers.context]
   * @param {(path: string) => string} [helpers.mediaUrl]
   * @param {(log: string) => Promise<{ ok: boolean, view?: any }>} [helpers.sceneAct]
   * @param {(pieceId: string) => Promise<unknown>} [helpers.callChild]  Asks the server to call a child for a locked piece.
   * @param {any} [helpers.review]  A solved scene opened from the park map: the screen as the team won it, to look at only.
   */
  render(container, puzzle, submit, { context = contextOf(puzzle), mediaUrl, sceneAct, callChild, review } = {}) {
    const data = puzzle.scene;
    const storeKey = `scene:${new URLSearchParams(location.search).get('session')}:${puzzle.id}`;
    const objectById = new Map(data.objects.map((object) => [object.id, object]));
    const itemById = new Map(data.items.map((item) => [item.id, item]));
    const lockById = new Map(data.locks.map((lock) => [lock.id, lock]));
    const lockCount = data.lockCount ?? data.locks.length;

    /** @type {string[]} */
    let log = [];
    if (!review) {
      try { log = JSON.parse(sessionStorage.getItem(storeKey) ?? '[]'); } catch { log = []; }
    }
    let view = {
      objects: data.objects.filter((object) => !object.hidden).map((object) => object.id),
      items: [], notes: [], openLocks: [], labels: {}, say: '', reveal: '', solved: false, solvedLocks: 0, dark: false,
    };
    let selectedItem = null;
    let busy = false;
    let finished = false;
    /** Where the last tap was, so a found item can fly from there to the bag. */
    let lastTap = null;

    const text = (value) => ownDirection(element('span', '', richText(value, context)));
    const lines = (value) => value.split('\n').map((line) => element('div', '', text(line)));

    // ---- the picture --------------------------------------------------------
    const picture = element('div', 'scene-picture');
    picture.style.setProperty('--mx', OFF_SCREEN);
    picture.style.setProperty('--my', OFF_SCREEN);
    const video = element('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    // A clip is shown frozen on its first frame, exactly like the picture behind the rest of the game.
    video.addEventListener('loadeddata', () => { video.currentTime = 0; video.pause(); });
    if (mediaUrl) setVideoSource(video, mediaUrl(data.background.path));
    const bulbs = element('div', 'scene-bulbs', Array.from({ length: lockCount }, () => element('span', 'bulb')));
    bulbs.setAttribute('aria-hidden', 'true');
    const writings = element('div', 'scene-writings');
    const trueWritings = element('div', 'scene-writings true');
    trueWritings.setAttribute('aria-hidden', 'true');
    const objectsLayer = element('div', 'scene-objects');
    const darkness = element('div', 'scene-darkness');
    const torch = element('div', 'scene-torch', '🔦');
    const mirrorFrame = element('div', 'scene-mirror');
    const inscription = element('div', 'scene-inscription');
    inscription.hidden = true;
    const lockPanel = element('div', 'scene-lock');
    lockPanel.hidden = true;
    const winBanner = element('div', 'scene-win');
    winBanner.hidden = true;
    picture.append(video, writings, trueWritings, darkness, objectsLayer, bulbs, torch, mirrorFrame, inscription, lockPanel, winBanner);

    // ---- beside it ----------------------------------------------------------
    const saying = element('div', 'scene-say');
    saying.setAttribute('aria-live', 'polite');
    const sayText = element('div', 'say-bubble');
    saying.append(element('span', 'say-avatar', '🐻'), sayText);
    const bag = element('div', 'scene-bag');
    const notebook = element('section', 'scene-notes');
    const notesList = element('ul');
    notebook.append(element('h3', '', `📓 ${t('scene.notes')}`), notesList);

    function say(content, mood = '') {
      sayText.replaceChildren(content);
      readAloud(sayText);
      saying.dataset.mood = mood;
      saying.classList.remove('pop');
      void saying.offsetWidth; // restarts the animation
      saying.classList.add('pop');
    }

    // ---- the pointer tools ----------------------------------------------------
    const selected = () => (selectedItem ? itemById.get(selectedItem) : null);

    function movePointer(event) {
      const box = picture.getBoundingClientRect();
      picture.style.setProperty('--mx', `${event.clientX - box.left}px`);
      picture.style.setProperty('--my', `${event.clientY - box.top}px`);
    }
    picture.addEventListener('pointermove', movePointer);
    picture.addEventListener('pointerdown', (event) => {
      movePointer(event);
      lastTap = { x: event.clientX, y: event.clientY };
    });
    picture.addEventListener('pointerleave', () => {
      picture.style.setProperty('--mx', OFF_SCREEN);
      picture.style.setProperty('--my', OFF_SCREEN);
    });

    function refreshTools() {
      picture.classList.toggle('dark', selected()?.light === true);
      picture.classList.toggle('mirroring', selected()?.mirror === true);
      picture.classList.toggle('night', view.dark === true);
    }

    // ---- drawing ------------------------------------------------------------
    function writingNode(object, layer) {
      // The painted (back-to-front) writing shows a locked word as a smudge; the true one, inside the mirror, shows its padlock.
      const painted = object.writing.replace(/\{([\w-]+)\}/g, (_, id) => context.locks?.get(id)?.value ?? '▒▒▒▒▒');
      const node = element('span', 'writing', layer === writings ? painted : richText(object.writing, context));
      node.style.left = `${object.x}%`;
      node.style.top = `${object.y}%`;
      if (layer === writings) {
        node.setAttribute('role', 'button');
        node.setAttribute('aria-label', object.text);
        node.tabIndex = 0;
        node.addEventListener('click', () => tapObject(object));
      }
      return node;
    }

    function drawObjects() {
      const shown = view.objects.map((id) => objectById.get(id));
      // What the team has already looked at gets a small tick and stops glowing, so what is left stands out.
      const checked = new Set(log.map(actedOn));
      writings.replaceChildren(...shown.filter((object) => object.writing).map((object) => writingNode(object, writings)));
      trueWritings.replaceChildren(...shown.filter((object) => object.writing).map((object) => writingNode(object, trueWritings)));
      objectsLayer.replaceChildren(...shown.filter((object) => !object.writing).map((object) => {
        const node = button('scene-object', [element('span', 'icon', object.icon), ...(object.badge ? [element('span', 'badge-number', object.badge)] : [])], () => tapObject(object));
        node.style.left = `${object.x}%`;
        node.style.top = `${object.y}%`;
        if (object.colour) node.style.setProperty('--colour', object.colour);
        node.classList.toggle('coloured', Boolean(object.colour));
        node.dataset.id = object.id;
        node.setAttribute('aria-label', object.text);
        describeObject(node, object);
        node.classList.toggle('secret', object.secret === true);
        const hasLock = data.locks.some((lock) => lock.object === object.id && view.openLocks.includes(lock.id));
        node.classList.toggle('has-lock', hasLock);
        // A thing with a lock still waiting is not done, however often it was tapped.
        node.classList.toggle('checked', checked.has(object.id) && !hasLock);
        if (view.labels[object.id]) node.append(element('span', 'object-label', text(view.labels[object.id])));
        return node;
      }));
    }

    function drawBag() {
      bag.replaceChildren(
        element('span', 'bag-label', `🎒 ${t('scene.bag')}`),
        ...(view.items.length === 0 ? [element('span', 'bag-empty', t('scene.bagEmpty'))] : view.items.map((id) => {
          const item = itemById.get(id);
          const node = button('scene-item', [element('span', 'item-icon', item.icon), ` ${item.text}`], () => {
            if (finished) return;
            selectedItem = selectedItem === id ? null : id;
            playSound('tap');
            refreshTools();
            drawBag();
            if (!selectedItem) return;
            if (item.selectSay) {
              say(item.selectSay);
              return;
            }
            const key = item.light ? 'scene.lightOn' : item.mirror ? 'scene.mirrorOn' : 'scene.selected';
            say(format(key, { item: item.text }));
          });
          node.dataset.id = id;
          node.setAttribute('aria-pressed', String(selectedItem === id));
          return node;
        })),
      );
    }

    let knownNotes = 0;
    function drawNotes() {
      notesList.replaceChildren(...view.notes.map((note, i) => {
        const line = element('li', i >= knownNotes ? 'new-note' : '', lines(note));
        const paper = view.papers?.[i];
        if (paper) line.classList.add(`paper-${paper}`);
        return line;
      }));
      if (view.notes.length > knownNotes) notesList.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
      knownNotes = view.notes.length;
      notebook.classList.toggle('empty', view.notes.length === 0);
    }

    /** The ride wakes up with each solved lock: a lamp on its top edge, and a brighter picture. */
    function drawProgress() {
      const done = view.solved ? lockCount : view.solvedLocks ?? 0;
      [...bulbs.children].forEach((bulb, i) => bulb.classList.toggle('on', i < done));
      const awake = lockCount === 0 ? 1 : done / lockCount;
      const base = data.background.brightness ?? 1;
      video.style.setProperty('--brightness', String(base * (DIM_START + (1 - DIM_START) * awake)));
      video.style.setProperty('--saturate', String(0.55 + 0.45 * awake));
    }

    /** A found inscription appears large on the picture, with a flash. It stays until it is closed. */
    function showInscription() {
      if (!view.reveal) return;
      const close = button('quiet', t('scene.lockClose'), () => { inscription.hidden = true; });
      inscription.replaceChildren(element('div', 'inscription-text', lines(view.reveal)), close);
      inscription.hidden = false;
      inscription.classList.toggle('paper-scroll', view.revealPaper === 'scroll');
      inscription.classList.remove('flash');
      void inscription.offsetWidth; // restarts the animation
      inscription.classList.add('flash');
    }

    function drawAll() {
      drawObjects();
      drawBag();
      drawNotes();
      drawProgress();
      refreshTools();
    }

    /** A newly found item flies from where it was tapped into the bag. */
    function flyToBag(itemId) {
      const target = bag.querySelector(`[data-id="${itemId}"]`);
      if (!target || reducedMotion()) return;
      const from = lastTap ?? (() => { const box = picture.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })();
      const to = target.getBoundingClientRect();
      const flyer = element('div', 'scene-flyer', itemById.get(itemId).icon);
      flyer.style.left = `${from.x}px`;
      flyer.style.top = `${from.y}px`;
      document.body.append(flyer);
      flyer.animate([
        { translate: '-50% -50%', scale: 2.4, offset: 0 },
        { translate: `calc(-50% + ${(to.left + to.width / 2 - from.x) / 2}px) calc(-50% + ${(to.top - from.y) / 2 - 80}px)`, scale: 1.8, offset: 0.5 },
        { translate: `calc(-50% + ${to.left + to.width / 2 - from.x}px) calc(-50% + ${to.top + to.height / 2 - from.y}px)`, scale: 0.7, offset: 1 },
      ], { duration: FLY_MS, easing: 'ease-in-out' }).finished.then(() => {
        flyer.remove();
        target.classList.add('arrived');
      });
    }

    // ---- locks --------------------------------------------------------------
    let board = null;

    function openLockPanel(lock) {
      board = drawBoard(lock, {
        text,
        close: () => { lockPanel.hidden = true; board = null; },
        send: async (values) => {
          const opened = await step(`l:${lock.id}=${values.join(',')}`);
          if (opened === false) board?.wrong();
          return opened;
        },
      });
      lockPanel.replaceChildren(
        ...(lock.prompt ? [element('div', 'lock-prompt', lines(lock.prompt))] : []),
        board.element,
        element('div', 'lock-actions', board.actions),
      );
      lockPanel.classList.toggle('big', isBigBoard(lock));
      lockPanel.classList.toggle('compact', !isBigBoard(lock) && Boolean(lock.slotLabels));
      lockPanel.hidden = false;
      playSound('whoosh');
    }

    // ---- calling a child ----------------------------------------------------
    /** A locked piece the scene needs now: the team stops and a child is called to open it. */
    function callFor(pieceIds) {
      const closed = (pieceIds ?? []).find((id) => context.locks?.get(id)?.value === undefined && context.locks?.has(id));
      if (closed && callChild) callChild(closed);
    }

    // Tapping a padlock in any text calls a child for it too, in case the automatic call was missed.
    container.addEventListener('click', (event) => {
      const chip = event.target.closest?.('.lock[data-open="false"]');
      if (chip?.dataset.piece) callFor([chip.dataset.piece]);
    });

    // ---- winning ------------------------------------------------------------
    function showWon() {
      finished = true;
      clearTimeout(nudgeTimer);
      lockPanel.hidden = true;
      picture.classList.add('won');
      winBanner.replaceChildren(
        element('div', 'win-title', `✨ ${t('scene.won')} ✨`),
        ...(view.reward ? [element('div', 'win-reward', [element('small', '', t('scene.reward')), element('b', '', view.reward)])] : []),
      );
      winBanner.hidden = false;
    }

    function celebrate() {
      showWon();
      playSound('win');
      burst();
      setTimeout(() => submit(log.join(ACTION_SEPARATOR)), reducedMotion() ? WIN_PAUSE_MS / 2 : WIN_PAUSE_MS);
    }

    // ---- acting -------------------------------------------------------------
    function remember() {
      try { sessionStorage.setItem(storeKey, JSON.stringify(log)); } catch { /* private mode: the scene still works */ }
    }

    /** What changed between two views decides the sound and the little animations. */
    function react(before, action) {
      const newItems = view.items.filter((id) => !before.items.includes(id));
      const lockTried = action.startsWith('l:') ? action.slice(2, action.indexOf('=')) : null;
      const opened = lockTried !== null && !view.openLocks.includes(lockTried);
      if (view.solved) {
        if (view.say) say(text(view.say));
        return opened;
      }
      if (lockTried && !opened) playSound('wrong');
      else if (opened) playSound('unlock');
      else if (newItems.length > 0) playSound('pick');
      else if (view.notes.length > before.notes.length || view.reveal) playSound('found');
      else playSound('tap');
      newItems.forEach(flyToBag);
      if (view.say) say(text(view.say), lockTried && !opened ? 'oops' : '');
      if (opened) lockPanel.hidden = true;
      // A lock that has just appeared on the object the team tapped (or used an item on) opens its board at once.
      const fresh = view.openLocks.find((id) => !before.openLocks.includes(id));
      const target = actedOn(action);
      if (fresh && lockById.get(fresh)?.object === target) openLockPanel(lockById.get(fresh));
      if (opened && view.dark && !before.dark) picture.classList.add('lights-out');
      return lockTried ? opened : true;
    }

    /** Sends the whole log plus one new action; keeps it only if the server accepts it. @returns {Promise<boolean | null>} */
    async function step(action) {
      if (busy || finished) return null;
      busy = true;
      const result = await sceneAct([...log, action].join(ACTION_SEPARATOR));
      busy = false;
      if (!result.ok) {
        say(t('play.error.generic'), 'oops');
        return null;
      }
      log.push(action);
      remember();
      const before = view;
      view = result.view;
      // A tool (torch, mirror) stays in hand while the team is still looking, and is put away by itself
      // once it has found something (a writing or an item). Anything else is put back after one use.
      const tool = selected()?.light === true || selected()?.mirror === true;
      const found = Boolean(view.reveal) || view.items.some((id) => !before.items.includes(id));
      if (!tool || found || !view.items.includes(selectedItem)) selectedItem = null;
      drawAll();
      const outcome = react(before, action);
      showInscription();
      callFor(view.call);
      if (view.solved) celebrate();
      return outcome;
    }

    function tapObject(object) {
      if (finished) return;
      const lock = data.locks.find((candidate) => candidate.object === object.id && view.openLocks.includes(candidate.id));
      if (selectedItem) step(`u:${object.id}+${selectedItem}`);
      else if (lock) openLockPanel(lock);
      else step(`t:${object.id}`);
    }

    // ---- a nudge when the team is stuck ------------------------------------------
    // Not a hint (it costs nothing and tells nothing): after a quiet while, the things not checked yet pulse,
    // and the bear adds one line under what it said. Any tap or key starts the quiet while again.
    let nudgeTimer = 0;
    let nudged = false;

    function nudge() {
      if (finished || !picture.isConnected) return;
      nudgeTimer = setTimeout(nudge, NUDGE_AFTER_MS);
      if (!lockPanel.hidden || busy) return;
      const waiting = [...objectsLayer.querySelectorAll('button.scene-object:not(.checked):not(.secret)')];
      waiting.forEach((node) => node.classList.add('nudge'));
      setTimeout(() => waiting.forEach((node) => node.classList.remove('nudge')), NUDGE_SHOW_MS);
      if (nudged) return;
      nudged = true;
      const key = waiting.length > 0 ? 'scene.nudgeLook' : view.items.length > 0 ? 'scene.nudgeBag' : 'scene.nudgeAgain';
      sayText.append(element('div', 'say-nudge', t(key)));
    }

    function restartNudge() {
      clearTimeout(nudgeTimer);
      nudged = false;
      sayText.querySelector('.say-nudge')?.remove();
      objectsLayer.querySelectorAll('.nudge').forEach((node) => node.classList.remove('nudge'));
      if (!finished) nudgeTimer = setTimeout(nudge, NUDGE_AFTER_MS);
    }

    // ---- on screen ------------------------------------------------------------
    container.replaceChildren(element('div', 'scene-layout', [picture, element('div', 'scene-side', [saying, bag, notebook])]));

    if (review) {
      // Looking back from the map: the scene as it was won, with nothing to tap and no tune of its own.
      view = review;
      knownNotes = view.notes.length;
      drawAll();
      showWon();
      say(text(view.say || puzzle.prompt));
      return;
    }

    drawAll();
    say(text(puzzle.prompt));
    startMusic(data.music);
    container.addEventListener('pointerdown', restartNudge);
    container.addEventListener('keydown', restartNudge);
    restartNudge();

    if (log.length === 0) {
      // Arriving: the lights flicker twice and the ride sighs to a stop.
      picture.classList.add('entering');
      playSound('flicker');
      setTimeout(() => picture.classList.remove('entering'), ENTER_MS);
    } else {
      // Coming back to a scene in progress (a refresh, or after a child's turn): ask the server where the team was.
      sceneAct(log.join(ACTION_SEPARATOR)).then((result) => {
        if (result.ok) {
          view = result.view;
          knownNotes = view.notes.length;
          drawAll();
          if (view.say) say(text(view.say));
          showInscription();
          callFor(view.call);
        } else {
          log = [];
          remember();
        }
      });
    }
  },
};
