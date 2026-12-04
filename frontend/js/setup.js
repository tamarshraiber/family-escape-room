/**
 * The admin setup screen: who is playing and how the game is run. The admin
 * decides everything about the people: how many adults (at least one), how
 * many children (maybe none), and each child's name and age. There are
 * no preset values for people. The form keeps what was entered in a small
 * state object, so switching the interface language redraws the labels without
 * losing anything. The server validates the request again; this page only
 * helps the admin fill it in.
 */

import { ApiError, fetchApi, postApi } from './api.js';
import { format, initI18n, t } from './i18n.js';
import { pickTexts } from './hub.js';
import { renderToolbar } from './toolbar.js';

// Protects the page from a typo like 1000000 children; far above any real family.
const MAX_CHILDREN = 30;
// The numbers offered in the open list of each count box; any other number can still be typed.
const COUNT_CHOICES = Object.freeze({
  adults: { from: 1, to: 20 },
  children: { from: 0, to: 10 },
  childAge: { from: 3, to: 10 },
});
const PLAY_PAGE = 'play.html';

const params = new URLSearchParams(location.search);
const formElement = document.getElementById('setup-form');
const titleElement = document.getElementById('game-title');
const toolbarElement = document.getElementById('toolbar');
const errorElement = document.getElementById('setup-error');

/** A child the admin has not filled in yet: nothing is preselected. */
const newChild = () => ({ name: '', age: '' });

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

/**
 * A box for a number (a count or a child's age) that does both: tap it to pick from a list that opens, or type any number.
 * The list is drawn here (not the browser's own), so it can show a few rows and scroll (css/setup.css).
 * @param {string} id  Names the list, so it must be unique on the page.
 * @param {{ from: number, to: number }} choices
 */
function countInput(id, value, onInput, choices) {
  const box = input('text', value, onInput, {
    inputmode: 'numeric', autocomplete: 'off', role: 'combobox', 'aria-controls': id, 'aria-expanded': 'false',
  });
  const list = document.createElement('ul');
  list.className = 'count-list';
  list.id = id;
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  const options = [];
  for (let n = choices.from; n <= choices.to; n += 1) {
    const option = document.createElement('li');
    option.setAttribute('role', 'option');
    option.textContent = String(n);
    option.addEventListener('click', () => pick(option));
    options.push(option);
  }
  list.append(...options);
  // Keep the focus in the box while clicking the list, so the list is not closed before the click lands.
  list.addEventListener('mousedown', (event) => event.preventDefault());
  // The list sits inside the field's <label>, which would pass the click on to the box and open the list again.
  list.addEventListener('click', (event) => event.preventDefault());

  let active = -1;
  function highlight(index) {
    options[active]?.classList.remove('active');
    active = index;
    const option = options[active];
    if (!option) return;
    option.classList.add('active');
    option.scrollIntoView({ block: 'nearest' });
  }
  function open() {
    list.hidden = false;
    box.setAttribute('aria-expanded', 'true');
    const current = options.findIndex((option) => option.textContent === box.value);
    for (const option of options) option.setAttribute('aria-selected', String(option.textContent === box.value));
    highlight(current);
    if (current < 0) list.scrollTop = 0;
  }
  function close() {
    list.hidden = true;
    box.setAttribute('aria-expanded', 'false');
  }
  function pick(option) {
    box.value = option.textContent;
    onInput(box.value);
    close();
  }

  box.addEventListener('click', () => (list.hidden ? open() : close()));
  box.addEventListener('blur', close);
  box.addEventListener('input', close);
  box.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) open();
      else highlight(Math.min(Math.max(active + (event.key === 'ArrowDown' ? 1 : -1), 0), options.length - 1));
    } else if (event.key === 'Enter' && !list.hidden && options[active]) {
      event.preventDefault(); // pick the number, do not send the form
      pick(options[active]);
    } else if (event.key === 'Escape') {
      close();
    }
  });

  const wrapper = document.createElement('span');
  wrapper.className = 'count-input';
  wrapper.append(box, list);
  return wrapper;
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
    field(t('setup.childAge'), countInput(`child-age-${index}`, child.age, (value) => { child.age = value; }, COUNT_CHOICES.childAge)),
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

  // A choice with a single option is not a choice: it is left out, and the form keeps that one value.
  const gameFields = [];
  if (game.languages.length > 1) {
    gameFields.push(field(t('setup.language'), select(game.languages, form.language, (code) => code.toUpperCase(), (value) => { form.language = value; })));
  }
  if (game.lengths.length > 1) {
    gameFields.push(field(
      t('setup.length'),
      select(game.lengths.map((length) => length.minutes), form.minutes, (minutes) => `${minutes} ${t('setup.minutesUnit')}`, (value) => { form.minutes = Number(value); }),
    ));
  }

  formElement.replaceChildren(
    ...(gameFields.length > 0 ? [section(t('setup.game'), ...gameFields)] : []),
    section(
      t('setup.players'),
      field(t('setup.adults'), countInput('adult-counts', form.adults, (value) => { form.adults = value; }, COUNT_CHOICES.adults)),
      field(t('setup.childCount'), countInput('child-counts', form.childCount, setChildCount, COUNT_CHOICES.children)),
      childrenElement,
    ),
    submit,
  );
  drawChildren();
}

/** Turns the form into the request the backend expects, or returns null if something is missing. */
function buildRequest() {
  const adults = Number(form.adults);
  if (form.adults === '' || !Number.isInteger(adults) || adults < 1) return null;

  const children = form.children.map((child) => ({ name: child.name.trim(), age: Number(child.age) }));
  const complete = children.every(
    (child) => child.name !== '' && Number.isInteger(child.age) && child.age >= 1,
  );
  if (!complete || form.children.some((child) => child.age === '')) return null;

  return {
    gameId: game.id,
    language: form.language,
    minutes: form.minutes,
    adults,
    children,
    // No hint choice: the server uses its config (hints.defaultPolicy), which the 📖 window explains.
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
  const ages = COUNT_CHOICES.childAge;
  if (form.children.some((child) => child.age !== '' && (Number(child.age) < ages.from || Number(child.age) > ages.to))) {
    showError(format('setup.error.ageRange', ages));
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
  const { current } = await initI18n();
  uiLanguage = current;
  renderToolbar(toolbarElement);
  const games = await fetchApi('/api/games');
  game = games.find((entry) => entry.id === params.get('game'));
  if (!game || !game.playable) throw new Error('unknown or unplayable game');

  form = {
    language: game.languages.includes(current) ? current : game.defaultLanguage,
    minutes: game.lengths[0].minutes,
    adults: '',
    childCount: '',
    children: [],
  };
  showTitle();
  draw();
} catch {
  errorElement.textContent = t('setup.error.noGame');
}
