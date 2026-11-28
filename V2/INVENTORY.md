# V1-Inventar für V2 (V2-002)

Stand: 2026-11-07. Dieses Dokument ist ein **read-only Inventar** des
V1-Bestands unter `C:\coding\WimmelWorld`. Es wurden keine V1-Dateien kopiert,
verschoben oder verändert. Die einzige angelegte Datei ist diese
`V2/INVENTORY.md`.

Grundlage: `V2/OLD_DATA.md`, `V2/ARCHITECTURE.md`, `V2/TODO.md` sowie eine
Sichtprüfung von `addons/wimmelworld/`, `demo/`, `tests/`, `docs/` und
`project.godot`.

## 1. Entscheidungs- und Provenienzlegende

**V2-Entscheidung** (eine pro Zeile):

| Wert | Bedeutung |
|---|---|
| `reuse-data` | Daten dürfen nach Schema- und Lizenzprüfung nach V2 kopiert werden. |
| `reuse-asset` | Binäres Asset darf nach Pfad-/Lizenzprüfung übernommen werden. |
| `reference-only` | Nur als Verhalten-, Mess- oder Designreferenz lesen; kein Copy-and-paste in den V2-Kern. |
| `do-not-import` | Ausdrücklich nicht als V2-Kern übernehmen. |
| `verify` | Entscheidung hängt von einer noch offenen Prüfung ab; bis dahin nicht übernehmen. |

**Lizenz-/Provenienzstatus** (Kürzel, in den Tabellen verwendet):

| Kürzel | Befund |
|---|---|
| `P1 / verify` | Repo-interner V1-Inhalt. `addons/wimmelworld/plugin.cfg` nennt Autor `WimmelWorld`, Version `0.1.0`. Es wurde **keine** `LICENSE`, `COPYING`, `NOTICE`, `AUTHORS`-Datei und **kein** SPDX-/Copyright-Header in Code, JSON oder Docs gefunden. Eine Lizenz ist damit nicht belegt. |
| `P2 / verify` | Repo-internes Messartefakt. Seed, Hardware, Godot-Version und Umgebung sind nicht vollständig in der Datei eingebettet; die Zuordnung stammt aus Skript/Doku. |
| `P3 / do-not-import` | Godot-generierte `.uid`-Datei; kein fachlicher Inhalt. |
| `P4 / verify` | Artefakt außerhalb des Repos (`user://`); im Repo nicht vorhanden und nicht direkt kopierbar. |

> **Keine Lizenzbehauptung:** Aus der Existenz von `P1` folgt keine
> Weiterverbreitungslizenz. Vor V2-205 (V1-Datenimport) muss der Rechteinhaber
> die Lizenz für Daten und Code ausdrücklich bestätigen oder eine eigene
> Neu-Autorschaft dokumentiert werden. Unklare Fälle bleiben `verify`.

## 2. Kurzfassung

| Kategorie | Umfang |
|---|---|
| JSON-Daten | 7 Dateien, 6.736 Bytes: 3 Fraktionen, 2 Spezies, 15 persönliche Traits, 8 politische Traits. |
| Binäre Assets | 0 Dateien. Keine PNG/SVG/JPG/WebP/Audio/Font/3D-Modelle/`.tres`/`.res` im V1-Baum gefunden. |
| V1-Code `addons/` + `demo/` | 49 GDScript-Dateien, ca. 449.982 Bytes (ohne `.uid`). |
| V1-Tests | 10 GDScript-Dateien, 189.968 Bytes; 100 benannte Testfunktionen in `test_runner.gd`. |
| Mess-/Logartefakte | 112 `.log`/`.err`-Dateien, ca. 540.137 Bytes. Viele `.err` sind leer (Erfolgsmarker). |
| Dokumentation | 16 Markdown-Dateien in `docs/`, ca. 236.448 Bytes. |
| Godot-Projekt | `project.godot`, Godot 4.7, GL Compatibility, Main-Scene `res://demo/main.tscn`. |

**Wichtigster Befund:** Es gibt keinen Binär-Asset-Bestand. Wiederverwendbar sind
faktisch nur die sieben JSON-Dateien; alles andere ist Referenz, Messtechnik oder
ausdrücklich nicht zu importierender V1-Code. Die Lizenz sämtlicher Inhalte ist
offen (`verify`).

## 3. JSON-Daten (geplante Übernahme)

Alle Pfade relativ zum Repo-Root. Größen sind Bytes.

