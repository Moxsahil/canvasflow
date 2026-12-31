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
