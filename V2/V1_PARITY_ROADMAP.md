# V1-Parität: aktuelle Roadmap

Stand: 2026-11-09  
Geltung: dieser Stand ersetzt die früheren Audit-Zwischenstände in dieser Datei.

## 1. Leitplanken

- V2 ist eine eigenständige Implementierung; V1 ist funktionale Referenz, keine Code- oder Datenquelle.
- **3 × 3 m pro Tile**, 4096 × 4096 Tiles, 32 × 32-Tile-Chunks.
- **1 Tick = 1 Sim-Sekunde**, 86.400 Ticks/Tag, **365 Tage/Jahr**.
- Vier Jahreszeiten: Frühling 1–91, Sommer 92–182, Herbst 183–273, Winter 274–365.
- Eine Haupternte pro Feld und Jahr; Wachstum läuft über Kalendertage.
- Pflügen, Aussaat, Pflege und Ernte sind Arbeitsaufgaben mit Fortschritt, keine Instant-Zustandswechsel.
- Nutztiere werden als **Herde pro Farm** verwaltet und nur als Einzeltiere angezeigt.
- Wildtiere sind ein separates, noch nicht implementiertes System.
- Keine Simulation, die von Kamera, LOD oder UI abhängt.
- Keine per-Agent-/per-Tier-/per-Feld-Events pro Tick. Arbeit läuft über bestehende Batch-Events.
- Der V1-Code mit 24-h-Feldern ist ein Prototyp; Ziel bleibt die jährliche Ernte aus der V1-Planung.
- M2 und M3 bleiben getrennte Abnahmen. Ein Kurz- oder Headless-Lauf ist kein M2-/M3-Nachweis.

## 2. Aktueller Ist-Stand

### Erledigt

- Deterministischer Kernel, `(time, seq)`-Scheduler, RNG-Streams, Event-/Handler-Vertrag.
- Agenten-/State-Grundlage, Motion, Provider-Suche, Wakeups.
- Accounting-Grundlage, SettlementEconomy, Arbeitstage/Arbeitsfenster.
- Globale Welt: Siedlungen, Gebäude, Straßen, Felder, Ressourcen als eigener Snapshot.
- 3-m-Skalierung und strikte Haus-Straßen-Erreichbarkeit.
- `TerrainWorldMap` mit autoritativer Walkability, Footprints und Straßen; Runtime-Default lädt den Snapshot automatisch.
- Jahreskalender und Jahreszeiten.
- Feldkette mit Arbeitsfortschritt:
  `FALLOW → PLOWING → PLOWED → SOWING → SOWN → GROWING → RIPE → HARVESTING → FALLOW`.
- Pflügen 3, Aussaat 2, Ernte 2 Arbeitsankünfte; Pflege ist Pflicht vor der Ernte.
- 15-%-Saatgutreserve; Saatgut wird bei Aussaat verbraucht.
- Feld-, Pflege- und Erntezustand sind savebar.
- Optionaler täglicher Haushaltsverbrauch aus dem lokalen Grain-Stock, gebündelt pro Siedlung.
- Nutztier-Hybridslice:
  - eine Herde pro Farm,
  - Tages-Batch für Futter/Pflege/Produktion,
  - Startfutter 365 Tage pro Herde (provisorisch),
  - Gesundheit, Futterknappheit und Tod,
  - Kälber/Jährlinge/Adulte,
  - jährliche Zucht,
  - Schlachtauftrag als Bauernarbeit,
  - Milch/Fleisch im lokalen Bestand,
  - maximal 8 deterministische Einzeltier-Marker pro Herde als reine Anzeige.
- Versioniertes Binär-Save und `get_state`/`restore_state` für die SettlementRuntime inkl. Felder, Ressourcen, Herden und Zähler.
- Technischer Visual-Slice mit Terrain-LOD, Objekt-Layer, Agentenmarkern, Tiermarkern, Hover/Auswahl, Sidebar und lokaler Minimap.
- LOD-/Fullscreen-Wechsel laden inkrementell; vier LOD-Caches bleiben erhalten; Hintergrund-Precache ist aus.

### Teilweise