| Quellpfad | Typ | Größe/Umfang | Zweck | V2-Entscheidung | Lizenz/Provenienz | Zielpfad/Notes |
|---|---|---:|---|---|---|---|
| `addons/wimmelworld/data/factions/aurora.json` | JSON, Fraktion | 640 B; 1 Fraktion (`aurora`), 5 politische Traits, 6 Stats, Siedlungs-/Militär-/Wirtschaftswerte | Gute menschliche Handels-/Agrarfraktion, `order: 0` | `reuse-data` | `P1 / verify` | `V2/data/factions/aurora.json`; Schema prüfen, 5-Trait-Regel einhalten |
| `addons/wimmelworld/data/factions/dornwald.json` | JSON, Fraktion | 650 B; 1 Fraktion (`dornwald`), 5 politische Traits | Neutrale menschliche Militär-/Agrarfraktion, `order: 1` | `reuse-data` | `P1 / verify` | `V2/data/factions/dornwald.json`; Schema prüfen |
| `addons/wimmelworld/data/factions/ork_warband.json` | JSON, Fraktion | 680 B; 1 Fraktion (`ork_warband`), 5 politische Traits, `optional: true`, `order: 3`, Camp statt Stadt/Dorf | Optionale böse Ork-Fraktion mit Sporen-/Kriegsprofil | `reuse-data` | `P1 / verify` | `V2/data/factions/ork_warband.json`; Lücke bei `order: 2` und optionale Fraktion klären |
| `addons/wimmelworld/data/species/human.json` | JSON, Spezies | 546 B; 1 Spezies (`human`), Altersgrenzen, Sexualreproduktion, 7 Basisstats, Tags | Menschliche Standardparameter und Fallback-Spezies | `reuse-data` | `P1 / verify` | `V2/data/species/human.json`; Feldsemantik (Tage, Raten) dokumentieren |
| `addons/wimmelworld/data/species/ork.json` | JSON, Spezies | 576 B; 1 Spezies (`ork`), Sporenreproduktion (`spore_cap: 18`), 7 Basisstats | Ork-Parameter für optionale Fraktion | `reuse-data` | `P1 / verify` | `V2/data/species/ork.json`; Sporenregeln nicht stillschweigend als V2-Kern übernehmen |
| `addons/wimmelworld/data/traits/personal.json` | JSON, Trait-Liste | 1.582 B; 15 persönliche Traits (Persönlichkeit), je `modifiers` | Zufällige Agentenpersönlichkeiten (3–5 pro Agent laut `data_catalog.gd`) | `reuse-data` | `P1 / verify` | `V2/data/traits/personal.json`; Auswahl-/RNG-Semantik neu entscheiden |
| `addons/wimmelworld/data/traits/political.json` | JSON, Trait-Liste | 2.062 B; 8 politische Traits, je `modifiers` und teils `grants_decrees` | Fraktionspolitik, Dekret-Freischaltungen | `reuse-data` | `P1 / verify` | `V2/data/traits/political.json`; `grants_decrees` nur übernehmen, wenn V2-Dekretsystem existiert |

**Schema-Beobachtungen (Referenz, kein Import):**
`addons/wimmelworld/core/data/data_catalog.gd` (5.323 B) lädt die JSONs, erwartet
für Fraktionen **genau 5** `political_traits`, warnt bei unbekannten Trait-IDs,
sortiert Fraktionen nach `order` und wählt persönliche Traits per RNG
(`minimum = 3`, `maximum = 5`). Es gibt keine formale Schemaversion und keine
JSON-Validierung mit Exit-Code. Für V2 ist ein eigener, versionierter
Datenvertrag nötig; `data_catalog.gd` ist dafür nur `reference-only`.

## 4. Assets

| Quellpfad | Typ | Größe/Umfang | Zweck | V2-Entscheidung | Lizenz/Provenienz | Zielpfad/Notes |
|---|---|---:|---|---|---|---|
| `addons/wimmelworld/render/world_view.gd` / `demo/main.gd` | Prozedurale Darstellung | Keine separaten Asset-Dateien | V1 zeichnet Welt, Gebäude, Figuren, UI und Minimap im Code | `do-not-import` | `P1 / verify` | Kein Asset-Import; V2 braucht eigene View-/Snapshot-Trennung (V2-701) |
| *(kein Fund)* | Binäre Assets | 0 Dateien | Keine Texturen, Sounds, Fonts oder 3D-Modelle im V1-Baum | `do-not-import` | — | Bei späterem Asset-Fund separate Lizenzprüfung; aktuell kein `reuse-asset`-Kandidat |

## 5. V1-Code: Entscheidung pro Modul

Alle Pfade relativ zum Repo-Root. `reference-only` bedeutet: Verhalten,
Konstanten und Testfälle lesen, aber keinen Monolithen und keine gekoppelte
Klasse unverändert nach V2 kopieren.

