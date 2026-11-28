# V4 Terrain — Aktueller Stand, Probleme, Fahrplan

Stand: 2026-11-28 (nach W1b/W2/W3/W4/W5 und externen Reviews).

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
