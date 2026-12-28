import type { Shape } from '@canvasflow/canvas-engine';
import { SLIDE_GAP, SLIDE_SIZE } from './slide-placement';
import { TemplateSlide, tinted, type Tint } from './template-slides';

export const BLUE: Tint = { line: '#1971c2', pale: '#a5d8ff' };
export const GREEN: Tint = { line: '#2f9e44', pale: '#b2f2bb' };
export const ORANGE: Tint = { line: '#f08c00', pale: '#ffd8a8' };
export const RED: Tint = { line: '#e03131', pale: '#ffc9c9' };
export const TEAL: Tint = { line: '#0c8599', pale: '#99e9f2' };
export const VIOLET: Tint = { line: '#6741d9', pale: '#d0bfff' };
export const PINK: Tint = { line: '#c2255c', pale: '#fcc2d7' };

export const YELLOW_NOTE = '#ffec99';

export type Draw = (slide: TemplateSlide) => void;

/** Drawn the first time it is asked for, and kept. */
export function deck(id: string, slides: [name: string, notes: string, draw: Draw][]) {
  let drawn: readonly Shape[] | null = null;
  return () => {
    drawn ??= slides.flatMap(([name, notes, draw], index) => {
      const slide = new TemplateSlide(`${id}-${index + 1}`, name, notes, {
        ...SLIDE_SIZE,
        x: index * (SLIDE_SIZE.width + SLIDE_GAP),
      });
      draw(slide);
      return slide.shapes;
    });
    return drawn;
  };
}

/** Three things with an empty box beside each, one press apart. */
export function checklist(slide: TemplateSlide, items: string[], tint: Tint, ticked = false) {
  items.forEach((item, i) => {
    const y = 270 + i * 150;
    const step = i + 1;
    slide.box({ x: 112, y, w: 64, h: 64 }, '', { strokeColor: tint.line, step });
    if (ticked) {
      const tick: [number, number][] = [
        [14, 18],
        [42, -24],
      ];
      slide.line(124, y + 32, tick, { strokeColor: tint.line, strokeWidth: 6, step });
    }
    slide.text(214, y + 8, item, { size: 40, step });
  });
}

/** Three things, numbered in circles, one press apart. */
export function numbered(slide: TemplateSlide, items: string[], tint: Tint, x = 112) {
  items.forEach((item, i) => {
    const y = 270 + i * 165;
    const step = i + 1;
    slide.ellipse({ x, y, w: 100, h: 100 }, String(i + 1), { ...tinted(tint), size: 40, step });
    slide.text(x + 140, y + 26, item, { size: 40, step });
  });
}

/** A deck's first slide: its name, a line about it, and who and when. */
export function titleSlide(
  slide: TemplateSlide,
  [title, about, by]: [title: string, about: string, by: string],
  tint: Tint,
) {
  slide.text(110, 300, title, { size: 104 });
  slide.line(114, 446, [420, 0], { strokeColor: tint.line, strokeWidth: 8 });
  slide.text(112, 486, about, { size: 44 });
  slide.text(112, 760, by, { size: 34 });
}

interface Column {
  readonly x: number;
  readonly head: string;
  readonly cell: string;
}

/** A table with three rows to fill in, its heads in the deck's colour, a row to a press. */
export function table(slide: TemplateSlide, columns: readonly Column[], tint: Tint) {
  for (const { x, head } of columns) slide.text(x, 250, head, { size: 42 });
  slide.line(112, 324, [1376, 0], { strokeColor: tint.line, strokeWidth: 5 });
  [0, 1, 2].forEach((row) => {
    const y = 370 + row * 140;
    const step = row + 1;
    for (const { x, cell } of columns) slide.text(x, y, cell, { size: 38, step });
    slide.line(112, y + 88, [1376, 0], { strokeWidth: 2, step });
  });
}