| Quellpfad | Typ | Größe/Umfang | Zweck | V2-Entscheidung | Lizenz/Provenienz | Zielpfad/Notes |
|---|---|---:|---|---|---|---|
| `addons/wimmelworld/core/agents/being_system.gd` | GDScript-Monolith | 134.831 B; ca. 4.000+ Zeilen | Bewohnerzustand, Bedürfnisse, Tagesablauf, Arbeit, Pfade, Suche, Accounting, Stable-Work, Sync, Debug | `do-not-import` | `P1 / verify` | Kein Copy; nur dokumentierte Semantik und Tests als Referenz. Enthält `stable_work`-Sonderpfade |
| `addons/wimmelworld/core/agents/being.gd` | GDScript, Agentenmodell | 13.301 B | Felder und Defaults eines Bewohners (Identität, Bedürfnisse, Aktivität, Job, Wohnung, Beziehungen) | `reference-only` | `P1 / verify` | Vorbild für V2-203-Feldinventar; V2-eigener Speicher (V2-005) |
| `addons/wimmelworld/core/agents/animal.gd`, `animal_system.gd`, `undead.gd` | GDScript, Gameplay-Systeme | 3.770 + 17.230 + 1.168 B | Tiere, Tierökologie, untote Agenten | `do-not-import` | `P1 / verify` | Nicht V2-Kern in Gate 0/1; bekannte Risiken toter Tiere mit ausstehenden Events |
| `addons/wimmelworld/core/world_sim.gd` | GDScript, Sim-Fassade | 7.208 B | Clock, RNG, EventBus, Scheduler, Systemreihenfolge, Snapshot/Restore | `reference-only` | `P1 / verify` | Nur Vertragsideen; laut `OLD_DATA.md` nicht ohne neue Vertragsprüfung übernehmen |
| `addons/wimmelworld/core/sim/deterministic_rng.gd` | GDScript, RNG | 1.983 B | Seedbarer RNG mit `derive(stream_id)`, Zustand als Strings | `reference-only` | `P1 / verify` | V2-103 braucht getrennte Streams; Ableitungs-/State-Semantik prüfen |
| `addons/wimmelworld/core/sim/event_scheduler.gd` | GDScript, Min-Heap | 3.868 B | `(time, seq)`-Heap, `_next_seq`, Snapshot über `get_state`/`set_state` | `reference-only` | `P1 / verify` | V2-102; API-Fehler `get_next_seq` ist in V1-Logs dokumentiert (siehe `m2_bench_generate3.log.err`) |
| `addons/wimmelworld/core/sim/sim_clock.gd`, `event_bus.gd`, `system.gd` | GDScript, Kernel-Bausteine | 4.502 + 1.422 + 395 B | Tick-/Speed-Modell, EventBus, System-Basis | `reference-only` | `P1 / verify` | Konstanten und Speed-Stufen als Referenz; V2-101/104 neu schneiden |
| `addons/wimmelworld/core/data/data_catalog.gd` | GDScript, Datenlader | 5.323 B | JSON-Laden, Fraktionssortierung, Trait-Auswahl, Spezies-Anwendung | `reference-only` | `P1 / verify` | Schema-Referenz für JSON; kein Copy wegen statischem `_loaded`-Cache |
| `addons/wimmelworld/core/defs/registry.gd`, `core/util/hash.gd` | GDScript, Hilfen | 1.568 + 563 B | Definitionsregistry, Hash-Hilfe | `reference-only` | `P1 / verify` | Nur Idee/Testfälle; V2-eigene Registry |
| `addons/wimmelworld/core/world/world_map.gd`, `building.gd`, `settlement.gd`, `biomes.gd`, `resource_node.gd`, `road_system.gd` | GDScript, Weltmodell | 10.921 + 6.652 + 2.098 + 1.875 + 980 + 1.395 B | Karte, Gebäude, Siedlungen, Biomes, Ressourcen, Straßen | `reference-only` | `P1 / verify` | V2-201/202; Besitzer-/Versionssemantik neu festlegen |
| `addons/wimmelworld/core/world/farming_system.gd`, `nature_system.gd`, `necromancer_system.gd` | GDScript, Gameplay | 1.353 + 1.470 + 12.424 B | Felder, Natur-Regrowth, Nekromantie | `do-not-import` | `P1 / verify` | Kein V2-Kern in Gate 0–2 |
| `addons/wimmelworld/core/worldgen/world_gen_config.gd`, `world_generator.gd`, `world_gen_node.gd`, `nodes/*.gd` | GDScript, Weltgenerierung | 12 Dateien, 59.183 B | Deterministische Höhen/Feuchte/Biome/Siedlungen/Gebäude/Straßen/Ressourcen | `reference-only` | `P1 / verify` | Referenz für feste Seeds 940/941/942; V2-004 entscheidet Maßstab, kein Copy |
| `addons/wimmelworld/core/navigation/pathfinder.gd`, `road_graph.gd` | GDScript, Navigation | 10.622 + 4.559 B | A*, Pfadcache, RoadGraph, Route-Cache | `reference-only` | `P1 / verify` | V2-501/502/503; Cache-Invalidierung und Gleichstände sind eigenen Tests zu unterziehen |
| `addons/wimmelworld/core/economy/wood_work_account.gd` | GDScript, Accounting-Prototyp | 4.409 B | Individuelle Arbeitsintervalle, Term-/Contribution-Materialisierung | `reference-only` | `P1 / verify` | Wichtigste Accounting-Referenz (WW-13, Seed 823); keine Buchungsregel still übernehmen |
| `addons/wimmelworld/core/economy/caravan_system.gd`, `economy_system.gd`, `goods.gd`, `trade_caravan.gd` | GDScript, Wirtschaft | 6.864 + 5.028 + 542 + 2.070 B | Karawanen, Löhne/Steuern, Waren, Handel | `do-not-import` | `P1 / verify` | Wirtschaftsbalance ist V1-spezifisch; V2-401 entscheidet neu |
| `addons/wimmelworld/core/factions/faction_system.gd` | GDScript, Gameplay | 37.113 B | Fraktionspolitik, Krieg, Diplomatie, Rat, Schatz | `do-not-import` | `P1 / verify` | Kein V2-Kern; JSON-Traits bleiben separat nutzbar |
| `addons/wimmelworld/core/persistence/save_manager.gd` | GDScript, Persistenz | 1.351 B | JSON-Save `format_version: 1`, `snapshot`/`restore` | `reference-only` | `P1 / verify` | V2-601 braucht eigenes versioniertes Schema; altes Format nur Referenz |
| `addons/wimmelworld/render/world_view.gd`, `free_camera.gd` | GDScript, Rendering | 32.489 + 1.351 B | Prozedurale Weltdarstellung, LOD, Minimap, Kamera | `do-not-import` | `P1 / verify` | UI-/Renderingcode mit Simulationszugriffen; V2-701/702 |
| `demo/main.gd`, `demo/main.tscn` | GDScript + Szene, Demo | 47.730 B / 166 B | Demo-UI, Weltaufbau, Kamera, Minimap, Keyframes, Produktionswelt-Konstanten | `do-not-import` | `P1 / verify` | Nur Konstanten (z. B. `START_SEED = 20261103`, `1024×768`, 10k-Profil) als Referenz |
| `addons/wimmelworld/plugin.cfg`, `plugin.gd` | Godot-Plugin | 171 + 98 B | Addon-Metadaten, leerer EditorPlugin | `do-not-import` | `P1 / verify` | V2 ist eigenes Projekt; keine Plugin-Kopplung |
| `project.godot` (V1) | Godot-Konfiguration | 593 B | Godot 4.7, GL Compatibility, Main-Scene `demo/main.tscn` | `reference-only` | `P1 / verify` | V2 hat eigene `project.godot`; Werte nur als Referenz |
| `**/*.uid` | Godot-Metadaten | Je ca. 19–20 B | Resource-UIDs | `do-not-import` | `P3 / do-not-import` | Nicht kopieren; Godot erzeugt sie in V2 neu |
| `docs/README.md`, `docs/roadmap.md`, `docs/arbeitskarten/*.md` | Markdown-Dokumentation | 16 Dateien, ca. 236.448 B | Vision, Roadmap, WW-01…WW-13, Messbefunde, offene Gates | `reference-only` | `P1 / verify` | Wichtigste Referenz für Risiken und Messbedingungen; keine Codeübernahme |

