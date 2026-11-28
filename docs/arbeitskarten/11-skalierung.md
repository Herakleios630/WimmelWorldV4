# WW-11 – 10.000 weltweit aktive Individuen

**Priorität:** P0 · **Status:** offen · **Voraussetzungen:** keine für
Bestandsaufnahme und erste Messung. Für jede Optimierung passende
Korrektheitstests aus WW-01/02 und ein Vergleichsprofil aus WW-03 nutzen;
WW-04 setzt den jeweils gemessenen Engpass um.

## Verbindliches Ziel

WimmelWorld soll **möglichst bald mindestens 10.000 gleichzeitig lebende,
individuelle Bewohner** weltweit aktiv simulieren, zusätzlich zu Tieren.
Zielprofil: mindestens 300 lebende Tiere zu Beginn; tatsächliche Tierzahl
während und am Ende jedes Laufs ausweisen. Weitere Akteure wie Karawanen und
Untote bei den jeweiligen Szenarien ebenfalls ausweisen.

„Individuell und aktiv“ bedeutet:

- Jeder Bewohner hat eine eindeutige Identität und eigene relevante Zustände,
  Bedürfnisse, Beziehungen, Tätigkeit und zeitabhängige Position.
- Reisen, Ankünfte, Arbeit, Versorgung, Kämpfe und andere relevante Vorgänge
  können weltweit zum vorgesehenen Simulationszeitpunkt stattfinden. Akteure
  bleiben auch außerhalb des Sichtfelds betroffen und können reagieren.
- Ein schlafender oder reisender Bewohner muss nicht in jedem Frame neue
  Entscheidungen treffen. Ein gültiger zeitbasierter Zustand mit rechtzeitiger
  Reaktion auf relevante Ereignisse zählt als aktiv.
- 10.000 angelegte Objekte ohne reale Aufgaben, deaktivierte Ereignisse oder
  kameraabhängig pausierte Akteure erfüllen das Ziel nicht.

Bei Taste 3 sollen auch bei 10.000 Bewohnern etwa 20 reale Minuten pro Welttag
erreicht werden; **möglichst 60 FPS** auf der dokumentierten Zielmaschine sind
das separate Darstellungs- und Performanceziel. Es gibt noch keinen Nachweis,
dass diese Kombination bereits erreicht ist.

## Frühzeitige Meilensteine

- [x] **M0 – Referenz:** existierende 1.000er-Großwelt erneut messen,
      Korrektheitsrisiken und Messbedingungen dokumentieren.
- [x] **M1 – Skalierung:** Profile für 2.500, 5.000 und 10.000 Bewohner mit
      funktionsfähigen, individuellen Zuständen aufbauen und jeweils erste
      Ergebnisse bzw. konkrete Blocker ausweisen. 20.000+ ist ein optionaler
      Stresstest, kein Ersatz für die 10.000er-Abnahme.
- [ ] **M2 – 10.000 korrekt und dauerhaft:** Zielprofil mit echter
      Simulationslast, mindestens 10.000 gleichzeitig lebenden Bewohnern und
      anfangs mindestens 300 lebenden Tieren läuft über den unten beschriebenen
      Messzeitraum; Weltzustand, Zeitfortschritt und Ereignisse werden geprüft.
- [ ] **M3 – 60-FPS-Ziel:** im grafischen 10.000er-Profil auf der Zielhardware
      Framezeiten und Spitzen so weit reduzieren, dass 60 FPS möglichst
      verlässlich erreicht werden. M2 darf nicht als Nachweis von M3 gelten.

Die Meilensteine nicht durch pauschale Vereinfachung überspringen. M1 ist ein
früher technischer Nachweis und **nicht** automatisch das vollständige Ziel.
Bei unzureichender Hardware oder Laufzeit konkrete Messungen, Restkosten und
nächsten Schritt angeben; keine Behauptung, 10.000 seien bereits erreicht.

## Aufgaben

- [ ] Den Architekturprototyp nach [WW-13](13-kernmigration.md) separat
      bewerten: sein Eventziel und seine kontrollierte Last sind kein
      Nachweis des 10.000er-Dauerbetriebs oder grafischer 60 FPS.
