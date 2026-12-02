/**
 * Scene renderer (a digital escape-room scene): the ride's picture with things to
 * tap, a bag of items, a notebook and combination locks. It holds no rules: every
 * step goes to the server as the full list of what the team did, and the server
 * answers with what is on the screen now (see backend/src/puzzles/scene.js).
 *
 * A "light" item (a flashlight) turns the cursor into a torch: the picture goes
 * dark and only a circle around the pointer is lit. Things marked "secret" glimmer
 * only inside that circle, so the team has to sweep the picture to find them.
 */

import { button, element, ownDirection } from '../dom.js';
import { format, t } from '../i18n.js';
import { contextOf, richText } from '../richText.js';

/** How long the finished scene stays on screen before the answer is sent, so the win is seen. */
const WIN_PAUSE_MS = 1200;
const ACTION_SEPARATOR = ';';
/** Where the torch sits before the pointer has moved: far outside the picture. */
const OFF_SCREEN = '-999px';

export const scene = {
  type: 'scene',

  /**
   * @param {HTMLElement} container
   * @param {{ id: string, scene: any }} puzzle
   * @param {(answer: string) => void} submit
   * @param {object} helpers
   * @param {import('../richText.js').TextContext} [helpers.context]
   * @param {(path: string) => string} [helpers.mediaUrl]
   * @param {(log: string) => Promise<{ ok: boolean, view?: any }>} [helpers.sceneAct]
   * @param {(pieceId: string) => Promise<unknown>} [helpers.callChild]  Asks the server to call a child for a locked piece.
   */
  render(container, puzzle, submit, { context = contextOf(puzzle), mediaUrl, sceneAct, callChild } = {}) {
    const data = puzzle.scene;
    const storeKey = `scene:${new URLSearchParams(location.search).get('session')}:${puzzle.id}`;
    const objectById = new Map(data.objects.map((object) => [object.id, object]));
    const itemById = new Map(data.items.map((item) => [item.id, item]));

    /** @type {string[]} */
    let log = [];
    try { log = JSON.parse(sessionStorage.getItem(storeKey) ?? '[]'); } catch { log = []; }
    let view = {
      objects: data.objects.filter((object) => !object.hidden).map((object) => object.id),
      items: [], notes: [], openLocks: [], labels: {}, say: '', reveal: '', solved: false,
    };
    let selectedItem = null;
    let busy = false;
    let finished = false;

    // ---- the picture --------------------------------------------------------
    const picture = element('div', 'scene-picture');
    picture.style.setProperty('--mx', OFF_SCREEN);
    picture.style.setProperty('--my', OFF_SCREEN);
    const video = element('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.style.setProperty('--brightness', String(data.background.brightness ?? 1));
    // A clip is shown frozen on its first frame, exactly like the picture behind the rest of the game.
    video.addEventListener('loadeddata', () => { video.currentTime = 0; video.pause(); });
    if (mediaUrl) video.src = mediaUrl(data.background.path);
    const objectsLayer = element('div', 'scene-objects');
    const darkness = element('div', 'scene-darkness');
    const torch = element('div', 'scene-torch', '🔦');
    const inscription = element('div', 'scene-inscription');
    inscription.hidden = true;
    const lockPanel = element('div', 'scene-lock');
    lockPanel.hidden = true;
    picture.append(video, darkness, objectsLayer, torch, inscription, lockPanel);

    // ---- the strip under it -------------------------------------------------
    const saying = element('p', 'scene-say');
    saying.setAttribute('aria-live', 'polite');
    const bag = element('div', 'scene-bag');
    const notebook = element('details', 'scene-notes');
    const notesList = element('ul');
    notebook.append(element('summary', '', `📓 ${t('scene.notes')}`), notesList);

    const text = (value) => ownDirection(element('span', '', richText(value, context)));
    const lines = (value) => value.split('\n').map((line) => element('div', '', text(line)));

    // ---- the torch ----------------------------------------------------------
    const lightOn = () => selectedItem !== null && itemById.get(selectedItem)?.light === true;

    function moveTorch(event) {
      const box = picture.getBoundingClientRect();
      picture.style.setProperty('--mx', `${event.clientX - box.left}px`);
      picture.style.setProperty('--my', `${event.clientY - box.top}px`);
    }
    picture.addEventListener('pointermove', moveTorch);
    picture.addEventListener('pointerdown', moveTorch);
    picture.addEventListener('pointerleave', () => {
      picture.style.setProperty('--mx', OFF_SCREEN);
      picture.style.setProperty('--my', OFF_SCREEN);
    });

    function refreshTorch() {
      picture.classList.toggle('dark', lightOn());
    }

    // ---- drawing ------------------------------------------------------------
    function drawObjects() {
      objectsLayer.replaceChildren(...view.objects.map((id) => {
        const object = objectById.get(id);
        const node = button('scene-object', [element('span', 'icon', object.icon), ...(object.badge ? [element('span', 'badge-number', object.badge)] : [])], () => tapObject(object));
        node.style.left = `${object.x}%`;
        node.style.top = `${object.y}%`;
        node.setAttribute('aria-label', object.text);
        node.title = object.text;
        node.classList.toggle('secret', object.secret === true);
        node.classList.toggle('has-lock', view.openLocks.some((lockId) => data.locks.find((lock) => lock.id === lockId)?.object === id));
        if (view.labels[id]) node.append(element('span', 'object-label', view.labels[id]));
        return node;
      }));
    }

    function drawBag() {
      bag.replaceChildren(
        element('span', 'bag-label', `🎒 ${t('scene.bag')}`),
        ...(view.items.length === 0 ? [element('span', 'bag-empty', t('scene.bagEmpty'))] : view.items.map((id) => {
          const item = itemById.get(id);
          const node = button('scene-item', `${item.icon} ${item.text}`, () => {
            selectedItem = selectedItem === id ? null : id;
            refreshTorch();
            drawBag();
            if (!selectedItem) saying.textContent = '';
            else saying.textContent = format(item.light ? 'scene.lightOn' : 'scene.selected', { item: item.text });
          });
          node.setAttribute('aria-pressed', String(selectedItem === id));
          return node;
        })),
      );
    }

    let knownNotes = 0;
    function drawNotes() {
      // A new note opens the notebook by itself: the team needs what is written in it.
      if (view.notes.length > knownNotes) notebook.open = true;
      knownNotes = view.notes.length;
      notesList.replaceChildren(...view.notes.map((note) => element('li', '', lines(note))));
      notebook.hidden = view.notes.length === 0;
    }

    function drawSaying() {
      if (view.say) saying.replaceChildren(text(view.say));
    }

    /** A found inscription appears large on the picture, with a flash. It stays until it is tapped. */
    function showInscription() {
      if (!view.reveal) {
        inscription.hidden = true;
        return;
      }
      const close = button('quiet', t('scene.lockClose'), () => { inscription.hidden = true; });
      inscription.replaceChildren(element('div', 'inscription-text', lines(view.reveal)), close);
      inscription.hidden = false;
      inscription.classList.remove('flash');
      void inscription.offsetWidth; // restarts the animation
      inscription.classList.add('flash');
    }

    function drawAll() {
      drawObjects();
      drawBag();
      drawNotes();
      drawSaying();
      refreshTorch();
    }

    // ---- locks --------------------------------------------------------------
    function openLockPanel(lock) {
      const picked = [];
      const slots = element('div', 'lock-slots');
      const options = element('div', 'lock-options');
      const redraw = () => {
        slots.replaceChildren(...Array.from({ length: lock.length }, (_, i) => {
          const option = lock.options.find((candidate) => candidate.id === picked[i]);
          const slot = element('span', 'lock-slot', option ? [option.icon, option.text].filter(Boolean).join(' ') : '?');
          if (option?.colour) slot.style.setProperty('--colour', option.colour);
          const label = lock.slotLabels?.[i];
          return label ? element('div', 'lock-slot-wrap', [element('span', 'lock-slot-label', text(label)), slot]) : slot;
        }));
      };
      lock.options.forEach((option) => {
        const node = button('lock-option', [option.icon, option.text].filter(Boolean).join(' '), async () => {
          if (picked.length >= lock.length || picked.includes(option.id) || busy) return;
          picked.push(option.id);
          node.disabled = true;
          redraw();
          if (picked.length === lock.length) {
            lockPanel.hidden = true;
            await step(`l:${lock.id}=${picked.join(',')}`);
          }
        });
        if (option.colour) node.style.setProperty('--colour', option.colour);
        options.append(node);
      });
      const close = button('secondary', t('scene.lockClose'), () => { lockPanel.hidden = true; });
      const clear = button('secondary', t('scene.lockClear'), () => {
        picked.length = 0;
        options.querySelectorAll('button').forEach((node) => { node.disabled = false; });
        redraw();
      });
      lockPanel.replaceChildren(
        ...(lock.prompt ? [element('div', 'lock-prompt', lines(lock.prompt))] : []),
        slots, options, element('div', 'lock-actions', [clear, close]),
      );
      lockPanel.classList.toggle('compact', Boolean(lock.slotLabels));
      lockPanel.hidden = false;
      redraw();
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

    // ---- acting -------------------------------------------------------------
    function remember() {
      try { sessionStorage.setItem(storeKey, JSON.stringify(log)); } catch { /* private mode: the scene still works */ }
    }

    /** Sends the whole log plus one new action; keeps it only if the server accepts it. */
    async function step(action) {
      if (busy || finished) return;
      busy = true;
      const result = await sceneAct([...log, action].join(ACTION_SEPARATOR));
      busy = false;
      if (!result.ok) {
        saying.textContent = t('play.error.generic');
        return;
      }
      log.push(action);
      remember();
      view = result.view;
      selectedItem = null;
      drawAll();
      showInscription();
      callFor(view.call);
      if (view.solved) {
        finished = true;
        picture.classList.add('won');
        setTimeout(() => submit(log.join(ACTION_SEPARATOR)), WIN_PAUSE_MS);
      }
    }

    function tapObject(object) {
      const lock = data.locks.find((candidate) => candidate.object === object.id && view.openLocks.includes(candidate.id));
      if (selectedItem) step(`u:${object.id}+${selectedItem}`);
      else if (lock) openLockPanel(lock);
      else step(`t:${object.id}`);
    }

    container.replaceChildren(picture, saying, bag, notebook);
    drawAll();
    saying.textContent = saying.textContent || t('scene.start');

    // Coming back to a scene in progress (a refresh): ask the server where the team was.
    if (log.length > 0) {
      sceneAct(log.join(ACTION_SEPARATOR)).then((result) => {
        if (result.ok) {
          // The last thing found is shown again: a child may just have opened the piece it was waiting for.
          view = result.view;
          drawAll();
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