- **Weltmodell:** `TerrainWorldMap` ist Runtime-Default, aber `WorldContentCatalog`, Snapshot-Schemata und weitere Weltbesitzer sind noch nicht vollständig vereinheitlicht.
- **Nahrung:** Grain-Ledger mit Jahresarchiv, Futter-vor-Haushalten-Reihenfolge, Saatgutreserve und Balance-Profil (1 Personentag, 2.000 Grain/Feld, 365 Tage Lagerziel + 10 % Puffer). Nahrungsquellen-Mix: 60 % Felder, 15 % Sammeln, 10 % Nutztiere, 15 % Fischerei; nur Felder/Nutztiere sind aktuell simuliert.
- **Arbeit:** Jobkatalog, Arbeitsplätze, Arbeitswege und Tagesfenster existieren; Jobauswahl, Jobwechsel, Ausbildung und Löhne fehlen.
- **Tiere:** Nutztierherden sind teilweise implementiert; Wildtiere, Jagd, Fischerei, konkrete Produktketten und Futterbilanz fehlen.
- **Darstellung:** technischer Slice vorhanden; echte V1-Sprites, vollständige Welt-Minimap, Inspector, Panels, Speed/Pause und Tag/Nacht fehlen.
- **Persistenz:** Binär-Save vorhanden; Migration, Replay und Keyframes offen.
- **Abnahme:** M2 nur PARTIAL; M3 fehlt.

### Offen

- Autoritäres Weltmodell und Schema-Ownership endgültig festlegen.
- Jahresbilanz für Saatgut, Haushalte, Futter, Ernte, Verluste und Reserven.
- Futterpriorität und Knappheitsfolgen.
- Bevölkerung: Spezies, Traits, Alter, Geburt, Tod, Reproduktion.
- Haushalte, Wohnen, Obdachlosigkeit, Haushaltsbudget.
- Jobauswahl, Ausbildung, Produktivität, Löhne, Arbeitslosigkeit.
- Wirtschaft: Warenfamilien, Rezepte, Preise, Markt, Treasury, Handel.
- Wildtiere, Jagd, Fischerei, saisonale Tierzyklen.
- Fraktionen, Territorium, Diplomatie, Krieg, Untote.
- V1-nahe Figuren/Gebäude/Tiere/UI.
- Save-Migration, Replay, Keyframes.
- M2/M3-Abnahme mit identischer Last, Seed und Zeitbasis.

## 3. Roadmap-Phasen

### Phase 0 – Verträge und Grundlagen abschließen

Ziel: Keine widersprüchlichen Welt-, Zeit-, Landwirtschafts- oder Bilanzmodelle.

- [x] 24-h-Farming durch Jahres-Feldzustand ersetzt; 24-h-Code ist Prototyp.
- [x] Einheitenvertrag Tick/Sekunde/Tag/Jahr/Meter/Tile.
- [x] Jahreskalender und Jahreszeiten.
- [x] Footprint-/Occupancy-Ownership in `TerrainWorldMap`.
- [x] Strikte Haus-Straßen-Erreichbarkeit validiert.
- [x] Feldarbeit mit Pflügen/Aussaat/Pflege/Ernte und Fortschritt.
- [x] **P0-1 Autoritäres Weltmodell:** TerrainWorldMap ist die einzige Runtime-/Content-Quelle; Catalog validiert, Builder liefern Daten; Runtime/View lesen content_snapshot().
- [~] **P0-2 Jahresbilanz:** Profil gesetzt: 1 Food = 1 Personentag, 2.000 Grain/Feld/Jahr, 15 % Saatgut, 1 Haushaltsverbrauch/Person/Tag, 365 Tage Lagerziel + 10 % Puffer. Quellenmix 60/15/10/15 % für Felder/Sammeln/Nutztiere/Fischerei. Jahr-1/Jahr-2-Test vorhanden. Der schnelle 10k-Ein-Siedlungs-Diagnoselauf zeigt 5 Sows/0 Harvests; die verteilte 10k-Variante überschreitet 5 Minuten. 10k-Produktion, Performance, Verluste und Hungerkopplung bleiben offen.
- [x] **P0-3 Futter-/Nahrungspriorität:** Futter-Batch läuft vor dem Haushalts-Batch; Saatgut bleibt ein separater Bestand; Überschuss bleibt im Grain-Stock.
- [~] **P0-4 Eventbudget:** 1k/10k-Messung inkl. Batchmaxima und Stale-Zählern vorhanden. 1k Due/Arrival/Work max=100/75/75, 10k=1000/750/750; stale=0. 10k p95 ≈159 ms/p99 ≈187 ms; Optimierung/Abnahme offen.
- [ ] **P0-5 Doku-Bereinigung:** veraltete 24-h-/5-m-/„nicht angebunden“-Aussagen entfernen.
- [ ] **P0-6 P0-Abnahme:** ein Jahr ohne negative Bestände, ohne stille Auffüllung und ohne Per-Agent-Eventflut.