- [ ] Für M2 Mindestpopulation über das gesamte Fenster nachweisen statt nur
      aus periodischen Stichproben abzuleiten; tatsächliche Tierentwicklung,
      Uhrfortschritt, fällige Events und durch Clamping verlorene Realzeit
      getrennt berichten. Ein auf Geburt/Tod beruhender Zähler muss gegen
      Zustandszählungen geprüft werden. `due_events=0` allein belegt keine
      Echtzeit-Treue.
- [x] Ausgehend vom echten Demo-/Event-Modus reproduzierbare Populationen mit
      1.000, 2.500, 5.000 und 10.000 Bewohnern vorbereiten. Seed, Weltgröße,
      Anzahl lebender Bewohner/Tiere, Siedlungen, Wohnplätze, Jobs und
      Ressourcen dokumentieren.
- [ ] **Zwei Lastarten unterscheiden:** dieselbe Karte mit steigender Dichte
      sowie – falls nötig – eine angemessen größere Karte mit vergleichbarer
      Dichte. Technischen Dichtestress von einer spielbaren Welt mit
      ausreichenden Wohn- und Arbeitsplatzkapazitäten unterscheiden.
- [x] Zuerst eine kleine, reproduzierbare Skalierungsmessung ermöglichen;
      aufwendige Weltgenerierung oder vollständige Profiling-Infrastruktur
      dürfen frühe technische Erkenntnisse nicht unnötig blockieren. Für den
      endgültigen Nachweis genügt ein isolierter künstlicher Stresslauf nicht.
- [ ] Repräsentative Aktivitäten nachweisbar auslösen und zählen: Bewohner
      reisen, arbeiten und verbrauchen Waren; Tiere handeln; Karawanen
      transportieren; relevante Interaktionen, mindestens ein Phasenwechsel
      und ein Tag-/Krisenszenario werden separat geprüft. Schlafende oder
      langfristig Reisende dürfen normal als aktiv zählen.
- [ ] Ereignisse/Frame und pro simulierter Sekunde, gleichzeitige Bursts,
      ungültierte Events, Handler-Zeiten, Pfadaufrufe und Cache-Hit-Raten
      erfassen. Wohnungs-/Jobversorgung und Ereignis- sowie Akteurzählungen
      dürfen nicht bloß geschätzt werden.
- [ ] CPU-Simulation headless und Gesamtkosten mit Rendering unabhängig
      betrachten; GPU, UI, Chunk-Baking, Speicher, Weltaufbau und Save/Load
      soweit möglich getrennt messen. Nicht messbare Anteile offen ausweisen.
- [ ] Den größten gemessenen Engpass mit WW-04 beseitigen; nach jeder
      zusammenhängenden Änderung identische Last und Korrektheit erneut
      prüfen. Datenlayout, lokale Indizes, Pfadwiederverwendung,
      Ereignisverarbeitung, Parallelisierung und gegebenenfalls native Module
      sind Kandidaten, keine ungeprüften Erfolgsgarantien.
- [ ] Kamera an unterschiedlichen Orten und Zoomstufen verwenden; bei gleichen
      Eingaben und gleicher Simulationszeit denselben relevanten Weltzustand
      und tatsächliche Offscreen-Reisen nachweisen.
- [ ] Save/Load mitten auf Bewohner- und Karawanenreisen im skalierten Profil
      samt anschließendem Zustand und Warenbilanz prüfen; Größe, Dauer und
      Peak-Speicher in WW-02 dokumentieren.
- [ ] Für normale Geschwindigkeiten und unterschiedliche Batchgrößen
      vergleichbare Eingaben zum selben Simulationszeitpunkt ausführen und
      Unterschiede sichtbar machen. Der separate exakte Fünf-Jahre-
      Schnellvorlauf bleibt WW-05; M2 wartet nicht auf dessen Vollendung.

## Mess- und Abnahmevertrag für M2

- [ ] Ein dokumentiertes Szenario hat **durchgehend mindestens 10.000 lebende
      individuelle Bewohner** im Messfenster, anfangs mindestens 300 lebende
      Tiere und reale, funktionierende Systeme. Geburten und Todesfälle nicht
      unterdrücken oder fehlende Bewohner nur für den Zähler still auffüllen;
      gegebenenfalls mit einer ausreichend großen Ausgangspopulation beginnen.
