import type { OasisRound, Piece } from '../../engine';

/**
 * Oasis Blocks rules, as pure functions. The board is a flat list of cells: 0 is empty, any other
 * number is the stamp of what filled it (sand from the round first, then each placed piece in
 * turn), so "oldest" is simply "lowest stamp".
 */

export type Cell = [number, number];

export type Board = {
  size: number;
  /** size * size cells, row by row. 0 empty, otherwise the fill stamp. */
  cells: number[];
  /** Stamps up to this are the round's starting sand; higher ones are placed blocks. */
  sandMax: number;
  /** The stamp the next placed piece gets. */
  nextStamp: number;
};

export type Lines = { rows: number[]; cols: number[] };

export const idx = (size: number, r: number, c: number) => r * size + c;

/** A new board with the round's sand, oldest first in the order the round lists it. */
export function makeBoard(size: number, prefilled: readonly Cell[]): Board {
  const cells = new Array<number>(size * size).fill(0);
  let stamp = 0;
  for (const [r, c] of prefilled) {
    if (r < 0 || c < 0 || r >= size || c >= size) continue;
    const i = idx(size, r, c);
    if (cells[i]) continue;
    cells[i] = ++stamp;
  }
  return { size, cells, sandMax: stamp, nextStamp: stamp + 1 };
}

export const isSand = (board: Board, stamp: number) => stamp > 0 && stamp <= board.sandMax;

/** Rows and columns a piece spans. */
export function pieceBounds(piece: Piece): { rows: number; cols: number } {
  let rows = 0;
  let cols = 0;
  for (const [r, c] of piece) {
    rows = Math.max(rows, r + 1);
    cols = Math.max(cols, c + 1);
  }
  return { rows, cols };
}

/** True when every cell of the piece, with its top-left at (row, col), is on the board and empty. */
export function canPlace(board: Board, piece: Piece, row: number, col: number): boolean {
  const { size, cells } = board;
  for (const [dr, dc] of piece) {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || c < 0 || r >= size || c >= size) return false;
    if (cells[idx(size, r, c)]) return false;
  }
  return true;
}

/** The board with the piece placed. Assumes canPlace. */
export function place(board: Board, piece: Piece, row: number, col: number): Board {
  const cells = board.cells.slice();
  for (const [dr, dc] of piece) cells[idx(board.size, row + dr, col + dc)] = board.nextStamp;
  return { ...board, cells, nextStamp: board.nextStamp + 1 };
}

/** Every full row and column. */
export function fullLines(board: Board): Lines {
  const { size, cells } = board;
  const rows: number[] = [];
  const cols: number[] = [];
  for (let r = 0; r < size; r++) {
    let full = true;
    for (let c = 0; c < size && full; c++) if (!cells[idx(size, r, c)]) full = false;
    if (full) rows.push(r);
  }
  for (let c = 0; c < size; c++) {
    let full = true;
    for (let r = 0; r < size && full; r++) if (!cells[idx(size, r, c)]) full = false;
    if (full) cols.push(c);
  }
  return { rows, cols };
}

export const lineCount = (lines: Lines) => lines.rows.length + lines.cols.length;

/** The cells in some lines, each once, in wave order (along each line from its start). */
export function lineCells(size: number, lines: Lines): Cell[] {
  const seen = new Set<number>();
  const out: Cell[] = [];
  const add = (r: number, c: number) => {
    const i = idx(size, r, c);
    if (seen.has(i)) return;
    seen.add(i);
    out.push([r, c]);
  };
  for (const r of lines.rows) for (let c = 0; c < size; c++) add(r, c);
  for (const c of lines.cols) for (let r = 0; r < size; r++) add(r, c);
  return out;
}

/** The board with those lines emptied (a row and a column clear together). */
export function clearLines(board: Board, lines: Lines): Board {
  if (!lineCount(lines)) return board;
  const cells = board.cells.slice();
  for (const [r, c] of lineCells(board.size, lines)) cells[idx(board.size, r, c)] = 0;
  return { ...board, cells };
}

/** The first top-left spot (reading order) where the piece fits, or null. */
export function firstFit(board: Board, piece: Piece): Cell | null {
  const { rows, cols } = pieceBounds(piece);
  for (let r = 0; r + rows <= board.size; r++) {
    for (let c = 0; c + cols <= board.size; c++) if (canPlace(board, piece, r, c)) return [r, c];
  }
  return null;
}

export const fitsAnywhere = (board: Board, piece: Piece) => firstFit(board, piece) != null;

export const anyFits = (board: Board, pieces: readonly Piece[]) => pieces.some((p) => fitsAnywhere(board, p));