**Exit:** P0 ist geschlossen, wenn Weltmodell, Jahresbilanz, Eventbudget und Doku konsistent sind. Erst danach beginnt der P1-Ausbau vollständig.

### Phase 1 – Welt und Runtime

- [x] Runtime an Terrain/Walkability anbinden.
- [x] Footprints blockieren im autoritativen Grid.
- [x] Straßen, Entrances und Erreichbarkeit anbinden.
- [x] Snapshot als Runtime-Quelle für Siedlungen/Gebäude/Straßen/Felder.
- [~] Gemeinsames Weltobjekt-/State-Modell statt paralleler Schemata.
- [~] Runtime-Save vorhanden; Welt-/Wirtschafts-Schema vollständig konsolidieren.
- [x] Tests: keine Bewegung durch Wasser, Gebäude oder Wände.

**Exit:** Agenten nutzen dieselbe Welt wie der Renderer; ein Weltobjekt hat genau einen Besitzer.

### Phase 2 – Bevölkerung und Haushalte

- [x] `SimCalendar` mit Jahr/Tag/Jahreszeit.
- [~] Tages-/Jahresereignisse im Scheduler vorhanden; Jahresbilanz offen.
- [ ] Spezies/Traits auf Agenten anwenden.
- [ ] Alter, Kind/Erwachsener/Elder, Tod, Geburt, Schwangerschaft/Sporen.
- [ ] Haushalte, Wohnungen, Einzug/Auszug/Obdachlosigkeit.
- [ ] Individuelles Geld, Haushaltsbudget.
- [ ] Startbevölkerung und Startvorräte für ein Jahr.
- [ ] Hunger an lokalen Verbrauch koppeln.

**Exit:** Bevölkerung überlebt ein Sim-Jahr ohne stille Auffüllung; Haushalte sind persistent.

### Phase 3 – Arbeit, Ausbildung und Landwirtschaft

- [~] Jobkatalog, Arbeitsplätze, Arbeitswege, Tagesfenster.
- [ ] Erreichbarkeit, Jobwechsel, Arbeitslosigkeit/Betteln.
- [ ] 3-jährige Ausbildung und Produktivität.
- [~] Arbeitsfenster 7–17 Uhr; saisonale Arbeitsspitzen offen.
- [~] Feldautomat mit Pflügen/Aussaat/Pflege/Ernte/Fallow.
- [x] Saatgutreserve 15 %.
- [~] Lokaler Grain-Stock und Haushaltsverbrauch; Hungerkopplung offen.
- [ ] Jahresbilanz: Produktion, Verbrauch, Reserve, Saatgut, Futter.
- [ ] Felder im landwirtschaftlichen Ring.

**Exit:** Ein Jahr kann ohne Nahrungsimport überleben; die nächste Aussaat ist gesichert; keine tägliche Vollernte.

### Phase 4 – Verarbeitung, Markt und Handel

- [ ] Warenfamilien: pflanzlich/tierisch, Holz, Stein, Erz, Textil, Metall.
- [ ] Mühle, Schmied, Zimmermann, Steinmetz, Bäcker.
- [ ] Gebäude-/Kontolager mit Kapazitäten.
- [ ] Marktpreise, Preisindex, Knappheit.
- [ ] Treasury, Steuern, Minting.
- [ ] Reserven und faire deterministische Zuteilung.
- [ ] Karawanen und physischer Handel.
- [ ] Keine stillen Warenverluste/Doppelbuchungen.

**Exit:** Warenbilanz über ein Jahr ist erklärbar; Knappheit hat reale Folgen.

### Phase 5 – Nutztiere, Wildtiere und Fischerei

- [~] Nutztierherde pro Farm, Futter, Pflege, Gesundheit, Tod.
- [~] Alterskohorten, jährliche Zucht, Schlachtauftrag, Milch/Fleisch.
- [ ] Futterbilanz und konkrete Produktketten.
- [ ] Wildtierarten und Populationen.
- [ ] Jagd und Bestandsschutz.
- [ ] Fischerei mit begrenztem Bestand.
- [ ] Saisonale Tierzyklen.
- [ ] Keine toten Tiere mit ausstehenden Events.
- [x] Keine Einzeltier-Events; Anzeige ist deterministisch und lesend.

