# V4 Master-Plan

Status: Plan; M0 erledigt (Pin `v3-pin-v4`, Option A entschieden). Keine Implementierung.
Bezug: V3 (`../../V3`), POC (`../../poc/housekit`), Entscheidungen `v4-decisions.md`.

## 1. Ausgangslage

V3 ist nicht an der Simulation gescheitert, sondern an Verhältnis und
Parallelität. Messwerte aus dem V3-Stand vom 2026-11-25:

| Bereich | Dateien | Zeilen |
|---|---:|---:|
| `V3/src/` gesamt | 242 | 63.480 |
| davon `src/worldgen/` | 74 | **45.859 (72 %)** |
| davon `worldgen/local` | – | 24.372 |
| davon `worldgen/render` | – | 18.801 |
| Agenten + Entscheidungen + Wirtschaft + Politik | – | **5.535** |
| Tests (nur `.gd`) | 386 | 40.115 |

Weitere Befunde:

- **Fünf parallele Siedlungsgeneratoren**: `town_generator`/`town_graph_planner`
  (Produktionspfad), `wg3f_phase3_planner`, `wg3g_settlement_planner` +
  `wg3g_stage3a`, `wg3g_hv_v1_planner` (plus je eigener Renderer).
- **13 Dateien über 1.000 Zeilen**, größte `town_graph_planner.gd` mit 4.639;
  die eigene Regel „keine Datei > 1.000 Zeilen" ist dauerhaft verletzt.
- **Kein grüner Stand**: 90 modifizierte Dateien, wg3g-Familie untracked,
  abgebrochene WIP-Tags (`wg3c1-wip`, `wg3e-wip`, `wg3f-phase3-aborted`).
- **Zielkonflikt Stadtform**: D-83 „kein Raster", D-128/D-138/D-146
  Treppenstraßen und organische Kurven stehen gegen den Grid-Wunsch.
- **Überbestimmte Abnahme**: globale Frontabdeckung über alle Straßenkanten
  (Kleinstadt 708 von 3.480) ist konstruktiv unerfüllbar; Blockbänder
  400–1200 Tiles, 7–12 Blöcke, „nicht gelockert".
- **Leere Städte**: WG3g Dorf ~2,3 %, HV v1 Kleinstadt ~2,2 % der 512²-Fläche
  bebaut, weil der Footprint ein festes Fenster ist und nicht aus dem
  Hausbedarf folgt.
- **Performance ist nicht das Problem**: 12,4–12,5 µs/Event, 144,5 Events/Frame,
  Sim p95 ~2,4 ms, Save 5,8 MB / ~40 ms. Teuer sind Stadtbuild
  (0,67–1,17 s), ungecachter Fit-Index (2,2 s vs. 32 ms) und der 100k-Marker
  (36,6 ms/Pass).
- **Art-Mismatch**: Bake hat Häuser 4×5/5×6/6×7; der HV-Generator sucht
  hart 4×8-Reihenhäuser mit Parzellentiefe 14–22.

## 2. Ziel

Ein kleines, sichtbares, deterministisches Stadtbild, das die Referenzoptik
(`Inspiration/ARt/Stadtplan`) trifft:

- orthogonale Stadt mit quadratischem Kachelraster,
- Häuser achsenparallel, freistehend mit Garten, einzelne Reihenhäuser,
- große, korrekt konstruierte Dächer (2,5D, Kabinett-Projektion),
- Stadt füllt die Hülle; Mauer als Hülle, H/V mit Ecktürmen,
- modulares Haus-Kit mit Paletten-Pool,
- 3D-Blockout nur als Geometriequelle, Pixelart bleibt 1:1 gezeichnet,
- Handmal-Override später granular möglich.

## 3. Scope

**In V4 neu:**
- `worldgen/local` (Grid-City-Generator),
- `worldgen/render` (2,5D-Projektion, Y-Sort, Okklusion, Cutaway),
- Art-Pipeline (Index-Atlas, Paletten-LUT, Element-Bake, Masken),
- Kamera/View/Input für das neue Rendering,
- Modul-Tests, Goldens, KPIs.

**Aus V3 unverändert übernommen:**
- `kernel` (Scheduler, RNG-Streams, Hash),
- `agents` (Store, Lifecycle, Needs, Bewegung),
- `decisions`, `economy`, `politics`, `chronicle`, `persistence`,
- `world`/`worldgen/macro` (Terrain),
- `navigation`,
- Determinismus- und Save-Vertrag,
- Performance-Harness (G5a) als Messwerkzeug.

**Nicht in V4:**
- neue Gameplay-Systeme, neue Needs, neue Wirtschaft,
- 100k-Umbau, LOD, Teleportation, übersprungene Events,
- isometrisches Raster (bewusst verworfen, siehe D4-010),
- Downsampling von 3D-Renders als Endart (verworfen, D4-011).

## 4. V4-Verhältnis zu V3 (entschieden: A)

