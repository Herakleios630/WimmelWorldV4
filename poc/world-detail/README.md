# world-detail — Schritt 1: L0-Adapter + Relief

Neuer B-Architektur-Strang neben `poc/world` (v1) und `poc/world-v2`.
Schritt 1 liefert ausschliesslich L0: einen read-only Adapter auf die
vorhandene Makro-Terrain-Generierung.

## B-Architektur

- **L0 — Makro (dieser Schritt):** `src/macro.js` ruft exakt
  `terrain.buildTerrain({ seed, res })` aus `poc/world/terrain.js` auf und
  reicht die Makro-Daten unveraendert weiter. Kein eigener Generator.
- **L1 — Reaches/Centerline (Schritt 2):** Hydrologie-Adapter, Reach-Zerlegung
  und stetige C1-Centerlines oberhalb der Makro-Daten (`src/hydro.js`,
  `src/reaches.js`).
- **L2 — Darstellung/UI (geplant, nicht in Schritt 1):** Browser-UI,
  Index, Rendering, Interaktion.

## L0-Vertrag

`buildMacro(seed, res)`:

- ruft genau einmal `terrainApi.buildTerrain({ seed, res })` auf,
- gibt Referenzen/Werte unveraendert weiter: `height`, `heightGrid`,
  `volumes`, `surfaceGrid`, `lakeGrid`, `lakeLevels`, `mask`, `land`, `nodes`,
  `rivers`, `res`, `seed`, `hash`, `terrainHash` (= `hash` des Terrains),
  `reliefM`,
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

## L1 — Reaches + Centerline

`src/hydro.js` (`buildHydro(macro)`) ruft `poc/world-v2/hydrology.js`
`makeHydrology(macro, {})` read-only auf. Makro-Felder: `nodes`, `height`,
`heightGrid`, `rivers`, `volumes`, `res`, `hash`. Ergebnis: Drainage-Knoten,
Drainage-Edges, Quellen, Auslaesse, `riverNet` mit Ordnung/Volumen,
`hydrologyHash` und Makro-Hash. Kein eigener Router, keine v2-Aenderung.

`src/reaches.js` (`buildReaches(hydro, macro)`):

- Zerlegung des RiverNet an Junctions (Grad != 2), Quellen und Auslaessen.
- Stabile Reach-ID `r<startIndex36>_<endIndex36>_<order36>` aus Node-Index
  und Ordnung; Reaches sind nach Start-Index sortiert.
- Pro Reach eine stetige C1-Centerline: zentripetaler Catmull-Rom-Spline
  durch die Knoten. Start-/Endpunkt liegen exakt auf Quelle/Junction/Auslass.
- Maeander als Funktion der Bogenlaenge mit einer Phase und einer Seite pro
  Reach; kein Per-Edge-Side-Flip. Wellenlaenge = 8 x Kanalbreite
  (Vorgabe >= 8–12 x Breite). Amplitude wird auf Ziel-Sinuositaet
  1.15–1.35 kalibriert und durch die Basis-Kruemmung begrenzt.
- Kanalbreite 2–20 m aus Strahler-Ordnung und Volumen. Aue/Wall/Profil folgen
  erst in Schritt 3.
- Koordinaten in Weltmetern: `x_world = x_px * 71000 / res`.

Verify:

```bash
node poc/world-detail/verify_l1.js
```

Prueft fuer Seed 7/8 und Res 512/1024:

- Reaches decken das RiverNet vollstaendig und ohne Doppelzuordnung ab,
- stabile, eindeutige IDs und deterministische Reach-Reihenfolge,
- C1/Stetigkeit (keine Nullschritte, begrenzter Tangentialwechsel),
- Endpunkte exakt an Quelle/Junction/Auslass,
- keine Self-Crossings, Mindestabstand innerhalb und zwischen Reaches,
- eine Maeander-Phase/Seite pro Reach, Wellenlaenge im erlaubten Bereich,
- Sinuositaet im Zielband (Reaches, deren Makro-Knotenpfad bereits ueber dem
  Band liegt, werden als `baseSinuous` separat gezaehlt),
- Determinismus zweier Reach-Laeufe (gleicher Reach-Hash) und unveraenderter
  Makro-/Hydrologie-Hash.

Abschluss: `L1_OK`. INFO: Reach-Zahl, Laengen, Sinuositaet min/mean/max,
`baseSinuous`, Breiten, Crossings, Min-Abstand, Hashes.

## Scope / Non-Goals

- Kein L2/UI/Index, keine Aue/Wall/Profil-Schichten (Schritt 3).
- Keine Aenderung an `poc/world/*`, `poc/world-v2/*`, `poc/ribbon-lab/*`.
- `macro.js` reicht zusaetzlich `height` und `volumes` unveraendert an L1
  weiter; es erzeugt nichts Neues und mutiert keine Makro-Daten.
- `poc/world/terrain.js` und `poc/world-v2/hydrology.js` werden nur gelesen.
