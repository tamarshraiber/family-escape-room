/**
 * The bridge between the outside world (admin setup, screens) and the engine.
 * It checks a setup request, builds the plan from the game pack, creates the
 * session, and remembers who is playing (names are needed by screens, the
 * engine itself only knows ids and roles).
 */

import { buildPlan } from '../games/buildPlan.js';
import { createSessionManager } from '../engine/sessionManager.js';
import { PHASES } from '../engine/gameSession.js';
import { validate } from '../validation/validator.js';

const SECONDS_PER_MINUTE = 60;

/** The setup request is wrong; the message is safe to show to the admin. */
export class SetupError extends Error {}

/**
 * @typedef {object} PublicPlayer
 * @property {string} id
 * @property {'child' | 'adult'} role
 * @property {string} [name]   Children have names; adults are anonymous for now.
 */

/**
 * @param {object} options
 * @param {Record<string, import('../games/loadGamePack.js').GamePack>} options.packs  Loaded games by id.
 * @param {{ turns: any, scoring: any, hints: any }} options.config
 * @param {ReturnType<typeof createSessionManager>} [options.manager]
 * @param {() => number} [options.random]
 * @param {() => number} [options.now]
 */
export function createSessionService({ packs, config, manager = createSessionManager(), random, now }) {
  /** What the service remembers about each game besides the engine's own state.
   * @type {Map<string, { players: PublicPlayer[], pack: import('../games/loadGamePack.js').GamePack, language: string }>} */
  const metaBySession = new Map();

  /**
   * The story text for the current moment, in the game's language, so the screen
   * never needs the story files. Media stays a relative path (it lives behind mediaBaseUrl).
   * @param {{ pack: any, language: string }} meta
   * @param {any} state
   */
  function storyFor({ pack, language }, state) {
    const strings = pack.locales[language].strings;
    const text = (key) => strings[key] ?? key;
    const story = pack.story;
    const stop = [...story.rides, story.controlRoom].find((candidate) => candidate.id === state.stopId);
    const extra = {};
    if (stop) extra.stopTitle = text(stop.titleKey);

    /** @type {{ textKey: string, media?: any } | undefined} */
    let scene;
    if (state.phase === PHASES.INTRO) scene = story.intro;
    else if (state.phase === PHASES.ENDING) scene = story.ending;
    else if (state.phase === PHASES.ARRIVAL) scene = stop.arrival;
    else if (state.phase === PHASES.DEPARTURE) scene = stop.departure;
    if (scene) extra.scene = { text: text(scene.textKey), ...(scene.media ? { media: scene.media } : {}) };
    return extra;
  }

  /** The state a screen may see, plus who is playing and the story text. @param {string} id */
  function stateOf(id) {
    const session = manager.get(id);
    if (!session) return undefined;
    const meta = metaBySession.get(id);
    const state = session.getPublicState();
    return { ...state, ...storyFor(meta, state), players: meta.players };
  }

  /** @param {any} setup */
  function create(setup) {
    const { valid, errors } = validate('setup', setup);
    if (!valid) throw new SetupError(`Invalid setup: ${errors.join('; ')}`);

    const pack = Object.hasOwn(packs, setup.gameId) ? packs[setup.gameId] : undefined;
    if (!pack) throw new SetupError(`Unknown game "${setup.gameId}"`);
    if (!pack.manifest.languages.includes(setup.language)) {
      throw new SetupError(`Game "${setup.gameId}" has no language "${setup.language}"`);
    }
    const length = pack.manifest.lengths.find((option) => option.minutes === setup.minutes);
    if (!length) throw new SetupError(`Game "${setup.gameId}" has no ${setup.minutes}-minute length`);

    /** @type {PublicPlayer[]} */
    const players = [
      ...setup.children.map((child, i) => ({ id: `child-${i + 1}`, role: 'child', name: child.name })),
      ...Array.from({ length: setup.adults }, (_, i) => ({ id: `adult-${i + 1}`, role: 'adult' })),
    ];

    let session;
    try {
      const stops = buildPlan(pack, { language: setup.language, rides: length.rides });
      session = manager.create({
        stops,
        players: players.map(({ id, role }) => ({ id, role })),
        hintPolicy: setup.hintPolicy,
        durationSeconds: setup.minutes * SECONDS_PER_MINUTE,
        config,
        random,
        now,
      });
    } catch (error) {
      throw new SetupError(error.message);
    }
    metaBySession.set(session.id, { players, pack, language: setup.language });
    return { sessionId: session.id, players, state: stateOf(session.id) };
  }

  return {
    create,
    stateOf,
    get: (id) => manager.get(id),

    /**
     * Called every tick: lets automatic hints appear and reports the games whose
     * screens need a fresh state (a running game has a moving countdown).
     * @returns {string[]} ids of the games in progress
     */
    tick() {
      const running = [];
      for (const id of manager.ids()) {
        const session = manager.get(id);
        const { phase } = session.getPublicState();
        if (phase === PHASES.LOBBY || phase === PHASES.FINISHED) continue;
        session.tick();
        running.push(id);
      }
      return running;
    },
  };
}
