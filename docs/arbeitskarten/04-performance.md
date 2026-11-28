# WW-04 – Weltweite Simulation und Rendering optimieren

**Priorität:** P0 · **Status:** offen · **Voraussetzungen:** für die jeweilige
Änderung passende Korrektheitstests aus WW-01/02 und eine vergleichbare
Messbasis aus WW-03. Keine vollständige Fertigstellung aller Karten abwarten.

## Ziel

**Mindestens 10.000 gleichzeitig lebende, individuelle Bewohner** und
mindestens 300 Tiere im Zielprofil weltweit simulieren; bei
Standardgeschwindigkeit Taste 3 möglichst 60 FPS auf der dokumentierten
Zielmaschine. Die schnelle Erreichung des 10.000er-Ziels ist verbindlich;
die Leistung ist noch nicht nachgewiesen. Keine Optimierung darf Entfernung
oder Sichtbarkeit zur Simulationssteuerung machen. Details und
Meilensteine: [WW-11](11-skalierung.md).

## Aktuelle Architekturrichtung

Die schrittweise Kernmigration in [WW-13](13-kernmigration.md) ersetzt die
frühere Anweisung, als nächsten Hauptauftrag ausschließlich weitere
Arrival-/Schedule-Kosten zu zerlegen. Die historischen Messungen unten bleiben
gültige Befunde. Erster Kandidat ist ein fachlich freigegebenes Betriebskonto
für einen begrenzten Beruf; vorher Referenz und Entscheidungsalternativen.
Zuständigkeiten schrittweise trennen, ohne pauschale Dateizerlegung oder
vollständigen Rewrite. Der abgeschaltete Stable-Work-Prototyp behält das
Accounting-Intervall und hat bislang keinen belegten Gewinn.

## Aufgaben

- [ ] Auf Basis von WW-03 die teuersten Szenarien und Anteile bestimmen;
      Prioritäten anhand von Messungen statt Vermutungen setzen.
- [ ] Früh den größten gemessenen Engpass in einer kleinen Änderung angehen;
      1.000-/2.500-/5.000-/10.000-Profile nicht erst nach vollständiger
      Abarbeitung des historischen Backlogs vorbereiten.
- [ ] Scheduler-Verteilung und Dispatch-Kosten untersuchen: stabile Reihenfolge,
      sinnvolle Behandlung ungültierter Events und effiziente Verarbeitung
      gleichzeitiger Ereignisse. Keine willkürliche zeitliche Verschiebung.
- [ ] Zeitbasierte Positionen und Bedürfnisse mit korrekten
      Ereigniszeitpunkten nutzen; doppelte Berechnung und pauschale
      Synchronisierung nur nach Tests reduzieren.
- [ ] Räumlichen Index für bewegte Akteure und lokale Abfragen planen und
      gegebenenfalls einführen. Aktualisierung über Bewegung, Geburt, Tod,
      Teleport und Restore sicherstellen. Sichtbarkeitsindex und
      Simulationsabfragen nicht vermischen; deterministische Treffer- und
      Tie-Reihenfolge testen.
- [ ] Lange Pfade und wiederverwendbare Routen messen; Segment-/Zeitindex oder
      andere nachweislich korrekte Beschleunigung prüfen. Cache-Invalidierung
      bei Straßen-, Gebäude-, Karten- und Restore-Änderungen sichern.
- [ ] Ressourcen-, Gebäude-, Tier- und Gegner-Suchen anhand gemessener Last
      lokalisieren. Ergebnisse und Reihenfolge gegenüber dem Referenzlauf
      erhalten.
- [ ] Chunk-Baking, globale Objekt-Scans, Cache-Eviction und Kamerasprünge
      messen und gezielt optimieren; bestehende Übersichtstextur als Fallback
      erhalten. UI, Minimap, Keyframes und Weltgenerierung gesondert bewerten.
- [ ] Arbeitsspeicher, Chunk-Texturen, Pfad-Caches und Save-Größe bei größerer
      Welt messen; keine unbeschränkten Caches ohne Budget einführen.
- [ ] Datenorientierte Speicherung prüfen: häufige Zustände kompakt getrennt
      von selten genutzter Historie; eindeutige IDs und alle individuellen
      Informationen erhalten. Nutzen mit identischer Last messen, ein
      vollständiges ECS ist nicht automatisch erforderlich.
- [ ] Hierarchische Straßenrouten und gemeinsame Zielpfade bzw. Flow-Fields
      für geeignete Fälle messen. Relevante Wege, Begegnungen, Zeitpunkte und
      Cache-Invalidierung kontrollieren; geändertes Verhalten nicht als reine
      Optimierung ausgeben.
- [ ] Parallelisierung nur für nachweislich geeignete unabhängige Arbeit
      untersuchen; Ergebnisse und Ressourcenkonflikte deterministisch
      übernehmen. Gemeinsame `AStarGrid2D`-Instanzen nicht gleichzeitig aus
      mehreren Threads verwenden; Godot-Thread-Safety beachten.
- [ ] Falls Profiling nach algorithmischen Verbesserungen einen passenden
      Engpass zeigt, einen begrenzten nativen GDExtension-Prototyp mit
      GDScript-Referenz vergleichen. Ergebnisgleichheit, Build-/Plattform-
      Aufwand und Save-Kompatibilität bewerten; kein vollständiger Rewrite
      und keine neue Abhängigkeit ohne begründete Entscheidung.

## Abnahme

- [ ] Jede Optimierung hat vergleichbare Vorher/Nachher-Messung mit WW-03,
      benanntem Szenario, Laufzeit, Warm-up, Samplezahl und Hardware.
- [ ] WW-01/02-Regressionen bestehen; relevante Weltzustände und Eventreihenfolge
      ändern sich nicht still. Bei bewusst anderem Verhalten vorher Entscheidung
      einholen und Änderung getrennt kennzeichnen.
- [ ] Für die definierte Zielmaschine ist mittelfristig 16,67 ms als
      60-FPS-Framebudget zu verfolgen. Zunächst p95/p99 und Maximum berichten;
      p95 unter 16,67 ms allein ist **kein** Nachweis stabiler 60 FPS.
- [ ] Kamera-Sprünge, Phasenwechsel und Weltwechsel sind im Messprofil enthalten;
      das bisherige Ziel „kein Hänger über 250 ms“ ist gesondert zu prüfen.
- [ ] Falls Ziele nicht erreicht werden, konkrete Restkosten und nächsten
      Mess-/Optimierungsschritt dokumentieren, keine Erfolgsmeldung vortäuschen.
- [ ] WW-11-Nachweis für 10.000 aktive Individuen, Simulationszeit,
      Szenariobelastung und korrekte Ereignisse ist erfüllt; offene FPS-Ziele
      getrennt ausweisen.

## Abgestimmtes Such-, Ziel- und Reisemodell (2026-11-07)

**Status:** Designrichtung abgestimmt, noch nicht als umgesetzt oder gemessen
abgenommen. Diese Regeln gelten auch für andere Waren und Dienste, nicht nur
Nahrung. Sie sind teilweise bewusste Verhaltensänderungen und getrennt von
semantikerhaltenden Optimierungen zu entwickeln und zu vergleichen.

### Ziele und Anbieter

- Feste Arbeitsziele als Gebäude-ID plus validierten, erreichbaren Eingang
  speichern. Bei Jobwechsel, Gebäudeentfernung/-verlagerung oder relevanter
  Eingangs-/Navigationsänderung aktualisieren. Vorhandene Speicherung zuerst
  prüfen und wiederverwenden; eine Koordinate allein ist keine gültige
  Arbeitsplatzidentität.
- Versorgungskette: zuerst Vorrat zuhause, dann Anbieter der eigenen Siedlung,
  danach Nachbarsiedlungen. Die lokale Präferenz gilt allgemein für Waren und
  Dienste; Arbeitsplatzzuweisung bleibt separat von Einkaufszielsuche.
