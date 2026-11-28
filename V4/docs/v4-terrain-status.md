# V4 Terrain — Aktueller Stand, Probleme, Fahrplan

Stand: 2026-11-28. Ergänzt `v4-world-tiles-aoi.md`, `v4-terrain-ai-prompt.md`,
`v4-city-heights.md`.

## 1. Fertig und akzeptiert

- Welt/Gelände: Kontinent (Step 1c), Poisson/Delaunay-Nodes (Step 2),
  dandrino-Flussnetz + Erosion (Step 3), Klima/Biome/Vegetation.
- AOI-Kette: AOI 1 km (1024² à 1 m), Struktur (fBm/Ridge/Valley/Warp,
  biomabhängig), Erosion/Talus/Deposition/Glättung, Cutoff 12 m,
  Mäander mit Konfluenzzonen, Falloff-Carve, monotones Profil, flache
  Wasserfläche (Sohle = Spiegel, `waterElevation`, Tiefe 0,4·w^0,65).
- Chunk: 1:1 aus AOI (`aoi-copy-1m`), Material-IDs, Wasserband mit
  Mindestbreite/Coverage-AA, Kreuzungs-Gate (punktbezogene Knotenausnahme).
- Tests: `verify_step1/2/3`, `verify_landscape`, `verify_climate`,
  `verify_aoi` (AOI_OK), `debug_crossing.js`; alle deterministisch, kein BOM.

## 2. Aktuelle Probleme (priorisiert)

1. **Wasserband-Restfehler**: AA-Spanne nur 1 px, binärer Band-Flip,
   künstliche Mindestbreite 1,5 px → Sägezahn/1-px-Ränder; Konfluenz ohne
   echten Union-Schritt → Doppellinien.
2. **Performance-Regression**: Default-AOI 1024² ~5,8 s (vorher ~1,7 s)
   durch zweiten vollen Carve-Pass für `display=0`-Flüsse in
   `buildRiverFieldsProfile`.
3. **AOI-Struktur**: Ridge 150 m, Valley 190 m, Warp 320 m, Billow 360 m
   überlappen im selben 150–320-m-Band (Lacunarity 2) → amorphe Blobs.
4. **Hillshade/Konturen**: Normalen aus nur Radius 1/4-Box-Blur, Konturen aus
   Rohfeld → Banding/zappelnde 5-m-Linien.
5. **Gerade Flussstücke**: Konfluenz-Floor 0,30–0,35 + Konfliktfaktor
   0,6/0,08 über mehrere Segmente.
6. **Fluss-Hierarchie/-breite**: sichtbar ~11 % global, lokal bis 37 %;
   Breiten 1–20 m; für 71-km-Insel teils zu viel Wasser.
7. **Chunk-Detail**: erbt AOI-Mikrodetail; Konturintervall 5 m zu fein.
8. **Doku-/Wahrheits-Duplikate**: alter `aoiCrossingCheck` (Ganz-Paar-Skip),
   neutraler Quellgate mit alter Regel.

## 3. Fahrplan (kleine Schritte, je Abnahme)

| # | Schritt | Inhalt | Prüfung |
|---|---|---|---|
| W2 | Konfluenz-Union (läuft) | Wasserbänder am Knoten zu einer Fläche; gleiche Spiegelhöhe | keine Doppellinien, verbunden, Höhendiff 0 |
| W3 | Performance | zweiter Carve-Pass → BFS-Mark, segmentweises `reach`, `sqrt` raus, `nodeHeight` Float32Array | 1024² < 2 s, `buildHash` identisch |
| W1b | Wasser-AA | `aaSpan` 1→2 px, smoothstep, Min-Breite 1,0 px | keine 1-px-Kanten, Konnektivität |
| W6 | Hillshade/Konturen | Normalen aus `shadeBase` (σ 6–12), Konturen aus Radius-2-Feld, Chunk 1:1 | Banding-Metrik sinkt |
| W4 | Struktur-Bänder | Ridge/Valley/Warp/Lacunarity trennen (Parameter-Entscheidung, 2–3 Alternativen) | getrennte Band-Energie |
| W5 | Fluss-Hierarchie | sichtbar 4,5–8 %, Breiten 1–2/2–4/4–10/10–25 m, Tiefe 0,4·w^0,65 | wenige klare Flüsse |
| W7 | Chunk-Detail | nur ≥8–10 m ins Heightfield, Mikro in Shader; Konturen 10–25 m | ruhiger Chunk |
| W8 | Aufräumen | alter Crossing-Check + neutraler Quellgate auf punktbezogene Regel | nur eine Wahrheit |

## 4. Danach

- D2/D3 (Material-/Wasser-Tiles), Höhen in der Stadt (`v4-city-heights.md`),
  Siedlungswachstum (Ziel-Spec + Simulation), Historie/API.

## 5. Offene Entscheidungen (Nutzer)

- W4-Frequenzbänder: welche Makro-/Meso-Wellenlängen (2–3 Alternativen).
- Flussdichte-Zielbild: wie viele sichtbare Flüsse pro Nation.
- Wasser: flache Sohle (aktuell) vs. separates Spiegelband (langfristig).
- Konturintervall im Chunk (10 vs. 25 m).