## 6. V1-Tests und Benchmarks als Referenz

Alle Skripte sind `reference-only`; die zugehörigen `.tscn` starten sie headless
oder grafisch. Kein Testskript wird unverändert V2-Kern.

| Quellpfad | Typ | Größe/Umfang | Zweck | V2-Entscheidung | Lizenz/Provenienz | Zielpfad/Notes |
|---|---|---:|---|---|---|---|
| `tests/test_runner.gd` + `.tscn` | Headless-Testsuite | 145.070 B, 4.184 Zeilen, 100 benannte Tests | Clock, RNG, EventBus, Scheduler, Weltdeterminismus, Weltgen, Pfade, Save/Load, Arbeit, Accounting, Fraktionen, Krieg, Tiere, Demografie, Seeds | `reference-only` | `P1 / verify` | Doku nennt 474 grüne Checks (Stand 2026-11-07); aktuelle Zahl nicht erneut ausgeführt. Testfälle als V2-Akzeptanzkatalog |
| `tests/benchmark.gd` + `.tscn` | Grafischer Kurzbenchmark | 2.585 B | 2-s-Fenster: Speed 1 fern/nah, Speed 3 nah; p50/p95/p99, Events/Frame | `reference-only` | `P1 / verify` | Kein Warm-up, keine 30-s-Messung; nur Referenz für Szenariomatrix |
| `tests/scaling_benchmark.gd` + `.tscn` | Skalierungsbenchmark | 10.486 B | 1.000/2.500/5.000/10.000 Bewohner, technische Dichte, `WW_SCALE_*` | `reference-only` | `P1 / verify` | Ausdrücklich **kein** M2/M3; Wohn-/Jobkapazität wird künstlich erhöht |
| `tests/m2_production.gd` + `.tscn` | M2-Produktionsbenchmark | 10.544 B | 10.000 Bewohner, 300 Tiere, 5 min, Warm-up 60, Speed 3, Env-Flags | `reference-only` | `P1 / verify` | Wichtigster M2-Referenzlauf; Gate in V1 verfehlt, nicht als Erfolg übernehmen |
| `tests/m2_entry_benchmark.gd` + `.tscn` | Snapshot-/Restore-Benchmark | 10.627 B | Entry-Tick 43.800, Warm-up 60, Fenster 300, Snapshot in `user://` | `reference-only` | `P1 / verify` | Snapshot `user://ww_m2_entry_snapshot.json` liegt nicht im Repo; Regeneration nötig |
| `tests/graphical_pilot.gd` + `.tscn` | Grafischer 30-s-Pilot | 2.914 B | Kamera nah/fern/nah, Speed 3, Framezeiten, Backlog, Events | `reference-only` | `P1 / verify` | M3-nahe Referenz, aber kein M3-Nachweis |
| `tests/regular_pilot.gd` + `.tscn` | Headless-30-s-Pilot | 2.803 B | Speed 3, Step-Zeiten, Events, Backlog | `reference-only` | `P1 / verify` | Kurzpilot; kein M2-Nachweis |
| `tests/production_probe.gd` + `.tscn` | Kapazitäts-/Beschäftigungsprobe | 1.491 B | Häuser, Wohnkapazität, Arbeitsplätze, Obdachlose, abgelehnte Jobs, Tiere | `reference-only` | `P1 / verify` | Nützlich für V2-201/203-Datenmodell |
| `tests/ww13_reference_benchmark.gd` + `.tscn` | Accounting-Referenzbenchmark | 2.488 B | Seed 823, 100 Arbeiter, 2 Betriebe, 600 Ticks, kalt/warm, Holz/Lohn/Events | `reference-only` | `P1 / verify` | Kernreferenz für V2-401/402/403; Zahlen in `ww13_old.log`/`ww13_new.log` |
| `tests/ww13_account_benchmark.gd` + `.tscn` | Accounting-Mikrobenchmark | 960 B | Seed 823, 100 Arbeiter, 2 Betriebe, 600 Fenster, Terme/Contributions | `reference-only` | `P1 / verify` | Isoliert Materialisierung; keine Weltlogik |
| `tests/*.tscn` | Godot-Testszenen | 10 Szenen, je ca. 165–190 B | Starten die obigen Skripte headless/grafisch | `reference-only` | `P1 / verify` | In V2 eigene Szenen; keine 1:1-Kopie |
| `tests/*.gd.uid` | Godot-Metadaten | Je ca. 19–20 B | Resource-UIDs | `do-not-import` | `P3 / do-not-import` | In V2 neu erzeugen |