- Anbieter der eigenen und benachbarten Siedlungen sind bekannt. Gepflegte
  Anbieterlisten ersetzen wiederholte globale Gebäudesuche; Kenntnis eines
  Anbieters garantiert keinen aktuellen Bestand.
- Anbieter vor Reisebeginn auswählen, statt Dörfer blind nacheinander
  abzulaufen. Ziel während der Reise behalten, solange es gültig bleibt;
  dringendere Bedürfnisse und Gefahren können eine neue Entscheidung erfordern.
- Am Ziel Verfügbarkeit erneut prüfen. Keine implizite Warenreservierung
  einführen. Bei leerem Angebot andere lokale Anbieter, danach Nachbarsiedlungen
  prüfen; erfolglose Ziele vorübergehend meiden.
- Erfolglose Suche nach begrenzter Wartezeit wiederholen. Relevante
  Angebotsänderungen können früher wecken; kein Dauersuchen oder unkontrollierter
  globaler Wake-up aller Bewohner bei jeder Bestandsänderung.
- Normale Einkäufe/Dienste durch Reisezeit begrenzen; Notversorgung darf weiter
  suchen. Grenze, Wartezeit, Meidedauer, Nachbarschaft und deterministische
  Anbieter-/Siedlungsreihenfolge sind noch festzulegen.

### Routen und stabile Tätigkeiten

- Schnellste erreichbare Route bevorzugen; Straßen sollen über ihre tatsächlichen
  Wegkosten vorteilhaft sein, Abkürzungen bleiben erlaubt. Kein erzwungener Umweg
  über Dorfzentren oder pauschal die geometrisch nächste Straße.
- Für Fernreisen eine hierarchische Route prüfen: Gebäudeeingang, geeigneter
  Straßenanschluss, Netzroute, Zielanschluss, Zieleingang. Lokale freie Wege und
  Fallback erhalten; Anschlusswahl und Gesamtkosten gemeinsam bewerten.
- Bekannte begehbare Route wiederverwenden. Verbesserungen bei der nächsten
  Reise prüfen; Blockaden sofort berücksichtigen. Cache-Schlüssel müssen
  Start/Ziel, relevante Bewegungsregeln und Navigationsgültigkeit abdecken.
  Ergebnis für individuelle Reisezeit/Position nutzen, nicht Akteure teleportieren.
- Stabile Tätigkeit fortsetzen und bei relevanten Ereignissen neu entscheiden,
  ergänzt um eine seltene Sicherheitsprüfung. Bedürfnisse, Phasen, Job,
  Gebäude, Versorgung, Gefahr und andere Entscheidungsabhängigkeiten vollständig
  inventarisieren; Produktion, Löhne, Verbrauch und Schwellenereignisse bleiben
  zeitlich korrekt, auch wenn eine erneute Entscheidung entfällt.
- Das ersetzt perspektivisch Default-Polling, ist aber keine Freigabe zum
  ersatzlosen Löschen von Ereignissen. Sicherheitsintervall und Wiederanlauf
  nach Restore sind noch abzustimmen; wichtige Reaktionen dürfen nicht allein
  von der Sicherheitsprüfung abhängen.

### Umsetzung und Abnahme

- [ ] Ist-Verhalten, vorhandene Ziel-/Routencaches und Entscheidungsabhängigkeiten
      inventarisieren; keine parallele zweite Zielverwaltung einführen.
- [ ] Das WW-13-Prototyp-Gate und die dortigen Freigaben priorisieren.
      Arrival-/Schedule-Kosten bei konkretem Bedarf und vergleichbarer
      Messung weiter untersuchen, nicht als Ersatz der Architekturprobe.
- [ ] Lokale Anbieterlisten und feste Ziele als begrenzte erste Designetappe
      spezifizieren; offene Auswahl-, Reichweiten- und Wiederholungswerte vor
      ihrer Umsetzung mit dem Nutzer klären.
- [ ] Anlassbasierte Entscheidung mit vollständiger Auslöser-/Wake-up-Matrix
      entwerfen und separat testen. Straßenrouting erst nach Kostenbeleg als
      Folgeetappe prüfen; kein großer Routing-/ECS-Umbau als Voraussetzung.
- [ ] Alter Referenzmodus und neue Verhaltenskonfiguration im Benchmark klar
      unterscheiden. Innerhalb der neuen Konfiguration Kamera-, Batchgrößen-,
      RNG-/Replay- und Save/Load-Verträge nach WW-01/02 prüfen.
- [ ] Bestandskonkurrenz, leere Anbieter, Jobwechsel, Gebäudeänderungen,
      blockierte Wege, Gleichstände, Notversorgung, erfolglose Wiederholungen
      und Restore während einer Reise testen. Indizes vollständig invalidieren;
      Meidezustand und notwendige Planungszustände speichern oder deterministisch
      rekonstruieren.
- [ ] Alten synchronisierten Hungerfall als Stressprofil behalten. Neue Regeln
      und Leistungsgewinne getrennt ausweisen; M2-Gate und M3-Vertrag bleiben
      unverändert.

