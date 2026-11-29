# V4 Terrain — Aktueller Stand, Probleme, Fahrplan

Stand: 2026-11-28 (nach W1b–W6, M0–M6/P1/P2 und N1a–N4 im Neubau).

## 1. Fertig und akzeptiert

- Welt/Gelände: Kontinent (Step 1c), Poisson/Delaunay-Nodes, dandrino-Flussnetz,
  Klima/Biome/Vegetation.
- AOI 1 km: Struktur (fBm 720 / Ridge 380 / Valley 460 / Warp 700, Lacunarity
  1,7, Warp 15 m), Erosion, Talus/Deposition, Glättung, Cutoff 12 m, Mäander
  mit Konfluenzzonen, Falloff-Carve, monotones Profil, flache Wasserfläche.
- **W1b**: AA-Spanne 2 px, Smoothstep, Min-Halbbreite 1,0 px (kostenlos).
- **W2**: Konfluenz-Union — eine Wasserfläche, Wasserhöhen-Differenz 0.
- **W3**: Performance — doppelter Carve-Pass → BFS-Mark, segmentweises reach,
  `sqrt` raus, `nodeHeight`-Array. `ruhig` 6,8→4,2 s, API-Default 1,47 s,
  Chunk −47 %; Hashes unverändert.
- **W4**: Struktur-Frequenzbänder weit getrennt (Ridge 380/Valley 460/Warp 700,
  Lacunarity 1,7); Kontur-Turn 419→356, Reversals 2,18→1,91.
- **W5**: Dichte Ordnung 2/Score 2,4 (1 sichtbarer Fluss im Default),
  Trockenrinnen max. 0,055 m, Gate nur noch auf sichtbaren Flüssen.
- **W6**: Hillshade aus stärker gefiltertem Feld (Base 6/Height 2), Konturen aus
  Radius-2-Feld, Intervall 10 m, Chunk kopiert 1:1; Kontur-Turn 2.241→124,
  Reversals 7,9→0,27.
- Tests: STEP1/2/3, LANDSCAPE, CLIMATE, AOI_OK; kein BOM; `node --check`.
- Quick-Modus: `verify_aoi --quick=<gruppe>` (7–9 s) für Iterationen.

## 2. Erkannte strukturelle Probleme (Root Cause)

- **Phasenreihenfolge verletzt**: Mäander → Höhenprofil → Carve ist nicht
  erzwungen; die Höhe wird nachträglich per Isotonic „repariert".
- **Vermischte Wahrheiten**: `display` steuert Geometrie, zwei Crossing-Checks
  (Legacy/Liang), Legacy- vs. Profil-Pfad, doppelte Rasterung (AOI/Chunk).
- **Folge**: aktive Flüsse oft gerade, trockene Rinnen geschwungen; leere
  Betten; Regelkaskade (Gate, Konfluenz-Floor, Dichte, Display, Carve).

## 3. Entscheidung: gezielter Neubau des Fluss-/Wasser-Subsystems

Externe Reviews (DeepSeek, Grok) kommen überein: Sanierung zementiert die
falsche Reihenfolge; nur ein phasen-erzwungener Neubau der Hydrologie erreicht
die Invarianten. Der Rest der Welt bleibt.

Zielarchitektur (Phasen, eine Wahrheit pro Konzept):
1. **DrainageGraph** — Knoten/Kanten/Volumen/Ordnung; kein `display`.
2. **Konfliktfreie Topologie** — Reroute/Merge/Phasenwahl VOR der Geometrie.
3. **MeanderGeometry** — XY-Polylinie, volle Amplitude, kein Gate.
4. **RiverProfile** — Höhe entlang Arc-Length, streng monoton.
5. **TerrainCarve** — folgt Geometry+Profile; Gelände passt sich an.
6. **WaterSurface** — flache Sohle/Spiegel, Union, Coverage-AA.
7. **Presentation** — `active`/Farbe/Breite nur Darstellung.