## 7. Mess-/Referenzartefakte, Seeds und Bedingungen

### 7.1 Dokumentierte Seeds und Zeitpunkte

| Referenz | Wert | Vorkommen | Bedeutung | Status |
|---|---:|---|---|---|
| Demo-Startseed | `20261103` | `demo/main.gd` (`START_SEED`), M2-Doku | Standardwelt und M2-5-Minuten-Profile | belegt im Code; Logs enthalten den Seed nicht selbst → `verify` |
| Weltgen-Konnektivitätsseeds | `940`, `941`, `942` | `tests/test_runner.gd` (`_test_worldgen_connectivity_fixed_seeds`), `docs/arbeitskarten/03-benchmark.md` | Erreichbarkeit, Gebäudetypen, Kapazitäten, keine Überlappung, Determinismus bei 128×96 | belegt im Testcode |
| WW-13-Referenzseed | `823` | `tests/ww13_reference_benchmark.gd`, `tests/ww13_account_benchmark.gd`, `docs/arbeitskarten/13-kernmigration.md` | 100 Arbeiter, 2 Holzarbeiter-Betriebe, 600 Ticks, Accounting-Referenz | belegt im Testcode |
| M2-Entry-Tick | `43800` | `tests/m2_entry_benchmark.gd` | Snapshot-Einstieg und Fortsetzungsvergleich | belegt im Testcode |
| M2-Start-Tick | `28800` | `tests/m2_production.gd`-Logs | 10.000 Bewohner, 300 Tiere, 5-min-Profil | belegt in Logs |
| Hunger-Burst-Tick | `43920` | `docs/arbeitskarten/03-benchmark.md`, `tests/m2_bench_stable.log` | Synchronisierte Hungerwelle bei `hunger=0`, `HUNGER_URGENT=0.7`, `1/21600` pro Tick | dokumentierte Herleitung; nicht neu verifiziert |
| Kalibrierfenster | Tick `43801`, 60 Ticks, Warm-up 0 | `tests/calm_work_off.log`, `calm_work_on.log` | Ruhiges Stable-Work-Fenster, 4.478 Events | Logs selbst nennen keinen Seed → `verify` |

