import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactZoomPanPinchContentRef,
  TransformComponent,
  TransformWrapper,
} from 'react-zoom-pan-pinch';
import {
  AlignBottom,
  AlignCenter,
  AlignEnd,
  AlignMiddle,
  AlignStart,
  AlignTop,
  ArrowCounterclockwise,
  ArrowDownUp,
  Arrow90degLeft,
  Arrow90degRight,
  ArrowLeft,
  ArrowLeftRight,
  ArrowsFullscreen,
  Back,
  BoundingBox,
  Bricks,
  DistributeHorizontal,
  DistributeVertical,
  FloppyFill,
  Front,
  FullscreenExit,
  Globe2,
  HouseFill,
  Images,
  Trash,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'react-bootstrap-icons';
import {
  BoardImage,
  BoardItem,
  generateId,
  ReferenceBoard,
} from '@renderer/apps/reference-board/models/reference-board';
import boardImageService from '@renderer/apps/reference-board/service/board-image-service';
import boardStoreService from '@renderer/apps/reference-board/service/board-store-service';
import BoardItemView, {
  BOARD_ITEM_CLASS,
} from '@renderer/apps/reference-board/components/board-item/BoardItemView';
import SelectionFrame, {
  SELECTION_HANDLE_CLASS,
} from '@renderer/apps/reference-board/components/selection-frame/SelectionFrame';
import {
  alignItems,
  Alignment,
  Bounds,
  boundsIntersect,
  DistributeDirection,
  distributeItems,
  getItemBounds,
  getItemsBounds,
  getSelectionFrame,
  matchItemsSize,
  Point,
  SizeDimension,
} from '@renderer/apps/reference-board/helpers/board-geometry';
import { arrangeItemsInRows } from '@renderer/apps/reference-board/helpers/board-layout';
import WebImageSearchModal from '@renderer/apps/reference-board/components/web-image-search/WebImageSearchModal';
import { WebImageResult } from '@renderer/apps/reference-board/models/web-image-search';
import useUndoHistory from '@renderer/apps/reference-board/hooks/use-undo-history';
import useSelectionTransform, {
  CLICK_TOLERANCE,
  TransformType,
} from '@renderer/apps/reference-board/hooks/use-selection-transform';
import {
  extractDroppedImageUrl,
  getDroppedFiles,
  getFileNameFromUrl,
} from '@renderer/shared/helpers/dropped-data';
import useFullscreen from '@renderer/shared/hooks/use-fullscreen';
import { navigateTo } from '@renderer/shared/hooks/use-hash-route';
import { environment } from '@renderer/shared/environments/environment';

const MIN_SCALE = 0.05;
const MAX_SCALE = 10;
// Space left around the content when fitting it in the viewport (ratio of the viewport size)
const FIT_PADDING = 0.04;
const FIT_ANIMATION_MS = 300;
// Zoom factor per wheel pixel. Trackpad pinch (wheel events with ctrlKey) sends small deltas.
const WHEEL_ZOOM_SENSITIVITY = 0.0015;
const PINCH_WHEEL_ZOOM_SENSITIVITY = 0.01;
const WHEEL_LINE_HEIGHT = 16;
// Max size (in screen pixels) of a newly added image
const NEW_ITEM_MAX_SIZE = 400;
const NEW_ITEM_GAP = 20;
const FALLBACK_ITEM_SIZE = 300;
const FEEDBACK_DURATION_MS = 4000;
const ITEM_ID_PREFIX = 'board-item-';

const getImageSize = (src: string | null): Promise<{ width: number; height: number } | null> =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });

const ALIGN_ACTIONS: { alignment: Alignment; title: string; icon: React.ReactNode }[] = [
  { alignment: 'left', title: 'Align left', icon: <AlignStart /> },
  { alignment: 'center', title: 'Align horizontal centers', icon: <AlignCenter /> },
  { alignment: 'right', title: 'Align right', icon: <AlignEnd /> },
  { alignment: 'top', title: 'Align top', icon: <AlignTop /> },
  { alignment: 'middle', title: 'Align vertical centers', icon: <AlignMiddle /> },
  { alignment: 'bottom', title: 'Align bottom', icon: <AlignBottom /> },
];

