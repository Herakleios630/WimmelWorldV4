# V2 World Slice

Minimale deterministische Weltgrundlage fuer V2-201, V2-202 und V2-501. Keine
Tile-Artwork, keine externen Daten, keine Agenten-, Wirtschafts-, Pfad-, UI- oder
Kamera-Logik. Kein RNG.

## Bausteine

- `world_scale.gd`: verbindliche Tile-/Pixel-/Chunk-Konstanten (ADR 0007).
- `terrain_generator.gd`: synchrone deterministische Vollgenerierung eines
  Kontinents mit Wasserrand und wenigen Biomen. Kein RNG, keine Clock. Zusaetzlich
  liefern `biome_at`/`is_walkable_at` das gefilterte Hauptkontinent-Biom bzw. die
  Begehbarkeit einer Einzelkachel (out-of-bounds = Wasser); `raw_biome_at`
  liefert dasselbe Biom ohne Hauptkontinent-Filter und ist nur fuer lokale
  Nachbarschaftsabfragen auf dem Hauptkontinent gedacht.
- `land_component_filter.gd`: derselbe Largest-Component-Pass wie im Generator,
  zusaetzlich schrittweise mit Zeitbudget ausfuehrbar.
- `terrain_generation_job.gd`: inkrementeller `RefCounted`-Job fuer dieselben
  Arrays wie `generate()`. `step(max_usec)` erzeugt Zeilen bzw.
  Component-Batches; `progress()`, `chunks_done()`, `chunks_total()` und
  `generated_rows()` liefern den Fortschritt. `finish()`/`result()` liefern
  `walkable`, `biomes`, `width`, `height`, `seed` und `errors`. `cancel()` ist
  terminal. `Time.get_ticks_usec` dient ausschliesslich der Budgetmessung.
- `terrain_chunk_source.gd`: chunk-lazy Terrainquelle (V2-902d). `get_chunk(cx,
  cy)` liefert genau einen 32er-Chunk als
  `{ok, cx, cy, x0, y0, width, height, walkable, biomes, version}`; Rand- und
  Teilchunks werden korrekt zugeschnitten. `tile_walkable`/`tile_biome`
  materialisieren hoechstens den betroffenen Chunk. Der Cache ist FIFO-begrenzt
  (`max_cached_chunks`), `preload_ring`, `clear_cache`, `loaded_chunk_keys` und
  `cache_size` steuern bzw. pruefen ihn. Kein RNG, keine Clock, keine
  autoritativen Weltobjekte.
- `terrain_world_map.gd`: autoritative Runtime-Welt und Content-Owner. Terrain,
  Walkability, Footprints, Gebaeude/Ressourcen/Strassen-Stores und der
  Content-Snapshot gehoeren hierher. `apply_procedural_content` baut den
  Builder-Snapshot direkt in diese Welt; `WorldContentCatalog.build_world()`
  liefert ebenfalls eine `TerrainWorldMap`, keine parallele Runtime-Karte.
- `world_map.gd`: Basisspeicher für Karte/Stores; keine eigene Runtime-Welt.
  Karte, Gebaeude, Ressourcen und Strassen haben getrennte, monotone
  Versionsnummern. Gebaeude, Ressourcen und Strassen liegen in eigenen Stores
  mit `add`/`remove`/`get`. `get_state`/`set_state` sichern Karte und Stores
  versioniert (`STATE_VERSION` 2). Strassen sind nur statische Records und
  beeinflussen die Walkability nicht.
- `procedural_world_builder.gd`: deterministischer globaler Content-Snapshot
  (`RefCounted`, Generator-Version 1) aus der Terrainformel, ohne Node/Scene,
  ohne Chunk-Store und ohne Vollwelt-Array. `build(seed, width, height)` liefert
  Fraktionen, Siedlungen, Gebaeude und ein Strassennetz. Globale Kanten werden
  per Makro-A* (16-Tile-Zellen) plus lokaler tilegenauer A*-Verfeinerung
  geroutet. Pro Siedlung entsteht ein 1-Tile-Straßenraster (Stadtblock 10,
  Dorfblock 8 Tiles); jedes Wohnhaus liegt an einer Straße und hat ein
  `entrance`-Strassentile. Footprints blockieren automatisch über den
  abgeleiteten Occupancy-Index. Städte enthalten u. a. Markt, Lager, Tempel,
  Friedhof, Felder, Farmen, Holzfäller, Steinbruch, Sammler, Jagdhütte und
  Schlachter; Dörfer eine kleinere Auswahl. 1 Tile = 3 m; Stadtradius 72,
  Dorfradius 30. Der Snapshot ist ein separates Read-Modell und
  beruehrt weder Karten- noch Persistenz-Stores.
- `procedural_resource_field.gd`: deterministischer globaler Ressourcen-Scatter
  (`tree`, `rock`, `berry`) als reine Funktion aus Weltgroesse, Seed und Tile.
  Kein Chunk-, Karten-, Save-, RNG- oder Clock-Zugriff; Wasser enthaelt keine
  Ressourcen. Die Dichte ist bewusst mittelalterlich-abstrakt und nicht
  deckungsgleich mit V1.
