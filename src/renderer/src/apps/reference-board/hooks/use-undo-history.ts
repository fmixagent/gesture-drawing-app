import { useCallback, useRef, useState } from 'react';

// States are kept by reference (unchanged board items are shared between states), so even
// a long history only costs some arrays of references
export const HISTORY_LIMIT = 100;

// Undo / redo history of a state. The state before each change is recorded with 'record',
// 'undo' and 'redo' return the state to restore (or undefined when there is none).
const useUndoHistory = <T>(): {
  record: (state: T) => void;
  undo: (currentState: T) => T | undefined;
  redo: (currentState: T) => T | undefined;
  canUndo: boolean;
  canRedo: boolean;
} => {
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  // The stacks live in refs, this counter re-renders the users of canUndo / canRedo
  const [, setVersion] = useState<number>(0);
  const onHistoryChange = (): void => setVersion((version) => version + 1);

  const record = useCallback((state: T): void => {
    pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), state];
    futureRef.current = [];
    onHistoryChange();
  }, []);

  const undo = useCallback((currentState: T): T | undefined => {
    const previousState = pastRef.current.pop();
    if (previousState === undefined) return undefined;
    futureRef.current.push(currentState);
    onHistoryChange();
    return previousState;
  }, []);

  const redo = useCallback((currentState: T): T | undefined => {
    const nextState = futureRef.current.pop();
    if (nextState === undefined) return undefined;
    pastRef.current.push(currentState);
    onHistoryChange();
    return nextState;
  }, []);

  return {
    record,
    undo,
    redo,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
  };
};

export default useUndoHistory;
