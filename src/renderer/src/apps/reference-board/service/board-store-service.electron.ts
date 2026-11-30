import { ReferenceBoard } from '@renderer/apps/reference-board/models/reference-board';

const BOARD_CATEGORY = 'referenceBoard';

const getAllBoards = async (): Promise<ReferenceBoard[]> => {
  const storedBoardValues = await window.api.getAllCategoryStoreValues(BOARD_CATEGORY);
  return storedBoardValues.map((boardValue) => JSON.parse(boardValue) as ReferenceBoard);
};

const saveBoard = async (board: ReferenceBoard): Promise<void> => {
  await window.api.setCategoryStoreValue(BOARD_CATEGORY, board.id, JSON.stringify(board));
};

const deleteBoard = async (board: ReferenceBoard): Promise<void> => {
  await window.api.deleteCategoryStoreValue(BOARD_CATEGORY, board.id);
};

const boardStoreServiceElectron = {
  getAllBoards,
  saveBoard,
  deleteBoard,
};

export type BoardStoreService = typeof boardStoreServiceElectron;

export default boardStoreServiceElectron;
