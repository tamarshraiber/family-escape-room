/** Multiple-choice renderer: one big button per option; the answer is the option's id. */
export const multipleChoice = {
  type: 'multiple-choice',

  /**
   * @param {HTMLElement} container
   * @param {{ options: { id: string, text: string }[] }} puzzle  As the server sent it (no answers).
   * @param {(answer: string) => void} submit
   */
  render(container, puzzle, submit) {
    const list = document.createElement('div');
    list.className = 'choices';
    for (const option of puzzle.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary choice';
      button.textContent = option.text;
      button.addEventListener('click', () => submit(option.id));
      list.append(button);
    }
    container.replaceChildren(list);
  },
};