**Exit:** Tierbestand und Nahrungsproduktion sind über ein Jahr stabil und bilanzierbar.

### Phase 6 – Fraktionen, Politik, Krieg, Untote

- [ ] Territorium/Grenzen.
- [ ] Diplomatie, Handel, Embargo.
- [ ] Kriege, Soldaten, Belagerung.
- [ ] Dekrete.
- [ ] Befestigungen.
- [ ] Untote/Krypta/Lich optional.
- [ ] Alles deterministisch und save-fähig.

### Phase 7 – Integrierte V1-nahe Darstellung und UI

- [~] Gemeinsame Szene mit Terrain, Content, Ressourcen, Agenten und Tieren.
- [x] Agentenmarker über `position_at`.
- [x] Y/x-Sortierung für Gebäude, Agenten und Tiere.
- [ ] Echte V1-nahe Figuren/Gebäude/Tiere/Animationen.
- [~] Lokale Minimap; Vollwelt-Minimap mit Siedlungen/Straßen/Fraktionen offen.
- [~] Hover/Auswahl; Inspector und Panels offen.
- [~] Sidebar vorhanden; Tabs offen.
- [ ] Speed/Pause-UI.
- [ ] Tag/Nacht.
- [ ] Debug-Pfade/IDs/Heatmap.
- [x] Keine Simulation-LOD; LOD betrifft nur Darstellung.

### Phase 8 – Persistenz und Abnahme

- [x] Versioniertes Binär-Save für SettlementRuntime.
- [~] Welt, Felder, Ressourcen, Herden und Zähler gespeichert; Fraktionen/Wirtschafts-Schema vollständig konsolidieren.
- [ ] Save-Migration oder sichtbare Ablehnung.
- [~] In-Memory-Agent-Replay vorhanden.
- [ ] Keyframes/Rewind.
- [ ] Save-Größe/Ladezeit/Peak-Speicher messen.
- [ ] M2: 10k, reale Systeme, 5 min, 3 Läufe, ≥99 %.
- [ ] M3: grafisch, 5 min, Speed 3, Nah/Fern/Kamerafahrt, p50/p95/p99/Max/FPS.
- [ ] Keine M2-/M3-Abkürzung aus Kurzbenchmarks.

## 4. Prioritäten

### P0 – jetzt abschließen

1. **P0-1 Weltmodell** konsolidieren.
2. **P0-2 Jahresbilanz** für Grain/Futter/Saatgut/Haushalte kalibrieren und testen.
3. **P0-3 Futterpriorität** ist erledigt.
4. **P0-4 Eventbudget** messen und als Test verankern.
5. **P0-5 Doku** auf diesen Stand bringen.
6. **P0-6 P0-Abnahme** durchführen.

Empfehlung: **Ja, P0 zuerst abschließen.** Die bereits vorhandenen P1-Slices (Felder, Herden) bleiben bestehen, aber der nächste große Ausbau sollte erst nach einem belastbaren P0-Abschluss beginnen. Sonst werden Haushalte, Ausbildung und Markt auf einem noch nicht konsolidierten Welt-/Bilanzmodell aufgebaut.

### P1 – nach P0

- Spezies/Traits anwenden.
- Bevölkerungslebenszyklus.
- Haushalte/Wohnen.
- Jobauswahl/Wechsel, Ausbildung, Löhne.
- Hunger-/Nahrungsverbrauch koppeln.
- Mehrjahres-Feld-/Nahrungsbilanz.

### P2 – danach

- Warenfamilien, Rezepte, Markt/Preise, Treasury, Handel.
- Wildtiere, Jagd, Fischerei, Produktketten.
- Fraktionen, Territorium, Diplomatie, Krieg.
- V1-nahe Darstellung/UI.

### P3 – Abnahme

- M2-Szenario mit drei gültigen 10k-Läufen.
- M3 separat grafisch messen.
- Jahres-/Mehrjahresprofile.
- Speicher-, Save-, Lade- und Renderkosten getrennt ausweisen.

## 5. Eventbudget

Harte Regeln:

- Kein Pflicht-Loop über alle Ticks.
- Keine `O(Agenten × Ticks)`, `O(Felder × Ticks)` oder `O(Tiere × Ticks)`-Events.
- Pro Siedlung/Fälligkeit ein Batch-Event für fällige Agenten.
- Landwirtschaft: Saison-/Tages-Batches, keine Events pro Feld und Tag.
- Herden: ein Tages-Batch pro Siedlung, keine Einzeltier-Events.
- Ressourcen: explizite Termine nur für geänderte Tiles, keine Vollscans.
- Neue Eventquellen messen: Events/Tick, Batchgröße, p50/p95/p99, Duplikate/Stale, Kameraunabhängigkeit.

Ziel: normale Ticks deutlich unter 100 Kernel-Events; Lastspitzen nur an echten Terminen; keine 10.000/100.000 Einzel-Events in einem Tick.

## 6. Abnahme

V2 ist erst V1-nah, wenn:

1. Simulation auf der gerenderten Welt läuft.
2. Ein Jahr mit Saatgut, Pflege, Ernte, Futter, Haushalten und Reserven bilanzierbar ist.
3. Haushalte, Wohnen, Jobs und Ausbildung Individuen und Güter verbinden.
4. Waren, Preise, Reserven, Knappheit und Handel über ein Jahr erklärt werden können.
5. Nutztiere und Wildtiere stabil und bilanzierbar sind.
6. Fraktionen Territorium, Diplomatie und Krieg deterministisch abbilden.
7. Welt-, Agenten-, Wirtschafts-, Tier- und Fraktionszustand gespeichert/geladen wird.
8. V1-nahe Darstellung Agenten, Gebäude, Ressourcen, Tiere und UI gemeinsam zeigt.
9. M2 mit drei gültigen 10k-Läufen und M3 separat grafisch bestanden sind.

Bis dahin bleiben M2/M3 und V1-Parität ausdrücklich offen.

## 7. Nächste Reihenfolge

1. **P0-2** Jahresbilanz kalibrieren und Mehrjahrestest bauen.
2. **P0-4** 10k-Eventbudget optimieren; Duplikate/Stale messen, danach P0-6.
3. **P1** Bevölkerung, Haushalte, Jobauswahl, Ausbildung, Löhne.
4. **P2** Wirtschaft, Wildtiere, Fraktionen.
5. **P3** M2/M3 und visuelle Parität.

## 8. Fortschritt

- 2026-11-09: Jahreskalender, Feldzustand und 15-%-Saatgutreserve implementiert.
- 2026-11-09: Pflügen/Aussaat/Pflege/Ernte mit Arbeitsfortschritt; kein Instant-Farbwechsel.
- 2026-11-09: Feldpflege als Pflichtarbeit vor der Ernte.
- 2026-11-09: Hybrid-Tierhaltung mit Herde pro Farm, Tages-Batch und Einzeltier-Anzeige.
- 2026-11-09: Startfutter, Gesundheit/Tod, Alterskohorten, jährliche Zucht und Schlachtauftrag als Bauernarbeit.
- 2026-11-09: Roadmap und TODO auf den tatsächlichen Stand gebracht.

- 2026-11-09: P0-1 erledigt: TerrainWorldMap ist Runtime-/Content-Owner; WorldContentCatalog validiert und baut eine TerrainWorldMap; Runtime/View beziehen den Content-Snapshot aus der Welt.

- 2026-11-09: Grain-Ledger pro Siedlung für Startfutter, Produktion, Saatgutreserve, Futter, Haushalt und Knappheit; Futter-Batch vor Haushalts-Batch. P0-2 bleibt wegen Kalibrierung/Jahrestest offen.

- 2026-11-09: Jahresabgrenzung im Grain-Ledger: Jahr 1 wird beim Jahreswechsel archiviert, Jahr 2 startet mit neuer laufender Bilanz; Test deckt Jahr-1/Jahr-2 und nichtnegativen Bestand ab. Balancewerte bleiben offen.

- 2026-11-09: Balance-Profil gesetzt: 1 Food = 1 Personentag, 2.000 Grain/Feld/Jahr, 15 % Saatgutreserve, 1 Haushaltsverbrauch/Person/Tag, 365 Tage Lagerziel + 10 % Puffer, 1 Futter/Tier/Tag. 10k-Nachfrage 3,65 Mio.; 1.835 Felder liefern 3,67 Mio.; Zielfeldzahl 1.825.