Invarianten: `uphillSegments = 0`; `crossings = 0` vor der Geometrie;
Sinuosität aktiv ≈ inaktiv; keine Amplitudenreduktion nach dem Schreiben;
eine Graph-/Geometry-/Profile-/Water-/Gate-Wahrheit.

Behalten: Seed/Hash, PAVA (als Min-Drop auf Arc-Length), Coverage-AA,
Falloff-Carve, Konfluenz-Union (Darstellung), Verify-Gerüst.
Verwerfen: `taperZone`/`CONFLUENCE_FLOOR`/`CONFLICT_FACTOR`, `display` als
Geometrie-Schalter, Legacy-`resolveAoiRivers`, zweiter `display=0`-Carve.

## 4. Migrationsplan (M0–M6, Flag `riverPipeline: legacy|v2`)

| # | Schritt | Akzeptanz |
|---|---|---|
| M0 | Instrumentierung (nur Metriken, keine Verhaltensänderung) | Baseline dokumentiert, Hashes unverändert |
| M1 | DrainageGraph ohne display-Geometrie | Geometrie-Hash stabil |
| M2 | Konfliktfreie Topologie (crossings=0 vor Meander) | crossings=0 vor Geometrie |
| M3 | MeanderGeometry (volle Amplitude, keine Taper/Conflicts) | aktive Sinuosität ≈ natürlich |
| M4 | Monotone Profile (Arc-Length) | uphill=0 strukturell |
| M5 | Carve aus Geometry+Profile; WaterSurface (Union/Coverage) | Bett folgt Mäander; keine Doppellinien |
| M6 | Cutover/Flag, Legacy entfernen, A/B-Hash-Gate | Vollsuite grün, Diff klein |

## 5. Offene Entscheidungen

- Ziel-Sinuositätsband, Min-Gefälle, Dichte-Schwellen (2–3 Alternativen an
  den Nutzer, bevor implementiert wird).
- Physical subset (stabil in der Topologie) vs. Vollnetz-Carve + View-Filter.
- App-Preset-Performance: `ruhig` 4,2 s akzeptiert (Bake-Budget 20 s+); 2-s-
  Ziel nur API-Default.

## 6. Offene Punkte — obsolet vs. weiter wichtig (Stand M0)

### Obsolet durch den Hydrologie-Neubau (M0–M6)

- Crossing-Gate/`resolveAoiRivers`/Legacy-Pfad und die zweite Crossing-Wahrheit.
- `display` als Geometrie-Schalter und der zweite `display=0`-Carve-Pass.
- `taperZone`/`CONFLUENCE_FLOOR`/`CONFLUENCE_CONFLICT_FACTOR`/Amplituden-Kaskade.
- Fluss-Regler `riverZone`, `riverCoreMin/Max`, `riverProfileDrop`,
  `riverNodeExclusion`, `riverGate` (UI-Cleanup in M6).
- Symptome „aktive Flüsse gerade", „Flüsse bergauf", „Kreuzungen trotz 0".

### Weiter wichtig (nach M6)

1. **D2/D3** Material- und Wasser-Tiles im Chunk (1-m-Ebene).
2. **W7** Chunk-Detailtrennung/Mikro-Relief in Shader statt Heightfield
   (Konturintervall 10 m ist mit W6 erledigt).
3. **Höhen in der Stadt** (`v4-city-heights.md`): Straßenprofil, Gebäude-
   Ebnung, gestaffelte Mauern, Mesh/Shader-Umbau.
4. **S4 Settlements**: Felder/Höfe, EW→Site-Größe (600×600-Deckel,
   Metropole 2.307/10.667), Dichte 30→50–70 %.
5. **Siedlungswachstum + Ziel-Spec** (Rank-Size-Verteilung) und
   **Chronik/History-API**.
6. **Performance** (optional): Struktur-Filter (Erosion 1,29 s, Sediment
   1,11 s, Cutoff 1,06 s); `ruhig` 4,2 s ist akzeptiert.
