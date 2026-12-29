import { useEffect, useMemo, useState } from 'react';
import {
  isBookmark,
  isEmbed,
  isImage,
  readPreviewImageName,
  type ImageCache,
  type ImageSource,
  type Shape,
} from '@canvasflow/canvas-engine';

/**
 * Fetches every picture a read-only board draws: its own images into `images`,
 * and the ones link cards and embeds show into `previews`. `revision` goes up
 * as each arrives, for the canvas to repaint on.
 */
export function useScenePictures(
  shapes: readonly Shape[],
  images: ImageCache,
  previews: ImageCache,
): { pictures: ImageSource; revision: number } {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision((n) => n + 1);
    const stopImages = images.subscribe(bump);
    const stopPreviews = previews.subscribe(bump);
    return () => {
      stopImages();
      stopPreviews();
    };
  }, [images, previews]);

  useEffect(() => {
    const imageIds: string[] = [];
    const pictureNames: string[] = [];
    for (const shape of shapes) {
      if (isImage(shape)) imageIds.push(shape.fileId);
      const picture = isBookmark(shape)
        ? readPreviewImageName(shape.image)
        : isEmbed(shape)
          ? readPreviewImageName(shape.poster)
          : null;
      if (picture) pictureNames.push(picture);
    }
    images.ensure(imageIds.filter((id) => !images.has(id)));
    previews.ensure(pictureNames.filter((name) => !previews.has(name)));
  }, [shapes, images, previews]);

  const pictures = useMemo<ImageSource>(
    () => ({ get: (id: string) => images.get(id) ?? previews.get(id) }),
    [images, previews],
  );
  return { pictures, revision };
}