- [ ] Eindeutige IDs, echte Zustände und eine repräsentative Verteilung von
      Arbeit, Wegen, Versorgung, Tieren und Transport sind ausgewiesen.
      Bewohner außerhalb der Kamera bleiben simuliert. Nicht jeder Bewohner
      muss während eines kurzen Fensters eine neue Aktion auslösen.
- [ ] Nach Warm-up mindestens **fünf reale Minuten** bei Taste 3 messen.
      Vorläufiger Zeitfortschritts-Gate: mindestens **99 %** des Solls
      innerhalb des Messfensters; bei 72 simulierten Sekunden pro realer
      Sekunde sind das für fünf Minuten mindestens **21.384 simulierte
      Sekunden**. Tatsächlicher Fortschritt, Delta-Clamping, pausierte Zeiten
      und Event-Rückstand werden getrennt ausgewiesen. Dies ist ein
      messbarer Zwischen-Gate, keine dauerhafte Online-Uhrgarantie.
- [ ] Fällige Ereignisse werden nicht für FPS ausgelassen oder still in der
      Zukunft versteckt. Fehler, Rückstände und nicht aufgeholte Realzeit
      sind explizit dokumentiert; es gibt keine unbegrenzt anwachsende
      Ereignisschuld. Absichtlich pausierte Zeit zählt nicht zum Soll.
- [ ] Die in WW-01/02 definierten Vergleichstests für relevante Ereignisse,
      Kameraposition, Batchgröße und Reise-Fortsetzung bestehen für geeignete
      kontrollierte und skalierte Fälle. Unterschiede nicht als
      Darstellungszustand wegfiltern.
- [ ] Mindestens drei dokumentierte Läufe. Bei praktischen Einschränkungen
      die tatsächlich ausgeführte Anzahl und den Grund angeben; weniger
      Läufe bleiben ein Teilfortschritt. Seed,
      Hardware, Version/Konfiguration, Warm-up, Samplezahl, Dauer, minimale
      und maximale Population sowie Testbedingungen festhalten.

M2 ist nicht erfüllt, wenn wesentliche Prüfungen fehlen; ein kürzerer oder
kleinerer erfolgreicher Lauf ist ausdrücklich als Teilfortschritt zu berichten.
Das finale Online-Zeitmodell und die Behandlung größerer Ausfälle bleiben
separat in WW-09 zu entscheiden.

## Messvertrag für M3

- [ ] 10.000er-Zielprofil bei Taste 3 auf dokumentierter Zielhardware
      mindestens fünf Minuten nach Warm-up grafisch messen; Nah-/Fernansicht
      und Kamerabewegungen getrennt ausweisen.
- [ ] Durchschnitt, p50, p95, p99, Maximum und Samplezahl der Framezeiten,
      sichtbare FPS, Anteil der Frames über **16,67 ms** und Simulations-
      Zeitfortschritt berichten. p95 unter 16,67 ms allein belegt keine
      dauerhaft stabilen 60 FPS.
- [ ] 60 FPS sind ein anzustrebendes Qualitätsziel, kein Vorwand für
      kameraabhängige Simulation, abweichende Weltregeln oder versteckte
      Zeitverluste. Noch nicht erreichte Kriterien bleiben offen.

## Recherche und Architekturhinweise

