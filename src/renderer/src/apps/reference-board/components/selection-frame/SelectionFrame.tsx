import React from 'react';
import { SelectionFrameBox } from '@renderer/apps/reference-board/helpers/board-geometry';

// Class excluded from the board panning, so dragging a handle doesn't move the board
export const SELECTION_HANDLE_CLASS = 'board-selection-handle';

// Sizes in screen pixels, independent from the board zoom
const HANDLE_SIZE = 12;
const ROTATE_HANDLE_DISTANCE = 28;
const OUTLINE_WIDTH = 2;

const CORNER_HANDLES = [
  { position: 'top-0 left-0 -translate-x-1/2 -translate-y-1/2', cursor: 'cursor-nwse-resize' },
  { position: 'top-0 right-0 translate-x-1/2 -translate-y-1/2', cursor: 'cursor-nesw-resize' },
  { position: 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2', cursor: 'cursor-nesw-resize' },
  { position: 'bottom-0 right-0 translate-x-1/2 translate-y-1/2', cursor: 'cursor-nwse-resize' },
];

interface SelectionFrameProps {
  frame: SelectionFrameBox;
  isGroup: boolean;
  boardScale: number;
  onScaleStart: (ev: React.PointerEvent<HTMLDivElement>) => void;
  onRotateStart: (ev: React.PointerEvent<HTMLDivElement>) => void;
}

// Outline with the scale (corners) and rotate (top) handles of the selection
const SelectionFrame: React.FC<SelectionFrameProps> = ({
  frame,
  isGroup,
  boardScale,
  onScaleStart,
  onRotateStart,
}) => {
  const handleSize = HANDLE_SIZE / boardScale;
  const lineWidth = OUTLINE_WIDTH / boardScale;
  const rotateHandleDistance = ROTATE_HANDLE_DISTANCE / boardScale;

  return (
    <div
      className="pointer-events-none absolute"
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.width,
        height: frame.height,
        transform: `rotate(${frame.rotation}deg)`,
        outline: `${lineWidth}px ${isGroup ? 'dashed' : 'solid'} rgb(96 165 250)`,
      }}
    >
      {/* Scale handles */}
      {CORNER_HANDLES.map(({ position, cursor }) => (
        <div
          key={position}
          className={`${SELECTION_HANDLE_CLASS} pointer-events-auto absolute touch-none rounded-sm border-blue-400 bg-white ${position} ${cursor}`}
          style={{ width: handleSize, height: handleSize, borderWidth: lineWidth }}
          title="Scale"
          onPointerDown={onScaleStart}
        />
      ))}

      {/* Rotate handle */}
      <div
        className="absolute left-1/2 -translate-x-1/2 bg-blue-400"
        style={{ top: -rotateHandleDistance, width: lineWidth, height: rotateHandleDistance }}
      />
      <div
        className={`${SELECTION_HANDLE_CLASS} pointer-events-auto absolute left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-blue-400 bg-white`}
        style={{
          top: -rotateHandleDistance,
          width: handleSize * 1.2,
          height: handleSize * 1.2,
          borderWidth: lineWidth,
        }}
        title="Rotate (hold shift to snap)"
        onPointerDown={onRotateStart}
      />
    </div>
  );
};

export default SelectionFrame;
