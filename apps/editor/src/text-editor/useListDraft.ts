import { useRef, useState, type KeyboardEvent } from 'react';
import { hasList } from '@canvasflow/canvas-engine';
import { draftAt, listKeyFor, withKind, withStarter, type ListDraft } from './list-editing';

/**
 * Whether the words in a plain field have become a list, and so belong in a
 * `ListField` instead: they came with one, one was started at the head of a
 * line, or its key was pressed. Once there they stay there until typing ends.
 */
export function useListDraft(initialText: string, enabled: boolean) {
  const [draft, setDraft] = useState<ListDraft | null>(() =>
    enabled && hasList(initialText) ? draftAt(initialText, initialText.length) : null,
  );
  // The plain field going away is not the end of typing.
  const handedOver = useRef(draft !== null);
  const hand = (next: ListDraft) => {
    handedOver.current = true;
    setDraft(next);
  };

  return {
    draft,
    handedOver,
    /** After the plain field changed. Returns the list it became, if it did. */
    typed(field: HTMLTextAreaElement): ListDraft | null {
      if (!enabled) return null;
      const at = draftAt(field.value, field.selectionStart);
      const next = withStarter(at) ?? (hasList(field.value) ? at : null);
      if (next) hand(next);
      return next;
    },
    /** A key in the plain field that makes the lines selected a list. */
    pressed(event: KeyboardEvent<HTMLTextAreaElement>): ListDraft | null {
      const kind = enabled ? listKeyFor(event) : null;
      if (!kind) return null;
      event.preventDefault();
      const { value, selectionStart, selectionEnd } = event.currentTarget;
      const next = withKind(
        { ...draftAt(value, selectionStart), to: draftAt(value, selectionEnd).to },
        kind,
      );
      hand(next);
      return next;
    },
  };
}
