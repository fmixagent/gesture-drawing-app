import { BoardImage } from '@renderer/apps/reference-board/models/reference-board';
import boardImageService from '@renderer/apps/reference-board/service/board-image-service';
import { useEffect, useState } from 'react';

// Resolves the displayable src of a board image, releasing created object URLs on change
const useImageSrc = (image: BoardImage): string | null => {
  const [src, setSrc] = useState<string | null>(null);
  const { name, url, localPath, blobId } = image;

  useEffect(() => {
    let isCancelled = false;
    let createdSrc: string | null = null;

    boardImageService.resolveImageSrc({ name, url, localPath, blobId }).then((resolvedSrc) => {
      if (isCancelled) {
        resolvedSrc?.startsWith('blob:') && URL.revokeObjectURL(resolvedSrc);
        return;
      }
      createdSrc = resolvedSrc;
      setSrc(resolvedSrc);
    });

    return () => {
      isCancelled = true;
      createdSrc?.startsWith('blob:') && URL.revokeObjectURL(createdSrc);
    };
  }, [name, url, localPath, blobId]);

  return src;
};

export default useImageSrc;
