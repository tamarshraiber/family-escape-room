/**
 * The end-of-game screen: the family's score with every line of the itemized
 * report, and what each player did. A simple version; the per-child pages and
 * badges are polished in Stage 7.
 */

import { format, t } from './i18n.js';

/** One report line as readable text. */
function describeLine(line) {
  switch (line.type) {
    case 'hint-cost':
      return format('report.line.hint-cost', { n: line.hintNumber });
    case 'time-bonus':
      return format('report.line.time-bonus', { seconds: line.secondsRemaining });
    case 'overrun-penalty':
      return format('report.line.overrun-penalty', { minutes: line.minutesOver });
    default:
      return t(`report.line.${line.type}`);
  }
}

/** A signed amount with a real minus sign, so negative numbers read the same in both directions. */
const signed = (amount) => (amount > 0 ? `+${amount}` : amount < 0 ? `−${Math.abs(amount)}` : '0');

/**
 * @param {HTMLElement} container
 * @param {{ report: any, players: any[] }} summary
 * @param {(playerId: string) => string} nameOf
 */
export function renderSummary(container, summary, nameOf) {
  const title = document.createElement('h2');
  title.className = 'summary-title';
  title.textContent = `🏆 ${t('summary.title')} 🏆`;

  // The family always succeeds: how the clock ended only changes the second line.
  const overTime = summary.report.lines.some((line) => line.type === 'overrun-penalty');
  const praise = document.createElement('div');
  praise.className = 'summary-praise';
  const cheers = document.createElement('p');
  cheers.className = 'summary-cheers';
  cheers.textContent = t('summary.cheers');
  const found = document.createElement('p');
  found.textContent = t(overTime ? 'summary.praise.late' : 'summary.praise.onTime');
  praise.append(cheers, found);

  const score = document.createElement('p');
  score.className = 'summary-score';
  score.textContent = `${t('summary.score')}: ${summary.report.score}`;

  const lines = document.createElement('ul');
  lines.className = 'report';
  for (const line of summary.report.lines) {
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = describeLine(line);
    const amount = document.createElement('strong');
    amount.textContent = signed(line.amount);
    item.append(label, amount);
    lines.append(item);
  }

  const playersTitle = document.createElement('h3');
  playersTitle.textContent = t('summary.players');
  const players = document.createElement('ul');
  players.className = 'report';
  for (const player of summary.players.filter((candidate) => candidate.role === 'child')) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = nameOf(player.id);
    const facts = document.createElement('span');
    facts.textContent = [
      format('summary.turns', { n: player.turns }),
      format('summary.unlocks', { n: player.unlockedPuzzleIds.length }),
    ].join(' · ');
    item.append(name, facts);
    players.append(item);
  }
  // Adults appear together as one line: they have no individual stats.
  const adultCount = summary.players.filter((candidate) => candidate.role === 'adult').length;
  const adults = document.createElement('li');
  adults.textContent = format('play.adultsCount', { n: adultCount });
  players.append(adults);

  const back = document.createElement('a');
  back.className = 'button';
  back.href = 'index.html';
  back.textContent = t('setup.back');

  container.replaceChildren(title, praise, score, lines, playersTitle, players, back);
}
