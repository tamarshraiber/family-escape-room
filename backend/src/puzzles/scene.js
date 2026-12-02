import { publicBase } from './publicQuestion.js';

/**
 * Scene puzzle (a digital escape-room scene): a picture with things to tap,
 * items to pick up and use, and locks to open. All the rules live in the question
 * file; this module only knows how to play them.
 *
 * The browser never holds the rules or the lock solutions. It sends the list of
 * everything the team did so far (the "log") and the server replays it from the
 * start, which keeps the server in charge and needs no state between requests.
 * The puzzle is solved when the scene's goal flag gets set.
 *
 * A log is text: actions separated by ";"
 *   t:<object>               tap an object
 *   u:<object>+<item>        use an item on an object
 *   l:<lock>=<id>,<id>,...   try a combination on a lock
 * @typedef {import('./registry.js').PuzzlePlugin} PuzzlePlugin
 */

export const ACTION_SEPARATOR = ';';
const MAX_ACTIONS = 400;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** @typedef {{ kind: 'tap', object: string } | { kind: 'use', object: string, item: string } | { kind: 'lock', lock: string, value: string[] }} Action */

/** @returns {Action[] | null} null when the log is not well formed */
export function parseLog(log) {
  if (typeof log !== 'string') return null;
  if (log === '') return [];
  const parts = log.split(ACTION_SEPARATOR);
  if (parts.length > MAX_ACTIONS) return null;
  const actions = [];
  for (const part of parts) {
    const tap = /^t:([\w-]+)$/.exec(part);
    const use = /^u:([\w-]+)\+([\w-]+)$/.exec(part);
    const lock = /^l:([\w-]+)=([\w-]+(?:,[\w-]+)*)$/.exec(part);
    if (tap && ID.test(tap[1])) actions.push({ kind: 'tap', object: tap[1] });
    else if (use && ID.test(use[1]) && ID.test(use[2])) actions.push({ kind: 'use', object: use[1], item: use[2] });
    else if (lock && ID.test(lock[1])) actions.push({ kind: 'lock', lock: lock[1], value: lock[2].split(',') });
    else return null;
  }
  return actions;
}

const listOf = (value) => value ?? [];

/**
 * Replays a log on a scene.
 * @returns {{ view: object, solved: boolean, refused: string | null }}  `refused` explains an action that could not happen at all (a wrong log, not a wrong guess)
 */
export function playScene(question, actions) {
  const { scene } = question;
  const visible = new Set(scene.objects.filter((object) => !object.hidden).map((object) => object.id));
  const flags = new Set();
  const inventory = [];
  const notes = [];
  const openLocks = new Set();
  const labels = {};
  const fired = new Set();
  let say = '';
  let reveal = '';
  let call = [];
  let refused = null;

  const satisfied = (rule) => listOf(rule.requires).every((flag) => flags.has(flag)) && !listOf(rule.unless).some((flag) => flags.has(flag));

  function apply(effects) {
    for (const item of listOf(effects.give)) if (!inventory.includes(item)) inventory.push(item);
    for (const item of listOf(effects.take)) if (inventory.includes(item)) inventory.splice(inventory.indexOf(item), 1);
    for (const flag of listOf(effects.set)) flags.add(flag);
    for (const object of listOf(effects.show)) visible.add(object);
    for (const object of listOf(effects.hide)) visible.delete(object);
    for (const lock of listOf(effects.open)) openLocks.add(lock);
    if (effects.note) notes.push(effects.note);
    // A name tag that stays on the object the rule was about.
    if (effects.label && effects.object) labels[effects.object] = effects.label;
    // The note is shown big on the picture, like an inscription that has just been found.
    if (effects.reveal && effects.note) reveal = effects.note;
    // The scene needs these locked pieces now: the screen calls a child for each.
    if (effects.call) call = [...effects.call];
    if (effects.say) say = effects.say;
  }

  /** First rule of this kind that fits the moment and has not been used up. */
  function fire(match) {
    const rule = scene.rules.find((candidate, index) => match(candidate) && satisfied(candidate) && !(candidate.once && fired.has(index)));
    if (!rule) return false;
    if (rule.once) fired.add(scene.rules.indexOf(rule));
    apply(rule);
    return true;
  }

  for (const action of actions) {
    say = '';
    reveal = '';
    call = [];
    if (action.kind === 'tap') {
      if (!visible.has(action.object)) { refused = `"${action.object}" is not on the screen`; break; }
      if (!fire((rule) => rule.on === 'tap' && rule.object === action.object)) say = scene.nothing;
    } else if (action.kind === 'use') {
      if (!visible.has(action.object) || !inventory.includes(action.item)) { refused = `cannot use "${action.item}" on "${action.object}"`; break; }
      if (!fire((rule) => rule.on === 'use' && rule.object === action.object && rule.item === action.item)) say = scene.nothingHappens;
    } else {
      const lock = listOf(scene.locks).find((candidate) => candidate.id === action.lock);
      if (!lock || !openLocks.has(lock.id)) { refused = `lock "${action.lock}" is not open`; break; }
      const right = action.value.length === lock.solution.length && action.value.every((id, i) => id === lock.solution[i]);
      if (!right) say = lock.wrong;
      else {
        openLocks.delete(lock.id);
        fire((rule) => rule.on === 'lock' && rule.lock === lock.id);
      }
    }
  }

  return {
    solved: flags.has(scene.goal),
    refused,
    view: {
      objects: [...visible],
      items: [...inventory],
      notes: [...notes],
      openLocks: [...openLocks],
      say,
      reveal,
      call,
      labels: { ...labels },
      solved: flags.has(scene.goal),
    },
  };
}

