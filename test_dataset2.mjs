/**
 * test_dataset2.mjs — Test con el dataset real del usuario (muebles)
 * Run: node test_dataset2.mjs
 */
import { runColumnPack }         from './src/engine/columnPacker.js';
import { runHorizontalStripPack } from './src/engine/horizontalStripPacker.js';
import { postProcessGapFill }    from './src/engine/gapFiller.js';

// Dataset exacto del usuario (largo × ancho en la UI = width × height)
const RAW = [
  { n: 'LATERAL',  w: 720,  h: 560,  qty: 2 },
  { n: 'BASE',     w: 1134, h: 545,  qty: 1 },
  { n: 'TRAV',     w: 1134, h: 100,  qty: 1 },
  { n: 'ESTANTE',  w: 1133, h: 540,  qty: 1 },
  { n: 'LATERAL',  w: 720,  h: 550,  qty: 2 },
  { n: 'BASE',     w: 1194, h: 535,  qty: 1 },
  { n: 'TRAV',     w: 1194, h: 100,  qty: 1 },
  { n: 'ESTANTE',  w: 1193, h: 540,  qty: 1 },
  { n: 'LATERAL',  w: 720,  h: 560,  qty: 2 },
  { n: 'BASE',     w: 449,  h: 545,  qty: 1 },
  { n: 'TRAV',     w: 449,  h: 100,  qty: 1 },
  { n: 'ESTANTE',  w: 448,  h: 490,  qty: 1 },
  { n: 'LATERAL',  w: 720,  h: 560,  qty: 2 },
  { n: 'BASE',     w: 459,  h: 545,  qty: 1 },
  { n: 'TRAV',     w: 459,  h: 100,  qty: 1 },
  { n: 'ESTANTE',  w: 458,  h: 490,  qty: 1 },
  { n: 'LAT',      w: 1540, h: 100,  qty: 2 },
  { n: 'TAPA',     w: 449,  h: 100,  qty: 1 },
  { n: 'BASE',     w: 449,  h: 560,  qty: 1 },
  { n: 'ESTANTE',  w: 525,  h: 500,  qty: 1 },
  { n: 'LAT',      w: 1520, h: 100,  qty: 2 },
  { n: 'TAPA',     w: 459,  h: 100,  qty: 1 },
  { n: 'BASE',     w: 459,  h: 560,  qty: 1 },
  { n: 'ESTANTE',  w: 535,  h: 500,  qty: 1 },
];

function expand(raw) {
  const out = [];
  let id = 1;
  for (const r of raw) {
    for (let i = 0; i < r.qty; i++) {
      out.push({ id: `p${id}`, name: `${r.n}`, width: r.w, height: r.h, canRotate: true, forceRotated: false });
      id++;
    }
  }
  return out;
}

const STOCK = { width: 2750, height: 1830, grain: 'none', quantity: 99 };
const OPTS  = { kerf: 3, edgeTrim: 5, allowRotation: true };

// ── Overlap Checker ────────────────────────────────────────────────────────────
function checkOverlaps(boards, kerf = 3) {
  const issues = [];
  for (let bi = 0; bi < boards.length; bi++) {
    const ps = boards[bi].pieces;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        const noOverlap =
          a.x + a.placedWidth  <= b.x ||
          b.x + b.placedWidth  <= a.x ||
          a.y + a.placedHeight <= b.y ||
          b.y + b.placedHeight <= a.y;
        if (!noOverlap) {
          issues.push(`  TABLERO ${bi+1}: "${a.name}"(${a.x},${a.y},${a.placedWidth}x${a.placedHeight}) OVERLAPS "${b.name}"(${b.x},${b.y},${b.placedWidth}x${b.placedHeight})`);
        }
      }
    }
  }
  return issues;
}