Wirtschaftliche Einbindung und die Abgrenzung zur abstrakten Haushaltsversorgung:
[WW-12](12-wirtschaft-arbeit.md). Reise-/Maßstabsplanung:
[WW-07](07-welt.md). Der operative Folgeauftrag steht im
[Arbeitskarten-Index](README.md#nächster-auftrag-an-die-implementierende-ki).

## Fortschritt

- 2026-11-07: Laut Implementiererbericht nach allgemeiner
  Event-Subscription im 30-s-Produktionspilot p50 ca. 43 -> 37 ms;
  Zeitfortschritt 99,0 -> 99,8 %. Zwei gemeldete 5-Minuten-Läufe verfehlten
  das M2-Gate mit 97,39 % und 96,77 %; keine drei Läufe, M2/M3 offen.
- 2026-11-07: Eigener headless 30-s-Pilot: 10k, 300 Tiere zu Beginn,
  2.159/2.161 Ticks, 160.987 Events, maximal 1.355 Events/advance;
  Step p50/p95/p99 32,98/50,25/130,50 ms. Kein grafischer Nachweis.
  Im Messfenster wurden mindestens 114 lebende Tiere beobachtet.

### Aktuelle Problemfelder und Reihenfolge

- [ ] **Tierereignisse nach Tod prüfen und absichern (P0).** Jagd und
  Schlachtung setzen `alive = false`; der Eventresolver muss sicherstellen,
  dass tote Tiere keine weitere Wanderung, Ankunft, Straßenabnutzung oder
  neue Ereignisse auslösen. Alte Events dürfen weder RNG noch Weltzustand
  verändern. Save/Load und Entfernung aus Population/ID-Index prüfen.
- [ ] **Messvertrag des M2-Piloten korrigieren (P0, WW-03).** Delta-Clamping,
  Endzeit des letzten Steps und Zeitverlust auseinanderhalten; fällige Events,
  die nicht verarbeitet wurden, separat zählen. Fensterbezogene Profilzähler
  zurücksetzen; Population und Tierzahl kontinuierlich prüfen. Kein
  „Scheduler-Backlog“ behaupten, wenn nur Realzeit verworfen oder noch nicht
  eingespeist wurde.
- [ ] **Dauerhafte `on_advance`-Kosten messen (P0).** `BeingSystem` durchläuft
  alle lebenden Bewohner und synchronisiert Bedürfnisse/Positionen; die
  Bedürfnisabfrage erzeugt dabei ein Dictionary. Anteil pro Step gegenüber
  Eventhandlern und Rendering isolieren. Danach redundante Synchronisierung
  und Allokation reduzieren, ohne weltweite Ereignisreaktionen zu verzögern.
- [ ] **Pfadpositionsabfrage beschleunigen (P1 nach Messung).** `get_position_at`
  durchsucht Pfadsegmente linear. Lange Pfade und wiederholte Render-/Event-
  Abfragen messen; binäre Suche über kumulierte Zeiten oder einen korrekten
  Segmentcursor vergleichen. Zeitpunkte, Grenzwerte und Save/Load identisch
  halten.
- [ ] **Being-Entscheidungs- und Schedulerarbeit messen/optimieren.**
  Ein Being-Event synchronisiert, settled, bestimmt gewünschte Aktivität neu
  und plant erneut. Desired-/Schedule-Allokationen und wiederholte
  Zustandsprüfungen reduzieren, jedoch keine Änderungen an Ereigniszeit,
  Gleichstandsreihenfolge, Zufallsverbrauch oder Reaktion auf externe
  Änderungen ohne explizite Entscheidung.
- [ ] **Lokale Listen/Indizes ergänzen, wenn Profiling sie bestätigt.**
  Wiederholte Farm-Feld-, Markt-/Lager-, Gegner- und Tierabfragen prüfen.
  Indizes bei Bau, Tod, Besitzwechsel und Restore deterministisch aktualisieren.
- [ ] **M3 getrennt messen.** Sichtbare Bewohner-/Tierlisten, Sortierung,
  Straßen-/Grenzzeichnung, Objektlisten pro Chunk, Chunk-Baking, Hover,
  Minimap und UI getrennt erfassen. Räumliche Kandidatenlisten und
  chunklokale Objektindizes nur nach grafischem Profiling umsetzen.
- [ ] Scheduler-/Event-Batching, kompakte Eventdaten und Entfernung
  ungültierter Events erst nach Messung von Heap-Kosten, Burst-Größe und
  ungültig/gültig-Verhältnis bewerten. `(time, seq)`-Semantik erhalten.
- [ ] Saisonalere Wirtschafts- und Haushaltsregeln aus WW-12 mit
  eventgetriebener/aggregierter Simulation planen; keine täglichen Vollscans
  über alle Felder oder Individuen einführen.

Die folgenden Kandidaten beruhen teils auf Codeinspektion und einem kurzen
headless Pilot. Außer dem Pilot-Zeitfortschritt sind die Anteile von
`on_advance`, Rendern/GPU und Scheduler-Heap nicht isoliert gemessen; die
Kandidaten sind daher keine behaupteten Hauptkosten.

- 2026-11-06: Performance-Kandidaten analysiert; noch keine Anteile isoliert.

- 2026-11-06: Nach dem Start-/Ankunftsfix wurde der technische
  Skalierungsbenchmark erneut ausgeführt. 10.000 lebend/beschäftigt, 300 Tiere,
  60 obdachlos; Build ca. 20–21 s, 300 Ticks in ca. 14,0 s. Die
  Pfadcache-Invalidierung nur auf expliziten Straßen wurde getestet, brachte
  aber keinen belastbaren Gewinn und veränderte das Präferenzverhalten; sie
  wurde verworfen. Der nächste gemessene Engpass bleibt Event-/Pfadlast, nicht
  die Kamera. Ein Lauf pro Stufe, kein Warm-up, keine M2-/M3-Abnahme.
- 2026-11-06: Gemessene Optimierung: Bewohner werden nach ssign_life
  an ihre tatsächliche Wohnung gesetzt (statt zufälliger Spawnposition).
  Dadurch sank der 10k-Warm-up mit 60 Sim-Sekunden von ca. 191 s auf 50,7 s.
  Zusätzlich werden kurze, komplett begehbare und günstige lokale Wege direkt
  statt per A* gebildet (nur 266 von 10.301 Aufrufen im 10k-Profil). Beides
  ist noch nicht ausreichend: der anschließende 300-Tick-Lauf dauerte 215,7 s.
  Korrektheitstests: 407 grün. Kein M2/M3-Nachweis.
- 2026-11-06: Weitere Kandidatenprüfung: AStarGrid2D.jumping_enabled
  wurde getestet, führte im 10k-Kontext aber zu einem Warm-up-Timeout ohne
  Ergebnis und wurde verworfen. Der Pfadcache wurde auf 16.384 Einträge
  erhöht; im 1.000er-Lauf ergaben sich 10,6 s Warm-up, 1.267 Pfadaufrufe,
  145 Cache-Hits und 10,2 s Pfadzeit. Der 10k-Messlauf bleibt der Blocker.
- 2026-11-06: Lokale Siedlungs-A*-Gitter getestet (674 lokale Aufrufe im
  1.000er-Warm-up): kein belastbarer Zeitgewinn, zusätzliche Komplexität;
  verworfen. Direkte Kurzrouten bleiben begrenzt (75/1.267), JPS bleibt
  verworfen. Der 10k-Engpass bleibt Pathfinding plus Start-/Ankunftsereignisse.
- 2026-11-06: Weitere lokale Pfadkandidaten getestet: Zwei-Segment-Weg über
  Siedlungsmittelpunkt (0 Treffer), lokale A*-Gitter (kein belastbarer
  Gewinn) und JPS (Timeout) wurden verworfen. Direkte Kurzwege bleiben (75
  von 1.267 im 1.000er-Lauf). Akzeptiert ist die Startpositionskorrektur an
  der Wohnung: 10k-Warm-up 50,7 s statt 191,4 s. 10k-Messlauf bleibt mit
  215,7 s für 300 Ticks offen; Pathfinding/Startereignisse bleiben der
  Blocker.
- 2026-11-06: Zwei-Segment-Route über Siedlungsmittelpunkt mit gecachten
  Teilstrecken getestet: 162 Treffer, aber Warm-up 12,45 s statt 10,6 s und
  Pfadzeit 12,0 s statt 10,2 s; verworfen. Der verbleibende 10k-Engpass ist
  A* auf langen/lokalen Startwegen; M2/M3 bleiben offen.
- 2026-11-06: Lokale Pfadkandidaten (Gitter, Mittelpunkt, JPS) ohne Gewinn
  verworfen; Startposition an Wohnung bleibt die wirksame Änderung.
  Pathfindingkontext Start:wander 1.007 Aufrufe / 792 Misses; Direktweg-
  Sicherheitstests bestanden. 407 Tests grün.
- 2026-11-06: Direktweg-Sicherheitstests für blockierte Diagonale und teures
  Gelände sowie Being-Pfad-Save-Roundtrip ergänzt. Nachmessung 1.000:
  Warm-up 10,2 s, Messlauf 29,0 s, 4.101 Pfadaufrufe / 23,7 s. Kein neuer
  Optimierungserfolg; Pfadkosten bleiben offen.
### 2026-11-06 - Gemessene Optimierungen

- Tiere: lokale freie Direktwege statt A*; 1k-Messlauf 30,7 s -> 23,4 s.
- Konnektivität: unerreichbare Start-/Zielkomponenten werden vor A* erkannt.
  Ursache war der 10k-Arbeitskontext mit 3.106 leeren A*-Suchen/206,3 s.
  Ergebnis: 1k-Messlauf 4,9 s, 10k-Messlauf 10,0 s; 10k-Warm-up 6,8 s.
- Konnektivität nutzt 8 Nachbarn, diagonal nur bei freien Seitenfeldern.
  Damit bleiben erreichbare Diagonalwege erhalten.
- Path-Cache-Leerungen werden vollständig als Gesamt-, Größen- und
  Invalidierungszähler geführt; Route-Cache-Leerungen separat.
- Direktweg-Test: blockiertes Diagonalfeld, blockierte seitliche Nachbarn
  bei freien Start-/Zielen und freie Diagonale. 407 Tests grün.
- Kein M2-/M3-Nachweis; 60 Obdachlose und Produktionsprofil offen.
- 2026-11-06: Cache-Leerungen vollständig: Path-Cache gesamt 32 im 10k-Lauf
  (davon 0 Größen-Leerungen); Route-Cache gesamt 0. Konnektivitäts- und
  Tier-Optimierung: 1k 4,87 s, 10k 9,96 s; 407 Tests grün.
### 2026-11-06 - Neuer Hauptkostenpunkt

- 10k-Messlauf ca. 10,05 s; Eventzeit 9,64 s.
- Systeme: Being 9,05 s, Animal 0,25 s, übrige Systeme zusammen ca. 0,06 s.
- Being-Breakdown: Settle 8,36 s, Reevaluate 0,31 s, Schedule 0,17 s,
  Desired 0,11 s, Assign 0,10 s, Sync 0,06 s.
- Ereignisarten: eing 9,37 s, nimal_wander 0,26 s, Rest < 0,01 s.
- Nächster Performance-Kandidat ist damit **Settle/Produktionsabwicklung**,
  nicht Pathfinding. Vor einer Änderung muss der Weltgenerierungsfehler
  der isolierten Arbeitsplätze geklärt werden.
- Ereignisprofilierung an/aus: ca. 10,05 s vs. 9,93 s im selben Profil,
  also grob 0,1 s Messaufwand; Pfad-/Being-Zähler waren in beiden Läufen
  aktiv. Kein vollständig isolierter Overhead-Nachweis.
### 2026-11-06 - Settle-Unterprofil und Optimierung

- 10k vorher: Settle 12,10 s; davon Ressourcenscan 6,79 s (415 Scans,
  3,86 Mio. Tiles), Slaughter 4,88 s, Hunt 0,34 s; Wages/Harvest/Build klein.
- **Ressourcenindex:** 16x16-Zellen je Ressourcentyp; Suchring max. 40 m.
  Deterministischer Gleichstand nach Distanz, dann x/y; erschöpfte Knoten
  werden übersprungen; esources_version invalidiert bei neuen/entfernten
  Ressourcen. Scan 6,79 s -> 0,16 s.
- **Slaughter:** Statt _count_species_owned pro Tier eine einmalige
  Bestandsaufnahme pro Aufruf. 4,88 s -> 0,44 s.
- Produktion, Bestände, Batches, Erreichbarkeit und RNG-/Save-Pfad blieben
  im Vergleich identisch (5.432 Einheiten, 629 Batches). Save-/Lade-Reste
  für work_seconds und wage_seconds getestet.
- Nächster verbliebener Kostenpunkt im korrigierten 10k: Being/Desired/
  Schedule und Tierwanderung; Pathfinding ca. 0,06 s.
### 2026-11-06 - Index-/Slaughter-Absicherung

- Ressourcenindex gegen lineare Referenz geprüft: gleiche Auswahl bei
  Gleichständen, erschöpften, neuen und entfernten Ressourcen sowie nach
  Map-Save/Load. Explizite Regel: minimale Distanz, dann kleinere x-, dann
  kleinere y-Koordinate.
- Slaughter mit wiederholten Aufrufen und Bestandsänderungen geprüft:
  Mindestbestände je Tierart/Eigentümer bleiben erhalten, kein Zuwachs.
- Reparierte Wandanschlüsse werden zu echten Gebäuden vom Typ gate:
  begehbar, nicht blockierend, im Gebäudeindex verbleibend, mit Torfarbe/
  Torwerten. Keine unsichtbar begehbaren Mauern.
- Tests: 420 grün.
- 2026-11-06: Final: 10k 2,87 s, 1k 1,05 s; grafischer Pilot p50/p95/p99
  16/16/25 ms, Maximum 149 ms, 6 Ticks Rückstand. 420 Tests; M2/M3 offen.
- 2026-11-06: Null-Restfall: 0 unerreichbare Ziele in 1k/10k; 10k 3,08 s,
  1k 0,90 s; Produktion 5.486/5.444; 10k 72 Obdachlose. 422 Tests.
### 2026-11-06 - Allgemeine Event-Subscription

- Systems declare handled_event_kinds; WWWorldSim cached pro Ereignisart
  nur noch passende Handler. Fremde/test Systems ohne Deklaration bleiben
  Fallback-Empfänger.
- Wirkung im 30-s-Produktionsprofil: p50 ca. 43 -> 37 ms, Fortschritt
  99,0 -> 99,8 %.
- 5-Minuten-Produktionslauf bleibt dennoch unter dem M2-Gate:
  20.951/21.601 Ticks = 96,99 % in einem Lauf; mit deaktivierter
  Ereignisprofilierung 21.038 Ticks = 97,39 %, 563 Ticks Rückstand.
- Keine Hard-Coded M2-Sonderlogik, keine Teleports, keine Zeit-
  oder Ereignisunterdrückung. M2/M3 offen.
- 2026-11-07: on_advance isoliert (30 s Produktionsprofil):
  19,2 s, davon 19,2 s Being-System; Tiere 0,17 s. In-place-Need-Update,
  Binärsuche für get_position_at und Event-Subscription geprüft/teilweise
  eingebaut. Kein Hard-Coded-M2-Fix. M2-Gate bleibt offen.
- 2026-11-07: on_advance 19 s/30 s; Lazy-Needs/Positionsbinärsuche.
  5-Minuten: 21.115/21.600 (97,75 %), 485 Ticks; Delta-Clamping 6,72 s,
  due_events 0. Nächste Maßnahme muss Clamping/Long-Step-Spitzen oder einen
  allgemeinen Catch-up-Mechanismus adressieren; kein Scheduler-Eventrest.
- 2026-11-07: Lazy-Needs/Positionsync und Snapshot-Sync eingebaut.
  M2-Rückstand auf Long-Step-Bursts bei ca. 209 s zurückgeführt:
  27 Spikes >100 ms, 6,33 s Clamping, due=0.
- 2026-11-07: Spike-Ursache: synchronisierte eevaluate-Welle ab ca.
  209 s (2.103+, später ~6.000 Events), verteilte IDs, due=0.
  6,3-8,1 s Clamping; on_advance separat 19 s/30 s. 433 Tests.
- 2026-11-07: Spike-Quellenanalyse: 2.103+/6.267 eevaluate-Events,
  viele IDs, due=0; Quellenzähler noch other. Batch-Prototyp nicht
  umgesetzt, da Ursache/Equality nicht belegt. 433 Tests.
- 2026-11-07: Source-Instrumentierung vollstaendig; 209-s-Welle durch
  Hunger (2.041), danach Path-Arrivals und Default-60-Tick. Source-only
  im Rauschen, Spike-Trace teuer. Kein Batch-Prototyp ohne Nachweis
  gemeinsamer zustandsneutraler Handler-Arbeit. M2 97,60-97,86 %.
- 2026-11-07: Work-at-target-Fastpath fuer default implementiert und
  getestet (448 Checks). Desired 25,0 -> 16,7 s, aber M2 97,48 -> 97,35 %
  und Clamping 7,56 -> 7,93 s: kein M2-Gewinn. Naechster Kandidat bleibt
  Arrival-Desired/Targetsuche (16,2 s im Profil).
- 2026-11-07: Nahrungssuche-Zellindex: Kandidaten -90 %, Suchzeit
  -86 %. Zwei A/B-Paare: M2 97,60 -> 98,34 % im Mittel, Clamping
  7,20 -> 4,97 s, Spikes 34 -> 23. Noch unter 99 %. Marktsuche
  (1,09 s) bleibt naechster Kandidat.
### 2026-11-07 - Arrival-Desired/Schedule und Transportquellen

Bestand:
- Work-Fastpath bleibt aktiv (default_fastpath_enabled), nutzt
  work_building, work_tile und den validierten Eingang; keine zweite
  Zielverwaltung.
- Nahrungsindex bleibt aktiv (ood_spatial_index_enabled); Gleichstaende
  ueber Zell-/Ringgrenzen sind getestet.
- Eine allgemeine lokale Anbieterliste existiert noch nicht. Vorhanden sind
  ood_sources_by_settlement, Markt-/Lager-Suche und der neue
  Transportquellen-Filter. Routen liegen nur in WWPathfinder-Cache und
  Being.path; keine hierarchische oder dauerhafte Routenverwaltung.

Kritischer Step 211 s, nach Nahrungsindex vor Transportfilter:
- Arrival-Desired 2,908 s; Carrier 2,500 s; _claim_transport_order 2,493 s;
  _find_source_for_good 2,209 s bei 3,77 Mio. Gebaeudepruefungen.
- Markt 0,290 s, Nahrung 0,050 s, Can-Buy 0,005 s.
- Default-Schedule 1,629 s; Arrival-Schedule 0,113 s.

Transportquellen-Filter: Gebäude mit leerem Bestand, die weder Arbeitsplatz
noch Feld/Farm sind, werden ohne _available_stock uebersprungen. Ein
Gebaeude mit tatsaechlichem Bestand bleibt Kandidat; Reihenfolge, Reservierung
und Bestandspruefung bleiben identisch. Keine Anbieter-/Zielverwaltung.

Nach Filter, gleicher kritischer Step:
- _find_source_for_good 1,424 s (-35,4 %), Carrier 1,695 s (-32,2 %),
  Arrival-Desired 2,097 s (-27,9 %).
- Markt 0,296 s und Nahrung 0,044 s bleiben; Default-Schedule 1,550 s und
  Arrival-Schedule 0,105 s bleiben der naechste getrennte Block.

A/B, 300 s, Warm-up 60 s, kein Trace, Fastpath/Nahrungsindex jeweils an:

| Metrik | Filter aus (2 Laeufe) | Filter an (2 Laeufe) |
|---|---:|---:|
| Fortschritt | 98,25 / 98,32 % | 98,34 / 98,44 % |
| Max-Step | 1,370 / 1,526 s | 1,352 / 1,292 s |
| Spikes >100 ms | 23 / 23 | 24 / 22 |
| Clamping | 5,235 / 5,038 s | 4,972 / 4,689 s |
| Desired | 11,94 / 12,09 s | 10,86 / 10,61 s |
| Arrival | 15,85 / 15,91 s | 14,67 / 14,34 s |
| Schedule | 14,91 / 15,01 s | 14,79 / 14,43 s |

Mittel: Fortschritt 98,29 -> 98,39 %, Max-Step 1,448 -> 1,322 s,
Clamping 5,136 -> 4,831 s, Desired 12,01 -> 10,74 s. M2 bleibt unter 99 %;
M3 offen. Tests 463 gruen, Main-Smoke sauber.

### Begrenzter Plan Punkt 3 (keine Umsetzung)

1. Feste Arbeitsziele: bestehende work_building + work_tile behalten;
   Invalidierung bei Jobwechsel, Gebaeudeentfernung/-verlagerung und
   ungueltigem Eingang. Kein neues Zielobjekt.
2. Lokale Anbieterlisten: Gebaeude-ID + validierter Eingang je Siedlung und
   Ware/Dienst; Liste bei uildings_version neu aufbauen. Bestand wird erst
   am Ziel geprueft; keine Reservierung und kein Bestands-Snapshot als
   Autoritaet.
3. Stabile Reiseziele: Ziel bis zur Ankunft halten; neu entscheiden nur bei
   ungueltigem Ziel, leerem Bestand, Gefahr oder dringenderem Beduerfnis.
4. Wiederholung: erfolglose Ziele deterministisch meiden und nach begrenzter
   Wartezeit erneut pruefen; gezieltes Wecken bei relevanter Angebotsänderung,
   keine globale Massenevaluierung.

Offene Entscheidungen:
- Anbieter-/Siedlungsreihenfolge: (A) zuhause -> eigene Siedlung in stabiler
  ID-Reihenfolge -> Nachbarsiedlungen nach deterministischer Distanz/ID
  (empfohlen); (B) alles nach Distanz zum Bewohner; (C) global naechster
  Anbieter.
- Nachbarschaft: (A) ueber Straßen erreichbar innerhalb einer Reisekostengrenze
  (empfohlen); (B) geometrischer Radius; (C) nur gleiche Fraktion + Radius.
- Normale Reisezeitgrenze: (A) maximale Pfadkosten/Sim-Zeit, Notversorgung
  ausgenommen (empfohlen); (B) Luftlinie; (C) feste Siedlungsanzahl.
- Notversorgung: (A) bei Hungerschwelle normale Grenze ignorieren, lokal und
  Nachbarsiedlungen suchen, danach Forage (empfohlen); (B) nur lokal/Forage;
  (C) immer unbegrenzt.
- Warte-/Meidedauer: (A) deterministisches Backoff je Bewohner/Anbieter plus
  gezieltes Stock-Change-Wake (empfohlen); (B) festes Wiederholungsintervall;
  (C) Wake bei jeder Bestandsaenderung (zu breit).
- Werte fuer Nachbarschaftsradius, Reisekostengrenze und Warte-/Meidedauer
  muessen vom Nutzer festgelegt werden; keine stillen Balancewerte.
### 2026-11-07 - Default-Schedule-Zerlegung und Transportindex

Kritischer 211-s-Step, Profil, Transportfilter und Fastpath an:
- Default-Schedule 1,690 s:
  - Prefix/Setup 0,191 s
  - Hunger-/Energiepruefung 0,186 s
  - Phasenpruefung 0,158 s
  - Post/Wage/Build/Activity 0,187 s
  - Eventplanung _schedule_being_event 0,820 s
- Arrival-Schedule 0,113 s.
- Transportquelle 0,372 s; Markt 0,293 s; Nahrung 0,051 s.

Transportquellen-Suchraum vor Index:
- 3.781.125 Gebaeudepruefungen; 3.460.771 Siedlungs-Skips;
  267.166 leere Nicht-Kandidaten; 44.688 Bestandschecks; 3 Treffer.
- Nach Index: 303.700 Pruefungen; 0 Siedlungs-Skips; 251.042 leere
  Nicht-Kandidaten; 44.294 Bestandschecks; 3 Treffer.
- Suchzeit 1,596 -> 0,372 s. Der Index ist eine Kandidatenliste in
  urspruenglicher ID-Reihenfolge, keine Anbieter-/Zielverwaltung; Bestand
  wird weiterhin live geprueft.

Zwei A/B-Paare, 300 s, kein Trace, Filter/Fastpath/Nahrungsindex an:

| Metrik | Index aus | Index an |
|---|---:|---:|
| Fortschritt | 98,343 / 98,338 % | 98,343 / 98,324 % |
| Max-Step | 1,295 / 1,299 s | 1,306 / 1,304 s |
| Spikes >100 ms | 27 / 26 | 22 / 22 |
| Clamping | 4,958 / 4,977 s | 4,959 / 5,023 s |
| Desired | 12,79 / 12,76 s | 5,51 / 5,53 s |
| Arrival | 16,62 / 16,57 s | 9,45 / 9,56 s |
| Schedule | 15,23 / 15,08 s | 15,44 / 15,05 s |

Der Index spart rund 7,2 s Desired und 7,1 s Arrival, verbessert den
M2-Fortschritt aber nicht messbar; Clamping/Max-Step blieben im
Rahmen der Laufvarianz. M2 bleibt unter 99 %. Tests 467 gruen.

### Beispielwege fuer Reisegrenzen (nicht implementiert)

Produktionskarte: 15 Siedlungen, 890 Gebaeude, 313 Haeuser, 28 Maerkte.
Beispiele mit Pfad, Geschwindigkeit 1,2 und Gelaendefaktor; reale Zeit bei
Speed 3 (72 Sim-Sekunden pro realer Sekunde):

- Eigenes Dorf, weitestes Haus -> Markt: 31,5 Tiles, 24 Sim-s, ca. 0,3 s real.
- Naechste andere Siedlung: 135,7 Tiles, 119 Sim-s, ca. 1,7 s real.
- Entferntester Markt: 815,3 Tiles, 610 Sim-s, ca. 8,5 s real.

Diese Werte gelten fuer die aktuelle 1-m-Tile-Annahme, nicht fuer die
geplante 5-m-Welt. Zur Entscheidung, nicht als gesetzte Grenze:

- Normale Reisezeitgrenze:
  - kurz: 2-5 Sim-Minuten (120-300 s)
  - mittel: 10-20 Sim-Minuten (600-1.200 s)
  - weit: 1-2 Sim-Stunden (3.600-7.200 s)
- Warte-/Meidedauer nach Fehlversuch:
  - kurz: 15-30 Sim-Minuten
  - mittel: 30-60 Sim-Minuten
  - lang: 2-4 Sim-Stunden

Naechste Performance-Prioritaet ist die Eventplanung im Default-Schedule
(0,820 s), danach Marktsuche (0,293 s). Keine Reisegrenzen oder
Wartezeiten wurden implementiert.
### 2026-11-07 - Kurzbenchmark und Eventplanungsanalyse

Kurzbenchmark 	ests/m2_entry_benchmark.tscn:
- Einstieg bei Tick 43.800, Warm-up 60 Ticks, Messfenster 300 Ticks.
- Snapshot-Version 1 mit sim.snapshot() plus map.get_state().
- Scheduler-_next_seq wird jetzt in WWWorldSim.snapshot gespeichert
  und restauriert; WWPathfinder.clear_caches() und
  WWRoadGraph.clear_route_cache() trennen Cache-Aufbau vom Fenster.
- Snapshot-Validierung gegen normalen Verlauf scheitert weiterhin:
  map.wear[183933] normal 4000 vs. restauriert 0. Der Snapshot wird
  daher nicht als Messbasis verwendet; Fallback ist das kurze normale
  Fenster. Blocker ist ein noch nicht restaurierter Welt-/Pfadzustand,
  nicht der Scheduler-seq.

Kurzfenster normal, Profiling an (kein M2-Nachweis):
- 50.420 Events verarbeitet, 50.420 geplant (1,0 neu/verarbeitet).
- Heap vorher/nachher/max: 10.125 / 10.125 / 10.125.
- stale future events: 0; due=0.
- Schedule gesamt 0,109 s; Allokation 0,038 s; Insert 0,071 s;
  Pop/Sift 0,814 s; 1.255.880 Heap-Vergleiche; Wandzeit 8,16 s.
- Damit ist der Heap-Pop/Sift im Fenster der größte Schedulerblock,
  nicht die Event-Dictionary-Allokation oder das Einfügen.

Inline-Sift-Test: keine Verbesserung (Wandzeit 8,76 s, Pop 0,839 s);
Änderung verworfen, Original-Sift bleibt. Keine Eventverschiebung,
keine neue Wake-up-Regel. Schedule-Zahlen aus M2-Profilfenstern sind
kumulativ und werden nicht mit Einzel-Step-Zahlen addiert.

### Arbeitsablauf

- Kurzfenster nur zur Vorauswahl; M2 bleibt drei vollständige gültige
  Läufe mit WW-11-Kriterien geschuldet.
- Ein 5-Minuten-A/B-Paar nur bei belegtem Kurzfenstergewinn; keine
  automatischen langen Wiederholungen pro Mikroänderung.
- Snapshot bei Code-/Datenänderungen über WW_BENCH_MODE=generate neu
  erzeugen; bei fehlender Validierung Fallback normal.
- Design-/Reisegrenzen bleiben separat; keine Werte implementiert.
### 2026-11-07 - Snapshot korrigiert und Kurzfenster validiert

- Snapshot-Divergenz lokalisiert und behoben. Zusaetzlich persistiert:
  Scheduler-_next_seq, Being.force_reevaluate, last_schedule_source
  und BeingSystem._jobs_dirty.
- Entry-Check snapshot entry restore matches captured entry und
  Fortsetzungscheck snapshot restore matches normal continuation sind
  gruen. Cache wird vor beiden Fortsetzungen identisch geleert/neu
  aufgebaut.
- Kurzfenster: Entry 43.800, Warmup 60, Fenster 300 Ticks.
  Single-Tick-Maximum 0,77-0,83 s, 2.027-2.072 Events; 18-Tick-Chunk
  8.016 Events. Die M2-Spitze mit 6.267 Events liegt damit im
  reproduzierten Kaskadenfenster, auch wenn der Wand-Step nicht
  tickgleich ist.
- Profiling an/aus: 14,84 s vs. 14,58 s Wandzeit, Single-Step
  0,77 vs. 0,80 s; Spikes 13 vs. 13. Der Overhead ist klein, aber
  wegen Laufvarianz nur grob (ca. 2 %).
- Grobe Fensterzuordnung (Profil an): Event-Handler 10,44 s,
  on_advance 2,94 s, Heap-Pop/Sift 1,28 s, Schedule 0,16 s.
  Der Heap ist damit nicht der groesste Gesamtblock; Event-Handling
  dominiert. Keine weitere Heap-Optimierung beschlossen.
### 2026-11-07 - Snapshot-Fix, Quellenzerlegung, Marktindex

Snapshot:
- Persistiert/restauriert: Scheduler-_next_seq, orce_reevaluate,
  last_schedule_source, _jobs_dirty; Cache-Reset vor beiden Fortsetzungen.
- snapshot entry restore matches captured entry und
  snapshot restore matches normal continuation gruen.
- Entry Tick 43.800, Warm-up 60, Fenster 300 Ticks.

Quellen im Profilfenster (Event-Handler, nicht Scheduler):
- Default 3,419 s; Path 3,658 s; Hunger 1,435 s.
- Event-Handler 9,585 s, on_advance 3,025 s, Heap-Pop 1,255 s,
  Schedule 0,162 s; Wand 14,054 s. Zeiten verschachtelt, nicht addieren.
- Top-Ticks: 43.921 mit 0,843 s (Hunger 1.992, Default 64; Reevaluate
  0,738 s) und 43.920 mit 0,824 s (Hunger 1.962, Default 62).
- 18-Tick-Chunk: 8.016 Events; enthaelt den M2-Burst 6.267.
- Erster Kurzfenster-Tick 43.920 stimmt mit dem M2-Hunger-Burst
  (etwa 2.041 Hunger, 62 Default, 1 Path) nahezu ueberein.

Kandidat Markt:
- Redundant war die wiederholte globale Gebaeudesuche pro
  _market_for_settlement; Zustand aendert sich nur bei Gebaeude-/
  Typ-/Siedlungsaenderungen (uildings_version). Bestand, Eingang und
  Preis werden weiterhin live geprueft.
- Index: erster Markt je Siedlung plus globaler Fallback; Referenztests
  fuer Reihenfolge, Fallback, Gebaeude- und Typaenderung.
- Kurzfenster: Marktpruefungen 5,7 Mio. -> 0; Marktsuche 1,226 -> 0,024 s;
  Arrival-Desired 1,418 -> 0,723 s.
- Volles 5-Minuten-A/B ohne Trace:
  - Index aus: 21.201/21.600 = 98,153 %; Max-Step 1,358 s;
    Clamping 5,536 s; Desired 5,493 s; Arrival 9,596 s; Spikes 22.
  - Index an: 21.277/21.600 = 98,505 %; Max-Step 1,311 s;
    Clamping 4,479 s; Desired 3,895 s; Arrival 8,287 s; Spikes 22.
- Der Marktindex ist damit der belegte naechste Gewinn; die
  Default-/Arrival-Pfadzuweisung bleibt als grosse, aber nicht offensichtlich
  redundante Arbeit offen. M2 bleibt unter 99 %.

Profiling-Overhead:
- Detaillierte Quellen-/Tick-Instrumentierung: ca. 14,05 s vs. 13,13 s
  (rund 7 %); reine Scheduler-Statistik vorher ca. 2 %. Kein M2-Nachweis.
### 2026-11-07 - Pfadzuweisung im Kurzfenster

- 30.653 Zuweisungen; Ziel war **30.653-mal unveraendert**.
- Aktive gueltige Pfade: 0; direkte Ziel-Clears: 0; leere Pfade: 13.
- Start-/Zielpaare: 7.660 eindeutig, 22.993 Wiederholungen.
- Pathfinder-Cache-Hits: 5.368; Direktwege: 3.206.
- Pfadkosten: Suche 2,013 s; Dauerberechnung 1,800 s; Kopie 0,057 s;
  Set 0,040 s.
- Teuerste Hunger-Ticks 43.920/43.921: je ca. 2.000 Zuweisungen,
  Suche 0,24-0,26 s, Dauerberechnung 0,24 s.
- Unveraenderte Ziele sind hier nicht redundant: der Pfad war nicht aktiv
  und der individuelle Startzustand ist Teil der Reise. Wiederholte Paare
  teilen Geometrie, aber Startposition, Geschwindigkeit, Startzeit und
  Map-/Navigationsversion muessen im Schluessel bleiben.
- Keine Pfadoptimierung umgesetzt; Market-Index bleibt der belegte Gewinn.
- Quellenverteilung Kurzfenster: erster Tick Hunger-Default-Path wie im
  M2-Burst; spaetere Ticks Path/Default. Profiling-Overhead ca. 3 % im
  aktuellen Quelllauf.
### 2026-11-07 - Pfadzuweisung: Segmentkosten-Cache

Pfadzuweisung im validierten Kurzfenster:
- 30.653 Calls; Ziel 30.653-mal unveraendert; aktive gueltige Pfade 0;
  direkte Ziel-Clears 0; leere Pfade 13.
- Start-/Zielpaare: 7.660 eindeutig, 22.993 Wiederholungen.
- Cache-Hits 5.368, Direktwege 3.206.
- Suche 2,013 s; Dauerberechnung 1,800 s; Kopie 0,057 s; Set 0,040 s.
- Top-Ticks 43.920/43.921: je ca. 2.000 Calls, Suche 0,24-0,26 s,
  Dauer 0,24 s.
- Unveraenderte Ziele sind nicht redundant: Pfad war inaktiv und der
  individuelle Startzustand ist Teil der Reise.

Segmentkosten-Cache:
- Schluessel: Start-/Zieltile des Segments plus
  uildings_version/oad_version/path_version; **keine Startzeit**.
- Erster Abschnitt ab eing.position bleibt individuell; der Cache
  enthaelt nur nachfolgende Segment-Basiskosten (Distanz/Gelaendefaktor).
- Geschwindigkeit und 
ow werden pro Being weiterhin angewendet.
- Kurzfenster: Terrain-Abfragen 941.684 -> 534.769; Segment-Hits 406.915;
  Dauerberechnung 2,462 -> 1,941 s; Top-Tick-Dauer 0,29-0,34 -> 0,13-0,24 s.
- Volles 5-Minuten-A/B:
  - aus: 98,542 %, Max-Step 1,272 s, Clamping 4,373 s, Spikes 31,
    Path 10,503 s.
  - an: 98,477 %, Max-Step 1,195 s, Clamping 4,555 s, Spikes 26,
    Path 9,243 s.
- Kurzfenstergewinn bei der Dauerberechnung ist belegt; ein M2-
  Fortschrittsgewinn im langen A/B nicht. Kandidat daher abgeschlossen,
  keine weitere Pfad-/Heap-Instrumentierung.

Marktindex bleibt aktiv. Test: unveraenderte Dauer, getrennte
Geschwindigkeit/Startzeit, Map-Invalidierung, Referenzgleichheit.
480 Tests; M2/M3 offen.
### 2026-11-07 - Stabile Arbeit: Wake-up-Spezifikation (Entwurf)

Status: Designentwurf, keine Umsetzung. Alte Konfiguration bleibt Referenz.

| Bisherige Default-Arbeit | Notwendiger Zeitpunkt | Externer Ausloeser | Zustaendiger Wake-up |
|---|---|---|---|
| Arbeit am Arbeitsziel, Pfad leer | nur bei naechster relevanter Aenderung | keiner; kein Polling | kein periodischer Default-Wake |
| Produktionsbatch (WORK_BATCH_TICKS=30, work_seconds, _settle_work) | naechster zulaessiger Settle-Termin; exakter Batchzeitpunkt noch offen | Ressourcen-/Gebaeudezustand, Arbeitsende | Being-Work-/Settle-Wake |
| Lohn (WAGE_INTERVAL=3600, wage_seconds, last_work_time) | naechster Lohn-/Settle-Termin | Arbeitsende, Jobwechsel | Wage-/Being-Wake |
| Hunger | Hunger erreicht HUNGER_URGENT | Beduerfnisgrenze | Hunger-Wake |
| Energie/Nacht | Energie <= ENERGY_TIRED oder Nacht | Beduerfnis/Phase | Energy-/Phase-Wake |
| Arbeitsphase | 7:00/17:00 | Clock-Phase | Phase-Event |
| Job-/Gebaeudeverlust | sofort bei ungueltigem Ziel | _jobs_dirty, Bau/Entfernung/Verlagerung | gezielter Job-/Building-Wake |
| Gefahr | bei Nekromanten-/Kriegsgefahr | Threat/War-Event | gezielter Safety-Wake |
| Ankunft/Pfadblockade | bei Pfadende/-blockade | Bewegungsereignis | Arrival-/Path-Wake |
| Snapshot/Kamera | kein Entscheidungszeitpunkt | keiner | kein Wake-up |

Offene Entscheidungen:
- Produktion/Lohn exakt am Batch-/Intervallende oder weiterhin beim naechsten
  zulaessigen Being-Event abgleichen?
- Sicherheitsintervall und Verantwortlicher fuer seltene Gefahrenpruefung.
- Wake-up bei Bestands-/Ressourcen-, Job- und Gebaeudeaenderungen.
- Fallback, falls eine externe Aenderung nicht zugestellt werden kann.
- Umgang mit Carrier/Builder (nicht Teil des ersten stabilen Work-Prototyps).
- Ob Default-Polling als Sicherheitsnetz vorerst erhalten bleibt.

Prototypvorschlag zur Freigabe (nicht umgesetzt):
- Flag stable_work_context_enabled, Standard aus.
- Nur normale Arbeit am validen Arbeitsziel, leerer Pfad, keine dringenden
  Beduerfnisse/Gefahr; Carrier/Builder ausgeschlossen.
- Naechsten Termin aus Produktion, Lohn, Hunger, Energie, Phase und Safety
  bilden; Produktion/Lohn muessen dabei zeitlich exakt dem alten Verhalten
  entsprechen. Sonst vollstaendiger Entscheidungspfad.
- A/B gegen alte Konfiguration; Tests fuer Produktion, Lohn, Beduerfnisse,
  Jobverlust, Gebaeude, Gefahr, Save/Load.
- Segmentkosten-Cache: abschaltbar, Budget SEGMENT_COST_CACHE_LIMIT=65536
  Segmente; bei Ueberschreitung wird der Cache geleert. Kein unbegrenztes
  Wachstum. 480 Tests.
### 2026-11-07 - Entwurf: Individuelle logische Termine statt Default-Polling

**Status:** Designentwurf, keine Implementierung. Alte Konfiguration bleibt
Referenz; keine behauptete Verhaltensgleichheit. M2/M3 bleiben getrennt.

#### Modell

- Jeder Bewohner hat genau eine aktive Taetigkeit und mehrere logische
  naechste Termine: Arbeit/Batch, Lohn, Hunger, Energie, Phase, Routine,
  Safety, Ziel-/Gebaeudevalidierung.
- Keine pro Frame heruntergezaehlten Timer. Termine sind absolute
  Simulationszeiten; der Scheduler verarbeitet nur faellige Termine.
- **Earliest-only je Bewohner:** Der Scheduler haelt nur den fruehesten
  Termin. Weitere Termine bleiben im Bewohnerzustand gespeichert und werden
  beim naechsten Termin neu bewertet.
- Ein Termin traegt (being_id, epoch, cause, deadline); bei Aenderung wird
  die Epoche erhoeht. Alte Scheduler-Eintraege sind ungueltig und duerfen
  weder RNG noch Weltzustand veraendern.
- Externe Ereignisse (Angriff, Jobverlust, Gebaeudezerstoerung,
  Zielinvalidierung) erzeugen einen gezielten sofortigen Wake-up.
- Nach Versorgung/Bedarfsaenderung werden nur betroffene logische Termine
  aktualisiert; keine globale Massenevaluierung.
- Aktive Taetigkeit, logische Termine, Epoche und notwendige
  Fortsetzungszustaende sind in Save/Load und Replay zu speichern.
- Kamera/Sichtbarkeit beeinflussen keine Termine oder Entscheidungen.

#### Termin-/Unterbrechungsmatrix (Entwurf)

| Anlass | Dringlichkeit | Erlaubte Unterbrechung | Zustandsaenderung | Naechster Termin | Externer Wake-up |
|---|---|---|---|---|---|
| Akute Gefahr | hoechste | unterbricht normale Arbeit, Routine, Schlaf | Defense/Fight, Ziel | nach Reaktion neu planen | Threat-/Kriegs-Event |
| Jobverlust | hoch | unterbricht Arbeit/Routine | Job/Arbeitsziel invalidieren | vollstaendige Entscheidung | Job-/Building-Wake |
| Gebaeude zerstoert/verlagert | hoch | unterbricht betroffene Taetigkeit | Ziel/Weg ungueltig | vollstaendige Entscheidung | Building-Version-Wake |
| Hunger dringend | hoch | unterbricht Arbeit/Routine/Reise, nicht Gefahr | Eat/Buy/Forage-Ziel | nach Versorgung neu | Hunger-Termin |
| Energie dringend/Nacht | mittel-hoch | unterbricht normale Arbeit/Routine | Sleep | nach Schlaf neu | Energie-/Phase-Termin |
| Arbeitsbeginn/-ende | normal | beendet keine dringende Versorgung/Gefahr | Arbeit/Sleep/Wander | naechster Phasentermin | Phase-Event |
| Produktionsbatch | Abrechnung | keine Entscheidungspflicht | Lager/Arbeitsfortschritt | naechster Batch-/Settle-Termin | Batch-Termin |
| Lohn | Abrechnung | keine Entscheidungspflicht | Geld/Lohnrest | naechster Lohn-Termin | Lohn-Termin |
| Fruehstueck/Mittag/Abend | niedrig | Mittag darf normale Arbeit unterbrechen; nicht Gefahr/akute Versorgung | abstrakte Mahlzeit/Pause | naechster Routine-/Arbeitstermin | Routine-Termin |
| Ankunft/Blockade | mittel | beendet Reise/Taetigkeitspfad | Position/Ziel/Pfad | Entscheidung nur bei Bedarf | Arrival-/Path-Wake |
| Safety-Check | selten/niedrig | keine sofortige Unterbrechung | nur Validierung | naechster Safety-Termin | Safety-Termin |
| Snapshot/Kamera | keine | keine | keine | unveraendert | kein Wake-up |

Wichtig: Produktion und Lohn sind **Abrechnungstermine**, keine
Entscheidungstermine. Sie duerfen ohne neue Aktivitaetswahl abgewickelt
werden. Ein normaler Arbeits-/Abrechnungstermin beendet keine dringende
Nahrungssuche.

#### Mahlzeiten und Versorgung

- Mahlzeiten bleiben abstrakt und nutzen dieselbe vorhandene
  Haushalts-/Marktversorgung; keine zusaetzliche Entnahme nur fuer die
  sichtbare Pause.
- Drei verpflichtende Mahlzeiten, feste Uhrzeiten, Pausenlaengen und
  zusaetzliche Wege sind **nicht** beschlossen.
- Eine sichtbare Pause darf die bestehende Versorgung darstellen, aber nicht
  doppelt buchen.

#### Offene Werte und Alternativen

1. Mahlzeiten: drei feste Routinen / nur Mittagspause / keine festen
   Mahlzeiten, nur Hunger.
2. Uhrzeiten und Pausendauer: z. B. Mittag 12:00, 15-30 oder 30-60 Sim-Min.
3. Hunger-Schwellen: aktuell HUNGER_URGENT=0.7; separate akute Schwelle
   fuer Unterbrechung offen.
4. Unterbrechungsmodell: diskrete Prioritaetsklassen oder
   Dringlichkeit plus Zeit-bis-Schwelle.
5. Fortsetzung: gleiches Arbeitsziel/Building oder vollstaendige
   Neubewertung; was passiert bei verpasster Pause?
6. Produktion/Lohn: exakt am Batch-/Intervallende oder beim naechsten
   zulaessigen Settle-Termin.
7. Routine-Streuung: deterministischer ID-/Tages-Offset, lokales
   Zeitfenster oder keine Streuung (nicht still implementieren).
8. Safety-Intervall und zustaendiger Wake-up.
9. Ziel-invalidierung durch Bestand, Job, Gebaeude, Weg.
10. Save-Schema fuer mehrere logische Termine und Epochen.

#### Prototypvorschlag (standardmaessig deaktiviert)

- Flag event_routines_enabled, Standard **aus**.
- Nur normale Arbeit am validen Arbeitsziel, keine Carrier/Builder.
- Hunger-Unterbrechung und eine abstrakte Mittagspause.
- Kein Polling; naechster Termin aus Arbeit, Hunger, Energie, Phase,
  Routine, Safety und Zielvalidierung.
- Produktion/Lohn separat und zeitlich korrekt, ohne vollstaendige
  Entscheidung.
- Nach Pause Pruefung, ob dieselbe Arbeit am selben Ziel fortgesetzt werden
  kann; sonst vollstaendiger Pfad.
- Vergleich gegen alte Konfiguration; synchronisierter Hunger-Stressfall
  bleibt. Lange A/B-Laeufe nur bei belegtem Kurzfenstergewinn.

Abstimmung mit [WW-12](12-wirtschaft-arbeit.md): abstrakte
Haushaltsversorgung und sichtbare Pause duerfen nicht doppelt buchen.
### 2026-11-07 - Prototyp stabile Arbeit (Kern, deaktiviert)

Implementiert hinter stable_work_enabled=false:
- Nur normale Arbeit am validen Arbeitsziel; Carrier/Builder ausgeschlossen.
- Termine fuer Hunger, Energie, Phase und Lohn; kein Default-Polling im
  stabilen Zustand.
- Produktion/Lohn weiterhin ueber _settle_activity; keine neue
  Warenentnahme.
- Hunger/Energie/Phase wecken den vollstaendigen Entscheidungspfad.
- Kein Lunch, keine Gefahren-Fernwake, kein neues Routing.
- Save/Load: aktive Taetigkeit und Termine bleiben ueber den bestehenden
  Scheduler-/Being-Zustand; neue Felder nicht eingefuehrt.

Kurzfenster (validierter Snapshot, 300 Ticks):
- stabil: 50.441 verarbeitet; scheduled 50.441; nur 3 Wage-Events
  verarbeitet, 4.519 Wage-Termine geplant/kuenftig.
- Kein relevanter Rueckgang der verarbeiteten Events gegenueber der
  Referenz; kein belegter Kurzfenstergewinn.
- Daher **kein vollstaendiges 5-Minuten-A/B** und keine M2-Aussage.
- Produktion/Lohn-Timing ist im Prototyp bewusst nicht als
  referenzgleich markiert; alte Konfiguration bleibt Referenz.

Tests: 487 gruen. Der Prototyp bleibt standardmaessig aus. Lunch/Routinen
werden erst nach separater Entscheidung ergaenzt.
### 2026-11-07 - Stabile Arbeit: Accounting-Absicherung

- Stabile Arbeit plant wieder das bisherige Accounting-Intervall
  (stable_account), nicht sofort Lohn/Phase. Dadurch bleiben
  Produktions-/Lohnabrechnung zunaechst an den alten Terminen.
- Gezielter Test: gleiche Zwischenproduktion, gleiche Loehne,
  gleicher work_seconds-/wage_seconds-Rest bei normaler und
  stabiler Konfiguration ueber 500 Ticks.
- Ruhiges 60-Tick-Fenster vor der Welle: 4.478 vs. 4.478 Events,
  Wandzeit 4,04 vs. 4,08 s, Event-Handler 3,73 vs. 3,78 s.
- Kein belegter Gewinn; Prototyp bleibt standardmaessig aus.
- Gefahr-/Job-/Gebaeude-/Weg-Fernwakeups weiterhin offen; keine
  allgemeine Aktivierung.
- 491 Tests; M2/M3 offen.