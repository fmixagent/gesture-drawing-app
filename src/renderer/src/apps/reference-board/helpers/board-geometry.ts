import { BoardItem } from '@renderer/apps/reference-board/models/reference-board';

// Board coordinates helpers. Items are positioned by their unrotated top left corner and
// rotated (degrees) around their center.

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// Box drawn around the selection: the rotated item itself for a single item, or the axis
// aligned bounds of all the items for a group
export interface SelectionFrameBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export const MIN_ITEM_SIZE = 20;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

export const normalizeRotation = (rotation: number): number => {
  const normalized = rotation % 360;
  return normalized > 180 ? normalized - 360 : normalized <= -180 ? normalized + 360 : normalized;
};

export const getItemCenter = (item: BoardItem): Point => ({
  x: item.x + item.width / 2,
  y: item.y + item.height / 2,
});

const rotatePoint = (point: Point, center: Point, degrees: number): Point => {
  const radians = toRadians(degrees);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
};

// Axis aligned bounds of the rotated item
export const getItemBounds = (item: BoardItem): Bounds => {
  const center = getItemCenter(item);
  const radians = toRadians(item.rotation);
  const halfWidth =
    (Math.abs(item.width * Math.cos(radians)) + Math.abs(item.height * Math.sin(radians))) / 2;
  const halfHeight =
    (Math.abs(item.width * Math.sin(radians)) + Math.abs(item.height * Math.cos(radians))) / 2;
  return {
    left: center.x - halfWidth,
    top: center.y - halfHeight,
    right: center.x + halfWidth,
    bottom: center.y + halfHeight,
  };
};

export const getItemsBounds = (items: BoardItem[]): Bounds =>
  items.map(getItemBounds).reduce((total, bounds) => ({
    left: Math.min(total.left, bounds.left),
    top: Math.min(total.top, bounds.top),
    right: Math.max(total.right, bounds.right),
    bottom: Math.max(total.bottom, bounds.bottom),
  }));

export const boundsIntersect = (a: Bounds, b: Bounds): boolean =>
  a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;

export const getSelectionFrame = (items: BoardItem[]): SelectionFrameBox | null => {
  if (items.length === 0) return null;
  if (items.length === 1) {
    const [item] = items;
    return {
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      rotation: item.rotation,
    };
  }
  const bounds = getItemsBounds(items);
  return {
    x: bounds.left,
    y: bounds.top,
    width: bounds.right - bounds.left,
    height: bounds.bottom - bounds.top,
    rotation: 0,
  };
};

export const getFrameCenter = (frame: SelectionFrameBox): Point => ({
  x: frame.x + frame.width / 2,
  y: frame.y + frame.height / 2,
});

// TRANSFORMS (applied to the items as they were when the interaction started)

export const moveItem = (item: BoardItem, dx: number, dy: number): BoardItem => ({
  ...item,
  x: item.x + dx,
  y: item.y + dy,
});

// Smallest factor keeping every item over the minimum size
export const getMinScaleFactor = (items: BoardItem[]): number =>
  Math.max(...items.map((item) => MIN_ITEM_SIZE / Math.min(item.width, item.height)));

// Scales the item size and its distance to the given center
export const scaleItem = (item: BoardItem, center: Point, factor: number): BoardItem => {
  const itemCenter = getItemCenter(item);
  const width = item.width * factor;
  const height = item.height * factor;
  const newCenterX = center.x + (itemCenter.x - center.x) * factor;
  const newCenterY = center.y + (itemCenter.y - center.y) * factor;
  return { ...item, width, height, x: newCenterX - width / 2, y: newCenterY - height / 2 };
};

// Rotates the item around the given center, which also rotates the item itself
export const rotateItem = (item: BoardItem, center: Point, degrees: number): BoardItem => {
  const itemCenter = rotatePoint(getItemCenter(item), center, degrees);
  return {
    ...item,
    x: itemCenter.x - item.width / 2,
    y: itemCenter.y - item.height / 2,
    rotation: normalizeRotation(item.rotation + degrees),
  };
};

// Aligns the visible (rotated) bounds of the items to the edge or center of the group bounds
export const alignItems = (items: BoardItem[], alignment: Alignment): BoardItem[] => {
  if (items.length < 2) return items;
  const groupBounds = getItemsBounds(items);
  const groupCenterX = (groupBounds.left + groupBounds.right) / 2;
  const groupCenterY = (groupBounds.top + groupBounds.bottom) / 2;

  return items.map((item) => {
    const bounds = getItemBounds(item);
    switch (alignment) {
      case 'left':
        return moveItem(item, groupBounds.left - bounds.left, 0);
      case 'center':
        return moveItem(item, groupCenterX - (bounds.left + bounds.right) / 2, 0);
      case 'right':
        return moveItem(item, groupBounds.right - bounds.right, 0);
      case 'top':
        return moveItem(item, 0, groupBounds.top - bounds.top);
      case 'middle':
        return moveItem(item, 0, groupCenterY - (bounds.top + bounds.bottom) / 2);
      case 'bottom':
        return moveItem(item, 0, groupBounds.bottom - bounds.bottom);
    }
  });
};

export type DistributeDirection = 'horizontal' | 'vertical';

// Spaces the items so the gaps between their visible (rotated) bounds are equal, keeping the
// outer bounds of the group. Items are ordered by their center along the direction.
export const distributeItems = (
  items: BoardItem[],
  direction: DistributeDirection
): BoardItem[] => {
  if (items.length < 3) return items;
  const isHorizontal = direction === 'horizontal';
  const getStart = (bounds: Bounds): number => (isHorizontal ? bounds.left : bounds.top);
  const getEnd = (bounds: Bounds): number => (isHorizontal ? bounds.right : bounds.bottom);

  const entries = items
    .map((item) => ({ item, bounds: getItemBounds(item) }))
    .sort((a, b) => getStart(a.bounds) + getEnd(a.bounds) - getStart(b.bounds) - getEnd(b.bounds));
  const groupBounds = getItemsBounds(items);
  const totalSize = entries.reduce(
    (total, { bounds }) => total + getEnd(bounds) - getStart(bounds),
    0
  );
  const gap = (getEnd(groupBounds) - getStart(groupBounds) - totalSize) / (items.length - 1);

  let nextStart = getStart(groupBounds);
  const distributedById = new Map<string, BoardItem>();
  for (const { item, bounds } of entries) {
    const offset = nextStart - getStart(bounds);
    distributedById.set(
      item.id,
      isHorizontal ? moveItem(item, offset, 0) : moveItem(item, 0, offset)
    );
    nextStart += getEnd(bounds) - getStart(bounds) + gap;
  }
  return items.map((item) => distributedById.get(item.id)!);
};

export type SizeDimension = 'width' | 'height';

// Scales every item (keeping its aspect ratio and center) to the width or height of the
// largest one. The image's own size is used, regardless of its rotation.
export const matchItemsSize = (items: BoardItem[], dimension: SizeDimension): BoardItem[] => {
  if (items.length < 2) return items;
  const targetSize = Math.max(...items.map((item) => item[dimension]));
  return items.map((item) => scaleItem(item, getItemCenter(item), targetSize / item[dimension]));
};
