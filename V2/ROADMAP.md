# V2-Roadmap

Stand: 2026-11-09

> Detaillierte V1-Paritätsplanung und TODO-Liste: V1_PARITY_ROADMAP.md.

## Zielbild

WimmelWorld V2 ist ein eigenständiges Godot-Projekt unter `V2/`, das die
bestehende V1 nicht verändert. Es startet mit einem kleinen, sauberen
Simulationskern und wächst in vertikalen Scheiben.

Ziel:

- mindestens 10.000 gleichzeitig lebende, individuelle und weltweit aktive
  Bewohner plus Tiere
- deterministisch, kameraunabhängig, speicher- und replayfähig
- Speed 3 mit etwa 20 realen Minuten pro Welttag
- stabile 60 FPS auf der dokumentierten Zielmaschine als mittelfristiges Ziel
- echte M2- und M3-Abnahmen, getrennt und ohne Abkürzungen

## Leitprinzipien

1. **Kleine vertikale Scheiben** statt Großumbau.
2. **Ein Zustandsbesitzer** pro Feld; Caches sind abgeleitet.
3. **Logische Termine** statt Frame-Polling.
4. **Individuelle Zustände** nicht durch Betriebs-/Weltaggregate ersetzen.
5. **Abrechnung ist nicht Entscheidung.**
6. **Routen und Bedürfnisse sind zeitbasiert**, nicht frameabhängig.
7. **Eigene V2-Daten und Assets**; V1 dient als Referenz, nicht als Importquelle.
8. **M2 und M3 bleiben getrennt.**

## Phasen

### Phase 0 — Bootstrap und Inventar

Ziel: V2 als eigenes, isoliertes Projekt starten.

- V2-Godot-Projekt mit Headless-Testbarkeit
- klare Ordnerstruktur gemäß `ARCHITECTURE.md`
- V1 bleibt unverändert
- Inventar von Daten, Assets, Tests, Szenarien und Messwerten
- Entscheidungsgates für Tick-/Zeitmodell, Kartenmaßstab, Agentenspeicher,
  Accounting und KI-Modell vorbereiten

**Gate 0:** V2 startet headless leer; Tests laufen; V1-Inventar ist
dokumentiert; keine V1-Datei verändert.

### Phase 1 — Deterministischer Kernel

- ganzzahlige Sim-Zeit
- Scheduler mit `(time, seq)`
- getrennte RNG-Streams
- Event-Records und Handler-Registry
- Snapshot-/Restore-Gerüst
- ein einzelner Testagent als erste vertikale Scheibe

**Gate 1:** Wiederholte Läufe mit gleichem Seed ergeben identische Snapshots;
Batch-Größen verändern die Sim-Zeit nicht; Event-Reihenfolge ist stabil.

### Phase 2 — Welt, Agenten und Raum

- Karte, Ressourcen, Gebäude, Siedlungen
- Zellindex und deterministische Kandidatensuche
- Agentenspeicher mit Identität, Bedürfnissen, Position und Terminen
- zeitabhängige Positionen
- eigene V2-Datenbasis; keine V1-Datenübernahme

**Gate 2:** Ein Agent kann Ressourcen finden, sich zeitbasiert bewegen,
ankommen und Bedürfnisse ändern; Kamera existiert im Test nicht.

### Phase 3 — Entscheidungen und Tätigkeiten

- Aktivitätszustände Arbeit, Versorgung, Essen, Schlaf, Reise
- Dringlichkeit, Unterbrechungen und Fortsetzung
- Job-/Arbeitsplatzbindung
- lokale Anbieterlisten und Reiseziele
- Gefahr als gezielter Wake-up

**Gate 3:** Stabil Arbeit, Hunger-Unterbrechung und Rückkehr zur Arbeit sind
deterministisch; ein normaler Arbeits-Termin beendet keine akute Versorgung.

### Phase 4 — Accounting und Wirtschaft

