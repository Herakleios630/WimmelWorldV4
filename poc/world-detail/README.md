# world-detail — Schritt 1: L0-Adapter + Relief

Neuer B-Architektur-Strang neben `poc/world` (v1) und `poc/world-v2`.
Schritt 1 liefert ausschliesslich L0: einen read-only Adapter auf die
vorhandene Makro-Terrain-Generierung.

## B-Architektur

- **L0 — Makro (dieser Schritt):** `src/macro.js` ruft exakt
  `terrain.buildTerrain({ seed, res })` aus `poc/world/terrain.js` auf und
  reicht die Makro-Daten unveraendert weiter. Kein eigener Generator.
- **L1 — Detail (geplant, nicht in Schritt 1):** lokale Detail-/Relief-
  Schichten oberhalb der Makro-Daten.
- **L2 — Darstellung/UI (geplant, nicht in Schritt 1):** Browser-UI,
  Index, Rendering, Interaktion.

## L0-Vertrag

`buildMacro(seed, res)`:

- ruft genau einmal `terrainApi.buildTerrain({ seed, res })` auf,
- gibt Referenzen/Werte unveraendert weiter: `heightGrid`, `surfaceGrid`,
  `lakeGrid`, `lakeLevels`, `mask`, `land`, `nodes`, `rivers`, `res`, `seed`,
  `hash`, `terrainHash` (= `hash` des Terrains), `reliefM`,
- fuehrt keinen eigenen Generator aus, schreibt keine Makro-Daten um und
  veraendert `poc/world` nicht,
- ist deterministisch: gleicher Seed/res ergibt denselben Hash.

Node: `require('../../world/terrain.js')`. Browser (spaeter):
Global `WORLD_TERRAIN`. Der Adapter selbst exportiert als Node-Modul und als
Browser-Global `WORLD_DETAIL_MACRO`.

## Relief-Wert (einzige Quelle)

`src/macro.js` exportiert `RELIEF_M` und verwendet ihn als `reliefM` in
`buildMacro`. Der Wert wird direkt aus dem v1-Terrain-Modul gelesen:

```js
const RELIEF_M = terrainApi.riverSystemReliefMeters; // poc/world/terrain.js
```

In `poc/world/terrain.js` ist das `RIVER_SYSTEM_RELIEF_M = 1200`
(exportiert als `riverSystemReliefMeters`). Es gibt in `src/macro.js` keine
zweite 1000/1200-Konstante.

Abgrenzung: `poc/world-v2/detail.js` nutzt `verticalScaleMeters: 1000`.
Das ist ein v2-Wert und bleibt unangetastet; v1 und dieser L0-Adapter
verwenden 1200.

## Verify

```bash
node poc/world-detail/verify_macro.js
```

Prueft fuer Seed 7/8 und Res 512/1024:

- `hash` und `terrainHash` von `buildMacro` identisch zum direkten
  `terrain.buildTerrain`,
- `heightGrid`, `surfaceGrid`, `lakeGrid`, `lakeLevels`, `mask`, `land`,
  `nodes`, `rivers` tief identisch,
- `reliefM === RELIEF_M === terrain.riverSystemReliefMeters`,
- Determinismus zweier Laeufe (gleicher Hash),
- `poc/world`, `poc/world-v2`, `poc/ribbon-lab` bleiben unveraendert
  (Datei-Snapshot vor/nach dem Lauf).

Abschluss: `MACRO_OK`.

## Scope / Non-Goals (Schritt 1)

- Kein L1, kein L2, keine Detail-Dateien, kein Browser-UI/Index.
- Keine Aenderung an `poc/world/*`, `poc/world-v2/*`, `poc/ribbon-lab/*`.
- `poc/world/terrain.js` wird nur gelesen.
