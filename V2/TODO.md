# V2-TODOs

Status: Planung. `[ ]` bleibt offen, auch nach Untersuchung; `[x]` erst nach
erfülltem Akzeptanzkriterium.

Jede Aufgabe nennt Ziel, Ergebnis und Prüfung. Vor neuen fachlichen Regeln
werden die Alternativen im jeweiligen Gate vorgelegt.

> Verbindliche, detaillierte V1-Paritäts-Roadmap: `V1_PARITY_ROADMAP.md`.
> Wichtig: Der V1-Code mit 24-h-Feldern ist ein Prototyp. Ziel ist die
> jährliche Ernte aus `docs/arbeitskarten/12-wirtschaft-arbeit.md`.
## Gate 0 — Bootstrap und Inventar

- [x] **V2-001 — V2-Godot-Projekt anlegen**
  - Eigenes `V2/project.godot`, Headless-Start, `V2/tests/`.
  - Kein Import des V1-Monolithen.
  - Prüfung: leere V2-Testszene läuft headless und endet mit Code 0.

- [x] **V2-002 — V1-Inventar dokumentieren**
  - Daten, Assets, Tests, Szenarien, Seeds, Messungen und bekannte Risiken
    aus V1 in `V2/INVENTORY.md` erfassen.
  - Prüfung: jede geplante Übernahme hat Quellpfad, Zweck, Lizenzstatus und
    Zielpfad.

- [x] **V2-003 — Tick-/Zeitmodell entscheiden**
  - Hybrid aus globalem Tick und individuellen logischen Terminen.
  - Ergebnis in `V2/docs/adr/0001-time-model.md`.

- [x] **V2-004 — Kartenmaßstab und Startwelt entscheiden**
  - Konfigurierbare kleine Startwelt, Produktionsprofil separat.
  - Ergebnis in `V2/docs/adr/0002-world-scale.md`.

- [x] **V2-005 — Agentenspeicher entscheiden**
  - Hybrid-Agentenspeicher: Objekt-/Metadaten für kalten Zustand, Arrays für
    heiße Felder.
  - Ergebnis in `V2/docs/adr/0003-agent-storage.md`.

- [x] **V2-006 — Test-/Messbasis definieren**
  - Fester Seed, Warm-up, Szenario, Hardware, Dauer, p50/p95/p99,
    Eventzahl, Wandzeit, M2/M3 getrennt.
  - Ergebnis in `V2/docs/adr/0004-benchmark-basis.md`.

## Gate 1 — Deterministischer Kernel

- [x] **V2-101 — Sim-Zeit und Clock**
  - Ganzzahlige Ticks, keine Frame-Abhängigkeit.
  - Prüfung: gleiche Zeitfolge bei unterschiedlichen Batch-Größen.

- [x] **V2-102 — Scheduler `(time, seq)`**
  - Min-Heap, stabile Reihenfolge, deterministische Serialisierung.
  - Prüfung: gleiche Event-Reihenfolge bei wiederholten Läufen.

- [x] **V2-103 — RNG-Streams**
  - Getrennte Streams für Welt, Agenten, Wirtschaft.
  - Prüfung: eine Systemänderung verändert keine fremden Streams.

- [x] **V2-104 — Event-/Handler-Vertrag**
  - Kompakte Events, Handler-Registry, keine Node-Abhängigkeit.
  - Prüfung: unbekannte Events ändern keinen Handlerzustand.

- [x] **V2-105 — Snapshot-Gerüst**
  - Version, Clock, RNG, Scheduler.
  - Prüfung: gleicher Snapshot nach Restore und gleicher Fortsetzung.
  - Hinweis: Handler werden nach Restore erneut registriert.

- [x] **V2-106 — Erster Testagent**
  - Ein Agent, ein logischer Termin, keine Weltlogik.
  - Prüfung: gleicher Zustand bei unterschiedlichen Step-Batches.

## Gate 2 — Welt und Agenten

- [x] **V2-201 — Karten-/Ressourcen-/Gebäudestores**
  - Klare Besitzer und getrennte Versionen.
  - Prüfung: unveränderte Auswahl nach Save/Load.

- [x] **V2-202 — Zellindex für statische Dinge**
  - Deterministische Kandidaten und Gleichstände.
  - Ordnung: Distanz, dann x, dann y, dann stabile ID.
  - Prüfung: Referenzvergleich mit linearer Suche.
  - Offen: Kopplung des Index an den WorldMap-Store ist noch nicht erfolgt.