7. **Aufräumen**: A6/farm2-Legacy, `aoiCrossingCheck`-Altpfad, Doku-Drift.
8. **Refactoring** der großen Dateien (nach Terrain-Meilenstein); mit
   `river/core.js`/`river/profile.js` ist der Anfang gemacht.

## 7. N-Serie: Neubau in `poc/world-v2/` (aktiver Pfad)

Die M-Serie in `poc/world/river/` ist Referenz/überholt; produktiv ist der
Neubau in `poc/world-v2/` (max. 800 Zeilen/Datei, eine Wahrheit pro Konzept).

- **N1a** `terrain-core.js` (40 Z.): Wrapper reicht `mask`/`land`/
  `surfaceGrid`/`lakeGrid`/`lakeLevels` durch; Hashes `d83fd950`/`93d449fd`.
- **N1b** `hydrology.js`: 78.875 Knoten/77.233 Kanten, 6.986 Quellen, 1.642
  Auslässe, Strahler max. 7, `riverNet` 44.046 (57 %), Hash `ceaa5200`.
- **N2** `river/network.js` + `river/topology.js`: Ausdünnung 15.421 (20 %);
  node-aware Min-Distanz, keine Bypass-Chords; 512: 6 Reroutes,
  `removedVolume 13,894`, `crossings 0`, `topologyHash 358f8d5f`; 1024: 0
  Konflikte, `0823c37b`.
- **N3** `river/meander.js` (266 Z.): Sinuosität 1,292/1,337/1,432,
  `straightShare 0`, `selfIntersections 0`, Hash `44600973`/`2c77c12f`.
- **N4** `river/profile.js` + `river/carve.js`: monotones Profil (uphill 0),
  Vier-Zonen-Querschnitt (Bett/Bank/Aue/Talwand), **alle Breiten als
  Gesamtbreiten** (Radien = halbe Breite), Aue 69–207 m, gefälleabhängig per
  Invers-Potenz (Pearson r ≈ −0,81). Wall als normierte Gauss-Kurve
  (`k=3`, `wallWidth = max(8 m, 0,25·Auenbreite)`), kein Smoothstep. Carve misst
  Segmentdistanz mit entlang des Segments interpolierter Sohle. 512
  `profileHash db194a8e`, `carveHash 38b86dcb`; 1024 `e3755147`/`ac8ba056`;
  Seam 0, Bettfehler ≤ 0,00001 m.
- **N5** `river/water.js`: reine Union der Bänder, keine Pools/Stempel; flache
  Abschnitte ≤ 0,08 m, AA 2 px, eine Pegelwahrheit je Zelle (Coverage-Kante).
  Bandzellen/Coverage unverändert (46.208/0,8364; 105.461/0,8252); Hashes
  `5bec6ecb`/`d835a486` (Provenienz über den neuen Profil-Hash).
  `overlapMaxSpreadM` 78,7 m ist nur Diagnose fremder, im Raster
  überlappender Bänder; echte Knotennaht `nodeArmSpreadMaxM` 27,3 m an
  304/328 Knoten (N4b).
- **N6b** `detail.js`/`aoi.js`/`chunk.js`: 1-km²-Detail bei 1 m und 69-m-Chunks
  (3×3 = 207 m) aus Basisgelände + N4-Carve + N5-Wasser, **ohne zusätzliches
  Noise**; Chunk = 1:1-Crop, Überlappung/Seam 0. Verify-Fenster: Detail
  `b549dce8`, Carve `875b908f`, Water `402f3403`, AOI `e8886558`, Chunk
  `bd61d4a0`, 3×3 `32e56d8f`; Aue jetzt 95.709 m² statt 154.637 m² (Gesamtbreite),
  Wall 44.244 m². Bekannte 1-m-Grenzen: 69-m-Raster zeigt große Facetten;
  Distanzfeld-Wall kann medial-axis-Kämme zeigen (kein Noise als Kaschierung).

