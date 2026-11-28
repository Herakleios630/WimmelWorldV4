# V2 View

Minimale View-/Snapshot-Trennung (V2-701) plus sichtbarer 8-px-Chunk-Renderer
(V2-902b). Alle Darstellung liest ausschliesslich abgeleitete Views/Chunks und
veraendert niemals den Simulationszustand. Der Renderer ist eine reine
`Node2D`-View ohne Simulationsschritte, ohne Events, ohne RNG und ohne
Clock-/Scheduler-Aufrufe.

## Bausteine

- `view_camera.gd` (`ViewCamera`, `RefCounted`): reine Praesentationskamera mit
  `center`, `zoom` und `viewport_size`. Alle Setter validieren ihre Eingaben und
  liefern bei ungueltigen Werten `false` ohne Aenderung. `visible_world_rect()`
  ist ausschliesslich abgeleitet (`viewport_size / zoom`, zentriert auf
  `center`).
- `simulation_view.gd` (`SimulationView`, `RefCounted`): Konstruktor erhaelt
  einen **Snapshot-State** (`Dictionary`, z. B. `runtime.get_state()`), nicht die
  lebende Runtime. Agenten-IDs, Positionen, Aktivitaet und das optionale
  `hidden`-Metadatenflag werden beim Konstruieren in unveraenderliche
  View-Records kopiert. Spaetere Mutation des Aufrufer-Snapshots beeinflusst die
  View nicht.
- Optionaler Weltabschnitt (V2-902): Aus `snapshot["world"]` werden `width`,
  `height`, `walkable`, `buildings`, `resources` und `roads` kopiert.
  `world_width()`, `world_height()` und `world_is_walkable(tile)` lesen die
  kopierte Karte. `buildings()`, `resources()` und `roads()` liefern tiefe
  Kopien der Store-Records mit dem Store-ID-Feld `id`, aufsteigend nach ID
  sortiert. `visible_buildings(camera)` und `visible_resources(camera)` filtern
  diese Records ueber `camera.visible_world_rect()`; Positionsfelder werden als
  Weltpunkte (`Vector2` oder `Vector2i`) interpretiert. Ohne gueltigen
  Weltabschnitt bleiben die Getter leer bzw. liefern `0`/`false`.
- `terrain_palette.gd` (`RefCounted`, statische Helfer, V2-902b): prozedurale
  Biome-/Tile-Farben und kleine deterministische Pixelmuster. `base_color`,
  `minimap_color`, `tile_color`, `detail_count`, `detail_rect` und
  `detail_color` haengen ausschliesslich von Biom und Tile-Koordinate ab.
  `coord_hash` ist ein expliziter Integer-Hash; kein RNG, keine Clock.
- `terrain_tile_atlas.gd` (`RefCounted`, V2-902b): prozeduraler Tile-Atlas mit
  **5 Biomen × 3 Varianten**, je 8 × 8 px. Layout ist **24 × 40 px**
  (3 Spalten = Varianten, 5 Zeilen = Biome). `variant_for(biome, tx, ty)` waehlt
  die Variante deterministisch per Integer-Hash (0..2), `source_rect()` liefert
  das Atlasrechteck, `image()` eine defensive Kopie und `texture()` die geteilte,
  nach dem Aufbau unveraenderliche Atlastextur. Keine Assets, kein RNG, keine
  Clock.