| Option | Vorgehen | Vorteil | Nachteil |
|---|---|---|---|
| **A** | Neuer Ordner `V4/`, Simulationskern aus V3 am Pin kopieren, Weltgen/Art/Render neu | klarer Schnitt, kleine Suite, keine Altlasten | Kopie muss per Paritätstest abgesichert werden |
| **B** | V4 als Branch im V3-Repo, Weltgen/Render ersetzen | Git-Historie, vorhandene Tests | erbt 386 Szenen, Monolithen, überbestimmte Gates |
| **C** | V4 als dünne Schicht, die V3-Module importiert | kein Kopieren | Godot-`res://`-Grenzen, unsaubere Kopplung |

Empfehlung: **A**, mit einem Parity-Test (gleicher Seed → gleiche Makro-Welt,
gleiche Event-Hashes im Simulationskern) und einer klaren Liste der kopierten
Dateien samt Hashes.

Entschieden am 2026-11-25: **Option A**. Der Simulationskern wird aus
`v3-pin-v4` (Commit `0d97fc0c9e2b1e9b5b15c4d7aa695068771835df`, clean tree)
kopiert; Details und Tree-Hashes in `v4-pin.md`.

## 5. Meilensteine

| Stufe | Inhalt | Abnahme |
|---|---|---|
| **M0** | Diese Dokumentation, V3 pinnen, V4-Struktur beschließen | Pin-Hash im README, Option A entschieden |
| **M1** | Art-Beweis: ein 6×6-Haus als Blockout → Shear → Masken → Painter | 1 PNG, 36 px Wand, 7,5 px Fernschräge, 2,25 Tiles Okklusion, 132 px Sprite, 4 Ansichten |
| **M2** | Kit: 4 Bauweisen, 3 Fronten/Größe, 4 Dachformen, 2 Geschosse, 12 Paletten, Höfe, Reihenhaus-Naht | Kontaktbogen, 0 offene Slots, Paletten stress test |
| **M3** | Grid-City-Generator: Lattice, Blöcke, Parzellen, Mauer, Platz, POIs | 1 Stadt-PNG, 100 % Parzellenfront per Konstruktion, 3–6 Straßen-Tiles/Haus, 0 diagonale Wände innen, Build < 100 ms |
| **M4** | V4-Integration: Render-Batch, Y-Sort, Okklusionsband, Cutaway, Save/Load des Plans | 3 Läufe gleicher Hash, Draws ≤ 3, Sim-Parität zu V3 |
| **M5** | Hand-Override: Graustufen-/Index-Templates, `hand/`-Priorität, Validator | ein handgemaltes Modul im Set, Report hand vs. generated |
| **M6** | Sonderbauten: Burg, Kirche, Rathaus als Blockouts | 1 PNG, gleiche Pipeline, Atlas-Budget geprüft |

Reihenfolge bewusst: **erst Art (M1–M2), dann Stadt (M3), dann V4-Code (M4)**.
Der Nutzer will erst ein halbwegs gutes generiertes Bild, bevor die neue
Version gebaut wird.

M0 ist am 2026-11-25 erledigt: Pin `v3-pin-v4`, Option A entschieden,
Pin-Details in `v4-pin.md`.

## 6. Abnahmeregeln (aus V3 übernommen und verschärft)

- Pro Stufe: **1 PNG, 1 Hash über zwei Läufe, ≤ 5 Kennzahlen**, kein „OPEN".
- Keine globale Frontabdeckung über alle Straßenkanten; stattdessen
  Parzellenfront (bedeckt/gesamt) und Straßen-Tiles pro Haus (Band 3–6).
- Budgets einmal versionieren, nicht pro Stufe erhöhen.
- Determinismus: kein `randf`, kein `Time`, keine Iterationsreihenfolge aus
  Dictionaries ohne Sortierung; Hash über Plan, Art, Events.
- Kein LOD, keine Sichtbarkeitsfilter, keine übersprungenen Events.
- M2 und M3 bleiben getrennte Abnahmespuren.

## 7. Risiken

1. **Art-Cleanup frisst den Zeitgewinn**, wenn 3D-Renders downsampelt werden
   → deshalb Masken + 1:1-Painter.
2. **Shear-Reihenfolge** (erst Rotation, dann Shear) und Pixel-Alignment.
3. **Blender-Determinismus** (kein AA, kein Sampling) und Offline-Commit der
   Render-Ausgaben.
4. **Kopie des Simulationskerns driftet** → Parity-Test und Datei-Hashes.
5. **Atlas-Explosion** bei Sonderbauten → eigene Seiten, Budget pro Bau.
6. **Scope-Rückfall** in alte Muster (neue Generatorvariante statt einer
   Pipeline) → Attic-Regel und Ein-Pipeline-Regel.

## 8. Arbeitsweise

- Ein Produktionspfad. Alte Generatoren kommen nach `attic/` (bleiben in Git).
- Dateien ≤ 1.000 Zeilen, Module ≤ ~450 Zeilen.
- Eine Suite pro Modul (< 10 s), schwere Läufe getrennt.
- Keine stillen Balance-/Fidelity-/Designentscheidungen in Subagenten.
- Messen vor/nach mit identischem Seed, Last und Warmlauf.