- **N6a** Hauptansicht: `poc/world-v2/index.html` + `render.js`/`ui.js`, 71×71
  km bei 1024² (69 m/px), Höhenfarbe + Hillshade + Wasser; `RENDER_OK`,
  `W2_VIEW_OK`, Screenshots `shots/w2_main_512/1024.png`; Render-Hash 512
  `cd5676f1` (Hillshade auflösungsunabhängig), 1024 unverändert `c3ff4486`.

Offen / als Nächstes:

- **N6c** UI: Hauptansicht 71×71 km, Detail 1 km² bei 1 m, Chunk 3×3 (207 m)
  bei 1 m; Haupt- + Phasenbalken (Terrain async über
  `buildTerrainCoreAsync`); Seen als Wasser (lakeGrid/lakeLevels, 69-m-Ufer);
  Screenshots/Headless.
- **N4b optional/verschoben**: 326/353 Kanten (2 %) sind nicht monoton, max.
  27,3 m, überwiegend an See-Auslässen. Eine globale Monotonie-Relaxation
  (downstream-first `h[u] = max(h[u], h[v]+minDrop)`) würde Knoten um bis zu
  75 m anheben (512) — zu invasiv ohne eigene Seen-/Routing-Korrektur. Bis
  dahin sind die 304–328 Knotennähte als nicht modellierte Wasserfälle
  dokumentiert.
- Kreuzungen der vollen Mäandergeometrie sind noch nicht separat geprüft (N2
  prüft nur Chords).

## R1/R2/R3: RiverNet vollstaendig, Skalen getrennt, echte Groessen (2026-11-29)

- R1/R2: Die globale Aue-Overlap-Bereinigung ist standardmaessig aus
  (`pruneAueOverlaps: false`). `river/profile.js` behaelt `aueOverlapScan` als
  Export; `edges`, `profileHash` und alle Metriken laufen ueber die volle
  N2/N3-Kante (Seed 7, 512/1024: 14.995/14.958 retained, removed 0,
  overlapPairsBefore 0). Die Bereinigung sitzt lokal im 1-m-AOI
  (`pruneAueOverlapsLocal`) und skaliert nur die Aue (`floodplainWidth`)
  ueberlappender, nachrangiger Kanten; Wasser, Bank und Tiefe bleiben
  unveraendert. `verify_n4` hat kein globales Aue-Gate mehr, `verify_detail`
  prueft `aueOverlapScan == 0` auf 1 m (gemessen 0, minClearance 1,0 m).
- R3: `floodplainFactorMin/Max = 5/10`, `width = floodplainWidth/factor`,
  Aue damit 69-207 m = 5-10x Wasser (aueTotal/waterWidth Median 7,76, P10/P90 6,76/8,35); Wassertiefe 0,2-1 / 1-2 / 2-4 m
  (Bach/klein/mittel). Gemessen Seed 7: width 8,14-39,77 m (512) /
  8,15-40,23 m (1024), depth 0,87-3,75/0,87-3,83 m, floodplain 70-207 m,
  Pearson slope/width -0,807/-0,804. `maxDeltaMeters` (Carve Cut)
  45,92/41,71 m liegt an seltenen Gorge-Kanten; der Normalfall bleibt bei
  2-4 m.
- Hauptbild: `verify_render` baut alle 14.995 Fluesse (waterPixels 45.456 bei
  512), keine trockenen RiverNet-Taeler. Die Aue wird nur im 1-m-Detail
  aufgeloest; im 69-m-Bild ist sie 1-3 px. Der N4-Ribbon bleibt aktiv; im
  69-m-Hauptbild gibt es keine Streifen-Gate-Aenderung.
- Abweichungen: `verify_n4` braucht mit allen Kanten 35,3 s (Carve von
  14.995/14.958 Ribbons; 512 Carve 3,6 s, 1024 3,9 s) und meldet
  `quick-check under 30s` als carve-bedingten Fail. `verify_detail` meldet
  weiterhin `CARVE_FAIL 2` (Aue-/Bank-Ordnung Richtung 0, downstream) sowie
  eine window-bedingte Height-Differenz von 1,7e-6 m (Toleranz jetzt 1e-5).

