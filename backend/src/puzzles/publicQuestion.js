/**
 * Shared helper for puzzle plugins: the fields of a question that are safe to
 * show in the browser. Hints are left out on purpose: they are revealed one by
 * one by the engine's hint policy. Correct answers, locked pieces and journal
 * notes never leave the server through here.
 */

/** @typedef {{ id: string, type: string, prompt: string, level?: number, title?: string, tag?: string, clues?: string[], display?: object }} PublicQuestionBase */

const OPTIONAL_PUBLIC_FIELDS = ['level', 'title', 'tag', 'clues', 'display'];

/**
 * @param {PublicQuestionBase} question
 * @returns {PublicQuestionBase}
 */
export function publicBase(question) {
  const base = { id: question.id, type: question.type, prompt: question.prompt };
  for (const field of OPTIONAL_PUBLIC_FIELDS) {
    if (question[field] !== undefined) base[field] = structuredClone(question[field]);
  }
  return base;
}