### 7.2 Umgebung und Messbedingungen

| Bedingung | Dokumentierter Wert | Quelle | Status |
|---|---|---|---|
| Hardware (kurzer Grafiklauf) | Ryzen 5 5600 / RTX 5060 | `docs/README.md`, `docs/roadmap.md` | nur für diesen Lauf; andere Logs ohne Hardwareangabe → `verify` |
| Engine | Godot `4.7.2.stable.official.ed1daf0bf`, GL Compatibility | Log-Kopfzeilen, Docs | belegt |
| Grafikauflösung | 1280×720 (Projekt), Benchmark-Welt 1024×768 | `project.godot`, Docs | Referenz |
| M2-Standardprofil | 10.000 Bewohner, 300 Tiere zu Beginn, Speed 3, Warm-up 60 Ticks, 5 min | `tests/m2_production.gd`, Docs | belegt im Skript |
| Grafischer Kurzbenchmark | 2-s-Fenster, Speed 1 fern/nah, Speed 3 nah, kein Warm-up | `tests/benchmark.gd` | belegt im Skript |
| M2-Entry-Fenster | Entry-Tick 43.800, Warm-up 60, Messfenster 300 | `tests/m2_entry_benchmark.gd` | belegt im Skript |
| Snapshot-Datei | `user://ww_m2_entry_snapshot.json` | `tests/m2_entry_benchmark.gd` | **nicht im Repo** → `P4 / verify` |

### 7.3 Log-Familien in `tests/`

Die Dateien sind Rohprotokolle. `*.log.err` sind meist leer; nicht-leere `.err`
sind Fehlerbefunde und dürfen nicht als Erfolgsnachweis gelesen werden. Alle
Zeilen sind `reference-only`, die Seed-/Hardwarezuordnung ist `P2 / verify`.

