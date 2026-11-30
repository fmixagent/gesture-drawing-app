import { ReferenceBoard } from '@renderer/apps/reference-board/models/reference-board';
import { BoardStoreService } from './board-store-service.electron';

const BOARD_CATEGORY = 'referenceBoard';

const boardKey = (boardId: string): string => `${BOARD_CATEGORY}:${boardId}`;

const getAllBoards = async (): Promise<ReferenceBoard[]> => {
  const prefix = `${BOARD_CATEGORY}:`;
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => localStorage.getItem(key))
    .filter((value): value is string => value !== null)
    .map((value) => JSON.parse(value) as ReferenceBoard);
};

const saveBoard = async (board: ReferenceBoard): Promise<void> => {
  localStorage.setItem(boardKey(board.id), JSON.stringify(board));
};

const deleteBoard = async (board: ReferenceBoard): Promise<void> => {
  localStorage.removeItem(boardKey(board.id));
};

const boardStoreServiceWeb: BoardStoreService = {
  getAllBoards,
  saveBoard,
  deleteBoard,
};

export default boardStoreServiceWeb;