- [x] **V2-203 — Agentengrundzustand**
  - Identität, Position, Hunger, Energie, Termine, Tätigkeit.
  - Prüfung: 10k-Strukturtest ohne Metadaten-Dictionaries im Hotpath.

- [x] **V2-204 — Zeitabhängige Position**
  - Binärsuche über kumulierte Pfadzeiten.
  - Prüfung: Ankunft exakt zum Termin, keine Frame-Abhängigkeit.

- [x] **V2-205 — Eigene V2-Datenbasis**
  - Eigene V2-JSONs für Spezies, Fraktion und Traits; keine V1-Kopien.
  - Prüfung: Herkunft, Zielpfade, Validierung und Determinismus.

## Gate 3 — Entscheidungen und Tätigkeiten

- [x] **V2-301 — Aktivitätszustände**
  - `IDLE`, `WORK`, `SEEK_FOOD`, `EAT`, `SLEEP`, `TRAVEL`, `DANGER`.
  - Prüfung: deterministische Übergänge.

- [x] **V2-302 — Dringlichkeit und Unterbrechung**
  - Gefahr > akute Versorgung > Arbeit/Routine.
  - Prüfung: normaler Arbeits-Termin unterbricht keine akute Versorgung.

- [x] **V2-303 — Fortsetzung nach Pause**
  - Arbeitsziel/Building und Zustand prüfen.
  - Prüfung: keine ständige Hin-und-her-Wechsel-Schleife.

- [x] **V2-304 — Lokale Anbieter-/Zielsuche**
  - Geschätzte Reisekosten, stabile ID nur als Gleichstand.
  - Prüfung: Verfügbarkeit am Ziel erneut geprüft, keine Reservierung.
  - Ergebnis: eigene Siedlung vor anderen, danach Kosten, dann Provider-ID;
    `src/decisions/provider_search.gd` ist rein und ohne Pfadsuche.

- [x] **V2-305 — Externe Wake-ups**
  - Gefahr, Job, Gebäude, Weg.
  - Prüfung: sofortige Zustellung ohne Polling; alte Events wirkungslos.
  - Ergebnis: `src/events/wakeup_registry.gd` ist eine reine Registry mit einer
    monotonen Version pro Ziel-ID; `src/events/wakeup_runtime.gd` plant je
    Änderung genau ein `external_wakeup`-Event über den bestehenden
    `(time, seq)`-Scheduler. Der Handler akzeptiert nur die aktuelle Version;
    veraltete/ungültige Wake-ups ändern keinen Zustand und erzeugen keine
    Folgeevents. Quellen: `danger`, `job`, `building`, `path`.

## Gate 4 — Accounting

- [x] **V2-401 — Accounting-Vertrag**
  - 2–3 Alternativen für Produktion/Löhne und Gleichzeitigkeit.
  - Prüfung: dokumentierte Entscheidung und versionierte Abweichungen.
  - Ergebnis: `docs/adr/0005-accounting.md`; 30-Tick-Termine, Betriebskonto,
    individuelle Intervalle, Materialisierung vor Zugriff, keine Reservierung.

- [x] **V2-402 — Individuelle Arbeitsintervalle**
  - Beitritt/Austritt/Unterbrechung/Reste.
  - Prüfung: keine doppelte Buchung.
  - Ergebnis: `src/economy/work_account.gd` mit stabiler Ordnung, Cursor,
    Pending bei Austritt und genau einmaliger Materialisierung.

- [x] **V2-403 — Betriebskonto-Materialisierung**
  - Fällige Beiträge vor Bestands-/Lohnzugriffen.
  - Prüfung: keine zukünftigen Beiträge; Bestands-/Kassenprüfung in V2-404.
  - Ergebnis: `flush_until`/`due_check` und `src/economy/accounting_runtime.gd`
    mit eigenen Term-Events pro Konto. Begrenzter Kern: Bestände, Löhne und
    Negativbestandsprüfung folgen getrennt in V2-404.

