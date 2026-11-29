# V4 Terrain — Neubau (v2-only) — Architektur & Fahrplan

Status: beschlossen 2026-11-28 nach externem Gegencheck (Grok, DeepSeek,
Copilot). Kein Code vor Freigabe der Etappen-Briefings.

## 1. Motivation

Der alte Terrain-POC hat zu viele parallele Wahrheiten (Legacy/v2, AOI/Chunk,
display als Geometrie, nachträgliche Amplituden-Gates). Symptome: aktive
Flüsse gerade, „meander bergauf", leere Betten, Kreuzungen trotz 0. Deshalb
Neubau **nur des Terrain-POCs** in einem neuen Ordner (`poc/world-v2/`),
v2-only; Welt-/Klima-/Nodes-/Asset-Basis und Siedlungen bleiben.

## 2. Grundregeln (gelten für alle V4-Dateien)

- **Max. 800 Zeilen pro Datei**, Split nach Aufgabe.
- **Ein Modul = ein Datenmodell + eine Invariante** (nicht „eine Datei").
- Keine Parallelpfade, keine Legacy-Fallbacks in der Produktion.
- Kein `active`/`display` in Geometrie, Profil oder Carve.
- Keine Amplitudenreduktion nach der Geometrie (Konflikte topologisch).
- Stabile River-/Node-IDs ab N1 (Siedlungen, Historie, Savegames).
- Determinismus: Seed, kein `Math.random`/`Date`; `buildHash` bit-identisch.
- UTF-8 ohne BOM, keine Kommentare, keine Libraries, kein Build.

## 3. Module (≤800 Zeilen)

| Modul | Rolle |
|---|---|
| `terrain-core` | Kontinent, Höhen, strukturierte Erosion, Seen (dandrino) |
| `hydrology` | Routing (D8/Priority-Flood), Akkumulation, Ordnung, Volumen, Quellen → `drainageNet` |
| `river/network` | Ausgedünntes `riverNet`: Sources/Orders/Volume/IDs/Graph |
| `river/topology` | Konflikte VOR der Geometrie (Reroute/Merge/Phasenwahl) |
| `river/meander` | XY-Mäander, volle Amplitude, Phase/Seite aus Seed |
| `river/profile` | Höhe entlang Arc-Length, streng monoton (einzige Höhenquelle) |
| `river/carve` | Falloff-Pinsel (Kernbett scharf, Ufer mittel, Aue weich) |
| `river/water` | Flache Sohle/Spiegel, Union, Coverage-AA |
| `contract` | Typen, `buildHash`/`deriveHash`, Invarianten-Asserts |
| `aoi` | 1-km-Fenster: sampelt/clippt globales Modell (read-only) |
| `chunk` | 1:1-Projektion aus AOI, keine Flusslogik |
| `render` | Hillshade/Konturen aus gefiltertem Feld, Höhenfarben |
| `ui` | Presets/Slider, nur relevante Regler |
| `verify/*` | Pro Modul + Integration (kein Subsystem) |

## 4. Invarianten

1. **Eine Hydrologie-Basis**: dandrino-Routing + Akkumulation; Quellen/Ausdünnung
   über Schwellen, nicht über `display`.
2. **Reihenfolge erzwungen**: network → topology → meander → profile → carve →
   water. Keine spätere Phase schreibt eine frühere.
3. **Profil = einzige Höhenquelle**; Carve senkt das Gelände entlang der
   Arc-Length (Falloff-Pinsel), Konturen folgen dem Fluss.
4. **AOI/Chunk read-only**: Fluss bleibt analytisch (Polyline + Profil);
   kein globales Flussraster, das gesampelt wird.
5. **Darstellung getrennt**: `active` nur in Render/UI.
6. **Nahtfreiheit by construction**: Carve-Halo ≥ Falloff-Radius, identische
   Sample-Funktion/Quantisierung.

## 5. Parameter-Entscheidungen (Default)

- Quellen: Score `moisture · f(elevation) · concavity` + Akkumulations-Schwelle;
  keine harte Quellenzahl, Anzahl ist Folge (Post-Check: je Nation mind. ein
  schiffbarer Fluss).
- Ausdünnung: Strahler-Ordnung + Volumen; sichtbare Dichte im Zielkorridor
  (4,5–8 %), per Nutzer-Entscheidung justierbar.
- Breite/Tiefe: `width = k·Q^a`, Tiefe `0.4·w^0.65` als Referenz.
- Carve: Default 2 Chunks (138 m), 3 (207 m) als Preset für Hauptflüsse/
  Gebirge; Kernbett scharf, Ufer 10–60 m, Aue weich mit hartem Cutoff.
- Falloff-Radius/Falloff-Stärke: anhand visueller Wirkung justieren.

## 6. Etappen N0–N6 (je visuell abgenommen)

| # | Lieferung | Abnahme |
|---|---|---|
| N0 | Grüner Commit, Referenz-Hashes, Invarianten-Runner | Baseline, Bisect möglich |
| N1 | `terrain-core` + `hydrology` | Hash stabil; keine Senken außer Seen; Küste 100 %; Strahler im Zielband; Build-Zeit |
| N2 | `river/network` + `topology` | crossings=0 vor Meander; Ausdünnung im Ziel; stabile IDs |
| N3 | `meander` | `straightShare` klein; Sinuosität aktiv ≈ natürlich; Hash stabil |
| N4 | `profile` + `carve` | `uphill=0` strukturell; Bett monoton; Konturen folgen; Naht 0 |
| N5 | `water` + Darstellungstrennung | gleiche Geometrie aktiv/inaktiv; keine Doppellinien; AOI-Überlappung ≤ ε |
| N6 | `aoi` + `chunk` 1:1 + `render/ui` | Chunk bit-identisch zum AOI-Fenster; Seam < 1e-4; Vollsuite grün |

Zusätzliche Tests: AOI A/B/C überlappen denselben Fluss → Width/Depth/WaterLevel/
Coverage/Carve innerhalb ε; Performance als Median/INFO, harte Gates nur für
Korrektheit.

## 7. Behalten / Verwerfen

Behalten: dandrino-Terrain (Höhe/Erosion/Seen/Routing), Klima/Biome,
Poisson/Delaunay, Seed/Hash, Coverage-AA, Isotonic als Bibliothek,
Props/Assets, Verify-Gerüst.

Verwerfen: `taperZone`/Konfluenz-Floor/Conflict-Factor/Amplituden-Kaskade,
`display` als Geometrie-Schalter, zweiter `display=0`-Carve-Pass, Legacy-
`resolveAoiRivers`, zwei Crossing-Checks, lokale Chunk-Flusslogik.

## 8. Siedlungen (nicht vergessen)

Der Terrain-Neubau liefert die Grundlage für den großen Siedlungsblock
(`v4-settlements-growth.md`): 1-m-Höhenautorität, Hangneigung/Normalen,
Wasser-Maske/Ufer/Tiefe, Biom/Feuchte/Fruchtbarkeit, Bauplatz-Score,
stabile IDs, flache Flussauen. Die Stadt liest nur (Overlay), koppelt nicht
zurück ins Terrain.