- 2026-11-09: Nahrungsquellen-Mix als Kalibrierung ergänzt: Felder 60 %, Sammeln 15 %, Nutztiere 10 %, Fischerei 15 %. Felder müssen damit nicht 100 % des Bedarfs decken; aktuelle Feldversorgung liegt über ihrem 60-%-Ziel.

- 2026-11-09: Technischer 10k-Jahreslauf: Ein-Siedlungs-Diagnose schnell, aber nur 5 Sows/0 Harvests; verteilte 10k-Variante >5 min. Ledger/Jahresarchiv stabil, Produktion/Performance noch offen. Kein M2/M3-Anspruch.

- 2026-11-09: P0-4-Messung: 1k 47.787 Events, p95 13,7 ms, p99 18,5 ms; 10k 471.462 Events, p95 154,1 ms, p99 183,1 ms, max 231,5 ms (600 Ticks, keine Kamera). Kein M2/M3-Anspruch; 10k-p95 bleibt zu hoch.

- 2026-11-09: P0-4-Batchmessung: 1k Due/Arrival/Work max 100/75/75, 10k 1000/750/750, stale jeweils 0. Die 10k-p95-Spitze bleibt; Optimierung offen.

- 2026-11-09: P0-4-Optimierungsversuch: GridPathfinder-Cache 256→2048 brachte keine p95-Verbesserung (10k 163 ms statt 159 ms, Messrauschen). Cache wieder auf 256 zurückgesetzt; keine Semantikänderung.

- 2026-11-09: P0-4 Eventprofil (10k, Profiling an): Due-Batches 353×7,33 s, Arrival-Batches 157×4,78 s, Accounting-Term 40×1,93 s, Work-Batches 160×1,62 s, Travel 315k×1,11 s, Agent-Due 155k×0,64 s. Langsame Ticks kombinieren Accounting-Term + Due/Arrival/Work. Accounting-Callback ist test-lokal und im Messwert enthalten.

- 2026-11-09: Accounting-Staffelung als optionaler Account-Term-Offset implementiert (Default 0). Test mit 15 Ticks/2 Accounts brachte keine p95-Verbesserung (10k 164 ms statt 157 ms), daher im Benchmark wieder deaktiviert. Nächster Ansatz: Term-/Delivery-Chunking statt nur Term-Offset.

- 2026-11-09: Accounting-Delivery-Chunking optional implementiert (Queue + 1000er-Pakete), aber im 10k-Benchmark keine p95-Verbesserung (166 ms); p50 stieg durch Zusatz-Events. Im Benchmark wieder deaktiviert. Hauptkosten bleiben Arrival-/Due-/Work-Batches.

- 2026-11-09: Agenten-Phasenoffsets getestet. 10k-p95: Offset 0 ca. 166 ms, 10 ca. 136 ms, 20 ca. 102 ms, 40 ca. 96 ms; p50 steigt und Arbeits-/Buchungsdurchsatz sinkt (20: Work 69,8k statt 77,5k, Bookings 123,5k statt 162,8k). Default auf leichten Offset 10 gesetzt; Benchmark nutzt 20 als Optimierungsprofil. Kein M2/M3-Anspruch.

- 2026-11-09: Weiterer Offset-Test: 10k-p95 ca. 125 ms bei Offset 80, p50 ca. 21,7 ms; Arbeits-/Buchungsdurchsatz bleibt unter Baseline. Default bleibt Offset 10, Benchmark nutzt Offset 80 als Optimierungsprofil. P0-4 p95 weiterhin nicht abgenommen.

- 2026-11-09: Aktuelle 10k-Engpassanalyse (Offset 80): Due-Batches 349×6,76 s, Arrival 171×4,50 s, Accounting 40×1,95 s, Work 174×1,60 s, Travel 293.750×1,01 s, Agent-Due 146.500×0,62 s. Tick 60 mit zwei Accounting-Terms allein ~198 ms; Batch-Kollisionen bei 109/183/191/199 ~150–242 ms. Account-Stagger 15 senkt p95 auf ~116 ms, verliert aber Buchungen; vorerst nicht aktiviert.

- 2026-11-09: Accounting-Horizont ergänzt: gestaffelte Terme werden am Simulationsende geklemmt, ohne den letzten Term zu verlieren. Agenten-Offset Default 10, Benchmark 80. Noch offen: No-Ledger-Messung, Due-/Arrival-Hotpath, Batchstaffelung über Offset hinaus.