- `chunk_terrain_view.gd` (`Node2D`, V2-902b): sichtbarer 8-px-Renderer. Die
  Kamera liegt in Tile-Koordinaten (Zentrum Weltmitte, Default-Zoom 0.5 =
  4 px/Tile; Stufen 0.25/0.5/1/2/3/4). `visible_tile_rect()`,
  `visible_chunk_range()` und `draw_chunk_range()` berechnen den sichtbaren
  Bereich und Ring 1 aus der Kamera. Jeder Chunk wird als `ImageTexture`
  mit zoomabhaengiger Chunk-LOD gebacken: L0 256 x 256 (8 px/Tile, Zoom >= 1),
  L1 128 x 128 (4 px/Tile, Zoom 0.5), L2 64 x 64 (2 px/Tile, Zoom 0.25) und
  L3 32 x 32 (1 px/Tile). Der Bake **blittet nur Atlaskacheln der jeweiligen
  Aufloesung** in die Chunk-Image. Die Cachekapazitaet
  (`texture_cache_capacity()`) waechst dynamisch mindestens auf die Draw-Range
  (sichtbare Chunks + Ring 1), beginnt bei 256 und ist hart auf **2048**
  Texturen begrenzt. Bei einem LOD-Wechsel wird der bisherige Texturcache
  als LOD-Backup behalten und die neue Stufe daraus wiederhergestellt, wenn
  sie bereits gebacken wurde. Bis zu vier LOD-Caches werden vorgehalten.
  Der fruehere Hintergrund-Precache ist deaktiviert, weil er den Frame-Pfad
  belastet hat. LOD-Wechsel und Fullscreen-Resize starten stattdessen den
  inkrementellen Ladebildschirm statt eines synchronen Voll-Rebakes. LOD haengt ausschliesslich am globalen Zoom, nie an
  Kamera-Sichtbarkeit oder Simulationszustand. Bei
  extremem Fullscreen/4K/0.25 haben sichtbare Chunks Vorrang; Ring-Chunks sind
  best-effort. `refresh_visible()` backt nur fehlende Chunks, behaelt bestehende
  Texturen und evictet deterministisch FIFO, wobei Chunks ausserhalb des
  gewuenschten Bereichs bevorzugt entfernt werden. Sichtbare Chunks werden nie
  evictet; Panning innerhalb des Cache-Rings backt nichts neu. `start_loading()`
  backt den Startbereich inkrementell mit `LOAD_CHUNKS_PER_FRAME` Chunks pro
  Frame und meldet `loading_progress()` (0..1); `advance_loading()`,
  `complete_loading()` und `cancel_loading()` erlauben synchrones Testen und
  Headless-Betrieb. Waehrend des Ladens wird eine nicht-schwarze Ladeflaeche mit
  Balken/Label gezeichnet. Gezeichnet wird pro sichtbarem Chunk (+ Ring, falls
  gebacken) mit einem `draw_texture_rect` (Nearest, keine per-Tile-Schleife). Es
  Die Scene aktiviert zusätzlich den deterministischen Ressourcen-Scatter;
  Ressourcen werden als kleine prozedurale Marker in die Chunk-Textur
  gebacken. Direkte Test-Views bleiben standardmäßig terrain-only und können
  den Scatter explizit einschalten. set_agent_markers zeichnet ausschließlich
  von der Runtime gelieferte, lesende Positionsmarker. unified_visual_smoke`n  verbindet Terrain, Content, Ressourcen und laufende Agenten. Es gibt keinen Vollwelt-Pfad; HUD (max. 4×/s) und die lokale Minimap nutzen nur
  geladene Chunkdaten. Die Minimap ist eine einzelne gecachte `ImageTexture` aus
  den sichtbaren Chunkfarben und wird nur bei geaendertem Sichtbereich neu
  erzeugt, nicht pro Frame und ohne per-Chunk-Draw-Rects. Feldzustände
  (Brache, Pflügen, gepflügt, Aussaat/Wachstum, reif, Ernte) kommen als
  lesende Farben aus der Runtime; die View berechnet keinen Fortschritt.
  `project.godot`
  main_scene bleibt unveraendert, die Szene wird separat gestartet.
- Globaler Weltobjekt-Layer: `set_world_content(snapshot)` nimmt den separaten
  `procedural_world_builder`-Snapshot (Siedlungen, Gebaeude, Strassen) und
  zeichnet ihn im selben Kamera-Transform nach dem Terrain. Strassen liegen
  unter Gebaeuden/Siedlungsmarkern. Der Layer liest nur den Snapshot, laedt
  keine Chunks und veraendert keine Simulation. `world_content_counts()` und
  das HUD zeigen die Anzahl der Weltobjekte.

## Semantik

- `agent_count()` und `agent_record(id)` lesen nur kopierte View-Records.
  `agent_record` liefert eine Kopie, keine Referenz auf den internen Record.
- `visible_agents(camera, include_hidden)` filtert Records nach
  `camera.visible_world_rect()` und blendet Agenten mit `hidden = true` aus,
  solange `include_hidden` false ist. Ergebnis ist nach ID aufsteigend sortiert.
- Kamera, Zoom und Sichtbarkeit aendern nur die View-Ausgabe. Snapshot und
  Runtime bleiben unberuehrt; es gibt keine Schreibmethoden auf Runtime/Store.
- Das `hidden`-Flag wird nur gelesen, wenn der Snapshot-Metadatensatz des
  Agenten `hidden` enthaelt; die View fuehrt keine neue Simulationsregel ein.

- `set_speed_status` zeigt die aktuelle Speed-Stufe im HUD;
  `set_agent_rendering_enabled`/`set_animal_rendering_enabled` blenden Akteure
  ab Kohortenstufe global aus.
- `set_animal_markers` zeichnet ausschließlich von `LivestockRuntime`
  erzeugte, lesende Einzeltier-Marker. Die Herde bleibt die einzige
  Simulations- und Save-Einheit; die View füttert, züchtet oder bewegt keine
  Tiere. Maximal 8 Marker pro Herde, der Gesamtbestand bleibt im HUD sichtbar.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_view_separation.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_world_view.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_chunk_terrain_view.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_resource_field.tscn
godot --headless --path V2 --quit-after 240 res://tests/test_procedural_world.tscn
godot --headless --path V2 --quit-after 2 res://tests/terrain_visual_smoke.tscn
godot --headless --path V2 --quit-after 120 res://tests/unified_visual_smoke.tscn
godot --headless --path V2 --quit-after 2 res://tests/visual_smoke.tscn
```

Erfolg endet mit `V2_VIEW_SEPARATION_TESTS_OK`, `V2_WORLD_VIEW_TESTS_OK` bzw.
`V2_CHUNK_TERRAIN_VIEW_TESTS_OK` und Exitcode 0. Die Smoke-Szenen laufen
headless als Ladecheck ohne Simulationsschritt.
