/**
 * The admin setup screen: who is playing and how the game is run. The admin
 * decides everything about the people: how many adults (at least one), how
 * many children (maybe none), and each child's name, age and level. There are
 * no preset values for people. The form keeps what was entered in a small
 * state object, so switching the interface language redraws the labels without
 * losing anything. The server validates the request again; this page only
 * helps the admin fill it in.
 */

import { ApiError, fetchApi, postApi } from './api.js';
import { initI18n, t } from './i18n.js';
import { renderLanguagePicker } from './languagePicker.js';
import { pickTexts } from './hub.js';

// Starting values for the hint settings only (people have none). The admin can change them.
const HINT_DEFAULTS = Object.freeze({ mode: 'on-request', maxHints: 5 });
// Protects the page from a typo like 1000000 children; far above any real family.
const MAX_CHILDREN = 30;
const LEVELS = ['easy', 'medium', 'hard'];
const HINT_MODES = ['off', 'on-request', 'automatic'];
const PLAY_PAGE = 'play.html';

const params = new URLSearchParams(location.search);
const formElement = document.getElementById('setup-form');
const titleElement = document.getElementById('game-title');
const pickerElement = document.getElementById('language-picker');
const errorElement = document.getElementById('setup-error');

/** A child the admin has not filled in yet: nothing is preselected. */
const newChild = () => ({ name: '', age: '', level: '' });

let uiLanguage = '';
let game = null;
/** What the admin has entered so far. */
let form = null;
let submitting = false;
/** The part of the form that lists the children, redrawn alone while the admin types a count. */
let childrenElement = null;

/** A labelled field: <label> text, then the control, so a screen reader reads them together. */
function field(labelText, control) {
  const label = document.createElement('label');
  label.className = 'field';
  const text = document.createElement('span');
  text.textContent = labelText;
  label.append(text, control);
  return label;
}

function input(type, value, onInput, attributes = {}) {
  const element = document.createElement('input');
  element.type = type;
  element.value = value;
  for (const [name, attributeValue] of Object.entries(attributes)) element.setAttribute(name, attributeValue);
  element.addEventListener('input', () => onInput(element.value));
  return element;
}

/** @param {string} [placeholder] If given, an empty first choice that is selected until the admin picks. */
function select(options, value, labelOf, onChange, placeholder) {
  const element = document.createElement('select');
  if (placeholder !== undefined) {
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = placeholder;
    empty.selected = String(value) === '';
    element.append(empty);
  }
  for (const option of options) {
    const item = document.createElement('option');
    item.value = String(option);
    item.textContent = labelOf(option);
    item.selected = String(option) === String(value);
    element.append(item);
  }
  element.addEventListener('change', () => onChange(element.value));
  return element;
}

function section(titleText, ...children) {
  const set = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = titleText;
  set.append(legend, ...children);
  return set;
}

function buildChildRow(child, index) {
  const row = document.createElement('div');
  row.className = 'child-row';
  row.append(
    field(`${t('setup.childName')} ${index + 1}`, input('text', child.name, (value) => { child.name = value; }, { maxlength: 50 })),
    field(t('setup.childAge'), input('number', child.age, (value) => { child.age = value; }, { min: 1 })),
    field(
      t('setup.childLevel'),
      select(LEVELS, child.level, (level) => t(`level.${level}`), (value) => { child.level = value; }, t('setup.choose')),
    ),
  );
  return row;
}

function drawChildren() {
  childrenElement.replaceChildren(...form.children.map(buildChildRow));
}

/** The admin typed a number of children: keep the rows already filled in, add empty ones or drop the last ones. */
function setChildCount(text) {
  form.childCount = text;
  const count = Math.min(Math.max(Math.trunc(Number(text)) || 0, 0), MAX_CHILDREN);
  while (form.children.length < count) form.children.push(newChild());
  form.children.length = count;
  drawChildren();
}