- [x] **V2-404 — Waren-/Lohnknappheit**
  - Volles Lager, fehlende Ressource, knappe Kasse.
  - Prüfung: deterministische Reihenfolge und Bilanz.
  - Ergebnis: `src/economy/business_ledger.gd` mit explizit konfigurierten
    Ressourcen (id, Kapazität, Anfangsbestand) und Kasse. `produce`/`consume`/
    `pay_wage` sättigen und melden Overflow/unmet/shortfall; `settle_claims`
    verarbeitet Claims in Eingabereihenfolge ohne Umsortierung. `get_balance`,
    `get_state`/`set_state` sind versioniert und halten die konfigurierte
    Ressourcenreihenfolge. Tests: `tests/test_business_ledger.tscn`.

- [x] **V2-405 — Alt/Neu-Messung**
  - Identische Last, Seed, Warm-up. Accounting-Smoke vorhanden, aber keine Messung.
  - Prüfung: Events, Beiträge, Wandzeit, p95/p99; keine pauschale Prozentzahl.
  - Ergebnis: `tests/benchmark_accounting.tscn` misst Alt (direkte
    Term-Settlement-Referenz ohne Kernel-Events) gegen Neu (WorkAccount +
    AccountingRuntime + BusinessLedger mit Kernel-Term-Events). 100 Teilnehmer,
    22 Terme (2 Warm-up, 20 gemessen), Seed 20261108, keine RNG-Nutzung.
    Beide Modi: contributions 2200, stock 66000, cash 934000. Rohdaten
    (`total_us`, `p50_us`, `p95_us`, `p99_us`, `max_us`) via
    `V2_ACCOUNTING_BENCH`-Zeilen; Perzentildefinition nearest-rank.
    Technische Messung, kein M2/M3; Alt ist lokale Referenz, kein V1-Import.

## Gate 5 — Navigation

- [x] **V2-501 — Lokaler Pfad und Cache**
  - Map-/Road-/Building-Version im Schlüssel. Cache-Fingerprint enthaelt jetzt
    Map-, Building- und Road-Version; eine Aenderung einer der drei leert den
    gesamten Cache.
  - Pruefung: Blockaden und Restore invalidieren korrekt. Tests:
    `tests/test_world.tscn`, `tests/test_grid_pathfinder.tscn`.
  - Ergebnis: `WorldMap` hat einen echten Road-Store (`add_road`/`remove_road`/
    `get_road`/`has_road`/`get_road_ids`/`road_count`/`road_version`) mit
    unabhaengiger Version, in `get_state`/`set_state` enthalten;
    `STATE_VERSION` 2, altes Schema 1 wird mit `push_error`/`false` abgelehnt.
    Roads sind nur statische Versionierungs-Records und haben noch keine
    Walkability-Semantik.

- [x] **V2-502 — Wiederverwendbare Routengeometrie**
  - Start, Ziel, Geschwindigkeit und Reisezeit getrennt.
  - Prüfung: gleiche Geometrie, individuelle Ankunft. Tests:
    `tests/test_route_geometry.tscn`.

- [x] **V2-503 — Hierarchisches Routing prüfen**
  - Nur bei gemessenem Bedarf.
  - Prüfung: Vergleich mit lokalem A* und klare Semantik.
  - Ergebnis: **geprüft, nicht als Default eingeführt.** RoadGraph, HierarchicalRouter und `start_travel_via_graph` bleiben optional/experimentell.
  - Hinweis: `benchmark_hierarchical` (20 Cluster/60 Knoten) und `benchmark_hierarchical_scale` (1.000 Cluster/3.000 Knoten/3.999 Kanten, 950 Messanfragen) zeigen in diesen Profilen keinen Vorteil: flat p95 ~18,9ms, hierarchical p95 ~173ms; Kosten identisch.
  - Kein M2/M3-Nachweis; die Hierarchie ist für größere reale Stadtnetze erneut zu bewerten, aber derzeit nicht Default.

## Gate 6 — Persistenz

- [x] **V2-601 — Save-Versionierung**
  - Schema, Aktivität, Termine, Konten, RNG, Sequenz, Konfiguration.
  - Prüfung: alte Saves sichtbar ablehnen oder explizit migrieren.

- [x] **V2-602 — Fortsetzung nach Save/Load**
  - Vor/nach Buchung, Unterbrechung und Reise.
  - Prüfung: kein Snapshot-Roundtrip als alleiniger Nachweis.

