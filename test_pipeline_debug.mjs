/**
 * test_pipeline_debug.mjs — Debug which candidate produces 2 boards
 */
import { runHorizontalStripPack } from './src/engine/horizontalStripPacker.js';
import { runColumnPack } from './src/engine/columnPacker.js';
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

// Test each variant: Pack → GapFill → Consolidate
const packers = [
  { name: 'HStrip', fn: (p) => runHorizontalStripPack(p, STOCK, OPTS) },
  { name: 'ColumnPack', fn: (p) => runColumnPack(p, STOCK, OPTS) },
];

for (const packer of packers) {
  console.log(`\n=== ${packer.name} ===`);
  const r = packer.fn(expanded.map(p => ({...p})));
  console.log(`  Pack: ${r.boards.length} boards, overlaps=${hasOverlapsRaw(r.boards)}`);
  
  const gf = postProcessGapFill(
    { boards: r.boards.map(b=>({...b,pieces:b.pieces.map(p=>({...p}))})), unfitted: r.unfitted||[] },
    STOCK, OPTS
  );
  console.log(`  +GapFill: ${gf.boards.length} boards, overlaps=${hasOverlapsRaw(gf.boards)}`);
  
  const cons = consolidateBoards(
    { boards: gf.boards.map(b=>({...b,pieces:b.pieces.map(p=>({...p}))})), unfitted: gf.unfitted||[] },
    STOCK, OPTS
  );
  console.log(`  +Cons: ${cons.boards.length} boards, overlaps=${hasOverlapsRaw(cons.boards)}, saved=${cons.boardsSaved||0}`);
  
  if (cons.boards.length === 2 && !hasOverlapsRaw(cons.boards)) {
    console.log(`  ✅ THIS CANDIDATE CAN DO 2 BOARDS CLEANLY!`);
  }
}

// Also test: what if we skip GapFill and go straight to Consolidator?
console.log(`\n=== HStrip → skip GapFill → Consolidate ===`);
const r = runHorizontalStripPack(expanded.map(p=>({...p})), STOCK, OPTS);
const cons = consolidateBoards(
  { boards: r.boards.map(b=>({...b,pieces:b.pieces.map(p=>({...p}))})), unfitted: r.unfitted||[] },
  STOCK, OPTS
);
console.log(`  ${r.boards.length} → ${cons.boards.length} boards, overlaps=${hasOverlapsRaw(cons.boards)}`);