| Quellpfad (Familie) | Typ | Größe/Umfang | Zweck | V2-Entscheidung | Lizenz/Provenienz | Zielpfad/Notes |
|---|---|---:|---|---|---|---|
| `tests/ww13_old.log`, `ww13_new.log` (+ `.err`) | Accounting-Referenzlogs | 4 Dateien, 482 B | Seed 823, 100 Arbeiter, 600 Ticks: alt 475 Events, neu 515 Events; Wood 60/60, Löhne 500, Trees 19.880 | `reference-only` | `P2 / verify` | Direkter Vorher/Nachher-Vergleich; keine M2-Abnahme |
| `tests/calm_work_off.log`, `calm_work_on.log` (+ `.err`) | Stable-Work-Fensterlogs | 4 Dateien, 17.221 B | Tick 43801, 60 Ticks, kein Warm-up, je 4.478 Events; Off/On ca. 4,04/4,08 s | `reference-only` | `P2 / verify` | Zeigt kalten Arrival-Handler-Ausreißer; kein Gewinnnachweis |
| `tests/m2_bench_generate*.log` (+ `.err`) | Snapshot-Erzeugungslogs | 14 Dateien, 6.963 B | Entry-Snapshot bei Tick 43.800 erzeugen/validieren; `generate3/4` zeigen `get_next_seq`-Scriptfehler | `reference-only` | `P2 / verify` | `generate7` erfolgreich; Fehlerlogs als Negativ-Evidenz behalten |
| `tests/m2_bench_stable.log` (+ `.err`) | 300-Step-Stabilitätslog | 2 Dateien, 9.736 B | Profiling an/aus, Tick 43.920, 50.441/58.762 Events, Heap 10.125, Top-Steps | `reference-only` | `P2 / verify` | Wichtig für V2-102/405; Eventbursts dokumentiert |
| `tests/m2_bench_snapshot_valid.log` (+ `.err`) | Snapshot-Validierungslog | 2 Dateien, 804 B | Restore-Validierung | `reference-only` | `P2 / verify` | Nur Kurzfenster |
| `tests/m2_bench_paths.log`, `m2_bench_paths2.log` (+ `.err`) | Pfad-/Segmentlogs | 4 Dateien, 18.532 B | Pfadzuweisung, Cache-Hits, Suchzeit | `reference-only` | `P2 / verify` | V2-501/502-Referenz |
| `tests/m2_bench_segments*.log` (+ `.err`) | Segmentkosten-Logs | 4 Dateien, 19.264 B | Segmentkosten-Cache an/aus | `reference-only` | `P2 / verify` | Kein M2-Gewinn belegt |
| `tests/m2_bench_sources.log` (+ `.err`) | Source-Instrumentierungslog | 2 Dateien, 8.000 B | Quellenzähler/Planzeiten | `reference-only` | `P2 / verify` | Diagnose, nicht Abnahme |
| `tests/m2_bench_chunk*.log` (+ `.err`) | Chunk-/Heap-Logs | 8 Dateien, 3.524 B | Heap-/Chunk-Varianten, 300 Ticks | `reference-only` | `P2 / verify` | Inline-Sift ohne Gewinn |
| `tests/m2_bench_fallback*.log`, `m2_bench_inline.log` (+ `.err`) | Fallback-/Inline-Logs | 6 Dateien, 1.149 B | Snapshot fehlt → normales Kurzfenster; Inline-Sift | `reference-only` | `P2 / verify` | Fallback dokumentiert Abhängigkeit vom `user://`-Snapshot |
| `tests/m2_bench_market_after.log` (+ `.err`) | Marktindex-Log | 2 Dateien, 7.975 B | Marktsuche nach Index | `reference-only` | `P2 / verify` | Prüfungen 5,7 Mio. → 0 laut Doku |
| `tests/m2_food_off_a1/a2.log`, `m2_food_on_b1/b2.log` (+ `.err`) | Food-Index-A/B | 8 Dateien, 44.032 B | Nahrungssuche mit/ohne Zellindex | `reference-only` | `P2 / verify` | Zwei Paare; Kandidaten -90 %, Zeit -86 % |
| `tests/m2_transport_*` (off/on, index, profile) | Transport-A/B-Logs | 18 Dateien, 119.879 B | Transportquellen-Filter und -Index, Profile | `reference-only` | `P2 / verify` | Größte Logfamilie; Reihenfolge/Bestand prüfen |
| `tests/m2_market_on.log`, `m2_market_off.log` (+ `.err`) | Markt-A/B-Logs | 4 Dateien, 22.943 B | Marktsuche an/aus | `reference-only` | `P2 / verify` | Kein M2-Gate-Erfolg |
| `tests/m2_fastpath_off*.log`, `m2_fastpath_on2.log` (+ `.err`) | Fastpath-A/B-Logs | 6 Dateien, 30.696 B | Work-at-target-Fastpath | `reference-only` | `P2 / verify` | Kein messbarer M2-Fortschritt |
| `tests/m2_segment_on/off.log` (+ `.err`) | Segment-Cache-A/B | 4 Dateien, 22.400 B | Segmentkosten an/aus | `reference-only` | `P2 / verify` | Path-Kosten sinken, Fortschritt nicht |
| `tests/m2_search_profile*.log` (+ `.err`) | Suchprofil-Logs | 4 Dateien, 40.267 B | Arrival-/Desired-Suche, Food/Market | `reference-only` | `P2 / verify` | Diagnose der Suchkosten |
| `tests/m2_schedule_breakdown.log` (+ `.err`) | Schedule-Zerlegung | 2 Dateien, 26.491 B | Default-/Arrival-Schedule-Kosten | `reference-only` | `P2 / verify` | Wichtig für V2-301/303 |
| `tests/m2_branch_profile*.log` (+ `.err`) | Branch-Profile | 4 Dateien, 51.018 B | Verzweigungs-/Entscheidungsprofile | `reference-only` | `P2 / verify` | Nur Diagnose |
| `tests/m2_sources_5min.log`, `m2_sources_notrace_5min.log` (+ `.err`) | 5-min-Source-Trace | 4 Dateien, 34.385 B | Seed 20261103, Warm-up 60, Source-/Spike-Trace | `reference-only` | `P2 / verify` | Trace-Overhead; 97,60–97,86 % |
| `tests/m2_nosources_5min.log` (+ `.err`) | 5-min-Kontrolllauf | 2 Dateien, 12.535 B | Ohne Source-Trace | `reference-only` | `P2 / verify` | Kontrollbedingung |
| `tests/m2_outcomes_5min.log`, `m2_outcomes2_5min.log` (+ `.err`) | 5-min-Outcome-Logs | 4 Dateien, 38.187 B | 10.000 Bewohner, 300 Tiere, Start-Tick 28.800, 5 min | `reference-only` | `P2 / verify` | Outcome-/Spike-Diagnose; M2 verfehlt |
| `tests/m2_parsecheck.log`, `m2_profilecheck.log` (+ `.err`) | Start-/Profil-Diagnoselogs | 4 Dateien, 3.654 B | 10.000 `on_start`-Events, 7,3/5,6 s Einzelstep | `reference-only` | `P2 / verify` | Zeigt Startlast und `sim_ticks=0`; kein Erfolgsnachweis |

## 8. Bekannte Risiken, die das Inventar für V2 markiert

