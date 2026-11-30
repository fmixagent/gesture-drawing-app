import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BoardItem } from '@renderer/apps/reference-board/models/reference-board';
import {
  getFrameCenter,
  getMinScaleFactor,
  getSelectionFrame,
  moveItem,
  normalizeRotation,
  Point,
  rotateItem,
  scaleItem,
  SelectionFrameBox,
} from '@renderer/apps/reference-board/helpers/board-geometry';

export type TransformType = 'move' | 'scale' | 'rotate';

const ROTATION_SNAP_DEGREES = 15;
// Pointer movement (px) under which a press is a click, not a drag
export const CLICK_TOLERANCE = 4;

interface ActiveTransform {
  type: TransformType;
  startItems: BoardItem[];
  startFrame: SelectionFrameBox;
  startClient: Point;
  // Selection center, in board and client coordinates
  center: Point;
  centerClient: Point;
  boardScale: number;
  startDistance: number;
  startAngle: number;
  hasMoved: boolean;
  onClick?: () => void;
}

interface UseSelectionTransformProps {
  getBoardScale: () => number;
  boardToClient: (point: Point) => Point;
  // Called once, when the pointer starts moving (a click doesn't transform anything)
  onTransformStart: () => void;
  // Replaces the given items (matched by id) with their transformed version
  onChangeItems: (changedItems: BoardItem[]) => void;
}

const getAngleDegrees = (from: Point, to: Point): number =>
  (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;

// Moves, scales or rotates a set of items (a single item or a group) with the pointer.
// Groups scale and rotate around the center of their bounds, single items around their center.
const useSelectionTransform = ({
  getBoardScale,
  boardToClient,
  onTransformStart,
  onChangeItems,
}: UseSelectionTransformProps): {
  startTransform: (
    type: TransformType,
    ev: React.PointerEvent,
    items: BoardItem[],
    onClick?: () => void
  ) => void;
  // Frame shown while rotating a group, which keeps the rotated start bounds
  rotatingGroupFrame: SelectionFrameBox | null;
} => {
  const activeTransformRef = useRef<ActiveTransform | null>(null);
  const [rotatingGroupFrame, setRotatingGroupFrame] = useState<SelectionFrameBox | null>(null);
  const propsRef = useRef({ getBoardScale, boardToClient, onTransformStart, onChangeItems });
  propsRef.current = { getBoardScale, boardToClient, onTransformStart, onChangeItems };

  const onPointerMove = useCallback((ev: PointerEvent): void => {
    const transform = activeTransformRef.current;
    if (!transform) return;
    const pointer = { x: ev.clientX, y: ev.clientY };
    const { startItems, center, centerClient } = transform;

    if (!transform.hasMoved) {
      const distance = Math.hypot(
        pointer.x - transform.startClient.x,
        pointer.y - transform.startClient.y
      );
      if (distance < CLICK_TOLERANCE) return;
      transform.hasMoved = true;
      propsRef.current.onTransformStart();
    }

    let changedItems: BoardItem[];
    if (transform.type === 'move') {
      const dx = (pointer.x - transform.startClient.x) / transform.boardScale;
      const dy = (pointer.y - transform.startClient.y) / transform.boardScale;
      changedItems = startItems.map((item) => moveItem(item, dx, dy));
    } else if (transform.type === 'scale') {
      const distance = Math.hypot(pointer.x - centerClient.x, pointer.y - centerClient.y);
      const factor = Math.max(distance / transform.startDistance, getMinScaleFactor(startItems));
      changedItems = startItems.map((item) => scaleItem(item, center, factor));
    } else {
      let degrees = getAngleDegrees(centerClient, pointer) - transform.startAngle;
      // Hold shift to snap: the item rotation for a single item, the rotation step for a group
      if (ev.shiftKey) {
        const baseRotation = startItems.length === 1 ? startItems[0].rotation : 0;
        const snapped =
          Math.round((baseRotation + degrees) / ROTATION_SNAP_DEGREES) * ROTATION_SNAP_DEGREES;
        degrees = snapped - baseRotation;
      }
      changedItems = startItems.map((item) => rotateItem(item, center, degrees));
      startItems.length > 1 &&
        setRotatingGroupFrame({ ...transform.startFrame, rotation: normalizeRotation(degrees) });
    }
    propsRef.current.onChangeItems(changedItems);
  }, []);

  const onPointerUp = useCallback((): void => {
    const transform = activeTransformRef.current;
    activeTransformRef.current = null;
    setRotatingGroupFrame(null);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    transform && !transform.hasMoved && transform.onClick?.();
  }, [onPointerMove]);

  const startTransform = useCallback(
    (type: TransformType, ev: React.PointerEvent, items: BoardItem[], onClick?: () => void) => {
      const startFrame = getSelectionFrame(items);
      if (!startFrame) return;
      const center = getFrameCenter(startFrame);
      const centerClient = propsRef.current.boardToClient(center);
      const startClient = { x: ev.clientX, y: ev.clientY };

      activeTransformRef.current = {
        type,
        startItems: items,
        startFrame,
        startClient,
        center,
        centerClient,
        boardScale: propsRef.current.getBoardScale(),
        startDistance: Math.max(
          Math.hypot(startClient.x - centerClient.x, startClient.y - centerClient.y),
          1
        ),
        startAngle: getAngleDegrees(centerClient, startClient),
        hasMoved: false,
        onClick,
      };
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    },
    [onPointerMove, onPointerUp]
  );

  useEffect(() => {
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [onPointerMove, onPointerUp]);

  return { startTransform, rotatingGroupFrame };
};

export default useSelectionTransform;
