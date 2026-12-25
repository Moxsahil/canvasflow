import type { CSSProperties } from 'react';
import { windowThemeVars } from '../ui/surface-palette';

/**
 * The app's scrollbar tone for a surface in the slides, as the settings
 * windows wear it: set on the element whose scrolling parts take `SCROLLBAR`.
 */
export function scrollbarStyle(dark: boolean): CSSProperties {
  const vars = windowThemeVars(dark ? 'dark' : 'light') as Record<string, string>;
  return { '--surface-scrollbar': vars['--surface-scrollbar'] } as CSSProperties;
}