/**
 * For tap-to-place: a top-left spot where the piece fits and covers the tapped cell. Tries the
 * piece's own cells in order, so for most pieces the tapped cell becomes its top-left.
 */
export function anchorCovering(board: Board, piece: Piece, row: number, col: number): Cell | null {
  for (const [dr, dc] of piece) {
    const r = row - dr;
    const c = col - dc;
    if (canPlace(board, piece, r, c)) return [r, c];
  }
  return null;
}

/**
 * When nothing in the tray fits: empty the oldest filled cells (sand first, then the earliest
 * blocks), one at a time, until something fits. Returns the new board and the cells it freed.
 */
export function easeBoard(board: Board, pieces: readonly Piece[]): { board: Board; freed: Cell[] } {
  if (!pieces.length || anyFits(board, pieces)) return { board, freed: [] };
  const order = board.cells
    .map((stamp, i) => ({ stamp, i }))
    .filter((x) => x.stamp > 0)
    .sort((a, b) => a.stamp - b.stamp || a.i - b.i);
  const cells = board.cells.slice();
  const freed: Cell[] = [];
  let next: Board = board;
  for (const { i } of order) {
    cells[i] = 0;
    freed.push([Math.floor(i / board.size), i % board.size]);
    next = { ...board, cells: cells.slice() };
    if (anyFits(next, pieces)) break;
  }
  return { board: next, freed };
}

// ---------- a whole round ----------

export const TRAY_SIZE = 3;

export type OasisState = {
  board: Board;
  /** Indices into round.pieces; null once placed. */
  tray: (number | null)[];
  /** Index of the next piece to deal. */
  next: number;
  cleared: number;
};

/** The piece at a deal index; the round's list repeats if a long round runs past its end. */
export const pieceAt = (pieces: readonly Piece[], i: number): Piece => pieces[((i % pieces.length) + pieces.length) % pieces.length];

export const trayPieces = (state: OasisState, pieces: readonly Piece[]): Piece[] =>
  state.tray.filter((i): i is number => i != null).map((i) => pieceAt(pieces, i));

function deal(next: number): { tray: number[]; next: number } {
  return { tray: Array.from({ length: TRAY_SIZE }, (_, k) => next + k), next: next + TRAY_SIZE };
}

/** The opening state: the round's sand and the first three pieces. */
export function startState(round: Pick<OasisRound, 'size' | 'prefilled' | 'pieces'>): OasisState {
  const board = makeBoard(round.size, round.prefilled);
  const first = deal(0);
  const state: OasisState = { board, tray: first.tray, next: first.next, cleared: 0 };
  const eased = easeBoard(board, trayPieces(state, round.pieces));
  return { ...state, board: eased.board };
}

export type MoveResult =
  | { ok: false; state: OasisState }
  | {
      ok: true;
      state: OasisState;
      /** The cells the piece filled. */
      placed: Cell[];
      lines: Lines;
      /** Cells emptied by the cleared lines, in wave order. */
      clearedCells: Cell[];
      /** True when the tray emptied and three new pieces were dealt. */
      dealt: boolean;
      /** Cells emptied because nothing in the tray fitted. */
      eased: Cell[];
    };

/** Place the tray piece in `slot` with its top-left at (row, col), clear lines, deal, and ease. */
export function playMove(state: OasisState, pieces: readonly Piece[], slot: number, row: number, col: number): MoveResult {
  const pieceIndex = state.tray[slot];
  if (pieceIndex == null) return { ok: false, state };
  const piece = pieceAt(pieces, pieceIndex);
  if (!canPlace(state.board, piece, row, col)) return { ok: false, state };

  let board = place(state.board, piece, row, col);
  const lines = fullLines(board);
  const clearedCells = lineCells(board.size, lines);
  board = clearLines(board, lines);

  let tray = state.tray.map((p, k) => (k === slot ? null : p));
  let next = state.next;
  const dealt = tray.every((p) => p == null);
  if (dealt) ({ tray, next } = deal(next));

  const mid: OasisState = { board, tray, next, cleared: state.cleared + lineCount(lines) };
  const eased = easeBoard(board, trayPieces(mid, pieces));
  return {
    ok: true,
    state: { ...mid, board: eased.board },
    placed: piece.map(([dr, dc]) => [row + dr, col + dc] as Cell),
    lines,
    clearedCells,
    dealt,
    eased: eased.freed,
  };
}

/** 0..1 for the result: lines cleared of the target. */
export const oasisScore = (cleared: number, target: number) => (target > 0 ? Math.min(1, cleared / target) : 1);