- [Songs of Syx: offizielle Spielbeschreibung](https://store.steampowered.com/app/1162750/Songs_of_Syx/)
  nennt zehntausende individuell simulierte Bewohner; nicht als Beleg für
  identische Komplexität oder WimmelWorld-Performance missverstehen.
- [Cities: Skylines II: Traffic AI](https://www.paradoxinteractive.com/games/cities-skylines-ii/features/traffic-ai)
  beschreibt Mehrkernnutzung und keine feste Obergrenze für bewegte Agenten;
  die verfügbare Hardware bleibt eine Grenze.
- [Godot: Thread-safe APIs](https://docs.godotengine.org/en/stable/tutorials/performance/thread_safe_apis.html)
  beachten, insbesondere den Umgang mit `AStarGrid2D` und dem Scene Tree.
- [Godot: MultiMeshInstance2D](https://docs.godotengine.org/en/stable/classes/class_multimeshinstance2d.html)
  betrifft Darstellung, nicht die Simulationskosten.

## Fortschritt

- 2026-11-06: 10.000 aktive Individuen als verbindliches, früh zu erreichendes
  Ziel und P0-Arbeit festgelegt. Kein 10.000er-Profil oder -Nachweis liegt vor.

- 2026-11-06: `tests/scaling_benchmark.tscn` als erster technischer Dichtestress angelegt. Gleiche Mega-Welt, echte Demo-Bewohner, echte Jobs, Tiere und Ereignisse; Wohn-/Jobkapazität wurde für den Dichtestress künstlich erhöht. Das ist **kein** Produktions-/M2-Nachweis.
  - 1.000: 1008 lebend, 1008 beschäftigt, 0 obdachlos, 300 Tiere, Build 9,75 s, 300 Ticks in 47,76 s (erster Lauf ohne Warm-up).
  - 2.500: 2500 lebend, 2500 beschäftigt, 0 obdachlos, Build 20,27 s, 300 Ticks in 12,18 s.
  - 5.000: 5000 lebend, 5000 beschäftigt, 0 obdachlos, Build 20,05 s, 300 Ticks in 11,88 s.
  - 10.000: 10.000 lebend, 10.000 beschäftigt, 60 obdachlos, 300 Tiere, Build 19,95 s, 300 Ticks in 12,70 s.
  - Nur ein Lauf pro Stufe, kein Warm-up, keine 5-Minuten-Langzeitmessung, keine grafische FPS-Abnahme. Frühe Messbasis, kein M2-/M3-Nachweis.
  - 10.000er-Dichtestress lief; 60 Obdachlose und fehlende Produktionswelt bleiben offen.
- 2026-11-06: 407 Tests grün; WW-01-Start-/Batch-Tests laufen.
- 2026-11-06: Wiederholung des Skalierungsbenchmarks nach dem Startfix:
  10.000 lebend/beschäftigt, 300 Tiere, 60 obdachlos; Build ca. 21 s,
  300 Ticks ca. 14,0 s. Die Wiederholung bestätigt den Engpass, belegt aber
  weiterhin keinen M2-/M3-Nachweis (kein Warm-up, keine Langzeit-/FPS-Messung).
- 2026-11-06: Skalierungsbenchmark um WW_SCALE_POP und optionales
  WW_SCALE_WARMUP erweitert. Ein 10.000er-Lauf mit 60 Sim-Sekunden Warm-up
  überschritt im aktuellen Stand 300 s und lieferte kein Ergebnis; das ist ein
  konkreter Engpass-/Laufzeitblocker. Die dokumentierten 10k-Zahlen bleiben
  deshalb der kurze Lauf ohne Warm-up und sind kein M2-Nachweis.
- 2026-11-06: 10.000er-Phasenmessung nach Startpositions-Fix und direkter Kurzroute:
  Build 10,06 s, Extraspawn 0,24 s, Zuweisung 0,21 s, Warm-up 60 Ticks
  50,68 s (vorher 191,38 s bzw. Timeout), Messlauf 300 Ticks 215,70 s.
  10.000 lebend, 10.000 beschäftigt, 9.999 bei der Arbeit, 300 Tiere, 60
  obdachlos. Warm-up: 17.861 Events, 10.301 Pathfinding-Aufrufe, 48,49 s
  Pathfinding; Messlauf: 20.177 Events. Der Warm-up-Blocker ist reduziert,
  aber M2 (5 Minuten, echte Produktionswelt, Wohnraum) und M3 (60 FPS) bleiben
  offen. Kein Erfolgsnachweis.
- 2026-11-06: Jump-Point-Search (jumping_enabled) im 10k-Warm-up getestet:
  Timeout ohne Ergebnis, verworfen. Pfadcache-Limit auf 16.384 erhöht; im
  1.000er-Lauf 10,6 s Warm-up / 1.267 Pfadaufrufe / 145 Hits. Die 10k-Last
  bleibt offen.
- 2026-11-06: Lokale Siedlungs-A*-Gitter ohne belastbaren Gewinn getestet und
  verworfen. 1.000er-Warm-up weiterhin ca. 10,9 s, davon ca. 10,5 s
  Pathfinding; 10k-Warm-up 50,7 s, Messlauf 215,7 s. M2/M3 offen.
- 2026-11-06: Akzeptierte Änderung: Wohnungsstart statt Zufallsposition.
  Lokale A*-Gitter, Zwei-Segment-Weg und JPS ohne belastbaren Erfolg
  verworfen. 10k-Warm-up 50,7 s, 300-Tick-Messlauf 215,7 s; M2/M3 offen.
- 2026-11-06: Zwei-Segment-Route über Siedlungsmittelpunkt ohne Gewinn
  verworfen (162 Treffer, Warm-up 12,45 s). Pathfinding bleibt Engpass.
- 2026-11-06: Start-/Messlauf getrennt: 1.000er-Warm-up 10,6 s,
  Messlauf 30,5 s. Pathfindingkontext Start:wander: 1.007 Aufrufe, 144 Hits,
  792 Misses, 71 direkte Wege, 6 Cache-Invalidierungen. Vergleich um 15:00
  ohne Entlastung. Direktweg-Tests für blockierte Diagonale und teures
  Gelände ergänzt. 407 Tests grün; M2/M3 offen.
- 2026-11-06: Getrennte 1.000er-Nachmessung: Warm-up 10,2 s; Messlauf
  29,0 s; 4.101 Pfadaufrufe, 23,7 s Pfadzeit, 49 Hits, 84 Direktwege.
  Kontexte unknown/reevaluate:work/reevaluate:haul. 407 Tests grün.
  Der Start-/Pfadengpass bleibt; M2/M3 offen.
- 2026-11-06: Zweiter 1.000er-Vergleich um 15:00: Warm-up 10,6 s,
  Messlauf 30,5 s; Pfadlast praktisch unverändert. Kein Produktionslauf,
  keine M2-/M3-Abnahme.
### 2026-11-06 - Aktueller technischer Stand

- 1k: Warm-up 3,1 s; 300-Tick-Messlauf 4,9 s.
- 10k: Warm-up 6,8 s; 300-Tick-Messlauf 10,0 s; Build 9,9 s.
- 10k-Pfadzeit im Messlauf 121 ms; Arbeitskontext 67 ms, Tiere ca. 52 ms.
- 10.000 lebend/beschäftigt, 300 Tiere, 60 obdachlos, 9.999 arbeiten.
- Der technische Dichtestress ist damit deutlich schneller, bleibt aber
  **kein M2-Nachweis**: keine echte Produktionswelt, kein 5-Minuten-Lauf,
  keine drei Wiederholungen, kein grafischer 60-FPS-Nachweis.
- Gemischtes Aktivitätsprofil und End-to-End-Offscreen-Reise bleiben offen.
- 2026-11-06: Letzte technische Messung: 1k 3,07 s / 4,87 s; 10k 6,77 s /
  9,96 s (Warm-up/Messlauf). Path-Cache-Leerungen 32, Route-Cache 0.
  Der technische Dichtestress ist schnell, aber weiterhin kein M2/M3.
### 2026-11-06 - Aktuelle Korrektheitsbefunde

- 10k: 1.839 Bewohner / 30 Arbeitsplätze mit unerreichbaren Zielen;
  alle Zielkomponenten sind vom Start getrennt, Ziele sind begehbar.
- 1k: 187 Bewohner / 30 Arbeitsplätze betroffen.
- Weltgenerierung ist die Ursache: unerreichbare Arbeitsplätze werden nicht
  bereinigt, nur Häuser.
- 10k-Aktivität: 9.987 work, 7.931 am Arbeitsplatz, 192 auf dem Weg,
  5.178 tatsächlich produzierte Einheiten; 60 obdachlos.
- Konnektivität/Cache: Pfad- und Routen-Cache invalidieren jetzt auch bei
  path_version; negative Pfade, Öffnen/Schließen, Gebäudeänderungen und
  Ein-Seiten-Diagonalen sind getestet. 407 Checks grün.
- 10k-Messlauf bleibt ca. 10,0 s; M2/M3 bleiben offen.
### 2026-11-06 - Korrigierte Grundlast

- Neues korrigiertes Profil getrennt von der historischen Basis:
  10k Build 17,2 s, Warm-up 10,7 s, Messlauf 2,72 s nach Settle-Fix.
- 1k: Build 17,4 s, Warm-up 4,0 s, Messlauf 0,71 s.
- 10k-Aktivität: 9.987 Arbeit, 9.670 am Arbeitsplatz, 34 unerreichbar,
  5.432 Einheiten / 629 Batches; 0 obdachlos.
- 1k: 995 Arbeit, 993 am Arbeitsplatz, 2 unerreichbar, 5.453 Einheiten.
- Der schnellere Lauf ist keine reine Optimierung identischer Arbeit:
  Weltkorrektur und mehr erreichbare Produktion verändern die Last.
  M2/M3 bleiben offen.
### 2026-11-06 - Pilot und Restrisiko

- Regulärer grafischer 10k-Speed-3-Pilot: 2.154/2.160 Ticks in 30,004 s,
  6 Ticks Rückstand; p50/p95/p99 16/16/19 ms, Maximum 143 ms.
- Headless-Pilot: 2.159/2.160 Ticks, 1 Tick Rückstand,
  Step-p99 5,30 ms. Beides bleibt technischer Dichtestress.
- Restrisiko Weltkorrektheit: 2/1.000 bzw. 34/10.000 unerreichbare Ziele.
- M2/M3 bleiben offen; die 5-Minuten-/Drei-Läufe-Produktionsabnahme wurde
  nicht begonnen.
### 2026-11-06 - Finaler Pilot

- Grafisch: 2.154/2.160 Ticks in 30,011 s, 6 Ticks Rückstand;
  p50/p95/p99 16/16/25 ms, Maximum 149 ms; 30.131 Events.
- Headless: 2.159/2.160 Ticks, 1 Tick Rückstand; Step-p99 5,30 ms.
- Aktivität: 985 Arbeit, 5 unerreichbar, 5.598 Einheiten.
- 420 Tests grün. M2/M3 offen; keine 5-Minuten-Abnahme.
### 2026-11-06 - Finaler Null-Restfall-Pilot

- Grafischer Speed-3-Pilot: 2.154/2.160 Ticks, 6 Ticks Rückstand,
  p50/p95/p99 16/16/21 ms, Maximum 149 ms, 0 unerreichbar.
- Headless: 2.159/2.160 Ticks, 1 Tick Rückstand, 0 unerreichbar.
- 422 Tests grün. M2/M3 bleiben offen; technisches 10k hat 72 Obdachlose.
### 2026-11-06 - M2-Produktionsprobe (blockiert)

- Separates Produktionsprofil vorbereitet: 1536x1152, 24 Siedlungen,
  501 Häuser, Wohnkapazität 23.808, 302 Arbeitsplätze mit 10.980 Slots,
  489 Tiere, 0 obdachlos.
- Ohne künstliche Kapazitätsinflation wurden 10.000 Bewohner erzeugt. Die
  Wohnkapazität reicht, aber nur **2.056** Bewohner erhielten einen
  erreichbaren Arbeitsplatz; **11.861** Jobzuweisungen wurden wegen
  fehlender Erreichbarkeit verworfen.
- Damit ist die Produktionswelt noch nicht M2-fähig. Keine 5-Minuten-
  oder Drei-Läufe-Abnahme; keine stillen Jobfilter, Teleports oder
  Kapazitätsinflation.
- Nächster Blocker: Arbeitsplatzanschlüsse in der großen Produktionswelt
  müssen pro Siedlung/Wohnkomponente validiert und repariert werden.
### 2026-11-06 - M2-Produktionsprofil und Event-Sturm

- Produktionsprofil 1024x768: 313 Häuser, 15.168 Wohnkapazität, 143
  Arbeitsplätze, 10.480 Jobslots, 300 Tiere, 0 Obdachlose, 0 abgelehnte Jobs.
- M2-Versuch mit 10.200 Bewohnern: Build 22-29 s, Assign ok, Start ok.
- Der erste reguläre Simulationsschritt/Warm-up erzeugte **3.316.406 Events**
  in **560 s** bei **0 Ticks**; kein Fortschritt. M2 damit blockiert.
- Keine 5-Minuten- und keine Drei-Läufe-Abnahme; technischer Dichtestress
  ersetzt M2 nicht.
### 2026-11-06 - M2-5-Minuten-Lauf (Gate verfehlt)

- Produktionsprofil 1024x768: 313 Häuser, 15.168 Wohnkapazität, 143
  Arbeitsplätze, 10.480 Jobslots, 300 Tiere, 10.000 Bewohner, 0 obdachlos,
  0 abgelehnte Jobs.
- Nach Reihenfolgekorrektur kein Warm-up-Event-Sturm mehr.
- 5 Minuten Speed 3: **20.951/21.601 Ticks = 96,99 %**, 650 Ticks Rückstand.
  Events 1.625.755; Step p50/p95/p99 42,7/56,6/85,0 ms.
- Arbeit 9.978, Produktion 6.738; min. 10.000 lebend; 300 Tiere initial.
- M2-Gate (>=99 %) verfehlt; keine drei Läufe. Kein M2-/M3-Nachweis.
- Nächster Engpass: Event-/Step-Durchsatz im Produktionsprofil, nicht Wohn-
  oder Jobkapazität.
### 2026-11-06 - M2 nach Event-Subscription

- Produktionswelt: 10.000 lebend, 15.168 Wohnkapazität, 10.480 Jobslots,
  300 Tiere, 0 obdachlos, 0 abgelehnte Jobs.
- 5 Minuten Speed 3, Profilierung aus: 21.038/21.601 Ticks = 97,39 %,
  563 Ticks Rückstand; Step p50 38,1 ms, p99 71,1 ms.
- M2-Gate >=99 % verfehlt; keine drei Läufe. Anzahl Events/Simulation
  weiterhin hoch; nächster Engpass ist Event-/Step-Durchsatz.
- 2026-11-07: Weiterer berichteter 5-Minuten-Lauf: 20.905/21.602 Ticks
  (96,77 %), 697 Ticks unter Soll; Step p50 über die Läufe ca. 38–42 ms,
  p99 ca. 71–106 ms. Zwei Läufe liegen vor, beide verfehlen das vorläufige
  99-%-Gate; drei Wiederholungen und M2/M3-Nachweis bleiben offen. Werte
  aus Nutzerbericht, nicht unabhängig erneut ausgeführt.
- 2026-11-07: Eigener headless 30-s-Pilot in `m2_production.tscn`:
  2.159/2.161 erwartete Ticks (99,91 %), 160.987 Events, maximal 1.355
  Events je Advance und Step-p99 130,50 ms. Kein Ersatz für den
  fünfminütigen Produktionsnachweis. Im Fenster wurden zeitweise 114 lebende
  Tiere beobachtet; trotz 300 Tieren zu Beginn ist die Mindesttierzahl über
  das gesamte Fenster daher nicht nachgewiesen.
- 2026-11-07: 433 Tests. Produktionsprofil 10k/Jobs/Tiere korrekt.
  on_advance dominiert (19,2 s/30 s). M2 weiterhin nicht bestanden;
  keine drei Läufe, M3 offen.
### 2026-11-07 - on_advance-Messung und M2-Gate

- on_advance 30 s isoliert: 19,0 s Being-System; Tiere 0,39 s.
  Positionsabfrage auf Binärsuche, Needs in-place und Lazy-Frame-Sync
  geprüft. Die Simulation bleibt über Event-Sync und Snapshot-Sync korrekt.
- 5-Minuten-Produktionslauf nach Lazy-Needs:
  21.115/21.600 Ticks = 97,75 %, Rückstand 485 Ticks.
  **davon Delta-Clamping 6.721.954 us = ca. 6,72 s**;
  due_events=0, pausierte Zeit 0.
- Damit ist der Rückstand nicht primär ein liegengebliebener Event-Queue-
  Rest, sondern verlorene Realzeit durch lange Einzelsteps und Clamping.
- Kein M2-Gate bestanden; keine drei Läufe. M3 offen.
### 2026-11-07 - M2-Zeitfenster und Clamping-Spikes

- 30-s-Fenster bis 180 s: 100 % Fortschritt, 0 Clamping, due=0.
- Bei ca. 209 s erstmals 571 ms Step / 2.106 Being-Events; danach
  kaskadierend bis 1.307 ms Step / 6.267 Events.
- Insgesamt 27 Steps über 100 ms; 6,33 s Delta-Clamping; keine fälligen,
  unverarbeiteten Events (due=0) und keine pausierte Zeit.
- Ende: 21.144/21.600 Ticks = 97,89 %, Rückstand 456 Ticks.
- Ursache des Rückstands ist damit überwiegend **Long-Step-/Clamping-
  Verlust**, nicht Scheduler-Eventrest oder fehlende Kapazität.
- Nächste Entscheidung nötig: Catch-up, deterministische Event-Staggerung
  oder geänderter Messvertrag.