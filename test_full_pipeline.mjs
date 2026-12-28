/**
 * test_full_pipeline.mjs — Reproduce EXACTAMENTE el pipeline de la app
 * para cazar el bug de overlap y el problema de 3 tableros.
 */
import { optimizeCuts } from './src/engine/optimizer.js';

const RAW = [
  { n:'LATERAL',  w:720,  h:560, qty:2 },
  { n:'BASE',     w:1134, h:545, qty:1 },
  { n:'TRAV',     w:1134, h:100, qty:1 },
  { n:'ESTANTE',  w:1133, h:540, qty:1 },
  { n:'LATERAL',  w:720,  h:550, qty:2 },
  { n:'BASE',     w:1194, h:535, qty:1 },
  { n:'TRAV',     w:1194, h:100, qty:1 },
  { n:'ESTANTE',  w:1193, h:540, qty:1 },
  { n:'LATERAL',  w:720,  h:560, qty:2 },
  { n:'BASE',     w:449,  h:545, qty:1 },
  { n:'TRAV',     w:449,  h:100, qty:1 },
  { n:'ESTANTE',  w:448,  h:490, qty:1 },
  { n:'LATERAL',  w:720,  h:560, qty:2 },
  { n:'BASE',     w:459,  h:545, qty:1 },
  { n:'TRAV',     w:459,  h:100, qty:1 },
  { n:'ESTANTE',  w:458,  h:490, qty:1 },
  { n:'LAT',      w:1540, h:100, qty:2 },
  { n:'TAPA',     w:449,  h:100, qty:1 },
  { n:'BASE',     w:449,  h:560, qty:1 },
  { n:'ESTANTE',  w:525,  h:500, qty:1 },
  { n:'LAT',      w:1520, h:100, qty:2 },
  { n:'TAPA',     w:459,  h:100, qty:1 },
  { n:'BASE',     w:459,  h:560, qty:1 },
  { n:'ESTANTE',  w:535,  h:500, qty:1 },
];

function buildPieces(raw) {
  let id = 1;
  return raw.map(r => ({
    id: `p${id++}`,
    name: r.n,
    width: r.w,
    height: r.h,
    quantity: r.qty,
    grain: 'none',
  }));
}

const STOCK = { width: 2750, height: 1830, grain: 'none', quantity: 99 };
const OPTS  = { kerf: 3, edgeTrim: 5, allowRotation: true, optimizationMode: 'min-cuts' };

console.log('=== FULL PIPELINE TEST (optimizeCuts) ===\n');

const result = optimizeCuts(buildPieces(RAW), STOCK, OPTS);

console.log(`Algorithm: ${result.stats.algorithmUsed}`);
console.log(`Total boards: ${result.stats.totalBoards}`);
console.log(`Total pieces: ${result.stats.totalPieces}`);
console.log(`Placed: ${result.stats.placedPieces}`);
console.log(`Unfitted: ${result.stats.unfittedPieces}`);
console.log(`Overall utilization: ${result.stats.overallUtilization}%\n`);

// Check for overlaps on every board
let totalOverlaps = 0;

for (let bi = 0; bi < result.boards.length; bi++) {
  const board = result.boards[bi];
  const pieces = board.pieces;
  const usedArea = pieces.reduce((s, p) => s + p.placedWidth * p.placedHeight, 0);
  const boardArea = board.stockWidth * board.stockHeight;
  const util = ((usedArea / boardArea) * 100).toFixed(1);
  const maxY = pieces.reduce((m, p) => Math.max(m, p.y + p.placedHeight), 0);

  console.log(`--- Board ${bi + 1}: ${pieces.length} pieces, util=${util}% (UI says ${board.utilization?.toFixed?.(1) ?? '?'}%), maxY=${Math.round(maxY)} ---`);

  // Print each piece
  for (const p of pieces) {
    console.log(`  ${p.name}(${p.placedWidth}×${p.placedHeight}) at (${Math.round(p.x)}, ${Math.round(p.y)}) → right=${Math.round(p.x + p.placedWidth)}, bottom=${Math.round(p.y + p.placedHeight)}`);
  }

  // OVERLAP DETECTION
  const kerf = 3;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i], b = pieces[j];
      const ax2 = a.x + a.placedWidth;
      const ay2 = a.y + a.placedHeight;
      const bx2 = b.x + b.placedWidth;
      const by2 = b.y + b.placedHeight;

      // Check if pieces overlap (ignoring kerf for overlap detection)
      const overlapX = Math.max(0, Math.min(ax2, bx2) - Math.max(a.x, b.x));
      const overlapY = Math.max(0, Math.min(ay2, by2) - Math.max(a.y, b.y));

      if (overlapX > 0 && overlapY > 0) {
        totalOverlaps++;
        console.log(`  🚨 OVERLAP! ${a.name}(${a.placedWidth}×${a.placedHeight})@(${Math.round(a.x)},${Math.round(a.y)}) ↔ ${b.name}(${b.placedWidth}×${b.placedHeight})@(${Math.round(b.x)},${Math.round(b.y)}) — overlap area: ${Math.round(overlapX)}×${Math.round(overlapY)} = ${Math.round(overlapX * overlapY)}mm²`);
      }

      // Also check kerf violations (pieces too close)
      if (overlapX <= 0 || overlapY <= 0) {
        const gapX = Math.max(a.x, b.x) - Math.min(ax2, bx2);
        const gapY = Math.max(a.y, b.y) - Math.min(ay2, by2);
        // Only check kerf if pieces are in the same row/column (share Y or X range)
        const shareY = !(ay2 <= b.y || by2 <= a.y);
        const shareX = !(ax2 <= b.x || bx2 <= a.x);
        if (shareY && gapX >= 0 && gapX < kerf) {
          console.log(`  ⚠️  KERF VIOLATION: ${a.name}↔${b.name} horizontal gap=${Math.round(gapX)}mm (need ${kerf}mm)`);
        }
        if (shareX && gapY >= 0 && gapY < kerf) {
          console.log(`  ⚠️  KERF VIOLATION: ${a.name}↔${b.name} vertical gap=${Math.round(gapY)}mm (need ${kerf}mm)`);
        }
      }
    }
  }

  // Check bounds
  for (const p of pieces) {
    if (p.x + p.placedWidth > board.stockWidth - 5 + 1) {
      console.log(`  🚨 OUT OF BOUNDS (right): ${p.name} right=${Math.round(p.x + p.placedWidth)} > ${board.stockWidth - 5}`);
    }
    if (p.y + p.placedHeight > board.stockHeight - 5 + 1) {
      console.log(`  🚨 OUT OF BOUNDS (bottom): ${p.name} bottom=${Math.round(p.y + p.placedHeight)} > ${board.stockHeight - 5}`);
    }
  }

  console.log('');
}

console.log(`\n=== SUMMARY ===`);
console.log(`Boards: ${result.boards.length}`);
console.log(`Overlaps found: ${totalOverlaps}`);
console.log(`Target: 2 boards, 0 overlaps`);
console.log(`Result: ${result.boards.length === 2 && totalOverlaps === 0 ? '✅ PASS' : '❌ FAIL'}`);
