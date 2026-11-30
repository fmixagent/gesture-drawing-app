import React, { useState } from 'react';
import { ReferenceBoard } from './models/reference-board';
import BoardList from './components/board-list/BoardList';
import BoardEditor from './components/board-editor/BoardEditor';

function ReferenceBoardApp(): React.JSX.Element {
  const [openedBoard, setOpenedBoard] = useState<ReferenceBoard | null>(null);

  return openedBoard ? (
    <BoardEditor key={openedBoard.id} board={openedBoard} onClose={() => setOpenedBoard(null)} />
  ) : (
    <BoardList onOpenBoard={setOpenedBoard} />
  );
}

export default ReferenceBoardApp;