## N6e: 1-m-Water-Layer + Material + Chunk-View (2026-11-29)

- `detail.js` gibt zusaetzlich `waterLayer` aus: `waterLevel` (m, N5 +
  See-/Meeresspiegel), `waterCoverage` (`max(N5, waterMask)`), `waterDepth`
  (`max(0, level-bed)`, Wasser-Minimum 0,05 m), `flow` und `material`
  (`Uint8Array`). Height bleibt Bett/Bank/Aue; RiverNet/Carve/Water-Rechnung
  unveraendert.
- Material-IDs: `0 grass, 1 dirt, 2 rock, 3 sand, 4 mud, 5 gravel, 6 snow,
  7 water`; Wasser ab `coverage >= 0.5`. `render.js` zeichnet Wasser als
  flache Tile (Tiefenfarbe, kein Hillshade), Seen/Meer aus dem Layer, Ufer
  geblendet; `ui.js`/`index.html` haben den Umschalter Material/Height/Water.
- AOI 1000x1000 bei 1 m; Chunk 69x69 und 3x3-Fenster 207x207 als 1:1-Crop
  fuer height/zone/waterLevel/coverage/depth/flow/material.
- Gemessen Seed 7, 1024: `detailHash 703c22e9`, `layerHash 2beff2f9`,
  `aoiHash 68d6475d`, Chunk `5b93e804`, Window `4d0a0476`; 34.893
  Wasserzellen, Material `grass 576419/dirt 60556/rock 12375/sand 265369/
  mud 49539/gravel 849/snow 0/water 34893`; AOI 968 ms, Chunk 18 ms.
  Overlap height 6,0e-7/1,7e-6, coverage/band/level 0, Depth max 4,5e-5 m,
  Material 15/342 Zellen (Klassifikationskante). `verify_render` RENDER_OK.
- Screenshots: `poc/world-v2/shots/w2_merged_detail_1km.png` und
  `w2_merged_chunks_3x3.png`.

## R4: POC-Cross-Section in N4/N6b (2026-11-29)

- `poc/world-v2/river/carve.js` ist auf das ribbon-lab-`targetAt`-Modell
  umgestellt: pro Zelle laterale Distanz zum naechsten Centerline-Segment,
  kontinuierliche Querschnittsfunktion statt gesweeptem Mesh. Kanal/Bank
  cut-first `min(base, W-depth)`, Bank linear, Aue-Trend aus
  `floodplainGrade`, lokales Levee/Backswamp innerhalb `bankOuter..aueOuter`,
  SoftCaps nur Aue (`Cmax 3.5 m`, `Fmax 0.7 m`), Wall/Falloff C² auf Basis.
- Damit entfallen Normal-/Ribbon-Fehler; Mehrfach-Edges ueber naechste Distanz
  mit 0.75-px-Union und Breiten-Max.
- `verify_n4` `N4_OK` (orderBad 0, fBad 0, max 0.001 m; Kink-Ring 0.200 m
  Levee, Arm-Wall-Step 0.0666 m; 512/1024 Carve 595-822 ms, gesamt ~21 s).
  `verify_detail` `N6B_OK`: echte Normale-Cross-Section
  `bed 42.413 < bank 42.437 < flood 42.789 < wall 50.557 m`, `CARVE_FAIL`
  entfaellt; AOI 1 km² 752-805 ms; A/B 7.9e-7 m, A/C 4.8e-6 m; Chunk 1:1,
  Aue-Overlap 0. `verify_n5` `N5_OK`, `verify_render` `RENDER_OK`.
- Shots `w2_merged_detail_1km.png`/`w2_merged_chunks_3x3.png` geprueft:
  keine Ufer-Finnen, Aue/Levee/Backswamp, Wasser-Tiles, durchgehende
  Chunk-Grenzen. Offen: 69-m-Raster blockig; N4-Synthetik toleriert 0.2 m
  Wall-Abfall zur tieferen Basis.