- `farming_runtime.gd`: deterministischer jährlicher Feldzustand. Felder starten
  als Brache, werden im Frühlingsfenster gesät, wachsen bis zum Herbst und
  können nur im Erntefenster geerntet werden. Verpasste Ernte wird als Verlust
  zurückgesetzt. State ist versioniert und ohne Clock/RNG/Scheduler; Saatgut-
  reserve ist mit 15 % implementiert; Nahrungsbilanz und Betriebsmittel folgen separat.
  Pflügen, Aussaat und Ernten benötigen mehrere Arbeitsankünfte (`PLOW_WORK`,
  `SOW_WORK`, `HARVEST_WORK`) und führen einen gespeicherten
  `work_done`/`work_required`-Fortschritt. Aussaat erfolgt erst auf einem
  gepflügten Feld und wird erst nach `SOW_WORK` Aktionen zu `SOWN`. Ein
  wachsendes Feld muss vor der Ernte mindestens einmal gepflegt werden
  (`MAINTENANCE_WORK`).
- `livestock_runtime.gd`: aggregierte Herden pro Farm. Eine Herde ist die
  Simulations- und Save-Einheit; Futter, Gesundheit, Pflege und Produktion
  laufen in einem Tages-Batch. `visual_markers` erzeugt daraus deterministische,
  rein lesende Einzeltier-Marker (max. 8 pro Herde) für die Optik. Keine
  Wildtiere, keine Einzeltier-Events.
- `resource_state.gd`: sparsame Overrides ueber dem globalen Ressourcen-Scatter.
  Nur geaenderte Tiles werden gespeichert; `consume` und `advance_hours` sind
  deterministisch, die Basisfeld-Daten bleiben unveraendert.
- `spatial_index.gd`: Zellindex fuer statische Objekte. Die Position im Store
  ist autoritativ, die Zell-Buckets sind abgeleitet. `query_radius` liefert
  Kandidaten explizit sortiert nach Distanz, dann kleinerem x, dann kleinerem
  y, dann stabiler Objekt-ID.

## Semantik

- Walkable-Queries ausserhalb der Karte liefern `false`; Schreibversuche
  ausserhalb der Karte werden abgelehnt. Eine echte Aenderung erhoeht
  `map_version`, ein unveraenderter Wert nicht.
- `add` vergibt monotone IDs und erhoeht die Store-Version; erfolgreiches
  `remove` erhoeht sie ebenfalls. Getter liefern Kopien der Records.
- `map_version`, `building_version`, `resource_version` und `road_version` sind
  voneinander unabhaengig; eine Store-Aenderung beruehrt die anderen nicht.
- Store-IDs werden sortiert zurueckgegeben, nicht in Dictionary-Reihenfolge.
- `set_state` akzeptiert nur `state_version` 2. Aeltere Schemata (z. B. 1)
  werden sichtbar mit `push_error` und `false` abgelehnt; es gibt keine
  Migration in diesem Slice.
- `query_radius(center, radius)` verwendet quadratische Integer-Distanz und
  schliesst Objekte mit `distanz^2 <= radius^2` ein. Negative Radien liefern
  eine leere Liste.
- Ein erneutes `add_object` mit derselben ID entfernt die alte Zellzuordnung
  und indiziert die neue Position.
- Dictionary-Iteration dient nur dem Einsammeln von Kandidaten, nie der
  Ergebnisordnung.
- Chunks sind abgeleitet und nicht autoritativ: `TerrainChunkSource` erzeugt nur
  Terrain, keine Siedlungen, Strassen oder Agenten. `generate_chunk` nutzt
  dieselbe Kontinent-/Biomformel wie `generate()` und bildet den globalen
  Largest-Component-Pass chunklokal nach (sichere Innenregion plus begrenzte
  4-Nachbar-Suche fuer winzige Kuesteninseln). Dadurch entspricht jeder Chunk
  exakt dem Ausschnitt der synchronen Vollgeneration, ohne Vollarrays.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_world.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_terrain_generator.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_terrain_generation_job.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_terrain_chunk_source.tscn
godot --headless --path V2 --quit-after 240 res://tests/test_procedural_world.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_resource_field.tscn
godot --headless --path V2 --quit-after 240 res://tests/test_farming_runtime.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_balance_profile.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_livestock_runtime.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_resource_state.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_sim_calendar.tscn
godot --headless --path V2 --quit-after 300 res://tests/test_terrain_world_map.tscn
godot --headless --path V2 --quit-after 300 res://tests/test_runtime_terrain_world.tscn
godot --headless --path V2 --quit-after 2 res://tests/world_loading.tscn
```

Erfolg endet mit der jeweiligen exakten `V2_*_OK`-Zeile und Exitcode 0. Der
Loading-Smoke muss `V2_WORLD_LOADING_STARTED` ausgeben und fehlerfrei starten.
