/**
 * test_trace_overlaps.mjs — Trace EXACTLY where overlaps are introduced
 * Runs each pipeline stage separately and validates after each one.
 */
import { runHorizontalStripPack } from './src/engine/horizontalStripPacker.js';
import { runColumnPack } from './src/engine/columnPacker.js';
import { postProcessGapFill } from './src/engine/gapFiller.js';
import { consolidateBoards } from './src/engine/boardConsolidator.js';

const RAW = [
  { n:'LATERAL',w:720,h:560,qty:2 },{ n:'BASE',w:1134,h:545,qty:1 },
  { n:'TRAV',w:1134,h:100,qty:1 },{ n:'ESTANTE',w:1133,h:540,qty:1 },
  { n:'LATERAL',w:720,h:550,qty:2 },{ n:'BASE',w:1194,h:535,qty:1 },
  { n:'TRAV',w:1194,h:100,qty:1 },{ n:'ESTANTE',w:1193,h:540,qty:1 },
  { n:'LATERAL',w:720,h:560,qty:2 },{ n:'BASE',w:449,h:545,qty:1 },
  { n:'TRAV',w:449,h:100,qty:1 },{ n:'ESTANTE',w:448,h:490,qty:1 },
  { n:'LATERAL',w:720,h:560,qty:2 },{ n:'BASE',w:459,h:545,qty:1 },
  { n:'TRAV',w:459,h:100,qty:1 },{ n:'ESTANTE',w:458,h:490,qty:1 },
  { n:'LAT',w:1540,h:100,qty:2 },{ n:'TAPA',w:449,h:100,qty:1 },
  { n:'BASE',w:449,h:560,qty:1 },{ n:'ESTANTE',w:525,h:500,qty:1 },
  { n:'LAT',w:1520,h:100,qty:2 },{ n:'TAPA',w:459,h:100,qty:1 },
  { n:'BASE',w:459,h:560,qty:1 },{ n:'ESTANTE',w:535,h:500,qty:1 },
];

function expand(raw) {
  const out = []; let id = 1;
  for (const r of raw) for (let i = 0; i < r.qty; i++)
    out.push({ id:`p${id++}`, name:r.n, width:r.w, height:r.h, canRotate:true, forceRotated:false, quantity:1 });
  return out;
}

function checkOverlaps(boards, label) {
  let count = 0;
  for (let bi = 0; bi < boards.length; bi++) {
    const pieces = boards[bi].pieces || [];
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        const a = pieces[i], b = pieces[j];
        const ox = Math.max(0, Math.min(a.x+a.placedWidth, b.x+b.placedWidth) - Math.max(a.x, b.x));
        const oy = Math.max(0, Math.min(a.y+a.placedHeight, b.y+b.placedHeight) - Math.max(a.y, b.y));
        if (ox > 0 && oy > 0) {
          count++;
          if (count <= 5) console.log(`  🚨 B${bi+1}: ${a.name}(${a.placedWidth}×${a.placedHeight})@(${Math.round(a.x)},${Math.round(a.y)}) vs ${b.name}(${b.placedWidth}×${b.placedHeight})@(${Math.round(b.x)},${Math.round(b.y)}) overlap=${Math.round(ox)}×${Math.round(oy)}`);
        }
      }
    }
  }
  const pc = boards.reduce((s,b) => s + b.pieces.length, 0);
  const status = count === 0 ? '✅' : '❌';
  console.log(`${status} [${label}] ${boards.length} boards, ${pc} pieces, ${count} overlaps\n`);
  return count;
}

const STOCK = { width:2750, height:1830, grain:'none', quantity:99 };
const OPTS  = { kerf:3, edgeTrim:5, allowRotation:true };
const expanded = expand(RAW);

// Stage 1A: HStrip normal
console.log('=== STAGE TRACE ===\n');
const hs = runHorizontalStripPack(expanded.map(p=>({...p})), STOCK, OPTS);
checkOverlaps(hs.boards, 'STAGE 1A: HStrip Normal');

// Stage 1B: ColumnPack normal
const cp = runColumnPack(expanded.map(p=>({...p})), STOCK, OPTS);
checkOverlaps(cp.boards, 'STAGE 1B: ColumnPack Normal');

// Stage 1C: HStrip Transposed
const tPieces = expanded.map(p => ({
  ...p, _origWidth: p.width, _origHeight: p.height,
  width: p.canRotate !== false ? p.height : p.width,
  height: p.canRotate !== false ? p.width : p.height,
  canRotate: false,
}));
const tStock = { ...STOCK, width: STOCK.height, height: STOCK.width };
const hsT = runHorizontalStripPack(tPieces.map(p=>({...p})), tStock, OPTS);

// Untranspose
const hsTU = {
  boards: hsT.boards.map(b => ({
    ...b, stockWidth: STOCK.width, stockHeight: STOCK.height,
    pieces: b.pieces.map(p => ({
      ...p, x: p.y, y: p.x,
      placedWidth: p.placedHeight, placedHeight: p.placedWidth,
      width: p._origWidth !== undefined ? p._origWidth : p.placedHeight,
      height: p._origHeight !== undefined ? p._origHeight : p.placedWidth,
    })),
  })),
  unfitted: hsT.unfitted,
};
checkOverlaps(hsTU.boards, 'STAGE 1C: HStrip Transposed+Untransposed');

// Now test GapFill on the transposed result (since winner is HStrip(T))
console.log('--- Testing post-processing on HStrip(T) result ---\n');

// Stage 2: GapFill on HStrip(T)
const gf = postProcessGapFill(
  { boards: hsTU.boards.map(b=>({...b, pieces:b.pieces.map(p=>({...p}))})), unfitted: hsTU.unfitted || [] },
  STOCK, OPTS
);
checkOverlaps(gf.boards, 'STAGE 2: After GapFill');

// Stage 3: Consolidator on GapFill result
const cons = consolidateBoards(
  { boards: gf.boards.map(b=>({...b, pieces:b.pieces.map(p=>({...p}))})), unfitted: gf.unfitted || [] },
  STOCK, OPTS
);
checkOverlaps(cons.boards, 'STAGE 3: After Consolidator');

// Also test GapFill on normal HStrip
console.log('--- Testing post-processing on HStrip Normal ---\n');
const gf2 = postProcessGapFill(
  { boards: hs.boards.map(b=>({...b, pieces:b.pieces.map(p=>({...p}))})), unfitted: hs.unfitted || [] },
  STOCK, OPTS
);
checkOverlaps(gf2.boards, 'ALT STAGE 2: GapFill on HStrip Normal');

const cons2 = consolidateBoards(
  { boards: gf2.boards.map(b=>({...b, pieces:b.pieces.map(p=>({...p}))})), unfitted: gf2.unfitted || [] },
  STOCK, OPTS
);
checkOverlaps(cons2.boards, 'ALT STAGE 3: Consolidator on HStrip Normal');