/** Everything a rule or a walkthrough can name, to catch typos when the game loads. */
function referenceProblem(question) {
  const { scene } = question;
  const objects = new Set(scene.objects.map((object) => object.id));
  const items = new Set(scene.items.map((item) => item.id));
  const locks = new Set(listOf(scene.locks).map((lock) => lock.id));
  const unique = (list) => new Set(list).size === list.length;
  if (!unique([...scene.objects.map((o) => o.id), ...scene.items.map((i) => i.id), ...listOf(scene.locks).map((l) => l.id)])) return 'objects, items and locks must have different ids';
  for (const lock of listOf(scene.locks)) {
    const options = new Set(lock.options.map((option) => option.id));
    if (!objects.has(lock.object)) return `lock "${lock.id}" sits on an unknown object`;
    if (!lock.solution.every((id) => options.has(id))) return `lock "${lock.id}" has a solution that is not among its options`;
    if (lock.slotLabels && lock.slotLabels.length !== lock.solution.length) return `lock "${lock.id}" needs one slot label for every slot`;
  }
  for (const rule of scene.rules) {
    if (rule.on !== 'lock' && !objects.has(rule.object)) return `a rule names an unknown object "${rule.object}"`;
    if (rule.on === 'use' && !items.has(rule.item)) return `a rule names an unknown item "${rule.item}"`;
    if (rule.on === 'lock' && !locks.has(rule.lock)) return `a rule names an unknown lock "${rule.lock}"`;
    if ([...listOf(rule.give), ...listOf(rule.take)].some((item) => !items.has(item))) return 'a rule gives or takes an unknown item';
    if ([...listOf(rule.show), ...listOf(rule.hide)].some((object) => !objects.has(object))) return 'a rule shows or hides an unknown object';
    if (listOf(rule.open).some((lock) => !locks.has(lock))) return 'a rule opens an unknown lock';
    if (listOf(rule.call).some((piece) => !Object.hasOwn(question.pieces ?? {}, piece))) return 'a rule calls a child for an unknown piece';
  }
  return null;
}

/** @type {PuzzlePlugin & { act: (question: any, log: unknown) => { ok: boolean, view?: object, error?: string } }} */
export const scene = {
  type: 'scene',

  check(question, answer) {
    const actions = parseLog(answer);
    if (!actions) return false;
    const { solved, refused } = playScene(question, actions);
    return solved && refused === null;
  },

  /** One step of the scene: where is the team after this log? */
  act(question, log) {
    const actions = parseLog(log);
    if (!actions) return { ok: false, error: 'The log is not well formed' };
    const { view, refused } = playScene(question, actions);
    return refused ? { ok: false, error: refused } : { ok: true, view };
  },

  /** The picture, the things on it and the locks' buttons. Rules, solutions and the walkthrough stay on the server. */
  toPublic(question) {
    const { scene: data } = question;
    return {
      ...publicBase(question),
      scene: {
        background: structuredClone(data.background),
        objects: structuredClone(data.objects),
        items: structuredClone(data.items),
        locks: listOf(data.locks).map(({ id, object, options, solution, prompt, slotLabels }) => ({
          id, object, options: structuredClone(options), length: solution.length, ...(prompt ? { prompt } : {}), ...(slotLabels ? { slotLabels: [...slotLabels] } : {}),
        })),
      },
    };
  },

  problem(question) {
    const broken = referenceProblem(question);
    if (broken) return broken;
    const actions = parseLog(question.walkthrough.join(ACTION_SEPARATOR));
    if (!actions) return 'the walkthrough is not well formed';
    const { solved, refused } = playScene(question, actions);
    if (refused) return `the walkthrough breaks a rule: ${refused}`;
    return solved ? null : 'the walkthrough does not reach the goal';
  },
};
