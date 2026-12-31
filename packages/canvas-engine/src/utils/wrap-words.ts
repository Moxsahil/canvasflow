import { measureTextWidth } from './text-measure.js';

/**
 * A line's width in this font. Outside a browser — a test, a script tidying
 * stored boards — there is no canvas to measure with, and a guess is what words
 * are laid out by there.
 */
export function lineWidth(text: string, font: string, fontSize: number): number {
  try {
    return measureTextWidth(text, font);
  } catch {
    return text.length * fontSize * 0.55;
  }
}

/** One line of wrapped words, and where in the words it starts. */
export interface WrappedLine {
  readonly text: string;
  readonly start: number;
}

export interface WrappedWords {
  readonly lines: WrappedLine[];
  /** A word was wider than the room on its own, and was not broken. */
  readonly overflows: boolean;
}

/**
 * The words broken into lines no wider than `maxWidth`.
 *
 * Lines break where a newline was typed, and between words where they run
 * out of room. A word too wide on its own is broken between characters only
 * when `breakWords` says so — otherwise it is left whole and `overflows` set,
 * which tells the fit to try a smaller size first.
 *
 * Every line keeps the offset it starts at in `text`, so anything matching
 * against the words can find where a match was drawn.
 */
export function wrapWords(
  text: string,
  font: string,
  fontSize: number,
  maxWidth: number,
  breakWords: boolean,
): WrappedWords {
  const lines: WrappedLine[] = [];
  let overflows = false;
  const fits = (value: string) => lineWidth(value, font, fontSize) <= maxWidth;

  let paragraphStart = 0;
  for (const paragraph of text.split('\n')) {
    const words = [...paragraph.matchAll(/\S+/g)];
    if (words.length === 0) lines.push({ text: '', start: paragraphStart });

    let lineStart = -1;
    let lineEnd = -1;
    for (const word of words) {
      const wordStart = word.index;
      const wordEnd = wordStart + word[0].length;

      if (lineStart !== -1 && fits(paragraph.slice(lineStart, wordEnd))) {
        lineEnd = wordEnd;
        continue;
      }
      if (lineStart !== -1) {
        lines.push({
          text: paragraph.slice(lineStart, lineEnd),
          start: paragraphStart + lineStart,
        });
      }

      if (fits(word[0])) {
        lineStart = wordStart;
        lineEnd = wordEnd;
        continue;
      }
      if (!breakWords) {
        overflows = true;
        lineStart = wordStart;
        lineEnd = wordEnd;
        continue;
      }
      // Broken between characters, whole characters only: a surrogate pair
      // split in two would draw as two broken glyphs.
      let pieceStart = wordStart;
      let piece = '';
      for (const char of word[0]) {
        if (piece !== '' && !fits(piece + char)) {
          lines.push({ text: piece, start: paragraphStart + pieceStart });
          pieceStart += piece.length;
          piece = '';
        }
        piece += char;
      }
      lineStart = pieceStart;
      lineEnd = wordEnd;
    }
    if (lineStart !== -1) {
      lines.push({ text: paragraph.slice(lineStart, lineEnd), start: paragraphStart + lineStart });
    }
    paragraphStart += paragraph.length + 1;
  }
  return { lines, overflows };
}
