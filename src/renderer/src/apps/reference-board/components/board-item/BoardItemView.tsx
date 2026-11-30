import React, { memo, useRef } from 'react';
import { useTransformContext } from 'react-zoom-pan-pinch';
import { BoardItem } from '@renderer/apps/reference-board/models/reference-board';
import useImageSrc from '@renderer/apps/reference-board/hooks/use-image-src';

// Class excluded from the board panning, so dragging an item moves it instead of the board
export const BOARD_ITEM_CLASS = 'board-item';

const MIN_ITEM_SIZE = 20;
const ROTATION_SNAP_DEGREES = 15;
// Handle sizes in screen pixels, independent from the board zoom
const HANDLE_SIZE = 12;
const ROTATE_HANDLE_DISTANCE = 28;
const OUTLINE_WIDTH = 2;

type Interaction =
  | { type: 'move'; startClientX: number; startClientY: number; startItem: BoardItem }
  | { type: 'scale'; centerX: number; centerY: number; startDistance: number; startItem: BoardItem }
  | { type: 'rotate'; centerX: number; centerY: number; startAngle: number; startItem: BoardItem };

type InteractionType = Interaction['type'];

const CORNER_HANDLES = [
  { position: 'top-0 left-0 -translate-x-1/2 -translate-y-1/2', cursor: 'cursor-nwse-resize' },
  { position: 'top-0 right-0 translate-x-1/2 -translate-y-1/2', cursor: 'cursor-nesw-resize' },
  { position: 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2', cursor: 'cursor-nesw-resize' },
  { position: 'bottom-0 right-0 translate-x-1/2 translate-y-1/2', cursor: 'cursor-nwse-resize' },
];

const getAngleDegrees = (x: number, y: number): number => (Math.atan2(y, x) * 180) / Math.PI;

const normalizeRotation = (rotation: number): number => {
  const normalized = rotation % 360;
  return normalized > 180 ? normalized - 360 : normalized <= -180 ? normalized + 360 : normalized;
};

interface BoardItemViewProps {
  elementId: string;
  item: BoardItem;
  isSelected: boolean;
  // Current board zoom, only needed (and passed) for the selected item to size its handles
  boardScale?: number;
  onSelect: (itemId: string) => void;
  onChange: (item: BoardItem) => void;
}

const BoardItemView: React.FC<BoardItemViewProps> = ({
  elementId,
  item,
  isSelected,
  boardScale = 1,
  onSelect,
  onChange,
}) => {
  const src = useImageSrc(item.image);
  const transformContext = useTransformContext();
  const elementRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<Interaction | null>(null);

  // The bounding box center of the rotated element is the image center
  const getClientCenter = (): { x: number; y: number } => {
    const rect = elementRef.current!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  const startInteraction = (ev: React.PointerEvent<HTMLElement>, type: InteractionType): void => {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    onSelect(item.id);
    // Later pointer events go to the captured element and bubble up to the item root
    ev.currentTarget.setPointerCapture(ev.pointerId);

    const center = getClientCenter();
    const offsetX = ev.clientX - center.x;
    const offsetY = ev.clientY - center.y;
    if (type === 'move') {
      interactionRef.current = {
        type,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        startItem: item,
      };
    } else if (type === 'scale') {
      interactionRef.current = {
        type,
        centerX: center.x,
        centerY: center.y,
        startDistance: Math.max(Math.hypot(offsetX, offsetY), 1),
        startItem: item,
      };
    } else {
      interactionRef.current = {
        type,
        centerX: center.x,
        centerY: center.y,
        startAngle: getAngleDegrees(offsetX, offsetY),
        startItem: item,
      };
    }
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLDivElement>): void => {
    const interaction = interactionRef.current;
    if (!interaction) return;
    const { startItem } = interaction;

    if (interaction.type === 'move') {
      const scale = transformContext.state.scale;
      onChange({
        ...startItem,
        x: startItem.x + (ev.clientX - interaction.startClientX) / scale,
        y: startItem.y + (ev.clientY - interaction.startClientY) / scale,
      });
    } else if (interaction.type === 'scale') {
      // Uniform scale around the image center, keeping the aspect ratio
      const distance = Math.hypot(
        ev.clientX - interaction.centerX,
        ev.clientY - interaction.centerY
      );
      const minFactor = MIN_ITEM_SIZE / Math.min(startItem.width, startItem.height);
      const factor = Math.max(distance / interaction.startDistance, minFactor);
      const width = startItem.width * factor;
      const height = startItem.height * factor;
      onChange({
        ...startItem,
        width,
        height,
        x: startItem.x + (startItem.width - width) / 2,
        y: startItem.y + (startItem.height - height) / 2,
      });
    } else {
      const angle = getAngleDegrees(
        ev.clientX - interaction.centerX,
        ev.clientY - interaction.centerY
      );
      let rotation = startItem.rotation + angle - interaction.startAngle;
      // Hold shift to snap the rotation
      if (ev.shiftKey)
        rotation = Math.round(rotation / ROTATION_SNAP_DEGREES) * ROTATION_SNAP_DEGREES;
      onChange({ ...startItem, rotation: normalizeRotation(rotation) });
    }
  };

  const onPointerUp = (): void => {
    interactionRef.current = null;
  };

  const handleSize = HANDLE_SIZE / boardScale;
  const handleBorder = OUTLINE_WIDTH / boardScale;

  return (
    <div
      ref={elementRef}
      id={elementId}
      className={`${BOARD_ITEM_CLASS} absolute touch-none select-none`}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        transform: `rotate(${item.rotation}deg)`,
        outline: isSelected ? `${OUTLINE_WIDTH / boardScale}px solid rgb(96 165 250)` : 'none',
      }}
      onPointerDown={(ev) => startInteraction(ev, 'move')}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {src ? (
        <img
          src={src}
          alt={item.image.name}
          draggable={false}
          className="pointer-events-none h-full w-full cursor-move object-fill"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gray-600 text-sm text-gray-300">
          {item.image.name}
        </div>
      )}

      {isSelected && (
        <>
          {/* Scale handles */}
          {CORNER_HANDLES.map(({ position, cursor }) => (
            <div
              key={position}
              className={`absolute rounded-sm border-blue-400 bg-white ${position} ${cursor}`}
              style={{ width: handleSize, height: handleSize, borderWidth: handleBorder }}
              onPointerDown={(ev) => startInteraction(ev, 'scale')}
            />
          ))}

          {/* Rotate handle */}
          <div
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 bg-blue-400"
            style={{
              top: -ROTATE_HANDLE_DISTANCE / boardScale,
              width: handleBorder,
              height: ROTATE_HANDLE_DISTANCE / boardScale,
            }}
          />
          <div
            className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-blue-400 bg-white"
            style={{
              top: -ROTATE_HANDLE_DISTANCE / boardScale,
              width: handleSize * 1.2,
              height: handleSize * 1.2,
              borderWidth: handleBorder,
            }}
            title="Rotate (hold shift to snap)"
            onPointerDown={(ev) => startInteraction(ev, 'rotate')}
          />
        </>
      )}
    </div>
  );
};

export default memo(BoardItemView);
