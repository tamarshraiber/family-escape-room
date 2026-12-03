/**
 * The "how to play" window, opened from the 📖 button of the toolbar on every page.
 * Its numbers (points, hint costs, number of hints) come from the backend's config,
 * the same numbers the scoring uses, so the instructions can never disagree with the game.
 */

import { fetchApi } from './api.js';
import { button, element } from './dom.js';
import { format, t } from './i18n.js';

/** A score line: what earns or costs points, and the amount (kept left-to-right so "+100" stays whole). */
function scoreRow(label, amount) {
  const value = element('span', 'rules-amount', amount);
  value.dir = 'ltr';
  return element('li', '', [element('span', '', label), value]);
}

/** The hint-cost lines: one per hint number, and the last cost repeats for every further hint. */
function hintCostRows(costs) {
  return costs.map((cost, i) => {
    const n = i + 1;
    const key = n === costs.length ? 'rules.score.hintAndOn' : 'rules.score.hint';
    return scoreRow(format(key, { n }), `−${cost}`);
  });
}

function section(titleKey, ...content) {
  return element('section', 'rules-section', [element('h3', '', t(titleKey)), ...content]);
}

/** @param {{ scoring: any, hints: { autoFirstAfterSeconds: number, defaultPolicy: { mode: string, maxHints: number } } }} rules */
function buildRules({ scoring, hints }) {
  const { mode, maxHints } = hints.defaultPolicy;
  const hintText = format(`rules.hints.${mode}`, { max: maxHints, first: hints.autoFirstAfterSeconds });
  return [
    section('rules.goal.title', element('p', '', t('rules.goal')), element('p', '', t('rules.clock'))),
    section('rules.children.title', element('p', '', t('rules.children'))),
    section(
      'rules.score.title',
      element('p', '', t('rules.score.intro')),
      element('ul', 'rules-score', [
        scoreRow(t('rules.score.puzzle'), `+${scoring.puzzleBonus}`),
        scoreRow(format('rules.score.time', { seconds: scoring.timeBonus.perSeconds }), `+${scoring.timeBonus.points}`),
        ...(mode === 'off' ? [] : hintCostRows(scoring.hintCosts)),
        scoreRow(t('rules.score.overrun'), `−${scoring.overrunPenaltyPerMinute}`),
      ]),
      element('p', 'rules-note', t('rules.score.note')),
    ),
    section('rules.hints.title', element('p', '', hintText), ...(mode === 'off' ? [] : [element('p', '', t('rules.hints.full'))])),
  ];
}

/** Opens the window. The numbers are asked for when it opens, so it always shows the current config. */
export async function openRules() {
  const dialog = element('dialog', 'rules-dialog');
  dialog.setAttribute('aria-labelledby', 'rules-title');
  const title = element('h2', '', `📖 ${t('rules.title')}`);
  title.id = 'rules-title';
  const close = button('button rules-close', t('rules.close'), () => dialog.close());
  const body = element('div', 'rules-body', element('p', '', t('status.connecting')));
  dialog.append(title, body, close);
  dialog.addEventListener('close', () => dialog.remove());
  // A click on the dimmed area around the window closes it too.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  dialog.showModal();
  try {
    const { rules } = await fetchApi('/api/config');
    body.replaceChildren(...buildRules(rules));
  } catch {
    body.replaceChildren(element('p', 'form-error', t('rules.error')));
  }
}