- individuelle Arbeitsintervalle
- Betriebs-/Haushaltskonten
- Produktion, Löhne und Bestand getrennt
- Materialisierung vor Zugriffen
- keine doppelten Buchungen
- Entscheidung über Reihenfolge bei Knappheit

**Gate 4:** Bilanz, Löhne, Reste und Unterbrechungen stimmen; die
50-%-Eventprobe zählt nur bei einer realen Messung.

### Phase 5 — Navigation und Reisen

- Routen-Cache und wiederverwendbare Geometrie
- zeitabhängige Reise
- hierarchisches Straßenrouting erst nach gemessener Notwendigkeit
- keine erzwungenen Umwege

**Gate 5:** Kandidatensuche, Reiseziel und Ankunft bleiben korrekt;
Cache-Invalidierung und Save/Restore sind geprüft.

### Phase 6 — Persistenz und Replay

- versionierter Save-Vertrag
- Termine, Konten, RNG, Sequenz und Konfiguration
- deterministische Indexrekonstruktion
- ausdrückliche Migration oder sichtbare Ablehnung
- Replay-Vertrag

**Gate 6:** Save/Load vor und nach Buchung, Unterbrechung und Reise ergibt
denselben weiteren Verlauf.

### Phase 7 — Darstellung und UI

- Views lesen nur Snapshots
- Chunk-/Instancing-Strategie
- Minimap/Hover ohne Simulationszugriff
- Kamera- und Zoomtests

**Gate 7:** Kein Zustandsunterschied bei anderer Kamera, anderem Zoom oder
anderer Sichtbarkeit.

### Phase 8 — Skalierung und Abnahme

- 1.000 / 2.500 / 5.000 / 10.000
- M2: drei vollständige Produktionsläufe mit WW-11-Kriterien
- M3: separater grafischer Nachweis
- Speicher, Save-Größe und Ladezeit

**Gate 8:** M2 mit drei gültigen Läufen; M3 separat grafisch; keine
Kurzbenchmark-Ersatzbehauptung.

### Phase 9 - V1-Featureparität

Vor der finalen M2/M3-Wiederholung wird die sichtbare und fachliche
V1-Paritätsfläche auf V2-Architektur aufgebaut.

- Paritätsmatrix und identisches Vergleichsszenario
- visueller Welt-Slice: 8-px-Tiles, prozedurale Pixel-Art, V1-nahe Kamera, Karte,
  Siedlungen, Gebäude, Ressourcen, Wege, Agenten
- eigene V2-Spezies/Traits/Fraktionen und Bevölkerungslebenszyklus
- Jobkatalog, Betriebe, Arbeit, Produktion/Verbrauch, Lager/Kasse
- Tiere, Fraktionen, Konflikte und Handel im V1-Umfang
- Welt-/Wirtschafts-Persistenz und Snapshot-Renderer
- M2/M3 erst mit derselben Last und klarer V1-Abgrenzung

**Gate 9:** V1-Featureparität ist dokumentiert, sichtbar und headless getestet;
keine V1-Kopie; M2/M3 bleiben separate Abnahmen.

## Nicht Ziele

- keine vollständige Wirtschaftssimulation in Phase 1
- kein Kamera-LOD für Agenten
- keine stillen Eventsprünge
- kein Routing-Großumbau ohne Kostenbeleg
- keine V1-Änderung für V2

## Entscheidungsgates

Vor Implementierung jeweils 2–3 Alternativen vorlegen:

1. Tick-/Zeitmodell: fester Tick, eventgetrieben, Hybrid.
2. Kartenmaßstab und Weltgröße: klein starten oder Zielwelt sofort.
3. Agentenspeicher: Objekte, SoA-Arrays, kompakte Records.
4. Accounting: verzögert, Betriebskonto, Intervall-Lazy.
5. KI: Utility, Zustandsautomat, hierarchische Planung.
6. Navigation: lokaler A*, RoadGraph, hierarchisch.
7. Save-Versionierung und Migrationsgrenze.
