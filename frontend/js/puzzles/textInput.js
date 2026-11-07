import { t } from '../i18n.js';

/** Typed-answer renderer (a number or a word). */
export const textInput = {
  type: 'input',

  /**
   * @param {HTMLElement} container
   * @param {object} puzzle  As the server sent it (only the prompt matters here).
   * @param {(answer: string) => void} submit
   */
  render(container, puzzle, submit) {
    const form = document.createElement('form');
    form.className = 'answer-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.maxLength = 500;
    input.setAttribute('aria-label', t('play.answer.label'));
    input.placeholder = t('play.answer.placeholder');
    const button = document.createElement('button');
    button.type = 'submit';
    button.className = 'button';
    button.textContent = t('play.answer.submit');
    form.append(input, button);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (input.value.trim() === '') return;
      submit(input.value);
    });
    container.replaceChildren(form);
    input.focus();
  },
};
