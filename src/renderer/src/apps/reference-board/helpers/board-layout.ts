import { BoardItem } from '@renderer/apps/reference-board/models/reference-board';
import { getItemsBounds } from '@renderer/apps/reference-board/helpers/board-geometry';

// Gap between images, relative to the layout width
const GAP_RATIO = 0.01;
// Number of target row heights tried when building rows greedily
const ROW_HEIGHT_CANDIDATES = 400;
// Max ratio between the tallest and the shortest justified row of a layout
const MAX_ROW_HEIGHT_RATIO = 2;
// Small preference for layouts without a partially filled last row
const PARTIAL_LAST_ROW_PENALTY = 0.05;

interface RowsLayout {
  rows: number[][];
  // Row heights and layout height for a layout width of 1
  rowHeights: number[];
  height: number;
  gapRatio: number;
  // Fill ratio of the last row, when it isn't justified to the full width
  lastRowFill: number;
}

const sumAspects = (aspects: number[], row: number[]): number =>
  row.reduce((total, index) => total + aspects[index], 0);

// Rows are justified to a width of 1 (images of a row share the same height). A partial last
// row keeps the height of a row with the given aspect ratio sum instead of being stretched.
const buildLayout = (
  aspects: number[],
  rows: number[][],
  partialLastRowAspect?: number
): RowsLayout => {
  const maxRowLength = Math.max(...rows.map((row) => row.length));
  // Keeps the gaps of the longest row under half of the width
  const gapRatio = Math.min(GAP_RATIO, 0.5 / maxRowLength);
  const rowHeights = rows.map((row, rowIndex) => {
    const isPartialLastRow = rowIndex === rows.length - 1 && partialLastRowAspect !== undefined;
    const rowAspect = isPartialLastRow ? partialLastRowAspect : sumAspects(aspects, row);
    return (1 - gapRatio * (row.length - 1)) / rowAspect;
  });
  const height =
    rowHeights.reduce((total, rowHeight) => total + rowHeight, 0) + gapRatio * (rows.length - 1);
  const lastRowFill =
    partialLastRowAspect === undefined
      ? 1
      : sumAspects(aspects, rows[rows.length - 1]) / partialLastRowAspect;
  return { rows, rowHeights, height, gapRatio, lastRowFill };
};

// Adds images to a row until it gets closest to the target aspect ratio sum
const splitGreedy = (aspects: number[], targetRowAspect: number): number[][] => {
  const rows: number[][] = [];
  let row: number[] = [];
  let rowSum = 0;
  aspects.forEach((aspect, index) => {
    if (row.length > 0 && rowSum + aspect - targetRowAspect > targetRowAspect - rowSum) {
      rows.push(row);
      row = [];
      rowSum = 0;
    }
    row.push(index);
    rowSum += aspect;
  });
  rows.push(row);
  return rows;
};

// Splits the images in the given number of rows with similar aspect ratio sums
const splitBalanced = (aspects: number[], rowCount: number): number[][] => {
  const rows: number[][] = [];
  let remainingSum = aspects.reduce((total, aspect) => total + aspect, 0);
  let index = 0;
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
    const remainingRows = rowCount - rowIndex;
    const target = remainingSum / remainingRows;
    const row: number[] = [];
    let rowSum = 0;
    // Every remaining row needs at least one image, the last row takes the rest
    while (index < aspects.length - (remainingRows - 1)) {
      const aspect = aspects[index];
      const isLastRow = remainingRows === 1;
      if (row.length > 0 && !isLastRow && rowSum + aspect - target > target - rowSum) break;
      row.push(index);
      rowSum += aspect;
      index++;
    }
    remainingSum -= rowSum;
    rows.push(row);
  }
  return rows;
};

const hasRegularRowHeights = (layout: RowsLayout): boolean => {
  const heights = layout.lastRowFill < 1 ? layout.rowHeights.slice(0, -1) : layout.rowHeights;
  return heights.length < 2 || Math.max(...heights) / Math.min(...heights) <= MAX_ROW_HEIGHT_RATIO;
};

// Share of a viewport of the given aspect ratio covered by the images once the layout is fit
// in it, slightly lowered for a partial last row
const getLayoutScore = (aspects: number[], layout: RowsLayout, viewportAspect: number): number => {
  const imagesArea = layout.rows.reduce(
    (total, row, rowIndex) => total + layout.rowHeights[rowIndex] ** 2 * sumAspects(aspects, row),
    0
  );
  // Viewport of height 1: the layout (width 1) is scaled to fit it
  const fitScale = Math.min(viewportAspect, 1 / layout.height);
  const coverage = (fitScale ** 2 * imagesArea) / viewportAspect;
  return coverage - PARTIAL_LAST_ROW_PENALTY * (1 - layout.lastRowFill);
};

const getCandidateLayouts = (aspects: number[]): RowsLayout[] => {
  const candidates: RowsLayout[] = [];
  for (let rowCount = 1; rowCount <= aspects.length; rowCount++) {
    candidates.push(buildLayout(aspects, splitBalanced(aspects, rowCount)));
  }
  // Greedy rows from the narrowest image to all images in a single row
  const minRowAspect = Math.min(...aspects);
  const maxRowAspect = aspects.reduce((total, aspect) => total + aspect, 0);
  for (let step = 0; step <= ROW_HEIGHT_CANDIDATES; step++) {
    const targetRowAspect =
      minRowAspect * Math.pow(maxRowAspect / minRowAspect, step / ROW_HEIGHT_CANDIDATES);
    const rows = splitGreedy(aspects, targetRowAspect);
    candidates.push(buildLayout(aspects, rows));
    const lastRowAspect = sumAspects(aspects, rows[rows.length - 1]);
    if (rows.length > 1 && lastRowAspect < targetRowAspect) {
      candidates.push(buildLayout(aspects, rows, targetRowAspect));
    }
  }
  return candidates.filter(hasRegularRowHeights);
};

// Arranges the items (keeping their order) in justified rows: images of a row share the same
// height and nothing overlaps. Among the candidate row splits, the one covering most of a
// viewport of the given aspect ratio is chosen. The layout is as big as possible without
// upscaling any image, and starts at the top left corner of the items' current bounds.
// Rotations are reset.
export const arrangeItemsInRows = (items: BoardItem[], viewportAspect: number): BoardItem[] => {
  if (items.length < 2) return items;
  const aspects = items.map((item) => item.width / item.height);

  let bestLayout: RowsLayout | null = null;
  let bestScore = -Infinity;
  for (const layout of getCandidateLayouts(aspects)) {
    const score = getLayoutScore(aspects, layout, viewportAspect);
    if (score > bestScore) {
      bestScore = score;
      bestLayout = layout;
    }
  }
  const { rows, rowHeights, gapRatio } = bestLayout!;

  // Widest layout where no image is bigger than it is now
  const width = Math.min(
    ...rows.flatMap((row, rowIndex) =>
      row.map((index) => items[index].height / rowHeights[rowIndex])
    )
  );
  const gap = gapRatio * width;
  const origin = getItemsBounds(items);

  const arranged = [...items];
  let y = origin.top;
  rows.forEach((row, rowIndex) => {
    const height = rowHeights[rowIndex] * width;
    let x = origin.left;
    for (const index of row) {
      const itemWidth = aspects[index] * height;
      arranged[index] = { ...items[index], x, y, width: itemWidth, height, rotation: 0 };
      x += itemWidth + gap;
    }
    y += height + gap;
  });
  return arranged;
};
