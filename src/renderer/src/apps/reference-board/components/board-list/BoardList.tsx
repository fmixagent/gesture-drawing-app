import React, { useEffect, useState } from 'react';
import { HouseFill, PlusLg, Trash } from 'react-bootstrap-icons';
import {
  BoardItem,
  createReferenceBoard,
  ReferenceBoard,
} from '@renderer/apps/reference-board/models/reference-board';
import boardImageService from '@renderer/apps/reference-board/service/board-image-service';
import boardStoreService from '@renderer/apps/reference-board/service/board-store-service';
import useImageSrc from '@renderer/apps/reference-board/hooks/use-image-src';
import { navigateTo } from '@renderer/shared/hooks/use-hash-route';

const PREVIEW_IMAGES_COUNT = 4;

const PreviewImage: React.FC<{ item: BoardItem }> = ({ item }) => {
  const src = useImageSrc(item.image);
  return src ? (
    <img src={src} alt={item.image.name} className="h-full w-full object-cover" />
  ) : (
    <div className="h-full w-full bg-gray-600"></div>
  );
};

interface BoardCardProps {
  board: ReferenceBoard;
  onOpen: () => void;
  onDelete: () => void;
}

const BoardCard: React.FC<BoardCardProps> = ({ board, onOpen, onDelete }) => {
  const previewItems = board.items.slice(-PREVIEW_IMAGES_COUNT);
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-lg bg-gray-900/40 shadow transition duration-300 ease-in-out hover:bg-gray-700">
      <button
        type="button"
        className="flex cursor-pointer flex-col text-left"
        onClick={onOpen}
        title={`Open ${board.name}`}
      >
        <div
          className={`grid aspect-video w-full gap-px overflow-hidden bg-gray-900 ${previewItems.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} ${previewItems.length > 2 ? 'grid-rows-2' : 'grid-rows-1'}`}
        >
          {previewItems.length > 0 ? (
            previewItems.map((item) => <PreviewImage key={item.id} item={item} />)
          ) : (
            <div className="flex items-center justify-center text-sm text-gray-500">
              Empty board
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1 p-3">
          <span className="truncate font-bold text-gray-200">{board.name}</span>
          <span className="text-xs text-gray-400">
            {board.items.length} images · {new Date(board.updatedAt).toLocaleString()}
          </span>
        </div>
      </button>
      <button
        type="button"
        className="absolute top-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-gray-900/80 text-gray-300 opacity-0 transition duration-200 ease-in-out group-hover:opacity-100 hover:text-red-400 focus:opacity-100 [@media(pointer:coarse)]:opacity-100"
        onClick={onDelete}
        title="Delete board"
      >
        <Trash />
      </button>
    </div>
  );
};

interface BoardListProps {
  onOpenBoard: (board: ReferenceBoard) => void;
}

const BoardList: React.FC<BoardListProps> = ({ onOpenBoard }) => {
  const [boards, setBoards] = useState<ReferenceBoard[] | null>(null);

  const recoverBoards = async (): Promise<void> => {
    const storedBoards = await boardStoreService.getAllBoards();
    setBoards(storedBoards.sort((a, b) => b.updatedAt - a.updatedAt));
    // No board is being edited here, so images not used by the saved boards can be removed
    boardImageService.pruneUnusedImages(storedBoards).catch((error) => {
      console.error('Error removing unused board images', error);
    });
  };

  useEffect(() => {
    recoverBoards();
  }, []);

  const onDeleteBoard = async (board: ReferenceBoard): Promise<void> => {
    if (!window.confirm(`Delete the board "${board.name}"?`)) return;
    await boardStoreService.deleteBoard(board);
    recoverBoards();
  };

  return (
    <div className="flex h-dvh w-dvw flex-col overflow-hidden bg-gray-800 text-gray-300">
      <header className="flex h-12 w-full flex-none items-center gap-2 border-b border-gray-700 bg-gray-900 px-2">
        <button
          type="button"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-gray-200 transition duration-200 ease-in-out hover:bg-gray-700"
          onClick={() => navigateTo('/')}
          title="Back to fmixlab suite"
        >
          <HouseFill />
        </button>
        <h1 className="font-bold text-gray-200">Reference boards</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
          <button
            type="button"
            className="flex aspect-video cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-600 text-gray-400 transition duration-300 ease-in-out hover:border-gray-400 hover:text-gray-200"
            onClick={() => onOpenBoard(createReferenceBoard())}
            title="Create a new board"
          >
            <PlusLg className="h-8 w-8" />
            <span className="font-bold">New board</span>
          </button>

          {boards?.map((board) => (
            <BoardCard
              key={board.id}
              board={board}
              onOpen={() => onOpenBoard(board)}
              onDelete={() => onDeleteBoard(board)}
            />
          ))}
        </div>

        {boards?.length === 0 && (
          <p className="mt-6 text-center text-gray-500">
            You don&apos;t have saved boards yet. Create a new one to start collecting references.
          </p>
        )}
      </div>
    </div>
  );
};

export default BoardList;
