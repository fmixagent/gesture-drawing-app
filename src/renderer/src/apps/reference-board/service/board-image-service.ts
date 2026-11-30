import {
  BoardImage,
  generateId,
  getBoardBlobIds,
  ReferenceBoard,
} from '@renderer/apps/reference-board/models/reference-board';
import { environment } from '@renderer/shared/environments/environment';
import boardImageStore from './board-image-store';

const createImageFromBlob = async (name: string, blob: Blob): Promise<BoardImage> => {
  const blobId = generateId();
  await boardImageStore.saveImage(blobId, blob);
  return { name, blobId };
};

// The desktop version references local files by their path. Files without a path on disk
// (web version, or images dragged from a browser) are copied to IndexedDB.
const createImageFromFile = async (file: File): Promise<BoardImage> => {
  const localPath = environment.webVersion ? '' : window.api.getPathForFile(file);
  return localPath ? { name: file.name, localPath } : createImageFromBlob(file.name, file);
};

// Images dragged from some pages arrive as 'data:' URLs, which the Content-Security-Policy
// doesn't allow to display, so their content is stored as a blob.
const createImageFromDataUrl = (name: string, dataUrl: string): Promise<BoardImage> => {
  const [header, data] = dataUrl.split(',');
  const mimeType = header.match(/^data:([^;,]+)/)?.[1] ?? 'image/png';
  const bytes = header.includes(';base64')
    ? Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
    : new TextEncoder().encode(decodeURIComponent(data));
  return createImageFromBlob(name, new Blob([bytes], { type: mimeType }));
};

// Returns a displayable src for the image. Object URLs created for stored blobs must be
// released with URL.revokeObjectURL when no longer needed.
const resolveImageSrc = async (image: BoardImage): Promise<string | null> => {
  if (image.url) return image.url;
  if (image.localPath) return 'atom:' + image.localPath;
  if (image.blobId) {
    const blob = await boardImageStore.getImage(image.blobId);
    return blob ? URL.createObjectURL(blob) : null;
  }
  return null;
};

// Removes the stored images not used by any of the given (saved) boards, e.g. images of
// deleted boards or images dropped on a board that was never saved.
const pruneUnusedImages = (boards: ReferenceBoard[]): Promise<void> =>
  boardImageStore.pruneUnreferencedImages(boards.flatMap(getBoardBlobIds));

const boardImageService = {
  createImageFromFile,
  createImageFromDataUrl,
  resolveImageSrc,
  pruneUnusedImages,
};

export default boardImageService;
