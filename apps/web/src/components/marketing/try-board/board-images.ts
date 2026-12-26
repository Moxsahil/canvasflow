import {
  ImageCache,
  createImage,
  fitPlacedImageSize,
  loadImageElement,
  type Shape,
} from '@canvasflow/canvas-engine';
import { newId, type Point } from './board-shapes';

/** This browser's copy of the pictures on the page's board. Nothing is sent anywhere. */
const KEY = 'canvasflow:try-board-images';
/** The longest side a picture is kept at, so a few of them fit in the browser's storage. */
const LONGEST = 1200;

/** The pictures on the board: their pixels, apart from the shapes that place them. */
export class BoardImages {
  private readonly kept = new Map<string, string>();
  private stored = '';
  readonly cache = new ImageCache({
    fetch: async (id) => {
      const url = this.kept.get(id);
      return url ? blobOf(url) : null;
    },
  });

  constructor() {
    try {
      const stored = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Record<string, string>;
      for (const [id, url] of Object.entries(stored)) this.kept.set(id, url);
    } catch {
      // Storage refused, or not something this wrote: no pictures.
    }
  }

  /** Keep what the board still shows. A removed picture stays in memory, for Undo. */
  save(shapes: readonly Shape[]): void {
    const used: Record<string, string> = {};
    for (const shape of shapes) {
      const url = shape.kind === 'image' ? this.kept.get(shape.fileId) : undefined;
      if (shape.kind === 'image' && url) used[shape.fileId] = url;
    }
    const names = Object.keys(used).sort().join();
    if (names === this.stored) return;
    this.stored = names;
    try {
      if (names) window.localStorage.setItem(KEY, JSON.stringify(used));
      else window.localStorage.removeItem(KEY);
    } catch {
      // Too big for the browser's storage: it lasts as long as the page is open.
    }
  }

  /** The picked picture as a shape centred on a point. Throws for a file that is not one. */
  async place(file: File, centre: Point): Promise<Shape> {
    const url = URL.createObjectURL(file);
    try {
      const picture = await loadImageElement(url);
      const scale = Math.min(1, LONGEST / Math.max(1, picture.naturalWidth, picture.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
      canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/webp', 0.85);
      const fileId = newId();
      this.kept.set(fileId, data);
      this.cache.put(fileId, await loadImageElement(data));
      // Smaller than the editor places one: this board is smaller too.
      const size = fitPlacedImageSize(canvas.width, canvas.height, 280);
      return createImage({
        id: newId(),
        x: centre.x - size.width / 2,
        y: centre.y - size.height / 2,
        ...size,
        fileId,
        // Not every browser can write WebP; the address says what it wrote.
        mimeType: data.slice(5, data.indexOf(';')),
        naturalWidth: canvas.width,
        naturalHeight: canvas.height,
        status: 'saved',
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function blobOf(url: string): Blob {
  const [head = '', body = ''] = url.split(',');
  const bytes = Uint8Array.from(atob(body), (letter) => letter.charCodeAt(0));
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) });
}
