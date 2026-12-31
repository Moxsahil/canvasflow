import { describe, expect, it } from 'vitest';
import {
  createNote,
  createTable,
  isTable,
  tableCellKey,
  tableCellText,
  tableTracks,
} from '@canvasflow/canvas-engine';
import { withPeerTyping, type PeerWords } from './peer-typing';

let ids = 0;
const genId = () => `id-${++ids}`;
const words = (text: string, cell?: string): PeerWords => ({
  text,
  ...(cell !== undefined && { cell }),
  userId: 'someone',
  name: 'Someone',
  color: null,
});

const table = createTable({
  id: 'table',
  x: 0,
  y: 0,
  columns: tableTracks(2, 150, genId),
  rows: tableTracks(2, 0, genId),
});
const keyOf = (row: number, column: number) =>
  tableCellKey(table.rows[row]!.id, table.columns[column]!.id);

describe('withPeerTyping, in a table', () => {
  it('shows what each person is typing in the cell they are in', () => {
    const typing = new Map([['table', [words('one', keyOf(0, 0)), words('two', keyOf(1, 1))]]]);
    const [shown] = withPeerTyping([table], typing, null);
    if (!shown || !isTable(shown)) throw new Error('not a table');
    expect(tableCellText(shown, 0, 0)).toBe('one');
    expect(tableCellText(shown, 1, 1)).toBe('two');
    expect(tableCellText(shown, 0, 1)).toBe('');
  });

  it('drops words for a cell that has gone', () => {
    const typing = new Map([['table', [words('lost', 'no-row:no-column')]]]);
    expect(withPeerTyping([table], typing, null)[0]).toEqual(table);
  });

  it('still shows the latest words in a note', () => {
    const note = createNote({ id: 'note', x: 0, y: 0, width: 200, height: 200 });
    const typing = new Map([['note', [words('first'), words('second')]]]);
    expect(withPeerTyping([note], typing, null)[0]).toMatchObject({ text: 'second' });
  });
});