const DISTRIBUTE_ACTIONS: {
  direction: DistributeDirection;
  title: string;
  icon: React.ReactNode;
}[] = [
  { direction: 'horizontal', title: 'Space evenly horizontally', icon: <DistributeHorizontal /> },
  { direction: 'vertical', title: 'Space evenly vertically', icon: <DistributeVertical /> },
];

const MATCH_SIZE_ACTIONS: { dimension: SizeDimension; title: string; icon: React.ReactNode }[] = [
  { dimension: 'width', title: 'Same width (as the widest image)', icon: <ArrowLeftRight /> },
  { dimension: 'height', title: 'Same height (as the tallest image)', icon: <ArrowDownUp /> },
];

const isAdditiveSelection = (ev: { ctrlKey: boolean; metaKey: boolean }): boolean =>
  ev.ctrlKey || ev.metaKey;

const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);

// Reads the dropped images: an image dragged from a browser page comes with its URL
// (Electron also adds a synthetic File for it), while system files only come as Files.
const getImagesFromDrop = async (dataTransfer: DataTransfer): Promise<BoardImage[]> => {
  const files = getDroppedFiles(dataTransfer).filter((file) => file.type.startsWith('image/'));
  const imageUrl = extractDroppedImageUrl(dataTransfer);

  if (imageUrl && /^https?:/i.test(imageUrl)) {
    return [{ name: files[0]?.name || getFileNameFromUrl(imageUrl), url: imageUrl }];
  }
  if (imageUrl?.startsWith('data:image/')) {
    const name = files[0]?.name || 'image';
    return [await boardImageService.createImageFromDataUrl(name, imageUrl)];
  }
  return Promise.all(files.map(boardImageService.createImageFromFile));
};

interface ToolbarButtonProps {
  title: string;
  icon: React.ReactNode;
  onClick: () => void;
  isDisabled?: boolean;
  isHighlighted?: boolean;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  title,
  icon,
  onClick,
  isDisabled,
  isHighlighted,
}) => (
  <button
    type="button"
    className={`relative flex h-9 w-9 flex-none cursor-pointer items-center justify-center rounded-md text-gray-200 transition duration-200 ease-in-out hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent`}
    onClick={onClick}
    title={title}
    disabled={isDisabled}
  >
    {icon}
    {isHighlighted && (
      <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-orange-400"></span>
    )}
  </button>
);

const ToolbarSeparator = (): React.JSX.Element => (
  <span className="mx-1 h-6 w-px flex-none bg-gray-600"></span>
);

interface BoardEditorProps {
  board: ReferenceBoard;
  onClose: () => void;
}