- 2026-11-09: No-Ledger-Messung (Offset 80, Benchmark-Callback no-op): 10k p95 ≈123 ms statt ≈125 ms mit Test-Ledger. Accounting-Callback ist damit nicht der p95-Haupttreiber; Due-/Arrival-/Work-Batches bleiben maßgeblich. Accounting-Horizont für gestaffelte Terme implementiert.

- 2026-11-09: ADR 0009 angelegt: logische Sekunden bleiben, Ausführung wird event-/intervallbasiert; Speed-Level bestimmen global Detail/Accelerated/Cohort und Render-Abschaltung für Agenten. Erste Umsetzung: speed_profile.gd, Render-Schalter in der View, Tests. Cohort-Simulation und Intervallmodell folgen.

- 2026-11-09: B-Grundlage erweitert: speed_profile.gd definiert Detail/Accelerated/Cohort und Renderpolitik; simulation_speed_controller.gd wandelt Wall-Micros deterministisch in Sim-Ticks um und hält Restsekunden. Renderer kann Agenten/Tiere global abschalten. Intervall-Agentenmodell und Kohortensimulation bleiben offen.

- 2026-11-09: C-Datenbrücke: cohort_aggregator.gd fasst Agenten deterministisch zu Siedlung×Beruf-Kohorten zusammen; Tests V2_COHORT_AGGREGATOR_TESTS_OK. Tägliche Kohortensimulation, Moduswechsel und Save-State folgen.

- 2026-11-09: C-Kohortenprototyp: cohort_aggregator.gd (Siedlung×Beruf) und cohort_runtime.gd mit Tagesproduktion/-verbrauch, Hungerzähler und Save-State; Test über 365 Tage (V2_COHORT_RUNTIME_TESTS_OK). Keine Geburten/Tode, keine Modusintegration; Raten 1 Verbrauch/Person/Tag und 6 Grain/Farmer/Tag sind provisorisch.

- 2026-11-09: Cohort-Mode-Session: Detail→Kohorte, Tagesfortschritt und Session-Save/State implementiert (V2_COHORT_MODE_SESSION_TESTS_OK). Rückweg Kohorte→Detail ist bewusst blockiert, bis Rekonstruktionsregeln entschieden sind.

- 2026-11-09: Approximierter Rückweg Kohorte→Detail: neuer Detail-Runtime ab Kohorten-Tagesgrenze (start_tick), Bevölkerung und Grain-Stock bleiben, Positionen/Needs/Jobdetails werden neu initialisiert. Accounting-Horizont behält einen Sentinel, damit Save/Load bei Termen am Horizont vollständig bleibt.

- 2026-11-09: Approximierter Rückweg Kohorte→Detail implementiert: start_tick im SettlementRuntime, neuer Detail-Runtime am Kohortentag, Bevölkerung/Grain-Stock übernommen; Positionen/Needs/Jobdetails approximiert. Tests V2_COHORT_RETURN_TESTS_OK und V2_COHORT_MODE_SESSION_TESTS_OK. Accounting-Horizont sendet bei Termen am Horizont -1-Sentinel und bleibt savebar.

- 2026-11-09: CohortModeSession an Speed gekoppelt: set_speed_level ≥6 betritt Kohorte, <6 approximiert Detail; advance_wall_micros nutzt feste Wall→Tick-Umrechnung. Kohortenraten in BalanceProfile zentralisiert.

- 2026-11-09: CohortModeSession versioniertes Savefile (cohort_mode_session) mit Modus, Speed, Tick, Detail- und Kohorten-State implementiert; Test speichert/lädt. UI-Kopplung und vollständige Spielstand-Integration offen.

- 2026-11-09: Bugfix Kohortenzeit: _tick wird nicht mehr auf die Tagesgrenze zurückgesetzt; Teil-Tage akkumulieren über Frames. Speed 9 kann damit Tage korrekt hochzählen. Test mit 60 kleinen Wall-Frames (V2_COHORT_MODE_SESSION_TESTS_OK).

- 2026-11-09: C-Kohortenökonomie erweitert: Felder liefern jährliche Ernte, Herden verbrauchen Futter, jährliche Geburten/Tode (provisorisch 30/20 pro 1000) mit Kinderkohorte; Tod entfernt zuerst Arbeits-/Erwachsenenjobs, Kinder zuletzt. Tests V2_COHORT_RUNTIME_TESTS_OK. Keine Alterung/Hungertode.
