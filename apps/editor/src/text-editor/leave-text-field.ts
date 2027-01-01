/**
 * End typing in the words open on the board, by taking focus off them. They
 * are in a text area, or once they hold a list in a field of their own.
 */
export function leaveTextField(): void {
  const field = document.activeElement;
  if (
    field instanceof HTMLTextAreaElement ||
    (field instanceof HTMLElement && field.isContentEditable)
  ) {
    field.blur();
  }
}

/**
 * End the renaming of a frame whose name is open on the board, keeping what was
 * typed. Told apart from the board's other one-line fields, such as the one for
 * a link, which decide for themselves when they are done.
 */
export function leaveNameField(): void {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement && field.hasAttribute('data-board-name')) field.blur();
}
