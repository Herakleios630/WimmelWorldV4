# ADR 0007 — Weltmaßstab, Chunks und Reisezeiten

Status: entschieden, 2026-11-09

## Entscheidung

- 1 Tile entspricht **3 x 3 m**. Fantasy-/Mittelalter-Maßstab.
- Darstellung: **8 × 8 px** pro Tile, integer-scaled, crisp Pixel-Art.
- Welt: **4096 x 4096 Tiles** (12.288 x 12.288 km).
- Chunk: **32 × 32 Tiles**; die Welt besteht aus 16.384 Chunks.
- Ein großer zusammenhängender Kontinent mit Küste und wenigen Biomen.
- Siedlungen werden deterministisch aus Seed und Regeln platziert. Stadtradius 72 Tiles (216 m), Dorfradius 30 Tiles (90 m); feste Testseeds werden eingefroren.
  Jedes Wohnhaus muss über das Straßennetz
  erreichbar sein; V1 war hier nur best-effort.
- Gebäude-Footprints blockieren automatisch; der Occupancy-/Road-Index ist
  abgeleitet und wird nicht als duplizierte Blocked-Tile-Liste gespeichert.
- Terrain/Walkability werden **chunk-lazy** aus `(seed, chunk_x, chunk_y)`
  deterministisch materialisiert; es gibt kein Vollbacken der 4096²-Welt.
- Siedlungen, Gebäude, Straßen, Ressourcen und Agenten bleiben **globale
  logische Weltobjekte** und existieren unabhängig von geladenen Chunks.
- Chunks sind abgeleitete Daten: Terrain, Walkability, Objektbuckets und
  Rendering-Cache. Sie sind nie autoritativ.
- Simulation wird nicht nach Kameranähe gefiltert: Agenten und Events laufen
  unabhängig von Darstellung und Chunk-Ladung weiter. Benötigt eine Simulation
  einen fernen Chunk, wird er logisch materialisiert.
- Chunking betrifft Rendering, Bake-, Pfad- und Objekt-Ladevorgänge, nicht die
  logische Existenz von Weltobjekten.
- Speicherung: Seed + autoritative Änderungen/Objekte; unveränderte Chunks
  werden nicht gespeichert.

## Reisekalibrierung

Fußgeschwindigkeit: 1,2 m/s. Bei 3 m/Tile entspricht eine Strecke von
2.160 m etwa 720 Tiles (30 Sim-Minuten).

- Nachbardorf: ca. **300-600 Tiles** (0,9-1,8 km).
- Stadt: ca. **1.200-2.400 Tiles** (3,6-7,2 km).
- Die 4096x4096-Welt ist 12.288 km breit und damit für mittelalterliche
  Regionalreisen geeignet; sehr weite 2-4-Stunden-Märsche wären eine spätere
  Skalierungsentscheidung.

Die Welt bleibt endlich, speicherbar und deterministisch testbar.
## Folgen

- Pfadfindung darf nicht als vollständiger 16,8-Mio.-Tile-A*-Scan über die
  gesamte Welt laufen; lokale Suche und Fernrouting/RoadGraph werden getrennt
  geplant.
- Rendering braucht Chunk-Sichtbarkeit und Chunk-Baking; keine Simulation-LOD.
- Weltgenerierung und Save-Vertrag müssen Seed, Chunk-Versionen und
  Änderungen getrennt halten.
- 8 px sind der verbindliche Render-Maßstab; Kamera-Zoom skaliert ganzzahlig
  oder mit klar sichtbarem Pixelraster.