// ── Summary ────────────────────────────────────────────────────────────────────
function summary(label, r) {
  const b = r.boards;
  const pArea = b.reduce((s, bd) => s + bd.pieces.reduce((a, p) => a + p.placedWidth * p.placedHeight, 0), 0);
  const sArea = b.reduce((s, bd) => s + bd.stockWidth * bd.stockHeight, 0);
  const util  = (pArea / sArea * 100).toFixed(1);
  const unfit = r.unfitted?.length ?? 0;
  process.stdout.write(`\n[${label}] ${b.length} boards | ${util}% util | ${unfit} unfitted\n`);
  for (let i = 0; i < b.length; i++) {
    const bd  = b[i];
    const pa  = bd.pieces.reduce((s, p) => s + p.placedWidth * p.placedHeight, 0);
    const ba  = bd.stockWidth * bd.stockHeight;
    const u   = (pa / ba * 100).toFixed(1);
    const ys  = new Set(bd.pieces.map(p => Math.round(p.y / 5) * 5));
    const maxY = bd.pieces.length ? Math.max(...bd.pieces.map(p => p.y + p.placedHeight)) : 0;
    process.stdout.write(`  T${i+1}: ${u}% | ${bd.pieces.length} piezas | ${ys.size} tiras | maxY=${Math.round(maxY)}\n`);
    // Show piece distribution by height
    const hMap = new Map();
    for (const p of bd.pieces) {
      const k = p.placedHeight;
      if (!hMap.has(k)) hMap.set(k, []);
      hMap.get(k).push(`${p.name}(${p.placedWidth}x${p.placedHeight})`);
    }
    for (const [h, ps2] of [...hMap].sort((a, b) => b[0] - a[0])) {
      process.stdout.write(`     h=${h}: [${ps2.join(', ')}]\n`);
    }
  }
  const overlaps = checkOverlaps(b);
  if (overlaps.length > 0) {
    process.stdout.write(`  *** OVERLAPS DETECTED ***\n`);
    for (const o of overlaps) process.stdout.write(o + '\n');
  } else {
    process.stdout.write(`  [OK] No overlaps\n`);
  }
}

const expanded = expand(RAW);
process.stdout.write(`Dataset: ${expanded.length} piezas | Area: ${(expanded.reduce((s,p)=>s+p.width*p.height,0)/1e6).toFixed(3)}m2\n`);
process.stdout.write(`Min boards needed: ${Math.ceil(expanded.reduce((s,p)=>s+p.width*p.height,0)/(STOCK.width*STOCK.height)).toFixed(0)}\n`);

// Show height distribution
const hDist = new Map();
for (const p of expanded) {
  const h = Math.min(p.width, p.height) < Math.max(p.width, p.height) ? p.height : p.width; // landscape h
  const actualH = p.height > p.width ? p.width : p.height; // after orient w>=h
  if (!hDist.has(actualH)) hDist.set(actualH, []);
  hDist.get(actualH).push(`${p.name}(${p.width}x${p.height})`);
}
process.stdout.write(`\nHeight groups (after orientation w>=h):\n`);
for (const [h, ps] of [...hDist].sort((a,b) => b[0]-a[0])) {
  process.stdout.write(`  h=${h}: ${ps.join(', ')}\n`);
}

// A) ColumnPack
const rA = runColumnPack(expanded.map(p=>({...p})), STOCK, OPTS);
summary('A) ColumnPack', rA);

// B) HStrip
const rB = runHorizontalStripPack(expanded.map(p=>({...p})), STOCK, OPTS);
summary('B) HStrip', rB);

// C) ColumnPack + GapFill
const gfC = postProcessGapFill({ boards: rA.boards, unfitted: rA.unfitted }, STOCK, OPTS);
summary('C) ColumnPack+GapFill', { boards: gfC.boards, unfitted: gfC.unfitted });

// D) HStrip + GapFill
const gfD = postProcessGapFill({ boards: rB.boards, unfitted: rB.unfitted }, STOCK, OPTS);
summary('D) HStrip+GapFill', { boards: gfD.boards, unfitted: gfD.unfitted });

process.stdout.write('\nDone.\n');
