// Image source of a board item. Only one of the sources is set:
// - url: image dropped from a browser page
// - localPath: local file on the desktop (Electron) version, displayed through the 'atom:' protocol
// - blobId: local file on the web version, stored in IndexedDB (see board-image-store)
export interface BoardImage {
  name: string;
  url?: string;
  localPath?: string;
  blobId?: string;
}

// Position (x, y) is the top left corner of the unrotated image in board coordinates.
// Rotation (degrees) is applied around the image center.
export interface BoardItem {
  id: string;
  image: BoardImage;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface BoardView {
  positionX: number;
  positionY: number;
  scale: number;
}

// Items are rendered in array order, so the last one is on top
export interface ReferenceBoard {
  id: string;
  name: string;
  items: BoardItem[];
  view?: BoardView;
  createdAt: number;
  updatedAt: number;
}

export const generateId = (): string =>
  crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const createReferenceBoard = (name = 'Untitled board'): ReferenceBoard => {
  const now = Date.now();
  return { id: generateId(), name, items: [], createdAt: now, updatedAt: now };
};

export const getBoardBlobIds = (board: ReferenceBoard): string[] =>
  board.items.map((item) => item.image.blobId).filter((blobId): blobId is string => !!blobId);
