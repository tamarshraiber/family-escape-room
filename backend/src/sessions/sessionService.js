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

/** A ride or the control room, by id, as the story describes it. */
const storyStopOf = (story, stopId) => [...story.rides, story.controlRoom].find((candidate) => candidate.id === stopId);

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
 * @param {{ turns: any, scoring: any, hints: any, childKeys: any }} options.config
 * @param {ReturnType<typeof createSessionManager>} [options.manager]
 * @param {() => number} [options.random]
 * @param {() => number} [options.now]
 */
export function createSessionService({ packs, config, manager = createSessionManager(), random, now }) {
  /** What the service remembers about each game besides the engine's own state.
   * @type {Map<string, { players: PublicPlayer[], pack: import('../games/loadGamePack.js').GamePack, language: string }>} */
  const metaBySession = new Map();

  /** A scene's media as a list, whether the story gives one item or several. */
  const mediaList = (scene) => [scene?.media ?? []].flat();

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
    const storyStop = (stopId) => storyStopOf(story, stopId);
    const stop = storyStop(state.stopId);
    const extra = {};
    if (stop) extra.stopTitle = text(stop.titleKey);
    if (story.music) extra.music = { ...story.music };
    // The park map: each stop's name and its spot (icon and place) from the story.
    if (state.stops) {
      extra.stops = state.stops.map((entry) => {
        const { titleKey, map, departure } = storyStop(entry.id);
        // A solved stop's clue card is part of its journey log.
        const card = entry.status === 'done' && departure.cardKey ? [text(departure.cardKey)] : [];
        return { ...entry, journal: [...entry.journal, ...card], title: text(titleKey), ...(map ? { spot: { ...map } } : {}) };
      });
      if (story.map?.image) extra.mapImage = { ...story.map.image };
    }

    /** @type {{ textKey: string, media?: any } | undefined} */
    let scene;
    if (state.phase === PHASES.INTRO) scene = story.intro;
    else if (state.phase === PHASES.ENDING) scene = story.ending;
    else if (state.phase === PHASES.ARRIVAL) scene = stop.arrival;
    else if (state.phase === PHASES.DEPARTURE) scene = stop.departure;
    if (scene) extra.scene = { text: text(scene.textKey), media: mediaList(scene), lineStarts: scene.lineStarts };
    if (scene?.cardKey) extra.scene.card = text(scene.cardKey);
    // A stalled ride is the first frame of its departure clip, so the screen has it behind the arrival and the puzzles.
    // The lobby waits on the opening's first frame, and the summary stays on the ending.
    let still;
    if (state.phase === PHASES.LOBBY) still = mediaList(story.intro)[0];
    else if (state.phase === PHASES.FINISHED) still = mediaList(story.ending).at(-1);
    else if (stop && state.phase !== PHASES.DEPARTURE) still = mediaList(stop.arrival)[0] ?? mediaList(stop.departure)[0];
    if (still) extra.backdrop = still;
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
        // The engine also needs a child's age and level, to pick their questions; screens need only names.
        players: players.map(({ id, role }, i) => (
          role === 'child' ? { id, role, age: setup.children[i].age, level: setup.children[i].level } : { id, role }
        )),
        hintPolicy: setup.hintPolicy ?? config.hints.defaultPolicy,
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

  /**
   * A solved stop to look at again from the park map, with its title.
   * @param {string} id
   * @param {string} stopId
   */
  function review(id, stopId) {
    const session = manager.get(id);
    if (!session) return undefined;
    const { pack, language } = metaBySession.get(id);
    const shown = session.review(stopId);
    const { titleKey } = storyStopOf(pack.story, stopId);
    return { ...shown, title: pack.locales[language].strings[titleKey] ?? titleKey };
  }

  return {
    create,
    stateOf,
    review,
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