function draw() {
  childrenElement = document.createElement('div');

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'button';
  submit.textContent = t('setup.start');
  submit.disabled = submitting;

  formElement.replaceChildren(
    section(
      t('setup.game'),
      field(t('setup.language'), select(game.languages, form.language, (code) => code.toUpperCase(), (value) => { form.language = value; })),
      field(
        t('setup.length'),
        select(game.lengths.map((length) => length.minutes), form.minutes, (minutes) => `${minutes} ${t('setup.minutesUnit')}`, (value) => { form.minutes = Number(value); }),
      ),
    ),
    section(
      t('setup.players'),
      field(t('setup.adults'), input('number', form.adults, (value) => { form.adults = value; }, { min: 1 })),
      field(t('setup.childCount'), input('number', form.childCount, setChildCount, { min: 0, max: MAX_CHILDREN })),
      childrenElement,
    ),
    section(
      t('setup.hints'),
      field(t('setup.hintMode'), select(HINT_MODES, form.hintMode, (mode) => t(`hints.mode.${mode}`), (value) => { form.hintMode = value; })),
      field(t('setup.maxHints'), input('number', form.maxHints, (value) => { form.maxHints = value; }, { min: 0 })),
    ),
    submit,
  );
  drawChildren();
}

/** Turns the form into the request the backend expects, or returns null if something is missing. */
function buildRequest() {
  const adults = Number(form.adults);
  const maxHints = Number(form.maxHints);
  if (form.adults === '' || !Number.isInteger(adults) || adults < 1) return null;
  if (form.maxHints === '' || !Number.isInteger(maxHints) || maxHints < 0) return null;

  const children = form.children.map((child) => ({ name: child.name.trim(), age: Number(child.age), level: child.level }));
  const complete = children.every(
    (child) => child.name !== '' && Number.isInteger(child.age) && child.age >= 1 && LEVELS.includes(child.level),
  );
  if (!complete || form.children.some((child) => child.age === '')) return null;

  return {
    gameId: game.id,
    language: form.language,
    minutes: form.minutes,
    adults,
    children,
    hintPolicy: { mode: form.hintMode, maxHints },
  };
}

function showError(message, detail) {
  errorElement.textContent = detail ? `${message} (${detail})` : message;
}

formElement.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorElement.textContent = '';
  // Say exactly why a fractional age is refused, instead of the general "incomplete" message.
  if (form.children.some((child) => child.age !== '' && !Number.isInteger(Number(child.age)))) {
    showError(t('setup.error.ageWhole'));
    return;
  }
  const request = buildRequest();
  if (!request) {
    showError(t('setup.error.incomplete'));
    return;
  }
  submitting = true;
  draw();
  try {
    const { sessionId } = await postApi('/api/sessions', request);
    location.href = `${PLAY_PAGE}?session=${encodeURIComponent(sessionId)}`;
  } catch (error) {
    // The server's own text (English) is shown as a detail, next to a translated sentence.
    showError(t('setup.error.failed'), error instanceof ApiError ? error.message : '');
    submitting = false;
    draw();
  }
});

function showTitle() {
  titleElement.textContent = pickTexts(game, uiLanguage).title;
}

try {
  const { languages, current } = await initI18n();
  uiLanguage = current;
  const games = await fetchApi('/api/games');
  game = games.find((entry) => entry.id === params.get('game'));
  if (!game || !game.playable) throw new Error('unknown or unplayable game');

  form = {
    language: game.languages.includes(current) ? current : game.defaultLanguage,
    minutes: game.lengths[0].minutes,
    adults: '',
    childCount: '',
    children: [],
    hintMode: HINT_DEFAULTS.mode,
    maxHints: HINT_DEFAULTS.maxHints,
  };
  renderLanguagePicker(pickerElement, languages, current, (code) => {
    uiLanguage = code;
    showTitle();
    draw();
  });
  showTitle();
  draw();
} catch {
  errorElement.textContent = t('setup.error.noGame');
}
