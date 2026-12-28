/**
 * test_pickbetter_debug.mjs — Debug pickBetter logic
 */
import { runHorizontalStripPack } from './src/engine/horizontalStripPacker.js';
import { postProcessGapFill } from './src/engine/gapFiller.js';
import { consolidateBoards } from './src/engine/boardConsolidator.js';
import { hasOverlapsRaw } from './src/engine/validate.js';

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

const STOCK = { width:2750, height:1830, grain:'none', quantity:99 };
const OPTS  = { kerf:3, edgeTrim:5, allowRotation:true };
const expanded = expand(RAW);

// Simulate the full pipeline manually
const packed = runHorizontalStripPack(expanded.map(p=>({...p})), STOCK, OPTS);
console.log(`Pack: ${packed.boards.length} boards`);

const gf = postProcessGapFill(
  { boards: packed.boards.map(b=>({...b,pieces:b.pieces.map(p=>({...p}))})), unfitted: packed.unfitted||[] },
  STOCK, OPTS
);
console.log(`+GapFill: ${gf.boards.length} boards, overlaps=${hasOverlapsRaw(gf.boards)}`);

const cons = consolidateBoards(
  { boards: gf.boards.map(b=>({...b,pieces:b.pieces.map(p=>({...p}))})), unfitted: gf.unfitted||[] },
  STOCK, OPTS
);
console.log(`+Cons: ${cons.boards.length} boards, overlaps=${hasOverlapsRaw(cons.boards)}`);

// What does _wrapStripResult produce?
const placedArea = cons.boards.reduce((s,b) => s + b.pieces.reduce((a,p) => a + p.placedWidth * p.placedHeight, 0), 0);
const stockArea  = cons.boards.reduce((s,b) => s + (b.stockWidth || STOCK.width) * (b.stockHeight || STOCK.height), 0);
const util = stockArea > 0 ? (placedArea / stockArea) * 100 : 0;
console.log(`\nWrapped result would have:`);
console.log(`  boardCount: ${cons.boards.length}`);
console.log(`  utilization: ${util.toFixed(1)}%`);
console.log(`  boards[0].stockWidth: ${cons.boards[0]?.stockWidth}, stockHeight: ${cons.boards[0]?.stockHeight}`);

// Check overlap detection
for (let bi = 0; bi < cons.boards.length; bi++) {
  const pieces = cons.boards[bi].pieces;
  let ov = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i], b = pieces[j];
      const ox = Math.max(0, Math.min(a.x+a.placedWidth, b.x+b.placedWidth) - Math.max(a.x, b.x));
      const oy = Math.max(0, Math.min(a.y+a.placedHeight, b.y+b.placedHeight) - Math.max(a.y, b.y));
      if (ox > 0 && oy > 0) ov++;
    }
  }
  console.log(`  Board ${bi+1}: ${pieces.length} pieces, ${ov} overlaps`);
}
