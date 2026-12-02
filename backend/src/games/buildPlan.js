/**
 * Turns a loaded game pack into the plan the engine plays: the first N rides in
 * their fixed order, then the control room, each with its questions resolved
 * for one language. The answers stay inside these objects and never leave the server.
 */

/**
 * @param {import('./loadGamePack.js').GamePack} pack
 * @param {{ language: string, rides: number }} options
 * @returns {import('../engine/gameSession.js').PlanStop[]}
 */
export function buildPlan(pack, { language, rides }) {
  const { plan, story, questions, manifest } = pack;
  if (!plan) throw new Error(`Game "${manifest.id}" has no plan.json yet, so it cannot be played`);
  if (!(language in questions)) throw new Error(`Game "${manifest.id}" has no questions in language "${language}"`);
  if (!Number.isInteger(rides) || rides < 1 || rides > story.rides.length) {
    throw new Error(`Game "${manifest.id}" has ${story.rides.length} ride(s), cannot play ${rides}`);
  }

  const byId = new Map(questions[language].questions.map((question) => [question.id, question]));
  const stopPlans = new Map(plan.stops.map((stop) => [stop.id, stop]));
  const stopIds = [...story.rides.slice(0, rides).map((ride) => ride.id), story.controlRoom.id];

  return stopIds.map((id) => ({
    id,
    puzzles: stopPlans.get(id).puzzles.map(({ questionId, childTurn, onDemand, keys = [] }) => ({
      question: byId.get(questionId),
      childTurn: childTurn === true,
      onDemand: onDemand === true,
      keys: keys.map(({ pieceId, questionIds }) => ({ pieceId, variants: questionIds.map((variant) => byId.get(variant)) })),
    })),
  }));
}