- [x] **V2-603 — Replay-Vertrag**
  - Initialzustand, Version, Eingaben, RNG, Zeitpunkte.
  - Prüfung: reproduzierbarer Verlauf.

## Gate 7 — Darstellung

- [x] **V2-701 - View-/Snapshot-Trennung**
  - Darstellung liest nur, schreibt nie Simulation.
  - Prüfung: Kamera/Zoom/Sichtbarkeit verändern keinen Zustand.

- [ ] **V2-702 — Chunk-/Instancing-Strategie**
  - Nach Messung, nicht vorab.
  - Prüfung: keine Simulationsfilterung.

- [ ] **V2-703 — Minimap/Hover**
  - Nur abgeleitete Views, keine Hotpath-Scans.
  - Prüfung: gleiche Simulation bei anderer UI-Aktivität.

## Gate 8 — Skalierung und Abnahme

- [x] **V2-801 — 1k-/10k-Profile**
  - Gleiche Seeds, Last, Warm-up, Cachezustand.
  - Prüfung: Eventzahl, p95/p99, Wandzeit, Speicher.
  - Ergebnis: `tests/benchmark_profiles.tscn` misst Population 1.000/10.000
    mit Seed 20260808+Population, 60 Ticks (5 Warm-up, 55 gemessen), je Agent
    ein Term bei 10..59 und Accounting-Terme 30/60. Beide Profile:
    contributions=population*2, agent_events=population,
    deliveries=population*2, scheduler_remaining=1, RNG unveraendert.
    Technische Rohdaten, kein M2/M3.

- [ ] **V2-802 — M2**
  - Drei vollständige gültige Läufe, alle WW-11-Kriterien.
  - Prüfung: nicht aus Kurzbenchmarks ableiten.

- [ ] **V2-803 — M3**
  - Separater grafischer Nachweis.
  - Prüfung: Kamera, Zoom, Chunks, UI getrennt.

## Gate 9 - V1-Featureparität

- [x] **V2-901 - Paritätsmatrix und Szenariovertrag**
  - Feature-Gruppen, Reihenfolge und Akzeptanz dokumentieren.
  - Ergebnis: `FEATURE_PARITY.md`.

- [x] **V2-902 - Snapshot-basierter Welt-Slice**
  - Karte, Siedlungen, Gebäude, Ressourcen, Wege und Agenten sichtbar machen.
  - Nur lesende Views, keine Simulation in Nodes.

- [x] **V2-903 - Eigene V2-Weltinhalte**
  - Siedlungen/Gebäude/Ressourcen/Wege mit Versionen und Validierung.

- [x] **V2-903b - Globaler prozeduraler Content-Snapshot**
  - Siedlungen/Gebäude/Straßen deterministisch aus Seed und Terrainformel.
  - Separater Snapshot ohne WorldMap-/Save-Store-Änderung; Straßen per
    Makro- und lokalem Terrain-A*.
  - Tests: `tests/test_procedural_world.tscn`; Renderer-Layer im
    `terrain_visual_smoke`.

- [~] **V2-903d - Jahres-Feldwachstum, Ernte und Ressourcen-State**
  - **Erledigt:** 365-Tage-Kalender, Aussaat-/Erntefenster, Jahresfeldzustand,
    15-%-Saatgutreserve, Pflügen/Aussaat/Pflege/Ernte mit Arbeitsfortschritt,
    Pflegepflicht und savebarer Feldzustand.
  - **Offen:** Jahresbilanz für Grain/Saatgut/Futter/Haushalte, Feldanzahl und
    Ertrag, Felder im landwirtschaftlichen Ring.
  - Tests: `tests/test_sim_calendar.tscn`, `tests/test_farming_runtime.tscn`,
    `tests/test_runtime_terrain_world.tscn`.

- [~] **V2-903e - Hybrid-Tierhaltung**
  - **Erledigt:** Eine Herde pro Farm, Tages-Batch, Futter/Pflege/Produktion,
    Save-State, Startfutter 365 Tage/Herde, Gesundheit/Tod, Alterskohorten,
    jährliche Zucht, Schlachtauftrag als Bauernarbeit, Milch/Fleisch.
  - Einzeltier-Marker sind reine, deterministische Anzeige (max. 8 pro Herde);
    keine Einzeltier-Simulation.
  - **Offen:** Futterbilanz, konkrete Produktketten, Wildtiere, Jagd, Fischerei.
  - Tests: `tests/test_livestock_runtime.tscn`,
    `tests/test_runtime_terrain_world.tscn`.