1. **Monolith `being_system.gd`:** 134.831 B mit Arbeit, Pfad, Suche,
   Accounting, Sync und Sonderpfaden. Nicht als Ganzes übernehmen
   (`V2/OLD_DATA.md`).
2. **`stable_work`-Sonderpfade:** in `being_system.gd` und Tests
   (`_test_stable_work_schedule`, `_test_stable_work_accounting`); in V1 laut
   `docs/arbeitskarten/13-kernmigration.md` standardmäßig aus. Kein stiller
   Import als V2-Regel.
3. **UI-/Renderingzugriffe auf Simulation:** `demo/main.gd` und
   `render/world_view.gd` lesen/schreiben Weltzustand; V2-701 verlangt reine
   View-/Snapshot-Trennung.
4. **Implizite Caches als autoritativer Zustand:** `data_catalog.gd` nutzt
   statisches `_loaded`, `pathfinder.gd`/`road_graph.gd` nutzen Pfad-/Route-Caches.
   In V2 sind Caches abgeleitet und versioniert zu invalidieren.
5. **Snapshot-/Restore-API:** `tests/m2_bench_generate3.log.err` und
   `generate4.log.err` dokumentieren `Nonexistent function 'get_next_seq'`;
   V1-Snapshot ist kein V2-Save-Vertrag.
6. **M2/M3 nicht bestanden:** 5-min-Produktionslauf 21.144/21.600 Ticks
   (97,89 %), 6,33 s Clamping, keine drei Läufe; 30-s-Piloten sind kein M2/M3.
7. **Delta-Clamping/Zeitverlust:** dokumentiert in
   `docs/arbeitskarten/03-benchmark.md`; V2 muss reale und simulierte Zeit
   getrennt ausweisen.
8. **Tiere mit ausstehenden Events nach Tod:** in Docs als Performance- und
   Korrektheitsrisiko markiert; betrifft `animal_system.gd`.
9. **Kameraunabhängigkeit nicht end-to-end belegt:** V1-Doku sagt nur, dass im
   untersuchten Kern keine direkte kameraabhängige Aktivierung gefunden wurde.
10. **Keine Lizenz:** siehe Abschnitt 1; blockiert jeden Datenimport bis zur
    ausdrücklichen Klärung.

## 9. Offene Provenienz- und Übernahmefragen (`verify`)

1. **Lizenz aller V1-Inhalte:** keine `LICENSE`/`COPYING`/`NOTICE`/SPDX-Header.
   Wer darf die JSON-Dateien nach V2 kopieren? Bis zur Antwort bleibt
   `reuse-data` eine Absicht, keine Freigabe.
2. **Autorschaft der JSON-Dateien:** `plugin.cfg` nennt nur `WimmelWorld` als
   Autor. Nicht belegt, ob die JSONs vollständig projektintern erstellt wurden.
3. **JSON-Schema:** keine Schemaversion, keine Validierung mit Exit-Code;
   `data_catalog.gd` erzwingt nur genau 5 politische Traits und warnt bei
   unbekannten IDs. V2 braucht einen eigenen Vertrag.
4. **`order`-Lücke:** Fraktionen haben `order` 0, 1 und 3; `order: 2` fehlt.
   Vermutlich untote Fraktion im Code, aber nicht belegt → vor Import klären.
5. **Log-Seeds/-Hardware:** Die meisten Logs enthalten keinen Seed und keine
   Hardware. Die Zuordnung stammt aus Skripten/Docs → `P2 / verify`.
6. **`user://`-Snapshot:** `ww_m2_entry_snapshot.json` liegt nicht im Repo.
   Nicht kopierbar; nur durch erneutes Ausführen von
   `WW_BENCH_MODE=generate` erzeugbar.
7. **Testzahl:** Docs nennen 474 Checks; die aktuelle Suite wurde im Rahmen
   dieses Inventars **nicht** ausgeführt. Vor V2-006 neu messen.
8. **Spätere Assets:** Aktuell keine Binärassets. Falls später Screenshots,
   Texturen oder Sounds auftauchen, ist eine separate Lizenzprüfung nötig.

## 10. Prüfvermerk

- Gelesen: `V2/OLD_DATA.md`, `V2/TODO.md`, `V2/ARCHITECTURE.md`,
  `V2/README.md`, `V2/ROADMAP.md`.
- Geprüft: `addons/wimmelworld/data`, `addons/wimmelworld`, `demo`, `tests`,
  `docs`, `project.godot`.
- Keine V1-Datei verändert, keine Datei kopiert, keine Tests ausgeführt.
- Neu angelegt: ausschließlich `V2/INVENTORY.md`.
- Nächster sinnvoller Schritt: V2-205 erst nach Klärung von Abschnitt 9,
  insbesondere Lizenz und JSON-Schema.