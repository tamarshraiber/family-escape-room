import { setLanguage } from './i18n.js';

/**
 * Draws the language buttons. Every page uses this one, so they all behave the same.
 * @param {HTMLElement} container
 * @param {{ code: string, name: string }[]} languages
 * @param {string} current
 * @param {(code: string) => void} onChange  Called after the new language's texts are loaded.
 */
export function renderLanguagePicker(container, languages, current, onChange) {
  container.replaceChildren(
    ...languages.map(({ code, name }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.setAttribute('aria-pressed', String(code === current));
      button.addEventListener('click', async () => {
        await setLanguage(code);
        renderLanguagePicker(container, languages, code, onChange);
        onChange(code);
      });
      return button;
    }),
  );
}
