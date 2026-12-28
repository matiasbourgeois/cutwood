/**
 * test_merge.mjs — Por qué tryMergeBoards NO fusiona el tablero solitario
 */
import { runHorizontalStripPack } from './src/engine/horizontalStripPacker.js';
import { postProcessGapFill, tryMergeBoards } from './src/engine/gapFiller.js';

const RAW = [
  { n: 'LATERAL', w: 720, h: 560, qty: 2 }, { n: 'BASE', w: 1134, h: 545, qty: 1 },
  { n: 'TRAV', w: 1134, h: 100, qty: 1 }, { n: 'ESTANTE', w: 1133, h: 540, qty: 1 },
  { n: 'LATERAL', w: 720, h: 550, qty: 2 }, { n: 'BASE', w: 1194, h: 535, qty: 1 },
  { n: 'TRAV', w: 1194, h: 100, qty: 1 }, { n: 'ESTANTE', w: 1193, h: 540, qty: 1 },
  { n: 'LATERAL', w: 720, h: 560, qty: 2 }, { n: 'BASE', w: 449, h: 545, qty: 1 },
  { n: 'TRAV', w: 449, h: 100, qty: 1 }, { n: 'ESTANTE', w: 448, h: 490, qty: 1 },
  { n: 'LATERAL', w: 720, h: 560, qty: 2 }, { n: 'BASE', w: 459, h: 545, qty: 1 },
  { n: 'TRAV', w: 459, h: 100, qty: 1 }, { n: 'ESTANTE', w: 458, h: 490, qty: 1 },
  { n: 'LAT', w: 1540, h: 100, qty: 2 }, { n: 'TAPA', w: 449, h: 100, qty: 1 },
  { n: 'BASE', w: 449, h: 560, qty: 1 }, { n: 'ESTANTE', w: 525, h: 500, qty: 1 },
  { n: 'LAT', w: 1520, h: 100, qty: 2 }, { n: 'TAPA', w: 459, h: 100, qty: 1 },
  { n: 'BASE', w: 459, h: 560, qty: 1 }, { n: 'ESTANTE', w: 535, h: 500, qty: 1 },
];

function expand(raw) {
  const out = []; let id = 1;
  for (const r of raw) for (let i = 0; i < r.qty; i++)
    out.push({ id: `p${id}`, name: r.n, width: r.w, height: r.h, canRotate: true, forceRotated: false, quantity: 1 });
  return out;
}

const STOCK = { width: 2750, height: 1830, grain: 'none', quantity: 99 };
const OPTS  = { kerf: 3, edgeTrim: 5, allowRotation: true };
const expanded = expand(RAW);

// Run HStrip + GapFill
const rB = runHorizontalStripPack(expanded.map(p=>({...p})), STOCK, OPTS);
const gfD = postProcessGapFill({ boards: rB.boards, unfitted: rB.unfitted }, STOCK, OPTS);

process.stdout.write(`After GapFill: ${gfD.boards.length} boards\n`);
for (let i = 0; i < gfD.boards.length; i++) {
  const b = gfD.boards[i];
  const maxY = b.pieces.length ? Math.max(...b.pieces.map(p=>p.y+p.placedHeight)) : 0;
  const pArea = b.pieces.reduce((s,p)=>s+p.placedWidth*p.placedHeight,0);
  const util = (pArea/(b.stockWidth*b.stockHeight)*100).toFixed(1);
  process.stdout.write(`  T${i+1}: ${b.pieces.length} piezas, maxY=${Math.round(maxY)}, remaining=${Math.round(b.stockHeight-maxY-3)}mm, util=${util}%\n`);
  for (const p of b.pieces) process.stdout.write(`    ${p.name}(${p.placedWidth}x${p.placedHeight}) at y=${Math.round(p.y)}\n`);
}

// Try manual merge: T2 + T3
if (gfD.boards.length >= 3) {
  const t2 = gfD.boards[1];
  const t3 = gfD.boards[2];
  const t2maxY = Math.max(...t2.pieces.map(p=>p.y+p.placedHeight));
  const t3maxY = Math.max(...t3.pieces.map(p=>p.y+p.placedHeight));
  process.stdout.write(`\nManual merge check T2+T3:\n`);
  process.stdout.write(`  T2 maxY=${Math.round(t2maxY)}, T3 maxY=${Math.round(t3maxY)}\n`);
  process.stdout.write(`  Combined height if stacked: ${Math.round(t2maxY+3+t3maxY-5)}mm (usable=${1820}mm)\n`);
  process.stdout.write(`  Would fit: ${t2maxY+3+(t3maxY-5) <= 1820 ? 'YES' : 'NO'}\n`);
  
  // Try repacking T2+T3 together
  const combined = [
    ...t2.pieces.map(p=>({...p, width:p.placedWidth, height:p.placedHeight, canRotate:false})),
    ...t3.pieces.map(p=>({...p, width:p.placedWidth, height:p.placedHeight, canRotate:false})),
  ];
  const merged = runHorizontalStripPack(combined, STOCK, {...OPTS, allowRotation:false});
  process.stdout.write(`  tryMergeBoards result: ${merged.boards.length} boards, unfitted=${merged.unfitted.length}\n`);
}
