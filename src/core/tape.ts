// Operaciones puras sobre la cinta semi-infinita (head >= 0).
import { BLANK_SYMBOL, type HeadMove, type TapeCell, type TapeSymbol } from './types.js';

export function createInitialTape(): readonly TapeCell[] {
  return [{ symbol: BLANK_SYMBOL }];
}

export function readTapeSymbol(tape: readonly TapeCell[], head: number): TapeSymbol {
  const cell = tape[head];
  if (!cell) {
    throw new RangeError(`head fuera de rango: ${head} (longitud ${tape.length})`);
  }
  return cell.symbol;
}

export function applyTapeMutation(
  tape: readonly TapeCell[],
  head: number,
  write: TapeSymbol | undefined,
  move: HeadMove
): { readonly tape: readonly TapeCell[]; readonly head: number } {
  const nextTape: TapeCell[] = tape.map((cell) => ({ symbol: cell.symbol }));
  if (write !== undefined) {
    nextTape[head] = { symbol: write };
  }
  const delta = move === 'R' ? 1 : move === 'L' ? -1 : 0;
  const nextHead = Math.max(0, head + delta);
  if (nextHead === nextTape.length) {
    nextTape.push({ symbol: BLANK_SYMBOL });
  }
  return { tape: nextTape, head: nextHead };
}
