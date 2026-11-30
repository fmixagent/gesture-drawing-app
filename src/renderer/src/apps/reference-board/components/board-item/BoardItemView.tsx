import React, { memo } from 'react';
import { BoardItem } from '@renderer/apps/reference-board/models/reference-board';
import useImageSrc from '@renderer/apps/reference-board/hooks/use-image-src';

// Class excluded from the board panning, so dragging an item moves it instead of the board
export const BOARD_ITEM_CLASS = 'board-item';

// Outline width in screen pixels, independent from the board zoom
const OUTLINE_WIDTH = 2;

interface BoardItemViewProps {
  elementId: string;
  item: BoardItem;
  isSelected: boolean;
  // Current board zoom, only needed (and passed) for selected items to size their outline
  boardScale?: number;
  onPointerDown: (itemId: string, ev: React.PointerEvent<HTMLDivElement>) => void;
}

const BoardItemView: React.FC<BoardItemViewProps> = ({
  elementId,
  item,
  isSelected,
  boardScale = 1,
  onPointerDown,
}) => {
  const src = useImageSrc(item.image);

  return (
    <div
      id={elementId}
      className={`${BOARD_ITEM_CLASS} absolute cursor-move touch-none select-none`}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        transform: `rotate(${item.rotation}deg)`,
        outline: isSelected ? `${OUTLINE_WIDTH / boardScale}px solid rgb(96 165 250)` : 'none',
      }}
      onPointerDown={(ev) => onPointerDown(item.id, ev)}
    >
      {src ? (
        <img
          src={src}
          alt={item.image.name}
          draggable={false}
          className="pointer-events-none h-full w-full object-fill"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gray-600 text-sm text-gray-300">
          {item.image.name}
        </div>
      )}
    </div>
  );
};

export default memo(BoardItemView);
