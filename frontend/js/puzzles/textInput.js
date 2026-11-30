/**
 * Typed-answer renderer (a number or a word). The question may add a coded sign
 * with an alphabet helper, or empty letter boxes that fill while typing.
 */

import { element } from '../dom.js';
import { t } from '../i18n.js';

const MAX_ANSWER_LENGTH = 500;

/** The coded text as big tiles, one row of tiles per word. */
function cipherSign(text) {
  const sign = element('div', 'cipher');
  for (const word of text.split(' ')) {
    sign.append(element('div', 'cipher-word', [...word].map((letter) => element('span', 'tile', letter))));
  }
  sign.setAttribute('aria-label', text);
  return sign;
}

function alphabetStrip(letters) {
  return element(
    'ol',
    'alphabet',
    [...letters].map((letter, i) => element('li', '', [element('b', '', letter), element('small', '', String(i + 1))])),
  );
}

export const textInput = {
  type: 'input',

  /**
   * @param {HTMLElement} container
   * @param {{ display?: { cipher?: string, alphabet?: string, letters?: number } }} puzzle  As the server sent it (no answers).
   * @param {(answer: string) => void} submit
   */
  render(container, puzzle, submit) {
    const { cipher, alphabet, letters } = puzzle.display ?? {};
    const input = element('input', 'answer-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.maxLength = letters ?? MAX_ANSWER_LENGTH;
    input.setAttribute('aria-label', t('play.answer.label'));
    input.placeholder = t('play.answer.placeholder');
    const send = element('button', 'primary', t('play.answer.submit'));
    send.type = 'submit';
    const form = element('form', 'answer-form', [input, send]);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (input.value.trim() === '') return;
      submit(input.value);
    });

    const parts = [];
    if (cipher) parts.push(cipherSign(cipher));
    if (alphabet) parts.push(alphabetStrip(alphabet));
    if (letters) {
      const boxes = Array.from({ length: letters }, () => element('span', 'tile empty'));
      input.addEventListener('input', () => {
        boxes.forEach((box, i) => {
          box.textContent = input.value[i] ?? '';
          box.classList.toggle('empty', !input.value[i]);
        });
      });
      const row = element('div', 'letter-boxes', boxes);
      row.setAttribute('aria-hidden', 'true');
      parts.push(row);
    }
    container.replaceChildren(...parts, form);
    input.focus({ preventScroll: true });
  },
};
