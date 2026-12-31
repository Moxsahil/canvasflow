import { describe, expect, it } from 'vitest';
import { writeList } from '@canvasflow/canvas-engine';
import {
  copiedWords,
  draftAt,
  listKeyFor,
  withIndent,
  withKind,
  withNewLine,
  withoutMarker,
  withStarter,
  withTyped,
  wordsToKeep,
  type ListDraft,
} from './list-editing';

/** Words with `|` where the caret is, or two of them round what is selected. */
function draft(marked: string): ListDraft {
  const from = marked.indexOf('|');
  const to = marked.lastIndexOf('|');
  const text = marked.replace(/\|/g, '');
  return {
    ...draftAt(text, from),
    to: draftAt(text, to === from ? from : to - 1).to,
  };
}

function shown(result: ListDraft | null): string | null {
  if (!result) return null;
  const { items, from } = result;
  return writeList(
    items.map((item, i) =>
      i === from.line
        ? { ...item, text: `${item.text.slice(0, from.column)}|${item.text.slice(from.column)}` }
        : item,
    ),
  );
}

/** The words with more typed at the end of them. */
function typedInto(text: string, words: string): ListDraft {
  return withTyped(draftAt(text, text.length), words);
}

describe('typing in a list', () => {
  it('starts one from a dash, a number or brackets at the head of a line', () => {
    expect(shown(withStarter(draft('- |')))).toBe('• |');
    expect(withStarter(draft('one\n1) |two'))!.items[1]).toMatchObject({ kind: 'number' });
    expect(shown(withStarter(draft('[] |')))).toBe('☐ |');
    expect(shown(withStarter(draft('[x] |')))).toBe('☑ |');
    // On an item already in a list, that item alone changes, where it stands.
    expect(shown(withStarter(typedInto('☐ ', '[x] ')))).toBe('☑ |');
    expect(shown(withStarter(typedInto('• one\n    ◦ ', '1. ')))).toBe('• one\n    a. |');
    // Only as it is typed, and only at the head.
    expect(withStarter(draft('- one|'))).toBeNull();
    expect(withStarter(draft('a - |'))).toBeNull();
  });

  it('carries on with Enter, and ends on an item with no words', () => {
    expect(shown(withNewLine(draft('1. one|\n2. two')))).toBe('1. one\n2. |\n3. two');
    expect(shown(withNewLine(draft('☑ do|ne')))).toBe('☑ do\n☐ |ne');
    expect(shown(withNewLine(draft('☑ |done')))).toBe('☐ \n☑ |done');
    expect(shown(withNewLine(draft('• one\n• |')))).toBe('• one\n|');
    expect(shown(withNewLine(draft('• one\n    ◦ |')))).toBe('• one\n• |');
  });

  it('indents and outdents what is selected, and leaves other lines’ Tab alone', () => {
    expect(shown(withIndent(draft('1. one\n2. |two\n3. three'), 1))).toBe(
      '1. one\n    a. |two\n2. three',
    );
    expect(shown(withIndent(draft('    ◦ |one'), -1))).toBe('• |one');
    expect(withIndent(draft('plain|'), 1)).toBeNull();
    let deep = draft('• |a');
    for (let i = 0; i < 9; i++) deep = withIndent(deep, 1)!;
    expect(deep.items[0]!.depth).toBe(4);
  });

  it('goes out a level, then out of the list, with Backspace', () => {
    const once = withoutMarker(draft('    ◦ |one'));
    expect(shown(once)).toBe('• |one');
    expect(shown(withoutMarker(once))).toBe('|one');
  });

  it('turns the lines selected into a list, and out of it again', () => {
    const all = withKind(draft('|one\ntwo|\nthree'), 'check');
    expect(writeList(all.items)).toBe('☐ one\n☐ two\nthree');
    expect(writeList(withKind(all, 'bullet').items)).toBe('• one\n• two\nthree');
    expect(writeList(withKind(all, 'check').items)).toBe('one\ntwo\nthree');
  });

  it('puts what is pasted in as items of the list it goes into', () => {
    expect(shown(withTyped(draft('• a|b'), 'x\ny'))).toBe('• ax\n• y|b');
    expect(shown(withTyped(draft('• a|'), 'x\n☑ y'))).toBe('• ax\n☑ y|');
    expect(shown(withTyped(draft('|'), '1. x\n2. y'))).toBe('1. x\n2. y|');
    expect(shown(withTyped(draft('• o|ne\n• tw|o'), ''))).toBe('• o|o');
  });
});

describe('what is copied and kept', () => {
  it('copies whole lines with their markers and part of a line as it is', () => {
    expect(copiedWords(draft('• one |two|'))).toBe('two');
    expect(copiedWords(draft('1. one\n2. |two\n3. thr|ee'))).toBe('2. two\n3. thr');
    expect(copiedWords(draft('• o|ne\n• two|'))).toBe('ne\n• two');
  });

  it('drops the items left empty at the end', () => {
    expect(wordsToKeep(draft('• one\n\n• |').items)).toBe('• one');
    expect(wordsToKeep(draft('☐ |').items)).toBe('');
  });
});

it('knows its keys by where they are on the keyboard', () => {
  const key = { shiftKey: true, ctrlKey: true, metaKey: false, altKey: false };
  expect(
    ['Digit7', 'Digit8', 'Digit9', 'Digit0'].map((code) => listKeyFor({ ...key, code })),
  ).toEqual(['number', 'bullet', 'check', null]);
  expect(listKeyFor({ ...key, shiftKey: false, code: 'Digit8' })).toBeNull();
});