const BoardEditor: React.FC<BoardEditorProps> = ({ board: initialBoard, onClose }) => {
  const [board, setBoard] = useState<ReferenceBoard>(initialBoard);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  // Selection rectangle, in client coordinates
  const [marquee, setMarquee] = useState<{ start: Point; end: Point } | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [boardScale, setBoardScale] = useState<number>(initialBoard.view?.scale ?? 1);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isWebSearchOpen, setIsWebSearchOpen] = useState<boolean>(false);
  // Board shortcuts are disabled while the web image search modal is open
  const isWebSearchOpenRef = useRef<boolean>(false);
  isWebSearchOpenRef.current = isWebSearchOpen;
  const transformRef = useRef<ReactZoomPanPinchContentRef>(null);
  const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  // Latest values for the callbacks of pointer interactions
  const itemsRef = useRef<BoardItem[]>(board.items);
  itemsRef.current = board.items;
  const selectedItemIdsRef = useRef<string[]>(selectedItemIds);
  selectedItemIdsRef.current = selectedItemIds;

  const { isFullscreen, onToggleFullscreen } = useFullscreen();

  const showFeedback = useCallback((message: string): void => {
    setFeedback(message);
    feedbackTimeoutRef.current && clearTimeout(feedbackTimeoutRef.current);
    feedbackTimeoutRef.current = setTimeout(() => setFeedback(null), FEEDBACK_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      feedbackTimeoutRef.current && clearTimeout(feedbackTimeoutRef.current);
    };
  }, []);

  // HISTORY
  // Undo / redo of the board items, kept while the board is open. A pointer gesture (move,
  // scale, rotate) is recorded once, when it starts. Renaming the board is not part of it.
  const history = useUndoHistory<BoardItem[]>();
  const { record: recordHistory, undo: undoHistory, redo: redoHistory } = history;

  const updateItems = useCallback(
    (update: (items: BoardItem[]) => BoardItem[], shouldRecordHistory = true): void => {
      shouldRecordHistory && recordHistory(itemsRef.current);
      setBoard((prev) => ({ ...prev, items: update(prev.items) }));
      setIsDirty(true);
    },
    [recordHistory]
  );

  const restoreItems = useCallback((items: BoardItem[] | undefined): void => {
    if (!items) return;
    setBoard((prev) => ({ ...prev, items }));
    setIsDirty(true);
    // Restored states may not contain some selected items
    const restoredIds = new Set(items.map((item) => item.id));
    setSelectedItemIds((selection) => selection.filter((id) => restoredIds.has(id)));
  }, []);

  const onUndo = useCallback(
    (): void => restoreItems(undoHistory(itemsRef.current)),
    [undoHistory, restoreItems]
  );
  const onRedo = useCallback(
    (): void => restoreItems(redoHistory(itemsRef.current)),
    [redoHistory, restoreItems]
  );

  // ITEMS
  const selectedIdsSet = useMemo(() => new Set(selectedItemIds), [selectedItemIds]);
  const selectedItems = useMemo(
    () => board.items.filter((item) => selectedIdsSet.has(item.id)),
    [board.items, selectedIdsSet]
  );

  const onChangeItems = useCallback(
    (changedItems: BoardItem[], shouldRecordHistory = true): void => {
      const changedById = new Map(changedItems.map((item) => [item.id, item]));
      updateItems(
        (items) => items.map((item) => changedById.get(item.id) ?? item),
        shouldRecordHistory
      );
    },
    [updateItems]
  );

  const { startTransform, rotatingGroupFrame } = useSelectionTransform({
    getBoardScale: () => transformRef.current?.instance.state.scale ?? 1,
    boardToClient: (point) => transformRef.current?.contentToClient(point.x, point.y) ?? point,
    onTransformStart: () => recordHistory(itemsRef.current),
    onChangeItems: (changedItems) => onChangeItems(changedItems, false),
  });

  const getItemsByIds = (itemIds: string[]): BoardItem[] =>
    itemsRef.current.filter((item) => itemIds.includes(item.id));

  // Ctrl (cmd on mac) + click toggles the item in the selection. A plain press selects the
  // item (or keeps the selection it belongs to) and drags the selection.
  const onItemPointerDown = useCallback(
    (itemId: string, ev: React.PointerEvent<HTMLDivElement>): void => {
      if (ev.button !== 0) return;
      ev.stopPropagation();
      const selection = selectedItemIdsRef.current;
      const isSelected = selection.includes(itemId);

      if (isAdditiveSelection(ev)) {
        setSelectedItemIds(
          isSelected ? selection.filter((id) => id !== itemId) : [...selection, itemId]
        );
        return;
      }

      const movedIds = isSelected ? selection : [itemId];
      !isSelected && setSelectedItemIds([itemId]);
      // A click (no drag) on an item of a group selects only that item
      const onClick =
        isSelected && selection.length > 1 ? () => setSelectedItemIds([itemId]) : undefined;
      startTransform('move', ev, getItemsByIds(movedIds), onClick);
    },
    [startTransform]
  );

  const onFrameHandlePointerDown = (
    type: TransformType,
    ev: React.PointerEvent<HTMLDivElement>
  ): void => {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    startTransform(type, ev, getItemsByIds(selectedItemIdsRef.current));
  };

  const updateSelectedItems = (update: (item: BoardItem) => BoardItem): void =>
    updateItems((items) =>
      items.map((item) => (selectedIdsSet.has(item.id) ? update(item) : item))
    );

  const onDeleteSelectedItems = useCallback((): void => {
    const selection = new Set(selectedItemIdsRef.current);
    if (selection.size === 0) return;
    updateItems((items) => items.filter((item) => !selection.has(item.id)));
    setSelectedItemIds([]);
  }, [updateItems]);

  // Keeps the stacking order between the selected items
  const onMoveSelectedItems = (position: 'front' | 'back'): void => {
    updateItems((items) => {
      const selected = items.filter((item) => selectedIdsSet.has(item.id));
      const others = items.filter((item) => !selectedIdsSet.has(item.id));
      return position === 'front' ? [...others, ...selected] : [...selected, ...others];
    });
  };

  const onResetSelectedItemsRotation = (): void => {
    updateSelectedItems((item) => ({ ...item, rotation: 0 }));
  };

  const onAlignSelectedItems = (alignment: Alignment): void => {
    onChangeItems(alignItems(selectedItems, alignment));
  };

  const onDistributeSelectedItems = (direction: DistributeDirection): void => {
    onChangeItems(distributeItems(selectedItems, direction));
  };

  const onMatchSelectedItemsSize = (dimension: SizeDimension): void => {
    onChangeItems(matchItemsSize(selectedItems, dimension));
  };

  // Adds the images in a row centered on the given board point
  const addImages = async (
    images: BoardImage[],
    point: { x: number; y: number }
  ): Promise<void> => {
    const maxSize = NEW_ITEM_MAX_SIZE / (transformRef.current?.instance.state.scale ?? 1);
    const sizes = await Promise.all(
      images.map(async (image) => {
        const src = await boardImageService.resolveImageSrc(image);
        const size = await getImageSize(src);
        src?.startsWith('blob:') && URL.revokeObjectURL(src);
        const { width, height } = size ?? { width: FALLBACK_ITEM_SIZE, height: FALLBACK_ITEM_SIZE };
        const fitFactor = Math.min(1, maxSize / Math.max(width, height));
        return { width: width * fitFactor, height: height * fitFactor };
      })
    );

    const rowWidth =
      sizes.reduce((total, size) => total + size.width, 0) + NEW_ITEM_GAP * (sizes.length - 1);
    let nextX = point.x - rowWidth / 2;
    const newItems: BoardItem[] = images.map((image, index) => {
      const { width, height } = sizes[index];
      const newItem = {
        id: generateId(),
        image,
        x: nextX,
        y: point.y - height / 2,
        width,
        height,
        rotation: 0,
      };
      nextX += width + NEW_ITEM_GAP;
      return newItem;
    });

    updateItems((items) => [...items, ...newItems]);
    setSelectedItemIds(newItems.map((item) => item.id));
  };

  const getViewportCenter = (): { x: number; y: number } => {
    const transform = transformRef.current;
    const wrapper = transform?.instance.wrapperComponent;
    if (!transform || !wrapper) return { x: 0, y: 0 };
    const rect = wrapper.getBoundingClientRect();
    return transform.clientToContent(rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  // DRAG AND DROP
  const onDragOver = (ev: React.DragEvent<HTMLDivElement>): void => {
    ev.preventDefault();
    setIsDragOver(true);
  };

  const onDragLeave = (ev: React.DragEvent<HTMLDivElement>): void => {
    // Ignore the leave events fired when moving over child elements
    if (ev.currentTarget.contains(ev.relatedTarget as Node | null)) return;
    setIsDragOver(false);
  };

  const onDrop = async (ev: React.DragEvent<HTMLDivElement>): Promise<void> => {
    ev.preventDefault();
    setIsDragOver(false);

    // DataTransfer is only readable during the event, so the drop point is read before any await
    const dropPoint = transformRef.current?.clientToContent(ev.clientX, ev.clientY) ?? {
      x: 0,
      y: 0,
    };
    try {
      const images = await getImagesFromDrop(ev.dataTransfer);
      if (images.length === 0) {
        showFeedback('No image could be read from the drop');
        return;
      }
      await addImages(images, dropPoint);
    } catch (error) {
      console.error('Error adding dropped images', error);
      showFeedback('The dropped images could not be added');
    }
  };

  const onBrowseImages = async (ev: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const files = Array.from(ev.target.files ?? []);
    ev.target.value = '';
    if (files.length === 0) return;
    try {
      const images = await Promise.all(files.map(boardImageService.createImageFromFile));
      await addImages(images, getViewportCenter());
    } catch (error) {
      console.error('Error adding images', error);
      showFeedback('The selected images could not be added');
    }
  };

  // WEB IMAGE SEARCH
  const onCloseWebSearch = useCallback((): void => setIsWebSearchOpen(false), []);

  const onAddWebImages = async (results: WebImageResult[]): Promise<void> => {
    setIsWebSearchOpen(false);
    try {
      const images: BoardImage[] = results.map((result) => ({
        name: result.title || getFileNameFromUrl(result.imageUrl),
        url: result.imageUrl,
      }));
      await addImages(images, getViewportCenter());
    } catch (error) {
      console.error('Error adding web images', error);
      showFeedback('The selected images could not be added');
    }
  };

  // BOARD
  const onSave = useCallback(async (): Promise<void> => {
    const transformState = transformRef.current?.instance.state;
    const savedBoard: ReferenceBoard = {
      ...board,
      name: board.name.trim() || 'Untitled board',
      view: transformState && {
        positionX: transformState.positionX,
        positionY: transformState.positionY,
        scale: transformState.scale,
      },
      updatedAt: Date.now(),
    };
    try {
      await boardStoreService.saveBoard(savedBoard);
      setBoard(savedBoard);
      setIsDirty(false);
      showFeedback('Board saved');
    } catch (error) {
      console.error('Error saving board', error);
      showFeedback('The board could not be saved');
    }
  }, [board, showFeedback]);

  const confirmLeave = (): boolean =>
    !isDirty || window.confirm('The board has unsaved changes. Leave without saving?');

  const onBackToBoards = (): void => {
    confirmLeave() && onClose();
  };

  const onBackToSuite = (): void => {
    confirmLeave() && navigateTo('/');
  };

  const fitBoundsInView = (bounds: Bounds): void => {
    const transform = transformRef.current;
    const wrapper = transform?.instance.wrapperComponent;
    if (!transform || !wrapper) return;
    const { width, height } = wrapper.getBoundingClientRect();
    const boundsWidth = bounds.right - bounds.left;
    const boundsHeight = bounds.bottom - bounds.top;
    const fitScale = Math.min(
      (width * (1 - 2 * FIT_PADDING)) / boundsWidth,
      (height * (1 - 2 * FIT_PADDING)) / boundsHeight
    );
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fitScale));
    transform.setTransform(
      width / 2 - (bounds.left + boundsWidth / 2) * scale,
      height / 2 - (bounds.top + boundsHeight / 2) * scale,
      scale,
      FIT_ANIMATION_MS
    );
  };

  // Arranges the selected images (or all of them without a group selection) in rows that
  // take the viewport aspect ratio, and fits them in the view
  const arrangeScope = selectedItems.length > 1 ? selectedItems : board.items;
  const onArrangeItems = (): void => {
    const wrapperRect = transformRef.current?.instance.wrapperComponent?.getBoundingClientRect();
    if (!wrapperRect || arrangeScope.length < 2) return;
    const arrangedItems = arrangeItemsInRows(arrangeScope, wrapperRect.width / wrapperRect.height);
    onChangeItems(arrangedItems);
    fitBoundsInView(getItemsBounds(arrangedItems));
  };

  const onFitAll = (): void => {
    const itemIds = board.items.map((item) => ITEM_ID_PREFIX + item.id);
    if (itemIds.length === 0) return;
    transformRef.current?.zoomToElement(itemIds, { maxScale: 1 });
  };

  // SELECTION RECTANGLE
  // Pressing the left button on the empty board draws a selection rectangle: the items it
  // touches get selected (added to the selection with ctrl). A click clears the selection.
  // MIDDLE BUTTON PANNING
  // Done here instead of by the library, whose panning is disabled over the images (so that
  // dragging an image moves it) for every button. The library still pans on touch devices.
  const startMiddleButtonPan = (ev: React.PointerEvent<HTMLDivElement>): void => {
    const transform = transformRef.current;
    if (!transform) return;
    ev.preventDefault();
    const start = { x: ev.clientX, y: ev.clientY };
    const { positionX, positionY, scale } = transform.instance.state;
    setIsPanning(true);

    const onPointerMove = (moveEv: PointerEvent): void => {
      transform.setTransform(
        positionX + moveEv.clientX - start.x,
        positionY + moveEv.clientY - start.y,
        scale,
        0
      );
    };
    const onPointerUp = (): void => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      setIsPanning(false);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const onBoardPointerDown = (ev: React.PointerEvent<HTMLDivElement>): void => {
    if (ev.button === 1) {
      startMiddleButtonPan(ev);
      return;
    }
    const target = ev.target as HTMLElement;
    if (ev.button !== 0 || target.closest(`.${BOARD_ITEM_CLASS}, .${SELECTION_HANDLE_CLASS}`)) {
      return;
    }
    const start = { x: ev.clientX, y: ev.clientY };
    const isAdditive = isAdditiveSelection(ev);
    const initialSelection = selectedItemIdsRef.current;
    let hasMoved = false;

    const getSelectionFromMarquee = (end: Point): string[] => {
      const transform = transformRef.current;
      if (!transform) return initialSelection;
      const corner1 = transform.clientToContent(start.x, start.y);
      const corner2 = transform.clientToContent(end.x, end.y);
      const marqueeBounds = {
        left: Math.min(corner1.x, corner2.x),
        top: Math.min(corner1.y, corner2.y),
        right: Math.max(corner1.x, corner2.x),
        bottom: Math.max(corner1.y, corner2.y),
      };
      const touchedIds = itemsRef.current
        .filter((item) => boundsIntersect(getItemBounds(item), marqueeBounds))
        .map((item) => item.id);
      return isAdditive ? [...new Set([...initialSelection, ...touchedIds])] : touchedIds;
    };

    const onPointerMove = (moveEv: PointerEvent): void => {
      const end = { x: moveEv.clientX, y: moveEv.clientY };
      if (!hasMoved && Math.hypot(end.x - start.x, end.y - start.y) < CLICK_TOLERANCE) return;
      hasMoved = true;
      setMarquee({ start, end });
      setSelectedItemIds(getSelectionFromMarquee(end));
    };

    const onPointerUp = (): void => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      setMarquee(null);
      !hasMoved && !isAdditive && setSelectedItemIds([]);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const getMarqueeStyle = (): React.CSSProperties | undefined => {
    const boardRect = boardRef.current?.getBoundingClientRect();
    if (!marquee || !boardRect) return undefined;
    return {
      left: Math.min(marquee.start.x, marquee.end.x) - boardRect.left,
      top: Math.min(marquee.start.y, marquee.end.y) - boardRect.top,
      width: Math.abs(marquee.end.x - marquee.start.x),
      height: Math.abs(marquee.end.y - marquee.start.y),
    };
  };

  // The library wheel zoom adds a fixed step per wheel pixel, so a single mouse wheel notch
  // jumps across the whole zoom range. Zooming by a factor keeps it smooth at any scale.
  useEffect(() => {
    const boardElement = boardRef.current;
    if (!boardElement) return;

    const onWheel = (ev: WheelEvent): void => {
      const transform = transformRef.current;
      if (!transform) return;
      ev.preventDefault();
      const deltaY =
        ev.deltaMode === WheelEvent.DOM_DELTA_LINE ? ev.deltaY * WHEEL_LINE_HEIGHT : ev.deltaY;
      const sensitivity = ev.ctrlKey ? PINCH_WHEEL_ZOOM_SENSITIVITY : WHEEL_ZOOM_SENSITIVITY;
      const scale = transform.instance.state.scale * Math.exp(-deltaY * sensitivity);
      transform.zoomToPoint(
        Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)),
        ev.clientX,
        ev.clientY,
        0
      );
    };

    boardElement.addEventListener('wheel', onWheel, { passive: false });
    return () => boardElement.removeEventListener('wheel', onWheel);
  }, []);

  // KEYBOARD SHORTCUTS
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (isWebSearchOpenRef.current) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
        ev.preventDefault();
        onSave();
        return;
      }
      // Ctrl + R would reload the page, so it's handled even while typing in the board name
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'r') {
        ev.preventDefault();
        onRedo();
        return;
      }
      if (isEditableTarget(ev.target)) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        ev.shiftKey ? onRedo() : onUndo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        onRedo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') {
        ev.preventDefault();
        setSelectedItemIds(itemsRef.current.map((item) => item.id));
      }
      if (ev.key === 'Delete' || ev.key === 'Backspace') onDeleteSelectedItems();
      if (ev.key === 'Escape') setSelectedItemIds([]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSave, onDeleteSelectedItems, onUndo, onRedo]);

  // On the desktop version Ctrl + R is caught by the main process and forwarded
  useEffect(() => {
    if (environment.webVersion) return;
    return window.api.onRedoShortcut(() => !isWebSearchOpenRef.current && onRedo());
  }, [onRedo]);

  const hasSelection = selectedItems.length > 0;
  const isGroupSelection = selectedItems.length > 1;
  const selectionFrame = rotatingGroupFrame ?? getSelectionFrame(selectedItems);

  return (
    <div
      className="relative flex h-dvh w-dvw flex-col bg-gray-800 text-gray-200"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Toolbar */}
      <header className="z-20 flex h-12 w-full flex-none items-center gap-1 overflow-x-auto border-b border-gray-700 bg-gray-900 px-2">
        <ToolbarButton title="Back to fmixlab suite" icon={<HouseFill />} onClick={onBackToSuite} />
        <ToolbarButton title="Back to boards" icon={<ArrowLeft />} onClick={onBackToBoards} />
        <ToolbarSeparator />
        <input
          type="text"
          value={board.name}
          onChange={(ev) => {
            setBoard((prev) => ({ ...prev, name: ev.target.value }));
            setIsDirty(true);
          }}
          className="h-8 w-48 min-w-24 flex-shrink rounded-md bg-gray-800 px-2 text-sm outline-none focus:ring-1 focus:ring-gray-500"
          placeholder="Board name"
          title="Board name"
        />
        <ToolbarButton
          title={isDirty ? 'Save board (unsaved changes)' : 'Save board'}
          icon={<FloppyFill />}
          onClick={onSave}
          isHighlighted={isDirty}
        />
        <ToolbarButton
          title="Undo (Ctrl+Z)"
          icon={<Arrow90degLeft />}
          onClick={onUndo}
          isDisabled={!history.canUndo}
        />
        <ToolbarButton
          title="Redo (Ctrl+R)"
          icon={<Arrow90degRight />}
          onClick={onRedo}
          isDisabled={!history.canRedo}
        />
        <ToolbarSeparator />
        <label
          className="flex h-9 w-9 flex-none cursor-pointer items-center justify-center rounded-md transition duration-200 ease-in-out hover:bg-gray-700"
          title="Add images"
        >
          <Images />
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={onBrowseImages}
          />
        </label>
        <ToolbarButton
          title="Search images on the web"
          icon={<Globe2 />}
          onClick={() => setIsWebSearchOpen(true)}
        />
        <ToolbarSeparator />
        <ToolbarButton
          title="Bring to front"
          icon={<Front />}
          onClick={() => onMoveSelectedItems('front')}
          isDisabled={!hasSelection}
        />
        <ToolbarButton
          title="Send to back"
          icon={<Back />}
          onClick={() => onMoveSelectedItems('back')}
          isDisabled={!hasSelection}
        />
        <ToolbarButton
          title="Reset rotation"
          icon={<ArrowCounterclockwise />}
          onClick={onResetSelectedItemsRotation}
          isDisabled={!hasSelection}
        />
        <ToolbarButton
          title="Remove selected images (Delete)"
          icon={<Trash />}
          onClick={onDeleteSelectedItems}
          isDisabled={!hasSelection}
        />
        <ToolbarSeparator />
        {ALIGN_ACTIONS.map(({ alignment, title, icon }) => (
          <ToolbarButton
            key={alignment}
            title={title}
            icon={icon}
            onClick={() => onAlignSelectedItems(alignment)}
            isDisabled={!isGroupSelection}
          />
        ))}
        <ToolbarSeparator />
        {DISTRIBUTE_ACTIONS.map(({ direction, title, icon }) => (
          <ToolbarButton
            key={direction}
            title={`${title} (3 or more images)`}
            icon={icon}
            onClick={() => onDistributeSelectedItems(direction)}
            isDisabled={selectedItems.length < 3}
          />
        ))}
        <ToolbarSeparator />
        {MATCH_SIZE_ACTIONS.map(({ dimension, title, icon }) => (
          <ToolbarButton
            key={dimension}
            title={title}
            icon={icon}
            onClick={() => onMatchSelectedItemsSize(dimension)}
            isDisabled={!isGroupSelection}
          />
        ))}
        <ToolbarSeparator />
        <ToolbarButton
          title={
            isGroupSelection
              ? 'Arrange selected images to fit the view'
              : 'Arrange all images to fit the view'
          }
          icon={<Bricks />}
          onClick={onArrangeItems}
          isDisabled={arrangeScope.length < 2}
        />
        <div className="flex-1"></div>
        <ToolbarButton
          title="Zoom out"
          icon={<ZoomOut />}
          onClick={() => transformRef.current?.zoomOut()}
        />
        <span className="w-12 flex-none text-center text-xs text-gray-400">
          {Math.round(boardScale * 100)}%
        </span>
        <ToolbarButton
          title="Zoom in"
          icon={<ZoomIn />}
          onClick={() => transformRef.current?.zoomIn()}
        />
        <ToolbarButton
          title="Fit all images"
          icon={<BoundingBox />}
          onClick={onFitAll}
          isDisabled={board.items.length === 0}
        />
        <ToolbarButton
          title={isFullscreen ? 'Exit Fullscreen' : 'Go Fullscreen'}
          icon={isFullscreen ? <FullscreenExit /> : <ArrowsFullscreen />}
          onClick={onToggleFullscreen}
        />
      </header>

      {/* Board */}
      <div
        ref={boardRef}
        className={`relative flex-1 overflow-hidden select-none ${isPanning ? 'cursor-grabbing' : ''}`}
        onPointerDown={onBoardPointerDown}
        // Prevents the middle button autoscroll of some browsers
        onMouseDown={(ev) => ev.button === 1 && ev.preventDefault()}
      >
        <TransformWrapper
          ref={transformRef}
          initialScale={initialBoard.view?.scale ?? 1}
          initialPositionX={initialBoard.view?.positionX ?? 0}
          initialPositionY={initialBoard.view?.positionY ?? 0}
          minScale={MIN_SCALE}
          maxScale={MAX_SCALE}
          limitToBounds={false}
          wheel={{ disabled: true }}
          doubleClick={{ disabled: true }}
          // Left click on the board is kept for selection. The board is panned with the middle
          // mouse button (handled in onBoardPointerDown) or by dragging with one finger on
          // touch devices
          panning={{
            excluded: [BOARD_ITEM_CLASS, SELECTION_HANDLE_CLASS],
            allowLeftClickPan: false,
            allowMiddleClickPan: false,
            allowRightClickPan: false,
          }}
          velocityAnimation={{ disabled: true }}
          onTransform={(_ref, state) => setBoardScale(state.scale)}
        >
          <TransformComponent
            wrapperStyle={{ width: '100%', height: '100%' }}
            contentStyle={{ width: '100%', height: '100%', position: 'relative' }}
          >
            {board.items.map((item) => (
              <BoardItemView
                key={item.id}
                elementId={ITEM_ID_PREFIX + item.id}
                item={item}
                isSelected={selectedIdsSet.has(item.id)}
                boardScale={selectedIdsSet.has(item.id) ? boardScale : undefined}
                onPointerDown={onItemPointerDown}
              />
            ))}
            {selectionFrame && (
              <SelectionFrame
                frame={selectionFrame}
                isGroup={isGroupSelection}
                boardScale={boardScale}
                onScaleStart={(ev) => onFrameHandlePointerDown('scale', ev)}
                onRotateStart={(ev) => onFrameHandlePointerDown('rotate', ev)}
              />
            )}
          </TransformComponent>
        </TransformWrapper>

        {/* Selection rectangle */}
        {marquee && (
          <div
            className="pointer-events-none absolute z-10 border border-blue-400 bg-blue-400/10"
            style={getMarqueeStyle()}
          ></div>
        )}

        {/* Empty board hint */}
        {board.items.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-gray-500">
            <Upload className="h-10 w-10" />
            <p className="max-w-80 text-center">
              Drag and drop images from your files or browser, or use the images button to add them
            </p>
            <p className="text-sm">Pan the board with the middle mouse button</p>
          </div>
        )}

        {/* Drop overlay */}
        {isDragOver && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center border-2 border-dashed border-gray-400 bg-gray-900/40">
            <p className="font-semibold">Drop your images</p>
          </div>
        )}

        {/* Feedback */}
        {feedback && (
          <div
            role="status"
            className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-md bg-gray-900/90 px-4 py-2 text-sm shadow"
          >
            {feedback}
          </div>
        )}
      </div>

      {/* Web image search */}
      {isWebSearchOpen && (
        <WebImageSearchModal onAddImages={onAddWebImages} onClose={onCloseWebSearch} />
      )}
    </div>
  );
};

export default BoardEditor;
