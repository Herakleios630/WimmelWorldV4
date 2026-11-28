# WimmelWorld V2

V2 ist der isolierte Neustartbereich für einen sauberen Simulationskern.
Die bestehende WimmelWorld unter dem Repo-Root bleibt als **V1-Referenz** für
Verhalten und Messungen erhalten. V2-Daten und V2-Assets werden eigenständig
aufgebaut; es werden keine V1-Dateien importiert.

V2 ist ein wachsender, isolierter Simulationskern in vertikalen Scheiben.
Architektur, Roadmap und ausführbare Arbeitspakete stehen in `TODO.md`; die
einzelnen Gates werden erst nach ihren Entscheidungen implementiert.

## Regeln

- Keine bestehende V1-Datei verschieben, löschen oder still verändern.
- V2 wird ein eigenes Godot-Projekt unter `V2/project.godot`.
- V1-Code und V1-Daten werden nicht importiert. V1 dient nur als Referenz;
  V2 besitzt eigene Daten und eine eigene Kopplung.
- Jede V2-Änderung braucht einen klaren Zustandsbesitzer, Tests und eine
  deterministische Ereignis-/RNG-Semantik.
- Keine Kamera-LOD, Teleports, ausgelassenen Ereignisse, künstlichen
  Zeitsprünge oder Benchmark-Sonderregeln.
- M2 und M3 bleiben getrennte Abnahmen. Kurzbenchmarks sind kein Nachweis.
- Alte Konfiguration, Saves und Messungen bleiben Referenz, solange ein
  V2-Verhalten nicht ausdrücklich als neue versionierte Regel abgenommen ist.

## Dokumente

- [`ROADMAP.md`](ROADMAP.md) — Zielbild, Architektur und Phasen.
- [`TODO.md`](TODO.md) — daraus abgeleitete Arbeitspakete mit Gates.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Verantwortlichkeiten und Verträge.
- [`OLD_DATA.md`](OLD_DATA.md) — Regeln für die spätere Übernahme aus V1.
- [`INVENTORY.md`](INVENTORY.md) — konkretes V1-Inventar für V2.

## Nicht in V2

- kein vollständiger Rewrite der Spielinhalte
- keine neue Wirtschaftsbalance ohne Entscheidung
- keine Routing-Neuentwicklung ohne Kostenbeleg
- keine M2-/M3-Erfolgsmeldung aus Kurzlaufdaten
- keine Änderung an V1

## Visual Smoke (nur Snapshot-View, keine Simulation)

`tests/visual_smoke.tscn` zeigt einen deterministischen Testbestand aus
`tests/visual_smoke.gd` über `SimulationView` und `ViewCamera`. Die Simulation
wird nicht fortgeschrieben; Kamera, Zoom und der Hidden-Schalter ändern nur
View-State. Das Haupt-Szenen-Setup in `project.godot` bleibt unverändert.

Start (Fenster):

```
& "C:\Users\ajsch\AppData\Local\Microsoft\WinGet\Packages\GodotEngine.GodotEngine_Microsoft.Winget.Source_8wekyb3d8bbwe\Godot_v4.7.2-stable_win64_console.exe" --path "C:\coding\WimmelWorld\V2" "res://tests/visual_smoke.tscn"
```

Headless-Ladecheck:

```
& "C:\Users\ajsch\AppData\Local\Microsoft\WinGet\Packages\GodotEngine.GodotEngine_Microsoft.Winget.Source_8wekyb3d8bbwe\Godot_v4.7.2-stable_win64_console.exe" --headless --path "C:\coding\WimmelWorld\V2" --quit-after 2 "res://tests/visual_smoke.tscn"
```

Steuerung: WASD/Pfeiltasten Kamera, Mausrad Zoom, `H` Hidden
ein/aus, `R` Kamera zurücksetzen, `ESC` beenden. Das ist ein visueller Smoke,
keine M2-/M3-Abnahme und keine Performanceaussage.

## 8-px-Chunk-Renderer (V2-902b)

`tests/terrain_visual_smoke.tscn` zeigt das chunk-lazy Terrain der
4096 × 4096-Welt (Seed `20261109`, 32 × 32-Tile-Chunks) als prozedurale
8-px-Pixel-Art. Der Renderer (`src/view/chunk_terrain_view.gd`) liest
ausschließlich `TerrainChunkSource`-Chunks. Die Tile-Optik kommt aus einem
prozeduralen Atlas (`src/view/terrain_tile_atlas.gd`, 5 Biome × 3 Varianten à
8 × 8 px im 24 × 40-Layout); der Bake kopiert nur noch Atlaskacheln in die
256 × 256-Chunk-Textur. Jeder geladene Chunk wird per `draw_texture_rect`
gezeichnet; es gibt keinen per-Tile-Draw. Der Texturcache ist auf 256 Texturen
begrenzt und evictet deterministisch FIFO (sichtbare Chunks bevorzugt), sodass
Panning innerhalb des Cache-Rings nicht neu backt. Es gibt keine Simulation,
keine Events, kein RNG, keine Clock und keinen Vollwelt-Bake: materialisiert
werden nur die sichtbaren Chunks plus Ring 1 im Rahmen der Cachekapazität.

Start (Fenster):

```
& "C:\Users\ajsch\AppData\Local\Microsoft\WinGet\Packages\GodotEngine.GodotEngine_Microsoft.Winget.Source_8wekyb3d8bbwe\Godot_v4.7.2-stable_win64_console.exe" --path "C:\coding\WimmelWorld\V2" "res://tests/terrain_visual_smoke.tscn"
```

Headless-Ladecheck:

```
& "C:\Users\ajsch\AppData\Local\Microsoft\WinGet\Packages\GodotEngine.GodotEngine_Microsoft.Winget.Source_8wekyb3d8bbwe\Godot_v4.7.2-stable_win64_console.exe" --headless --path "C:\coding\WimmelWorld\V2" --quit-after 2 "res://tests/terrain_visual_smoke.tscn"
```

Tests:

```
& "C:\Users\ajsch\AppData\Local\Microsoft\WinGet\Packages\GodotEngine.GodotEngine_Microsoft.Winget.Source_8wekyb3d8bbwe\Godot_v4.7.2-stable_win64_console.exe" --headless --path "C:\coding\WimmelWorld\V2" --quit-after 120 "res://tests/test_chunk_terrain_view.tscn"
```

Steuerung: WASD/Pfeiltasten Kamera (Tile-Koordinaten), Mausrad stufiger Zoom
(0.25/0.5/1/2/3/4, Default 0.5 → 4 px/Tile), `R` zentriert auf die Weltmitte,
`ESC` beendet. Das HUD aktualisiert höchstens 4×/s und zeigt Weltgröße, Seed,
Zoom, sichtbare Tiles, gebackene Chunks, Source-Cache und FPS;
die lokale Minimap ist eine gecachte Textur aus den sichtbaren Chunkfarben plus
Kamera-Rechteck. Keine Siedlungen/Gebäude/Ressourcen in diesem Slice, keine
M2-/M3- oder Performanceaussage.