- [x] **V2-903c - Ressourcen-Scatter und Feldfrüchte**
  - Bäume/Felsen/Beeren deterministisch aus Seed/Biom, ohne Chunk-/RNG-/Clock-Zugriff.
  - Felder tragen Crop-Metadaten (`grain`, reif, Fortschritt).
  - Tests: `tests/test_resource_field.tscn`; Ressourcenmarker im Chunk-Bake.
- [x] **V2-902d - Chunk-lazy Terrainquelle**
  - 32 × 32-Chunks deterministisch aus Seed, FIFO-Cache, Ring-Preload.
  - Keine Vollwelt-/Vollbacken-Pflicht; Chunks sind abgeleitet.
  - Tests: `tests/test_terrain_chunk_source.tscn`.

- [x] **V2-902b - 8-px-Tile-Renderer**
  - Prozedurale Pixel-Art, 3 m/Tile, V1-nahe Top-down-Kamera, getrennte Layer.
  - Renderer liest nur SimulationView; Welt bleibt headless.
  - Prüfung: visueller Smoke, Headless-Start, keine Simulationsmutation.

- [x] **V2-902c - Große chunked Weltbasis**
  - 4096 × 4096 Tiles, 32 × 32-Chunks, 3 m/Tile, 8 px/Tile.
  - Deterministischer Kontinent mit Küste und wenigen Biomen.
  - Chunk-lazy Terrain/Walkability; globale Objekte unabhängig von Chunks.
  - Feste Testseeds; keine Kamera-/Chunk-Filterung der Simulation.
  - ADR: `docs/adr/0007-world-scale.md`.

- [ ] **V2-904 - Spezies, Traits und Fraktionen**
  - Eigene V2-Daten und Anwendung auf Agenten.

- [~] **V2-905 - Jobkatalog und Betriebe**
  - Jobs, Arbeitsplätze, Tagesfenster und Pendelbindung vorhanden; Auswahl, Wechsel und Löhne offen.

- [ ] **V2-906 - Wirtschaftsparität**
  - Produktion, Verbrauch, Lager, Löhne, Kasse und Knappheit.

- [~] **V2-907 - Tiere und Bevölkerung**
  - Nutztierherden und Aggregat-Lifecycle teilweise vorhanden; Wildtiere, Jagd, Fischerei, menschlicher Lebenszyklus offen.

- [ ] **V2-908 - Fraktionen, Konflikte und Handel**
  - V1-Featureumfang mit V2-eigenen Regeln.

- [~] **V2-909 - Welt-/Wirtschafts-Persistenz**
  - Versioniertes Binär-Save und Runtime-Restore vorhanden; Migration, Replay und Keyframes offen.

- [ ] **V2-910 - M2/M3-Paritätslauf**
  - Identische Last, Seed und Zeitbasis; M2/M3 getrennt.

## Sofortiger Start

Empfehlung: **P0 zuerst vollständig abschließen.**

1. **P0-1 Weltmodell: erledigt.** `TerrainWorldMap` ist Runtime-/Content-Owner;
   Catalog validiert, Builder liefern Daten.
2. **P0-3 Futterpriorität: erledigt.** Futter-Batch läuft vor dem
   Haushalts-Batch; Saatgut bleibt ein separater Bestand.
3. **P0-2 Jahresbilanz** für Grain, Saatgut, Haushalte, Futter, Verluste,
   Reserven und Mehrjahrestest kalibrieren.
4. **P0-4 Eventbudget** ist für 1k/10k inkl. Batchmaxima und Stale=0\n   gemessen; Eventprofil liegt vor. Hauptkosten: Accounting-Term, Arrival-Batch,\n   Due-Batch. Performance optimieren.
5. **P0-5 Doku** konsistent halten; keine veralteten 24-h-/5-m-Aussagen.
6. **P0-6 P0-Abnahme** durchführen, erst danach P1-Ausbau fortsetzen.

V2-001 bis V2-006, Kernel, Agenten und der technische Welt-/Visual-Slice sind
vorhanden. V2-905, V2-907 und V2-909 sind teilweise erledigt. M2/M3 bleiben
bis nach P0 und einer definierten Paritätslast offen. Keinen V1-Code kopieren.