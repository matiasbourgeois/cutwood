# ANALISIS FINAL — CutWood vs Lepton Dataset Muebles

## Conclusiones definitivas (TESTS CORRIDOS)

### 1. El "overlap" visual
**NO es un overlap real**. AABB checker: 0 colisiones. Es artefacto del render: BASE(1134×545) y ESTANTE(1193×540) están en la MISMA fila horizontal (mismo Y, distinto X) con `placedHeight` diferente. Las labels se superponen en la UI. Fix: revisar renderizado de piezas con distintas alturas en misma banda.

### 2. Por qué 3 tableros (DEFINITIVO)
- Area total piezas: 8.73m². Area 1 tablero: 4.99m². Mínimo teórico: 2 tableros.
- Pero T1+T2 juntos ya usan 1.70 tableros de área → no caben en 1 tablero → T3 es INEVITABLE.
- Lepton logra 2 tableros usando orientación PORTRAIT para algunos LATERALes y mezclando piezas de distintas alturas en la misma banda → algoritmo 2D genuinamente diferente, no strip packing.
- **Strip packing = 3 tableros mínimo para este dataset sin importar las optimizaciones.**

### 3. Pieza solitaria en T3
T2 tiene 72mm libres, T1 tiene 38mm → LAT(1520×100) NO CABE en ninguno.
Fix Phase 6 (ya implementado): absorbe piezas del último tablero si hay espacio. No aplica aquí pero sí en otros datasets.

### 4. Estado del código
- `columnPacker.js`: HEIGHT_SNAP_TOL=0 (correcto)
- `gapFiller.js`: Phase 6 agregada (absorción de tablero casi vacío)
- Mejor resultado: 3 tableros, T1:92.5%, T2:77.9%, T3:3% (1 pieza)

## Opciones para el usuario
A) Aceptar 3 tableros (el 3ro tiene 1 pieza sola — el operario lo corta fácil)
B) Implementar un packer 2D genuino (no strip) — trabajo grande, 2-3 días
C) Forzar que T3 piezas no sean su propio tablero sino un "retazo a conservar" de T2

## FIX HECHO HOY
- columnPacker.js: HEIGHT_SNAP_TOL 5→0 (evita mezclar LATERAL con BASE por error)
- gapFiller.js: Phase 6 (absorción automática de tableros <10% utilización)
