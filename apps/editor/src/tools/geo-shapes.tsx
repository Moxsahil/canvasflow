import type { FC, SVGProps } from 'react';
import {
  GEO_KINDS,
  geoIconPath,
  type BoxOutline,
  type GeoKind,
  type Shape,
} from '@canvasflow/canvas-engine';
import { createIcon, DiamondIcon, EllipseIcon, RectangleIcon } from '../assets/icons';
import type { TranslationKey } from '../i18n';

/** What each outline the shapes tool draws is called. */
export const GEO_NAMES: Readonly<Record<GeoKind, TranslationKey>> = {
  triangle: 'shapes.geo.triangle',
  'right-triangle': 'shapes.geo.rightTriangle',
  pentagon: 'shapes.geo.pentagon',
  hexagon: 'shapes.geo.hexagon',
  octagon: 'shapes.geo.octagon',
  star: 'shapes.geo.star',
  cross: 'shapes.geo.cross',
  parallelogram: 'shapes.geo.parallelogram',
  trapezoid: 'shapes.geo.trapezoid',
  chevron: 'shapes.geo.chevron',
  'arrow-right': 'shapes.geo.arrowRight',
  'arrow-left': 'shapes.geo.arrowLeft',
  'arrow-up': 'shapes.geo.arrowUp',
  'arrow-down': 'shapes.geo.arrowDown',
  cylinder: 'shapes.geo.cylinder',
  cube: 'shapes.geo.cube',
  cloud: 'shapes.geo.cloud',
  heart: 'shapes.geo.heart',
  'speech-bubble': 'shapes.geo.speechBubble',
  document: 'shapes.geo.document',
  pill: 'shapes.geo.pill',
};

/**
 * Each outline's icon, drawn from the very corners the board draws it with, so
 * the picker can never show a shape the board then draws differently.
 */
export const GEO_ICONS: Readonly<Record<GeoKind, FC<SVGProps<SVGSVGElement>>>> = Object.fromEntries(
  GEO_KINDS.map((geo) => [geo, createIcon(<path d={geoIconPath(geo, 24, 3.5)} />)]),
) as Record<GeoKind, FC<SVGProps<SVGSVGElement>>>;

/**
 * What a shape is called: its outline's own name for a geo shape — a
 * triangle, a star — and its kind's for the rest.
 */
export function shapeNameKey(
  shape: Shape,
  kindNames: Readonly<Record<Shape['kind'], TranslationKey>>,
): TranslationKey {
  return shape.kind === 'geo' ? GEO_NAMES[shape.geo] : kindNames[shape.kind];
}

/** What each outline a box can be turned into is called: the three boxes, then the geo outlines. */
export function boxOutlineNameKey(outline: BoxOutline): TranslationKey {
  switch (outline) {
    case 'rectangle':
      return 'shapes.rectangle';
    case 'diamond':
      return 'shapes.diamond';
    case 'ellipse':
      return 'shapes.ellipse';
    default:
      return GEO_NAMES[outline];
  }
}

/** Each outline's icon: the toolbar's own for the three boxes, the geo outline's for the rest. */
export function boxOutlineIcon(outline: BoxOutline): FC<SVGProps<SVGSVGElement>> {
  switch (outline) {
    case 'rectangle':
      return RectangleIcon;
    case 'diamond':
      return DiamondIcon;
    case 'ellipse':
      return EllipseIcon;
    default:
      return GEO_ICONS[outline];
  }
}
