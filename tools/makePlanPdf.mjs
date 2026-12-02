// Builds the printable puzzle review sheet (PLAN3.pdf) straight from the game data,
// so the paper copy can never drift from games/<id>/. Usage: node tools/makePlanPdf.mjs [gameId] [out.pdf]
// Needs Chrome or Edge installed (used only to turn the HTML into a PDF).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findSolution } from '../backend/src/puzzles/lights.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const gameId = process.argv[2] ?? 'bear-family';
const outPdf = path.resolve(process.argv[3] ?? path.join(root, 'PLAN3.pdf'));
const dir = path.join(root, 'games', gameId);
const read = (file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
const story = read('story.json');
const plan = read('plan.json');
const strings = read('locales/he.json').strings;
const bank = new Map(read('questions/he.json').questions.map((q) => [q.id, q]));

const AGE_LABELS = ['3–4', '5–6', '7–8', '9–10'];
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const bold = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const chip = (label) => `<span class="lock">🔒 ${esc(label)}</span>`;

/** Clue text with [item] names and {piece} slots filled in for reading on paper. */
function clueHtml(question, text) {
  const names = new Map([...(question.items ?? []), ...(question.dials ?? [])].map((item) => [item.id, item.text]));
  return bold(text)
    .replace(/\[(\w+)\]/g, (_, id) => `<b>${esc(names.get(id) ?? id)}</b>`)
    .replace(/\{(\w+)\}/g, (_, id) => chip(question.pieces?.[id]?.label ?? id));
}

const slots = (labels) => `<div class="slots">${labels.map((l) => `<div><span class="box"></span><small>${esc(l)}</small></div>`).join('')}</div>`;

/** Lamp ring for the wheel puzzles, drawn from the options. */
function ring(options) {
  const cx = 110, cy = 110, r = 80;
  const lamps = options.map((o, i) => {
    const a = (i / options.length) * 2 * Math.PI + Math.PI / 2;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    return `<g><circle cx="${x}" cy="${y}" r="24" fill="${o.colour}" fill-opacity=".35" stroke="${o.colour}"/>
      <text x="${x}" y="${y - 8}" text-anchor="middle" font-size="11" font-weight="700">${esc(o.id)}</text>
      <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12">${esc(o.icon ?? '')}</text>
      <text x="${x}" y="${y + 16}" text-anchor="middle" font-size="9">${esc(o.text)}</text></g>`;
  });
  return `<svg class="ring" viewBox="0 0 220 220" width="190" height="190">${lamps.join('')}</svg>`;
}

function puzzleBody(q) {
  const parts = [];
  if (q.display?.cipher) {
    parts.push(`<div class="cipher">${esc(q.display.cipher)}</div>`);
    const letters = [...q.display.alphabet];
    parts.push(`<div class="alphabet">${letters.map((l, i) => `<span><b>${l}</b><small>${i + 1}</small></span>`).join('')}</div>`);
  }
  if (q.type === 'multiple-choice' && q.display?.theme === 'ring') parts.push(ring(q.options), '<div class="line">מספר הנורה:</div>');
  else if (q.type === 'multiple-choice') parts.push(`<div class="opts">${q.options.map((o) => `<span class="opt">${esc(o.text)}</span>`).join('')}</div>`);
  if (q.type === 'order') {
    parts.push(`<div class="pills">${q.items.map((i) => `<span class="pill">${esc(i.icon ?? '')} ${esc(i.text)}</span>`).join('')}</div>`);
    parts.push(slots(q.items.map((_, i) => String(i + 1))));
  }
  if (q.type === 'dials') {
    const fixed = q.dials.some((d) => d.fixed);
    if (fixed) {
      parts.push(`<div class="seq">${q.dials.map((d) => `<span class="num">${d.fixed ? (d.fixed.startsWith('{') ? chip(q.pieces[d.fixed.slice(1, -1)].label) : esc(d.fixed)) : '?'}</span>`).join('')}</div>`);
    } else {
      parts.push(slots(q.dials.map((d) => d.text ?? '')));
    }
  }
  if (q.type === 'scene') parts.push(`<div class="line">סצנה אינטראקטיבית על תמונת המתקן: ${q.scene.objects.map((o) => esc(o.icon)).join(' ')}</div>`);
  if (q.type === 'lights') parts.push(`<div class="seq">${q.grid.map((row) => `<div>${[...row].map((c) => (c === '1' ? '■' : '□')).join(' ')}</div>`).join('')}</div>`);
  if (q.type === 'input' && q.display?.letters) parts.push(slots(Array(q.display.letters).fill('')));
  else if (q.type === 'input') parts.push('<div class="line">תשובה:</div>');
  return parts.join('');
}

function puzzleHtml(q, number) {
  const clues = (q.clues ?? []).map((c) => `<li>${clueHtml(q, c)}</li>`).join('');
  return `<section class="puzzle"><h3>שלב ${number}: ${esc(q.title)} <span class="tag">${esc(q.tag ?? '')}</span></h3>
    <p>${bold(q.prompt)}</p>${clues ? `<ol>${clues}</ol>` : ''}${puzzleBody(q)}</section>`;
}

function kidTable(question, key, number, variantIds) {
  const rows = variantIds.map((id, i) => {
    const v = bank.get(id);
    const options = v.type === 'multiple-choice' ? v.options.map((o) => `<span class="opt">○ ${esc(o.text)}</span>`).join('') : '';
    return `<tr><td class="age">${AGE_LABELS[i] ?? ''}</td><td>${bold(v.prompt)}</td><td class="ans">${options}</td></tr>`;
  });
  return `<h4>פותחת את ${chip(question.pieces[key.pieceId].label)} (שלב ${number})</h4><table>${rows.join('')}</table>`;
}

function answerOf(q) {
  if (q.type === 'order') return q.correctOrder.map((id, i) => `${i + 1}. ${q.items.find((x) => x.id === id).text}`).join(' · ');
  if (q.type === 'dials' && q.dials[0].text) return q.dials.map((d, i) => `${d.text} ${q.correctValues[i]}`).join(' · ');
  if (q.type === 'dials' && q.dials.some((d) => d.fixed)) return q.correctValues.join(' , ');
  if (q.type === 'dials') return q.correctValues.join('');
  if (q.type === 'scene') return `מסלול לדוגמה: ${q.walkthrough.join(' ← ')}`;
  if (q.type === 'lights') return `לוחצים על נורות: ${findSolution(q).map((c) => c + 1).join(' , ')} (ספירה מ-1, שורה אחר שורה)`;
  if (q.type === 'multiple-choice') return `נורה ${q.correctOptionId}`;
  return q.acceptedAnswers[0];
}

const stopTitles = [...story.rides, story.controlRoom];
const pages = [];
const answers = [];
plan.stops.forEach((stop, index) => {
  const meta = stopTitles.find((s) => s.id === stop.id);
  const isRoom = stop.id === story.controlRoom.id;
  const head = isRoom ? 'סיום: ' + strings[meta.titleKey] : `מתקן ${index + 1}: ${strings[meta.titleKey]}`;
  const puzzleQs = stop.puzzles.map((p) => bank.get(p.questionId));
  const code = puzzleQs.map((q) => /ספרת הקוד: (\d)/.exec(q.journal ?? '')?.[1]).find(Boolean);
  const kids = stop.puzzles.flatMap((p, pi) => (p.keys ?? []).map((key) => ({ key, html: kidTable(bank.get(p.questionId), key, pi + 1, key.questionIds) })))
    .sort((a, b) => a.key.pieceId.localeCompare(b.key.pieceId)).map((k) => k.html);
  pages.push(`<div class="page"><h1>${esc(head)}</h1><p class="story">${esc(strings[meta.arrival.textKey])}</p>
    ${puzzleQs.map((q, i) => puzzleHtml(q, i + 1)).join('')}${code ? `<p class="code">אחרי הפתרון מקבלים ספרת קוד: <b>${code}</b></p>` : ''}
    <h2>שאלות לילדים</h2>${kids.join('')}<h5>הערות:</h5><div class="notes"></div></div>`);
  answers.push(`<h4>${esc(strings[meta.titleKey])}</h4><table>${puzzleQs.map((q, i) => `<tr><td>שלב ${i + 1}: ${esc(q.title)}</td><td><b>${esc(answerOf(q))}</b></td></tr>`).join('')}</table>`);
});
pages.push(`<div class="page"><h1>תשובות לחידות המשפחתיות</h1>${answers.join('')}<h5>הערות:</h5><div class="notes"></div></div>`);

const css = `
@page { size: A4; margin: 14mm 14mm; }
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 10.5px; color: #222; direction: rtl; margin: 0; }
.page { page-break-after: always; }
h1 { color: #3b2f9e; border-bottom: 3px solid #3b2f9e; padding-bottom: 4px; font-size: 22px; }
h2 { color: #3b2f9e; border-bottom: 2px solid #3b2f9e; font-size: 16px; margin-top: 16px; }
h3 { font-size: 15px; margin: 0 0 4px; } h4 { font-size: 12px; margin: 10px 0 3px; } h5 { font-size: 12px; margin: 14px 0 4px; }
.tag { font-size: 10px; font-weight: 400; border: 1px solid #777; border-radius: 9px; padding: 0 6px; }
.puzzle { border: 1px solid #888; border-radius: 10px; padding: 8px 12px; margin: 8px 0; break-inside: avoid; }
.story { color: #444; } p { margin: 3px 0; } ol { margin: 4px 0; padding-inline-start: 22px; line-height: 1.7; }
.lock { background: #fff3c4; border: 1px dashed #d4a017; border-radius: 4px; padding: 0 5px; font-weight: 700; }
.slots, .seq, .pills, .opts { display: flex; gap: 8px; flex-wrap: wrap; margin: 6px 0; }
.slots div { text-align: center; } .box { display: block; width: 52px; height: 28px; border: 1px solid #555; border-radius: 6px; }
.slots small { font-size: 9px; } .pill, .opt { border: 1px solid #777; border-radius: 12px; padding: 1px 9px; }
.seq { direction: ltr; } .num { border: 1px solid #555; border-radius: 6px; padding: 5px 14px; font-weight: 700; min-width: 20px; text-align: center; }
.cipher { direction: rtl; text-align: center; font-size: 26px; letter-spacing: 6px; margin: 6px 0; }
.alphabet { display: flex; flex-wrap: wrap; gap: 3px; justify-content: center; }
.alphabet span { border: 1px solid #aaa; text-align: center; padding: 1px 4px; } .alphabet b { display: block; } .alphabet small { font-size: 8px; color: #666; }
.line { border-bottom: 1px solid #666; margin: 10px 0 2px; padding-bottom: 12px; } .ring { display: block; margin: 4px auto; }
.code { margin: 10px 0; } table { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
tr { break-inside: avoid; } h4 { break-after: avoid; } td { border: 1px solid #aaa; padding: 4px 7px; vertical-align: middle; } .age { width: 34px; font-weight: 700; text-align: center; } .ans { width: 40%; }
.ans .opt { border: 0; padding: 0 6px; } .notes { height: 60px; background: repeating-linear-gradient(transparent 0 24px, #bbb 24px 25px); }
`;
const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>PLAN3</title><style>${css}</style></head><body>${pages.join('')}</body></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-pdf-'));
const htmlFile = path.join(tmp, 'plan.html');
fs.writeFileSync(htmlFile, html);
const browser = BROWSERS.find((b) => fs.existsSync(b));
if (!browser) throw new Error('Chrome or Edge is needed to make the PDF');
execFileSync(browser, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${outPdf}`, pathToFileURL(htmlFile).href], { stdio: 'ignore' });
console.log('Wrote', outPdf);
