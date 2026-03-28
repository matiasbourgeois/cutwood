/**
 * CutWood Optimizer v3 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Multi-Heuristic Best-of-N + MaxRects
 *
 * Strategy:
 * 1. Generate N configurations:
 *    - 2 bin types (Guillotine, MaxRects)
 *    - 3 heuristics (BSSF, BAF, BLF)
 *    - 2 split rules for Guillotine (SLA, LLA)
 *    - 7 sort orders
 *    - 2 packing modes (with-strips, all-singles)
 *    Total: ~126 variants
 * 2. Run each independently
 * 3. Select the solution with fewest boards (tie-break: highest utilization)
 * 4. Generate hierarchical cut sequences for winning solution
 *
 * Performance: <100ms total
 */

import { GuillotineBin } from './guillotine.js';
import { MaxRectsBin } from './maxrects.js';
import { runStripPack } from './stripPacker.js';

const SORT_ORDERS = [
  'area-desc',
  'area-asc',
  'perimeter-desc',
  'height-desc',
  'width-desc',
  'max-side-desc',
  'diff-desc',
];

/**
 * Compute effective rotation:
 * forceRotated=true means we pre-swapped w/h for grain alignment.
 * If the bin ALSO rotates it, they cancel out (back to original).
 */
function effectiveRotated(piece, binRotated) {
  const fr = piece.forceRotated || false;
  return fr !== binRotated;
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Sort comparators ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

function getSortComparator(order) {
  switch (order) {
    case 'area-asc':
      return (a, b) => (a.width * a.height) - (b.width * b.height);
    case 'perimeter-desc':
      return (a, b) => (2*(b.width + b.height)) - (2*(a.width + a.height));
    case 'height-desc':
      return (a, b) => b.height - a.height;
    case 'width-desc':
      return (a, b) => Math.min(b.width, b.height) - Math.min(a.width, a.height);
    case 'max-side-desc':
      return (a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height);
    case 'diff-desc':
      return (a, b) => Math.abs(b.width - b.height) - Math.abs(a.width - a.height);
    case 'area-desc':
    default:
      return (a, b) => (b.width * b.height) - (a.width * a.height);
  }
}

function getStripSortComparator(order) {
  switch (order) {
    case 'area-asc':
      return (a, b) => a.totalArea - b.totalArea;
    case 'perimeter-desc':
      return (a, b) => (2*(b.pieceWidth + b.pieceHeight)*b.count) - (2*(a.pieceWidth + a.pieceHeight)*a.count);
    case 'height-desc':
      return (a, b) => b.pieceHeight - a.pieceHeight;
    case 'width-desc':
      return (a, b) => Math.min(b.pieceWidth, b.pieceHeight) - Math.min(a.pieceWidth, a.pieceHeight);
    case 'max-side-desc':
      return (a, b) => Math.max(b.pieceWidth, b.pieceHeight) - Math.max(a.pieceWidth, a.pieceHeight);
    case 'diff-desc':
      return (a, b) => Math.abs(b.pieceWidth - b.pieceHeight) - Math.abs(a.pieceWidth - a.pieceHeight);
    case 'area-desc':
    default:
      return (a, b) => b.totalArea - a.totalArea;
  }
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Create the right bin type ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

function createBin(width, height, kerf, binType, heuristic, splitRule) {
  if (binType === 'maxrects') {
    return new MaxRectsBin(width, height, kerf, heuristic);
  }
  return new GuillotineBin(width, height, kerf, heuristic, splitRule);
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Core packing pass ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

function runSinglePass(expandedPieces, stock, options, binType, heuristic, splitRule, sortOrder, useStrips, availableOffcuts, presorted = false) {
  const {
    kerf = 3,
    allowRotation = true,
    edgeTrim = 0,
  } = options;

  const boardGrain = stock.grain || 'none';
  const effectiveWidth = stock.width - edgeTrim * 2;
  const effectiveHeight = stock.height - edgeTrim * 2;

  let allPiecesToPlace;

  if (useStrips) {
    // Detect strips + singles
    const { strips, singles } = detectStripsFromExpanded(expandedPieces, effectiveWidth, effectiveHeight, kerf);
    strips.sort(getStripSortComparator(sortOrder));
    singles.sort(getSortComparator(sortOrder));
    allPiecesToPlace = { strips, singles };
  } else if (presorted) {
    // Use pieces in their given order (for anchor-piece strategy)
    allPiecesToPlace = { strips: [], singles: [...expandedPieces] };
  } else {
    // All pieces as individuals (no strips)
    const all = [...expandedPieces];
    all.sort(getSortComparator(sortOrder));
    allPiecesToPlace = { strips: [], singles: all };
  }

  const boards = [];
  const unfitted = [];
  const consumedOffcutIds = [];

  // Pre-load offcuts
  if (availableOffcuts && availableOffcuts.length > 0) {
    const sorted = [...availableOffcuts].sort((a, b) => (b.width * b.height) - (a.width * a.height));
    for (const oc of sorted) {
      const bin = createBin(oc.width, oc.height, kerf, binType, heuristic, splitRule);
      boards.push({
        bin, stockWidth: oc.width, stockHeight: oc.height,
        isOffcut: true, offcutId: oc.id, offcutSource: oc.source || 'Retazo',
        pieces: [],
      });
    }
  }

  // Place strips first
  for (const strip of allPiecesToPlace.strips) {
    let placed = false;

    for (const board of boards) {
      const results = board.bin.insertStrip(
        strip.pieceWidth, strip.pieceHeight, strip.count, allowRotation && strip.canRotate
      );
      if (results) {
        for (let i = 0; i < results.length; i++) {
          board.pieces.push({
            ...strip.pieces[i],
            x: results[i].x + (board.isOffcut ? 0 : edgeTrim),
            y: results[i].y + (board.isOffcut ? 0 : edgeTrim),
            placedWidth: results[i].width,
            placedHeight: results[i].height,
            rotated: effectiveRotated(strip.pieces[i], results[i].rotated),
            stripId: strip.id,
          });
        }
        placed = true;
        break;
      }
    }

    // Try individual pieces in offcut boards
    if (!placed && availableOffcuts && availableOffcuts.length > 0) {
      let allOk = true;
      const temp = [];
      for (const piece of strip.pieces) {
        let ok = false;
        for (const board of boards) {
          if (!board.isOffcut) continue;
          const result = board.bin.insert(piece.width, piece.height, allowRotation && (piece.canRotate !== false));
          if (result) {
            temp.push({ board, piece, result });
            ok = true;
            break;
          }
        }
        if (!ok) { allOk = false; break; }
      }
      if (allOk) {
        for (const tp of temp) {
          tp.board.pieces.push({
            ...tp.piece,
            x: tp.result.x, y: tp.result.y,
            placedWidth: tp.result.width, placedHeight: tp.result.height,
            rotated: effectiveRotated(tp.piece, tp.result.rotated),
          });
        }
        placed = true;
      }
    }

    // New full board
    if (!placed) {
      const maxBoards = stock.quantity || 99;
      const fullBoardCount = boards.filter(b => !b.isOffcut).length;
      if (fullBoardCount < maxBoards) {
        const bin = createBin(effectiveWidth, effectiveHeight, kerf, binType, heuristic, splitRule);
        const results = bin.insertStrip(
          strip.pieceWidth, strip.pieceHeight, strip.count, allowRotation && strip.canRotate
        );
        if (results) {
          const bpcs = results.map((r, i) => ({
            ...strip.pieces[i],
            x: r.x + edgeTrim, y: r.y + edgeTrim,
            placedWidth: r.width, placedHeight: r.height,
            rotated: effectiveRotated(strip.pieces[i], r.rotated),
            stripId: strip.id,
          }));
          boards.push({ bin, stockWidth: stock.width, stockHeight: stock.height, boardGrain, pieces: bpcs });
          placed = true;
        }
      }
    }

    if (!placed) {
      for (const piece of strip.pieces) {
        placeSingle(piece, boards, stock, options, binType, heuristic, splitRule, unfitted);
      }
    }
  }

  // Place singles
  for (const piece of allPiecesToPlace.singles) {
    placeSingle(piece, boards, stock, options, binType, heuristic, splitRule, unfitted);
  }

  // Mark consumed offcuts
  for (const board of boards) {
    if (board.isOffcut && board.pieces.length > 0) {
      consumedOffcutIds.push(board.offcutId);
    }
  }

  const allBoards = boards.filter(b => !b.isOffcut || b.pieces.length > 0);

  const totalPiecesArea = allBoards.reduce(
    (sum, b) => sum + b.pieces.reduce((s, p) => s + p.placedWidth * p.placedHeight, 0), 0
  );
  const totalStockArea = allBoards.reduce((sum, b) => sum + b.stockWidth * b.stockHeight, 0);
  const utilization = totalStockArea > 0 ? (totalPiecesArea / totalStockArea) * 100 : 0;

  return {
    boards: allBoards,
    unfitted,
    consumedOffcutIds,
    boardCount: allBoards.filter(b => !b.isOffcut).length,
    utilization,
    totalStockArea,
  };
}

function placeSingle(piece, boards, stock, options, binType, heuristic, splitRule, unfitted) {
  const { kerf = 3, allowRotation = true, edgeTrim = 0 } = options;
  const effectiveWidth = stock.width - edgeTrim * 2;
  const effectiveHeight = stock.height - edgeTrim * 2;
  const boardGrain = stock.grain || 'none';
  const pieceCanRotate = allowRotation && (piece.canRotate !== false);

  for (const board of boards) {
    const result = board.bin.insert(piece.width, piece.height, pieceCanRotate);
    if (result) {
      board.pieces.push({
        ...piece,
        x: result.x + (board.isOffcut ? 0 : edgeTrim),
        y: result.y + (board.isOffcut ? 0 : edgeTrim),
        placedWidth: result.width, placedHeight: result.height,
        rotated: effectiveRotated(piece, result.rotated),
      });
      return;
    }
  }

  const maxBoards = stock.quantity || 99;
  const fullBoardCount = boards.filter(b => !b.isOffcut).length;
  if (fullBoardCount < maxBoards) {
    const bin = createBin(effectiveWidth, effectiveHeight, kerf, binType, heuristic, splitRule);
    const result = bin.insert(piece.width, piece.height, pieceCanRotate);
    if (result) {
      boards.push({
        bin, stockWidth: stock.width, stockHeight: stock.height, boardGrain,
        pieces: [{
          ...piece,
          x: result.x + edgeTrim, y: result.y + edgeTrim,
          placedWidth: result.width, placedHeight: result.height,
          rotated: effectiveRotated(piece, result.rotated),
        }],
      });
      return;
    }
  }
  unfitted.push(piece);
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Main entry point ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

export function optimizeCuts(pieces, stock, options = {}, availableOffcuts = []) {
  const MIN_OFFCUT_FOR_CUTS = 0;    // Cut sequence sees ALL waste areas (even small ones)
  const MIN_OFFCUT_DISPLAY = 100;   // Only show retazos >= 100mm as reusable to the user
  const boardGrain = stock.grain || 'none';

  // Step 1: Expand pieces once
  const expanded = expandPieces(pieces, boardGrain);

  // Step 2: Run ALL strategy combinations
  let bestResult = null;
  let bestScore = { boards: Infinity, waste: Infinity };

  const configs = [];

  // Guillotine variants: 3 heuristics ÃƒÆ’Ã¢â‚¬â€ 2 splits ÃƒÆ’Ã¢â‚¬â€ 7 sorts ÃƒÆ’Ã¢â‚¬â€ 2 strip modes = 84
  for (const heuristic of ['bssf', 'baf', 'blf']) {
    for (const splitRule of ['sla', 'lla']) {
      for (const sortOrder of SORT_ORDERS) {
        configs.push({ binType: 'guillotine', heuristic, splitRule, sortOrder, useStrips: true });
        configs.push({ binType: 'guillotine', heuristic, splitRule, sortOrder, useStrips: false });
      }
    }
  }

  // MaxRects variants: 3 heuristics ÃƒÆ’Ã¢â‚¬â€ 7 sorts ÃƒÆ’Ã¢â‚¬â€ 2 strip modes = 42
  for (const heuristic of ['bssf', 'baf', 'blf']) {
    for (const sortOrder of SORT_ORDERS) {
      configs.push({ binType: 'maxrects', heuristic, splitRule: 'sla', sortOrder, useStrips: true });
      configs.push({ binType: 'maxrects', heuristic, splitRule: 'sla', sortOrder, useStrips: false });
    }
  }

  
  // â”€â”€ Strip-based packing strategy â”€â”€
  // Groups pieces by width into vertical strips for industry-standard cut sequences
  const stripResult = runStripPack(expanded.map(p => ({ ...p })), stock, options);
  if (stripResult.boards.length > 0) {
    const stripBoardCount = stripResult.boards.length;
    const stripTotalPiecesArea = stripResult.boards.reduce(
      (sum, b) => sum + b.pieces.reduce((s, p) => s + p.placedWidth * p.placedHeight, 0), 0
    );
    const stripTotalStockArea = stripResult.boards.reduce((sum, b) => sum + b.stockWidth * b.stockHeight, 0);
    const stripUtilization = stripTotalStockArea > 0 ? (stripTotalPiecesArea / stripTotalStockArea) * 100 : 0;

    const stripScore = {
      boards: stripBoardCount + stripResult.unfitted.length * 100,
      waste: 100 - stripUtilization,
    };

    if (
      stripScore.boards < bestScore.boards ||
      (stripScore.boards === bestScore.boards && stripScore.waste < bestScore.waste)
    ) {
      bestScore = stripScore;
      // Convert strip-pack boards to the format expected by the rest of the pipeline
      bestResult = {
        boards: stripResult.boards.map(b => ({
          bin: { freeRects: [], getUtilization: () => stripUtilization, getWasteArea: () => stripTotalStockArea - stripTotalPiecesArea },
          stockWidth: b.stockWidth,
          stockHeight: b.stockHeight,
          boardGrain: b.boardGrain || boardGrain,
          pieces: b.pieces,
        })),
        unfitted: stripResult.unfitted,
        consumedOffcutIds: [],
        boardCount: stripBoardCount,
        utilization: stripUtilization,
        totalStockArea: stripTotalStockArea,
      };
    }
  }

  for (const cfg of configs) {
    const clonedPieces = expanded.map(p => ({ ...p }));

    const result = runSinglePass(
      clonedPieces, stock, options,
      cfg.binType, cfg.heuristic, cfg.splitRule, cfg.sortOrder, cfg.useStrips,
      availableOffcuts
    );

    const score = {
      boards: result.boardCount + result.unfitted.length * 100,
      waste: 100 - result.utilization,
    };

    if (
      score.boards < bestScore.boards ||
      (score.boards === bestScore.boards && score.waste < bestScore.waste)
    ) {
      bestScore = score;
      bestResult = result;
    }
  }

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Phase 3: Board elimination ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â permutation-based repack ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  // If we're using 2+ boards, try shuffled orderings to see if all pieces
  // can fit in fewer boards. This catches cases where the sort order
  // happens to place a "blocking" piece early that fragments the space.
  if (bestScore.boards >= 2 && expanded.length <= 30) {
    const isLarge = expanded.length > 15;
    const binTypes = isLarge ? ['maxrects'] : ['maxrects', 'guillotine'];
    const heuristics = ['bssf', 'baf', 'blf'];
    const splitRules = ['sla', 'lla'];
    const anchorSorts = isLarge ? ['area-desc', 'height-desc', 'width-desc'] : SORT_ORDERS;

    // Strategy A: Anchor-piece ÃƒÆ’Ã¢â‚¬â€ sort orders for the rest
    const seenAnchors = new Set();
    for (let anchor = 0; anchor < expanded.length; anchor++) {
      const anchorKey = `${expanded[anchor].width}_${expanded[anchor].height}`;
      if (seenAnchors.has(anchorKey)) continue;
      seenAnchors.add(anchorKey);

      const rest = expanded.filter((_, i) => i !== anchor);

      for (const sortOrder of anchorSorts) {
        const sortedRest = [...rest].sort(getSortComparator(sortOrder)).map(p => ({ ...p }));
        const reordered = [{ ...expanded[anchor] }, ...sortedRest];

        for (const bt of binTypes) {
          for (const h of heuristics) {
            const splits = bt === 'guillotine' ? splitRules : ['sla'];
            for (const sr of splits) {
              const result = runSinglePass(
                reordered.map(p => ({ ...p })), stock, options,
                bt, h, sr, 'area-desc', false, availableOffcuts, true
              );
              const score = {
                boards: result.boardCount + result.unfitted.length * 100,
                waste: 100 - result.utilization,
              };
              if (
                score.boards < bestScore.boards ||
                (score.boards === bestScore.boards && score.waste < bestScore.waste)
              ) {
                bestScore = score;
                bestResult = result;
              }
            }
          }
        }
        if (bestScore.boards <= 1) break;
      }
      if (bestScore.boards <= 1) break;
    }

    // Strategy B: Sorted orderings with all combos (if still 2+ boards)
    if (bestScore.boards >= 2) {
      const specialOrders = [
        [...expanded].sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height)),
        [...expanded].sort((a, b) => Math.min(b.width, b.height) - Math.min(a.width, a.height)),
        [...expanded].sort((a, b) => b.height - a.height),
        [...expanded].sort((a, b) => b.width - a.width),
        [...expanded].sort((a, b) => (a.width * a.height) - (b.width * b.height)),
      ];

      for (const order of specialOrders) {
        for (const bt of binTypes) {
          for (const h of heuristics) {
            const splits = bt === 'guillotine' ? splitRules : ['sla'];
            for (const sr of splits) {
              const result = runSinglePass(
                order.map(p => ({ ...p })), stock, options,
                bt, h, sr, 'area-desc', false, availableOffcuts, true
              );
              const score = {
                boards: result.boardCount + result.unfitted.length * 100,
                waste: 100 - result.utilization,
              };
              if (score.boards < bestScore.boards ||
                (score.boards === bestScore.boards && score.waste < bestScore.waste)) {
                bestScore = score;
                bestResult = result;
              }
            }
          }
        }
        if (bestScore.boards <= 1) break;
      }
    }

    // Strategy C: Random shuffles (scaled by piece count)
    if (bestScore.boards >= 2) {
      const maxShuffles = expanded.length > 25 ? 30 : expanded.length > 15 ? 80 : 300;
      for (let attempt = 0; attempt < maxShuffles; attempt++) {
        const shuffled = expanded.map(p => ({ ...p }));
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        for (const bt of binTypes) {
          for (const h of heuristics) {
            const result = runSinglePass(
              shuffled.map(p => ({ ...p })), stock, options,
              bt, h, 'sla', 'area-desc', false, availableOffcuts, true
            );
            const score = {
              boards: result.boardCount + result.unfitted.length * 100,
              waste: 100 - result.utilization,
            };
            if (score.boards < bestScore.boards ||
              (score.boards === bestScore.boards && score.waste < bestScore.waste)) {
              bestScore = score;
              bestResult = result;
            }
          }
        }
        if (bestScore.boards <= 1) break;
      }
    }
  }

  // Step 3: Build final results
  const allBoards = bestResult.boards;
  const { kerf = 3, edgeTrim = 0 } = options;

  const boardResults = allBoards.map((board, idx) => {
    // All offcuts (down to 0mm) â€” used by cut sequence to see ALL waste boundaries
    const allOffcutsForCuts = board.bin.freeRects
      .filter(r => r.width >= MIN_OFFCUT_FOR_CUTS && r.height >= MIN_OFFCUT_FOR_CUTS)
      .map(r => ({
        width: Math.round(r.width),
        height: Math.round(r.height),
        x: Math.round(r.x),
        y: Math.round(r.y),
      }));

    // Only show retazos >= 100mm as reusable in the UI
    const displayOffcuts = allOffcutsForCuts.filter(
      r => r.width >= MIN_OFFCUT_DISPLAY && r.height >= MIN_OFFCUT_DISPLAY
    );

    return {
      boardIndex: idx,
      stockWidth: board.stockWidth,
      stockHeight: board.stockHeight,
      isOffcut: board.isOffcut || false,
      offcutSource: board.offcutSource || null,
      pieces: board.pieces,
      // â”€â”€ CUT SEQUENCE: V2 active (V-first recursive guillotine partitioning)
      // To revert to V1: comment line below, uncomment the original generateHierarchicalCutSequence call
      cutSequence: generateCutSequenceV2(board, kerf, edgeTrim, displayOffcuts),
      // cutSequence: generateHierarchicalCutSequence(board, kerf, edgeTrim, allOffcutsForCuts),
      utilization: board.bin.getUtilization(),
      wasteArea: board.bin.getWasteArea(),
      offcuts: displayOffcuts,
    };
  });

  const expandedTotal = pieces.reduce((sum, p) => sum + (p.quantity || 1), 0);
  const placedCount = expandedTotal - bestResult.unfitted.length;
  const totalStockArea = allBoards.reduce((sum, b) => sum + b.stockWidth * b.stockHeight, 0);
  const totalUsedArea = boardResults.reduce(
    (sum, b) => sum + b.pieces.reduce((s, p) => s + p.placedWidth * p.placedHeight, 0), 0
  );

  return {
    boards: boardResults,
    unfitted: bestResult.unfitted,
    consumedOffcutIds: bestResult.consumedOffcutIds,
    stats: {
      totalBoards: allBoards.filter(b => !b.isOffcut).length,
      totalOffcutBoards: allBoards.filter(b => b.isOffcut).length,
      totalPieces: expandedTotal,
      placedPieces: placedCount,
      unfittedPieces: bestResult.unfitted.length,
      totalStockArea,
      totalUsedArea,
      totalWasteArea: totalStockArea - totalUsedArea,
      overallUtilization: totalStockArea > 0
        ? ((totalUsedArea / totalStockArea) * 100).toFixed(1)
        : 0,
    },
  };
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Piece expansion ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

function expandPieces(pieces, boardGrain) {
  const expanded = [];

  for (const piece of pieces) {
    const qty = piece.quantity || 1;
    const pieceGrain = piece.grain || 'none';
    let canRotate = true;
    let actualWidth = piece.width;
    let actualHeight = piece.height;
    let forceRotated = false;

    if (pieceGrain // ═══════════════════════════════════════════════════════════════════════════════
// CUT SEQUENCE V2 — Binary Guillotine Partitioning
//
// Design principles:
//   1. ONE cut at a time → always binary split → recurse into each half
//   2. allShareRight → emit V trim first (handles groups like P20/P21/P22)
//   3. allShareBottom → emit H trim first (handles P8+P11 after big separator V)
//   4. Zone-V scoring: prefer the cut that separates groups with most different
//      average piece heights (finds the "natural break" between piece families)
//   5. Zone-H: prefer topmost cut first (top-to-bottom processing)
//   6. Adj tolerance includes edgeTrim so border pieces register correctly
// ═══════════════════════════════════════════════════════════════════════════════
function generateCutSequenceV2(board, kerf = 3, edgeTrim = 0, displayOffcuts = []) {
  const cuts = [];
  let cutNumber = 1;
  const realPieces = board.pieces;
  if (!realPieces || !realPieces.length) return cuts;

  const MIN_USABLE_OFFCUT = 50;

  const prot = [
    ...realPieces.map((p, i) => ({
      x: p.x, y: p.y, w: p.placedWidth, h: p.placedHeight, real: true, idx: i,
    })),
    ...displayOffcuts
      .filter(o => o.width >= MIN_USABLE_OFFCUT && o.height >= MIN_USABLE_OFFCUT)
      .map((o, i) => ({
        x: o.x, y: o.y, w: o.width, h: o.height, real: false, idx: realPieces.length + i,
      })),
  ];

  const inReg = (reg) => prot.filter(it =>
    it.x + it.w > reg.left && it.x < reg.right &&
    it.y + it.h > reg.top  && it.y < reg.bottom
  );

  const realIn = (items) => items.filter(it => it.real);

  const validCut = (items, type, pos) => {
    for (const it of items) {
      if (type === 'vertical') {
        if (it.x < pos && it.x + it.w > pos + kerf) return false;
      } else {
        if (it.y < pos && it.y + it.h > pos + kerf) return false;
      }
    }
    return true;
  };

  // Adj: real pieces only, tolerance = kerf + edgeTrim + 1 so border pieces register
  const getAdj = (items, type, pos) => {
    const tol = kerf + edgeTrim + 1;
    return items
      .filter(it => {
        if (!it.real) return false;
        return type === 'vertical'
          ? (Math.abs(it.x + it.w - pos) <= tol || Math.abs(it.x - pos) <= tol)
          : (Math.abs(it.y + it.h - pos) <= tol || Math.abs(it.y - pos) <= tol);
      })
      .map(it => it.idx);
  };

  const split2 = (reg, type, pos) => {
    if (type === 'vertical') {
      return [
        { left: reg.left,    right: pos,        top: reg.top, bottom: reg.bottom },
        { left: pos + kerf,  right: reg.right,  top: reg.top, bottom: reg.bottom },
      ].filter(r => r.right > r.left && r.bottom > r.top);
    }
    return [
      { left: reg.left, right: reg.right, top: reg.top,    bottom: pos        },
      { left: reg.left, right: reg.right, top: pos + kerf, bottom: reg.bottom },
    ].filter(r => r.right > r.left && r.bottom > r.top);
  };

  const emitCut = (reg, type, pos, depth) => {
    const pw  = reg.right - reg.left;
    const ph  = reg.bottom - reg.top;
    const relPos = type === 'vertical' ? pos - reg.left : pos - reg.top;
    const dir    = type === 'vertical' ? 'V' : 'H';
    const items  = inReg(reg);
    const adj    = getAdj(items, type, pos);
    const subs   = split2(reg, type, pos);
    const s0r    = subs[0] ? realIn(inReg(subs[0])).length : 0;
    const s1r    = subs[1] ? realIn(inReg(subs[1])).length : 0;
    const isRetazo = s0r === 0 || s1r === 0;
    cuts.push({
      number: cutNumber++, type, position: pos, relPosition: relPos,
      level: Math.min(depth + 1, 6),
      description: `Corte ${cutNumber - 1}: ${dir}@${relPos}mm en panel ${pw}\u00d7${ph}`,
      kerf,
      region: { left: reg.left, right: reg.right, top: reg.top, bottom: reg.bottom },
      panelWidth: pw, panelHeight: ph,
      affectedPieceIndices: adj, isRetazo,
    });
    return subs;
  };

  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

  // Collect all valid cut candidates in region (zone + peel, V + H)
  const findCands = (reg, items) => {
    const ri   = realIn(items);
    const seen = new Set();
    const out  = [];
    for (const it of items) {
      for (const [type, poses] of [
        ['vertical',   [it.x + it.w, it.x]],
        ['horizontal', [it.y + it.h, it.y]],
      ]) {
        const lo = type === 'vertical' ? reg.left : reg.top;
        const hi = type === 'vertical' ? reg.right : reg.bottom;
        for (const pos of poses) {
          if (pos <= lo || pos >= hi) continue;
          const key = `${type}_${pos}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (!validCut(items, type, pos)) continue;
          let lc = 0, rc = 0, lh = [], rh = [];
          for (const jt of ri) {
            if (type === 'vertical') {
              if (jt.x + jt.w <= pos + kerf) { lc++; lh.push(jt.h); }
              if (jt.x >= pos)               { rc++; rh.push(jt.h); }
            } else {
              if (jt.y + jt.h <= pos + kerf) { lc++; lh.push(jt.w); }
              if (jt.y >= pos)               { rc++; rh.push(jt.w); }
            }
          }
          if (lc === 0 && rc === 0) continue;
          out.push({ type, pos, lc, rc, lh, rh, isZone: lc > 0 && rc > 0 });
        }
      }
    }
    return out;
  };

  // Score a candidate: higher = better cut to make first
  const scoreCand = (c) => {
    let s = 0;
    if (c.isZone) s += 1_000_000;
    // V preferred over H (industrial: rip cuts before cross-cuts)
    if (c.type === 'vertical') s += 100_000;
    // Zone-V: prefer cut that separates groups with most different avg heights
    // (finds the "natural break" between piece families, e.g. P8+P11 vs P9)
    if (c.isZone && c.type === 'vertical') {
      s += Math.abs(avg(c.lh) - avg(c.rh)) * 10;
    }
    // Zone-H: prefer topmost (smallest pos) — process rows top-to-bottom
    if (c.isZone && c.type === 'horizontal') {
      s -= c.pos * 0.001;
    }
    // Balance bonus: prefer cuts that leave at least 1 real piece on each side
    s += Math.min(c.lc, c.rc) * 50;
    return s;
  };

  // Kerf-merge same-type candidates that are within kerf of each other
  const kerfMerge = (cands) => {
    const merged = [];
    for (const type of ['vertical', 'horizontal']) {
      const list = cands.filter(c => c.type === type).sort((a, b) => a.pos - b.pos);
      let i = 0;
      while (i < list.length) {
        let j = i + 1;
        while (j < list.length && list[j].pos - list[j - 1].pos <= kerf) j++;
        const group = list.slice(i, j);
        group.sort((a, b) => scoreCand(b) - scoreCand(a));
        merged.push(group[0]);
        i = j;
      }
    }
    return merged;
  };

  const recurse = (reg, depth) => {
    if (depth > 60) return;
    const items = inReg(reg);
    const ri    = realIn(items);
    if (ri.length === 0) return;

    // ── Single real piece: emit H trim then V trim ──
    if (ri.length === 1) {
      const it = ri[0];
      // Bottom trim first (separates piece from waste below / large retazo)
      if (it.y + it.h < reg.bottom - kerf && validCut(items, 'horizontal', it.y + it.h)) {
        const subs = emitCut(reg, 'horizontal', it.y + it.h, depth);
        for (const s of subs) if (realIn(inReg(s)).length > 0) recurse(s, depth + 1);
        return;
      }
      // Right trim
      if (it.x + it.w < reg.right - kerf && validCut(items, 'vertical', it.x + it.w)) {
        const subs = emitCut(reg, 'vertical', it.x + it.w, depth);
        for (const s of subs) if (realIn(inReg(s)).length > 0) recurse(s, depth + 1);
        return;
      }
      return;
    }

    // ── Multiple real pieces ──
    const maxRight  = Math.max(...ri.map(i => i.x + i.w));
    const maxBottom = Math.max(...ri.map(i => i.y + i.h));
    const allShareRight  = ri.every(i => i.x + i.w === maxRight);
    const allShareBottom = ri.every(i => i.y + i.h === maxBottom);

    // allShareRight: all pieces flush to same right edge inside region
    // → emit one V trim to isolate waste strip on the right (e.g. R1 next to P20/21/22)
    if (allShareRight && maxRight < reg.right - kerf && validCut(items, 'vertical', maxRight)) {
      const subs = emitCut(reg, 'vertical', maxRight, depth);
      for (const s of subs) recurse(s, depth + 1);
      return;
    }

    // allShareBottom: all pieces flush to same bottom edge inside region
    // → emit one H trim first (e.g. P8+P11 after big separator V — one H cut
    //   across all pieces is more efficient than V cuts then 4 separate H trims)
    if (allShareBottom && maxBottom < reg.bottom - kerf && validCut(items, 'horizontal', maxBottom)) {
      const subs = emitCut(reg, 'horizontal', maxBottom, depth);
      for (const s of subs) recurse(s, depth + 1);
      return;
    }

    // ── Find, merge, score, pick ONE best cut ──
    const raw   = findCands(reg, items);
    const cands = kerfMerge(raw);
    if (cands.length === 0) return;

    cands.sort((a, b) => scoreCand(b) - scoreCand(a));
    const best = cands[0];

    const subs = emitCut(reg, best.type, best.pos, depth);
    for (const s of subs) recurse(s, depth + 1);
  };

  recurse({ left: 0, right: board.stockWidth, top: 0, bottom: board.stockHeight }, 0);
  return cuts;
}
    if (pieceGrain !== 'none' && boardGrain !== 'none') {
      if (pieceGrain !== boardGrain) {
        actualWidth = piece.height;
        actualHeight = piece.width;
        forceRotated = true;
      }
      canRotate = false;
    } else if (pieceGrain !== 'none') {
      canRotate = false;
    }

    for (let i = 0; i < qty; i++) {
      expanded.push({
        id: piece.id, name: piece.name,
        width: actualWidth, height: actualHeight,
        originalWidth: piece.width, originalHeight: piece.height,
        grain: pieceGrain, canRotate, forceRotated,
        originalIndex: pieces.indexOf(piece), copyIndex: i,
      });
    }
  }

  return expanded;
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Strip detection ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

function detectStripsFromExpanded(expandedPieces, boardWidth, boardHeight, kerf) {
  const strips = [];
  const singles = [];
  let stripIdCounter = 0;

  const groups = {};
  for (const p of expandedPieces) {
    const dimKey = `${Math.min(p.width, p.height)}_${Math.max(p.width, p.height)}_${p.grain}`;
    if (!groups[dimKey]) groups[dimKey] = [];
    groups[dimKey].push(p);
  }

  for (const [key, group] of Object.entries(groups)) {
    if (group.length >= 2) {
      const pw = group[0].width;
      const ph = group[0].height;
      const maxInStripH = Math.floor((boardWidth + kerf) / (pw + kerf));
      const maxInStripV = Math.floor((boardWidth + kerf) / (ph + kerf));
      const maxInStrip = Math.max(maxInStripH, maxInStripV);
      if (maxInStrip >= 2) {
        let remaining = [...group];
        while (remaining.length >= 2) {
          const count = Math.min(remaining.length, maxInStrip);
          const stripPieces = remaining.splice(0, count);
          strips.push({
            id: `strip_${stripIdCounter++}`,
            pieceWidth: pw, pieceHeight: ph,
            count, pieces: stripPieces,
            totalArea: pw * ph * count,
            canRotate: stripPieces[0].canRotate !== false,
          });
        }
        singles.push(...remaining);
      } else {
        singles.push(...group);
      }
    } else {
      singles.push(...group);
    }
  }

  return { strips, singles };
}

// â”€â”€ Cut sequence generation (Panel-Reduction / CutList style) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
//
// Each cut operates on the CURRENT PANEL and produces:
//   piece (or zone) + remainder
// This matches how CutList Optimizer and real saw operators work:
//   "I have THIS panel â†’ I make ONE cut â†’ I get a piece + leftover"
//
// Two cut types:
//   ZONE CUT: both sides of the cut have pieces â†’ recurse into both
//   PEEL CUT: one side has piece(s), other is waste â†’ extract piece, remainder is new panel
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// CUT SEQUENCE V2 â€” Recursive Guillotine Partitioning (zone-only)
// KEY DESIGN: throughCuts only returns cuts where BOTH sides have real pieces.
// Edge-trim artifacts (V@5, H@5 etc.) never pollute the list.
// Pre-trim before H-splits consolidates common right/bottom trims into one cut.
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
function generateCutSequenceV2(board, kerf = 3, edgeTrim = 0, displayOffcuts = []) {
  const cuts = [];
  let cutNumber = 1;
  const realPieces = board.pieces;
  if (!realPieces || !realPieces.length) return cuts;

  const MIN_USABLE_OFFCUT = 50;

  // Protected: real pieces + usable offcuts (â‰¥50mm)
  const prot = [
    ...realPieces.map((p, i) => ({
      x: p.x, y: p.y, w: p.placedWidth, h: p.placedHeight,
      real: true, idx: i,
    })),
    ...displayOffcuts
      .filter(o => o.width >= MIN_USABLE_OFFCUT && o.height >= MIN_USABLE_OFFCUT)
      .map((o, i) => ({
        x: o.x, y: o.y, w: o.width, h: o.height,
        real: false, idx: realPieces.length + i,
      })),
  ];

  function inReg(region) {
    return prot.filter(it =>
      it.x + it.w > region.left && it.x < region.right &&
      it.y + it.h > region.top  && it.y < region.bottom
    );
  }

  // A cut is valid if no item spans across it (has parts on both sides of the blade)
  function validCut(items, type, pos) {
    for (const it of items) {
      if (type === 'vertical') {
        if (it.x < pos && it.x + it.w > pos + kerf) return false;
      } else {
        if (it.y < pos && it.y + it.h > pos + kerf) return false;
      }
    }
    return true;
  }

  // ZONE cuts only: both sides must have at least one REAL piece.
  // This prevents edge-trim positions (one side empty) from showing up.
  function zoneCuts(region, items, type) {
    const isV = type === 'vertical';
    const lo = isV ? region.left : region.top;
    const hi = isV ? region.right : region.bottom;

    // Candidate positions: item right-edges (primary) + left-edges (secondary)
    const rightEdges = new Set(items.map(it => isV ? it.x + it.w : it.y + it.h));
    const cands = new Set();
    for (const it of items) {
      const r = isV ? it.x + it.w : it.y + it.h;
      const l = isV ? it.x : it.y;
      if (r > lo && r < hi) cands.add(r);
      if (l > lo + kerf && l < hi) cands.add(l);
    }

    // Validity filter
    const valid = [...cands].filter(pos => validCut(items, type, pos));

    // Kerf-merge: group adjacent (â‰¤kerf apart), keep piece RIGHT-edge
    const sorted = valid.sort((a, b) => a - b);
    const kept = [];
    let i = 0;
    while (i < sorted.length) {
      let j = i + 1;
      while (j < sorted.length && sorted[j] - sorted[j - 1] <= kerf) j++;
      const group = sorted.slice(i, j);
      kept.push(group.find(p => rightEdges.has(p)) ?? group[group.length - 1]);
      i = j;
    }

    // ZONE filter: both sides must have a real piece
    return kept.filter(pos => {
      const left  = isV
        ? items.filter(it => it.x + it.w <= pos + kerf && it.real)
        : items.filter(it => it.y + it.h <= pos + kerf && it.real);
      const right = isV
        ? items.filter(it => it.x >= pos && it.real)
        : items.filter(it => it.y >= pos && it.real);
      return left.length > 0 && right.length > 0;
    });
  }

  function split2(region, type, pos) {
    if (type === 'vertical') {
      return [
        { left: region.left,  right: pos,           top: region.top, bottom: region.bottom },
        { left: pos + kerf,   right: region.right,  top: region.top, bottom: region.bottom },
      ].filter(r => r.right > r.left);
    } else {
      return [
        { left: region.left, right: region.right, top: region.top,   bottom: pos },
        { left: region.left, right: region.right, top: pos + kerf, bottom: region.bottom },
      ].filter(r => r.bottom > r.top);
    }
  }

  function splitAll(region, type, positions) {
    const zones = [];
    let start = type === 'vertical' ? region.left : region.top;
    for (const pos of positions) {
      const z = type === 'vertical'
        ? { left: start, right: pos, top: region.top, bottom: region.bottom }
        : { left: region.left, right: region.right, top: start, bottom: pos };
      if (type === 'vertical' ? z.right > z.left : z.bottom > z.top) zones.push(z);
      start = pos + kerf;
    }
    const last = type === 'vertical'
      ? { left: start, right: region.right, top: region.top, bottom: region.bottom }
      : { left: region.left, right: region.right, top: start, bottom: region.bottom };
    if (type === 'vertical' ? last.right > last.left : last.bottom > last.top) zones.push(last);
    return zones;
  }

  function emitCut(region, type, pos, items, depth) {
    const pw = region.right - region.left;
    const ph = region.bottom - region.top;
    const relPos = type === 'vertical' ? pos - region.left : pos - region.top;
    const dir = type === 'vertical' ? 'V' : 'H';
    const subs = split2(region, type, pos);
    const s0Real = subs[0] ? inReg(subs[0]).filter(it => it.real).length : 0;
    const s1Real = subs[1] ? inReg(subs[1]).filter(it => it.real).length : 0;
    const hasSurplus = (subs[0] && s0Real === 0) || (subs[1] && s1Real === 0);
    const level = Math.min(depth + 1, 3);
    const adj = [];
    for (const it of items) {
      if (type === 'vertical') {
        if (Math.abs(it.x + it.w - pos) <= kerf || Math.abs(it.x - pos) <= kerf) adj.push(it.idx);
      } else {
        if (Math.abs(it.y + it.h - pos) <= kerf || Math.abs(it.y - pos) <= kerf) adj.push(it.idx);
      }
    }
    let desc = `Corte ${cutNumber}: ${dir}@${relPos}mm en panel ${pw}Ã—${ph}`;
    if (hasSurplus) desc += ' Â· surplus';
    cuts.push({
      number: cutNumber++, type, position: pos, relPosition: relPos,
      level, description: desc, kerf,
      region: { left: region.left, right: region.right, top: region.top, bottom: region.bottom },
      panelWidth: pw, panelHeight: ph, affectedPieceIndices: adj, isRetazo: hasSurplus,
    });
    return subs;
  }

  function recurseV2(region, depth) {
    if (depth > 60) return;
    const items = inReg(region);
    if (items.length === 0) return;

    // â”€â”€ Single item: emit trim cuts and done â”€â”€
    if (items.length === 1) {
      const it = items[0];
      if (it.x + it.w < region.right - kerf) emitCut(region, 'vertical',   it.x + it.w, items, depth);
      if (it.y + it.h < region.bottom - kerf) emitCut(region, 'horizontal', it.y + it.h, items, depth);
      return;
    }

    // â”€â”€ ZONE V cuts: both sides have real pieces â”€â”€
    const vZ = zoneCuts(region, items, 'vertical');
    if (vZ.length > 0) {
      for (const pos of vZ.sort((a, b) => a - b)) emitCut(region, 'vertical', pos, items, depth);
      for (const strip of splitAll(region, 'vertical', vZ)) recurseV2(strip, depth + 1);
      return;
    }

    // â”€â”€ No zone V â†’ check if there's a common right-trim before doing H zone cuts â”€â”€
    // If all real items share the same right edge that's < region.right,
    // emit one trim V to narrow the region first (avoids duplicate per-strip trims).
    const realItems = items.filter(it => it.real);
    if (realItems.length > 0) {
      const maxRight  = Math.max(...realItems.map(it => it.x + it.w));
      const maxBottom = Math.max(...realItems.map(it => it.y + it.h));
      const allShareRight  = realItems.every(it => it.x + it.w === maxRight);
      const allShareBottom = realItems.every(it => it.y + it.h === maxBottom);

      if (allShareRight && maxRight < region.right - kerf && validCut(items, 'vertical', maxRight)) {
        emitCut(region, 'vertical', maxRight, items, depth);
        recurseV2({ ...region, right: maxRight }, depth + 1);
        return;
      }

      // â”€â”€ ZONE H cuts â”€â”€
      const hZ = zoneCuts(region, items, 'horizontal');
      if (hZ.length > 0) {
        // Pre-trim right before splitting horizontally (avoids duplicate right-trim per H-strip)
        if (maxRight < region.right - kerf && validCut(items, 'vertical', maxRight)) {
          emitCut(region, 'vertical', maxRight, items, depth);
          recurseV2({ ...region, right: maxRight }, depth + 1);
          return;
        }
        // Pre-trim bottom (common bottom for all items)
        if (allShareBottom && maxBottom < region.bottom - kerf) {
          // emit all H zone cuts then a final bottom trim
        }
        for (const pos of hZ.sort((a, b) => a - b)) emitCut(region, 'horizontal', pos, items, depth);
        for (const strip of splitAll(region, 'horizontal', hZ)) recurseV2(strip, depth + 1);
        return;
      }
    }

    // â”€â”€ Fallback: no zone cuts found â€” try any separator cut â”€â”€
    const cands = [];
    for (const it of items) {
      for (const [type, pList] of [['vertical',[it.x+it.w,it.x]],['horizontal',[it.y+it.h,it.y]]]) {
        for (const pos of pList) {
          const lo = type==='vertical'?region.left:region.top;
          const hi = type==='vertical'?region.right:region.bottom;
          if (pos<=lo||pos>=hi||!validCut(items,type,pos)) continue;
          const lc = type==='vertical'?items.filter(i=>i.x+i.w<=pos+kerf&&i.real).length:items.filter(i=>i.y+i.h<=pos+kerf&&i.real).length;
          const rc = type==='vertical'?items.filter(i=>i.x>=pos&&i.real).length:items.filter(i=>i.y>=pos&&i.real).length;
          if (lc>0&&rc>0) cands.push({type,pos,score:lc+rc,vFirst:type==='vertical'?1:0});
        }
      }
    }
    if (!cands.length) return;
    cands.sort((a,b)=>(b.vFirst-a.vFirst)||(b.score-a.score));
    const best=cands[0];
    const subs2=emitCut(region,best.type,best.pos,items,depth);
    for (const sub of subs2) recurseV2(sub,depth+1);
  }

  recurseV2({ left: 0, right: board.stockWidth, top: 0, bottom: board.stockHeight }, 0);
  return cuts;
}


// â”€â”€ V1 (original) â€” kept for easy rollback â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function generateHierarchicalCutSequence(board, kerf, edgeTrim, offcuts = []) {
  const cuts = [];
  let cutNumber = 1;
  const pieces = board.pieces;
  if (!pieces.length) return cuts;

  const MAX_DEPTH = 40;
  const MIN_CUT_REGION = 50; // Don't emit cuts that create regions smaller than this

  // Build combined list: real pieces + offcuts (treated as virtual pieces)
  // This ensures the cut sequence never breaks through usable offcuts
  const allItems = [
    ...pieces.map((p, i) => ({ ...p, _idx: i, _isOffcut: false })),
    ...offcuts.map((o, i) => ({
      x: o.x, y: o.y,
      placedWidth: o.width, placedHeight: o.height,
      _idx: pieces.length + i, _isOffcut: true,
      name: `Retazo ${o.width}Ã—${o.height}`,
    })),
  ];

  function getPiecesInRegion(region) {
    const rp = [];
    const rpIdx = [];
    for (let i = 0; i < allItems.length; i++) {
      const p = allItems[i];
      const pr = p.x + p.placedWidth, pb = p.y + p.placedHeight;
      if (pr <= region.left || p.x >= region.right) continue;
      if (pb <= region.top || p.y >= region.bottom) continue;
      rp.push(p);
      rpIdx.push(p._idx);
    }
    return { rp, rpIdx };
  }


  function splitRegion(region, type, pos) {
    if (type === 'vertical') {
      return [
        { left: region.left, right: pos, top: region.top, bottom: region.bottom },
        { left: pos + kerf, right: region.right, top: region.top, bottom: region.bottom },
      ].filter(r => r.right > r.left);
    } else {
      return [
        { left: region.left, right: region.right, top: region.top, bottom: pos },
        { left: region.left, right: region.right, top: pos + kerf, bottom: region.bottom },
      ].filter(r => r.bottom > r.top);
    }
  }

  function regionW(r) { return r.right - r.left; }
  function regionH(r) { return r.bottom - r.top; }

  function findCutPositions(region, rp) {
    const positions = [];
    const seen = new Set();
    for (const p of rp) {
      const edges = [
        { type: 'vertical', pos: p.x + p.placedWidth },
        { type: 'horizontal', pos: p.y + p.placedHeight },
        { type: 'vertical', pos: p.x },
        { type: 'horizontal', pos: p.y },
      ];
      for (const { type, pos } of edges) {
        if (type === 'vertical' && (pos <= region.left || pos >= region.right)) continue;
        if (type === 'horizontal' && (pos <= region.top || pos >= region.bottom)) continue;
        const key = `${type}_${pos}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let valid = true;
        for (const q of rp) {
          if (type === 'vertical') {
            if (q.x < pos && q.x + q.placedWidth > pos + kerf) { valid = false; break; }
          } else {
            if (q.y < pos && q.y + q.placedHeight > pos + kerf) { valid = false; break; }
          }
        }
        if (!valid) continue;
        // Reject cuts that create a kerf-sliver (region smaller than MIN_CUT_REGION)
        if (type === 'vertical') {
          const leftW = pos - region.left;
          const rightW = region.right - pos - kerf;
          if (leftW > 0 && leftW < MIN_CUT_REGION) continue;
          if (rightW > 0 && rightW < MIN_CUT_REGION) continue;
        } else {
          const topH = pos - region.top;
          const bottomH = region.bottom - pos - kerf;
          if (topH > 0 && topH < MIN_CUT_REGION) continue;
          if (bottomH > 0 && bottomH < MIN_CUT_REGION) continue;
        }
        positions.push({ type, pos });
      }
    }

    // Merge kerf-adjacent positions: if two positions of the same type
    // are within 'kerf' mm of each other, keep only the first (they're the same physical cut)
    const vRaw = positions.filter(p => p.type === 'vertical').sort((a, b) => a.pos - b.pos);
    const hRaw = positions.filter(p => p.type === 'horizontal').sort((a, b) => a.pos - b.pos);
    const merged = [];
    for (const list of [vRaw, hRaw]) {
      for (let i = 0; i < list.length; i++) {
        if (i > 0 && list[i].pos - list[i - 1].pos <= kerf) continue;
        merged.push(list[i]);
      }
    }
    return merged;
  }

  function categorizeCut(rp, rpIdx, type, pos) {
    let beforeCount = 0, afterCount = 0;
    const adj = [];
    for (let i = 0; i < rp.length; i++) {
      const p = rp[i];
      if (type === 'vertical') {
        if (p.x + p.placedWidth <= pos + kerf) beforeCount++;
        if (p.x >= pos) afterCount++;
        if (Math.abs(p.x + p.placedWidth - pos) <= kerf || Math.abs(p.x - pos) <= kerf) adj.push(rpIdx[i]);
      } else {
        if (p.y + p.placedHeight <= pos + kerf) beforeCount++;
        if (p.y >= pos) afterCount++;
        if (Math.abs(p.y + p.placedHeight - pos) <= kerf || Math.abs(p.y - pos) <= kerf) adj.push(rpIdx[i]);
      }
    }
    const isZone = beforeCount > 0 && afterCount > 0;
    return { beforeCount, afterCount, adj, isZone };
  }

  function emitCut(region, type, pos, adj, depth) {
    const pw = regionW(region);
    const ph = regionH(region);
    const level = Math.min(depth + 1, 3);
    const subRegions = splitRegion(region, type, pos);
    const side1Pcs = subRegions[0] ? getPiecesInRegion(subRegions[0]).rp.length : 0;
    const side2Pcs = subRegions[1] ? getPiecesInRegion(subRegions[1]).rp.length : 0;
    const relPos = type === 'vertical' ? pos - region.left : pos - region.top;
    const dir = type === 'horizontal' ? 'H' : 'V';
    let desc = `Corte ${cutNumber}: ${dir}@${relPos} en panel ${pw}Ã—${ph}`;
    if (side1Pcs === 0 && subRegions[0]) {
      desc += ` â†’ surplus ${regionW(subRegions[0])}Ã—${regionH(subRegions[0])}`;
    }
    if (side2Pcs === 0 && subRegions[1]) {
      desc += ` â†’ surplus ${regionW(subRegions[1])}Ã—${regionH(subRegions[1])}`;
    }
    cuts.push({
      number: cutNumber++,
      type,
      position: pos,
      level,
      description: desc,
      kerf,
      affectedPieceIndices: adj,
      region: { left: region.left, right: region.right, top: region.top, bottom: region.bottom },
      panelWidth: pw,
      panelHeight: ph,
    });
    return subRegions;
  }

  // Panel-reduction recursion (CutList-style)
  function recurse(region, depth) {
    if (depth > MAX_DEPTH) return;
    const { rp, rpIdx } = getPiecesInRegion(region);
    if (rp.length === 0) return;

    if (rp.length === 1) {
      emitTrimsForSinglePiece(region, rp[0], rpIdx[0], depth);
      return;
    }

    const positions = findCutPositions(region, rp);
    if (positions.length === 0) return;

    const scored = [];
    for (const { type, pos } of positions) {
      const cat = categorizeCut(rp, rpIdx, type, pos);
      if (cat.beforeCount === 0 && cat.afterCount === 0) continue;
      scored.push({ type, pos, cat });
    }
    if (scored.length === 0) return;

    // â”€â”€ V-FIRST INDUSTRIAL SCORING â”€â”€
    // Priority order (like CutList / seccionadoras):
    //   1. V zone cuts (vertical edge-to-edge, both sides have pieces)
    //   2. V peel cuts (vertical edge-to-edge, one side waste)
    //   3. H zone cuts (horizontal edge-to-edge, both sides have pieces)
    //   4. H peel cuts (horizontal edge-to-edge, one side waste)
    // Within each category: prefer cuts closest to the panel edge (smallest waste/strip first)

    const vZone = scored.filter(s => s.type === 'vertical' && s.cat.isZone);
    const vPeel = scored.filter(s => s.type === 'vertical' && !s.cat.isZone);
    const hZone = scored.filter(s => s.type === 'horizontal' && s.cat.isZone);
    const hPeel = scored.filter(s => s.type === 'horizontal' && !s.cat.isZone);

    // Edge-proximity sort: prefer the cut that creates the smallest strip on one side
    // (This peels thin strips first, like CutList's x=100 peels)
    const edgeSort = (a, b) => {
      const aRel = a.type === 'vertical' ? a.pos - region.left : a.pos - region.top;
      const aRelEnd = a.type === 'vertical' ? region.right - a.pos : region.bottom - a.pos;
      const bRel = b.type === 'vertical' ? b.pos - region.left : b.pos - region.top;
      const bRelEnd = b.type === 'vertical' ? region.right - b.pos : region.bottom - b.pos;
      return Math.min(aRel, aRelEnd) - Math.min(bRel, bRelEnd);
    };

    // Pick the best cut from the highest-priority non-empty category
    let best = null;
    if (vZone.length > 0) {
      vZone.sort(edgeSort);
      best = vZone[0];
    } else if (vPeel.length > 0) {
      vPeel.sort(edgeSort);
      best = vPeel[0];
    } else if (hZone.length > 0) {
      hZone.sort(edgeSort);
      best = hZone[0];
    } else if (hPeel.length > 0) {
      hPeel.sort(edgeSort);
      best = hPeel[0];
    }

    if (best) {
      const subs = emitCut(region, best.type, best.pos, best.cat.adj, depth);
      for (const sub of subs) recurse(sub, depth + 1);
    }
  }

  function emitTrimsForSinglePiece(region, piece, pieceIdx, depth) {
    const px = piece.x, py = piece.y;
    const pr = px + piece.placedWidth, pb = py + piece.placedHeight;
    const trims = [];
    // Only emit trims where the waste strip is >= MIN_CUT_REGION
    // This prevents "cutting" board edges (5mm margins) which aren't real cuts
    const leftDist = px - region.left;
    const rightDist = region.right - pr;
    const topDist = py - region.top;
    const bottomDist = region.bottom - pb;
    if (leftDist >= MIN_CUT_REGION) trims.push({ type: 'vertical', pos: px, dist: leftDist });
    if (rightDist >= MIN_CUT_REGION) trims.push({ type: 'vertical', pos: pr, dist: rightDist });
    if (topDist >= MIN_CUT_REGION) trims.push({ type: 'horizontal', pos: py, dist: topDist });
    if (bottomDist >= MIN_CUT_REGION) trims.push({ type: 'horizontal', pos: pb, dist: bottomDist });
    trims.sort((a, b) => b.dist - a.dist);

    let currentRegion = region;
    for (const trim of trims) {
      if (trim.type === 'vertical' && (trim.pos <= currentRegion.left || trim.pos >= currentRegion.right)) continue;
      if (trim.type === 'horizontal' && (trim.pos <= currentRegion.top || trim.pos >= currentRegion.bottom)) continue;
      const subs = emitCut(currentRegion, trim.type, trim.pos, [pieceIdx], depth);
      for (const sub of subs) {
        const { rp: subPieces } = getPiecesInRegion(sub);
        if (subPieces.length > 0) { currentRegion = sub; break; }
      }
    }
  }

  const fullBoard = { left: 0, right: board.stockWidth, top: 0, bottom: board.stockHeight };
  recurse(fullBoard, 0);
  return cuts;
}
