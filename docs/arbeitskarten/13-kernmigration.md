# WW-13 â€“ Schrittweise Kernmigration und klare ZustÃ¤ndigkeiten

**PrioritÃ¤t:** P0 Â· **Status:** Planung, nicht implementiert Â·
**Entscheidung 2026-11-07:** schrittweise Kernmigration. Keine Freigabe fÃ¼r
einen vollstÃ¤ndigen Rewrite oder fÃ¼r neue Wirtschafts- und PrioritÃ¤tsregeln.

## Auftrag und Ausgangslage

Einzelne Bewohner und Tiere bleiben weltweit aktiv, Reisen kontinuierlich und
sichtbar, die Kamera beeinflusst niemals die Simulation. Gleiche Konfiguration,
Version, Anfangszustand, Seed und zeitgleiche Eingaben ergeben bei gleicher
Simulationszeit denselben relevanten Zustand. Keine Teleports, ausgelassenen
Ereignisse, kÃ¼nstlichen ZeitsprÃ¼nge oder Benchmark-Sonderregeln.

`being_system.gd` bÃ¼ndelt derzeit Entscheidungen, BedÃ¼rfnisse, Bewegung,
Abrechnung, Arbeit, Transporte, Bau, Demografie und Planung. DateigrÃ¶ÃŸe allein
ist kein Fehler, aber diese Kopplung erschwert getrennte VertrÃ¤ge und Tests.
Zudem synchronisiert `on_advance` derzeit bewegte Bewohner pauschal; nicht alle
Interaktionsleser fragen nachweislich Positionen zur Ereigniszeit ab.
`_handle_being_event` koppelt Synchronisierung, Ankunft, Accounting,
Entscheidung und Neuplanung. `stable_work_enabled` ist standardmÃ¤ÃŸig aus und
behÃ¤lt im aktuellen Stand das alte Accounting-Intervall.

**Erste konkrete Architekturprobe:** Betriebskonto fÃ¼r einen einzigen
Produktionsberuf, wie in Etappe 2 definiert. Nicht zunÃ¤chst beliebig weiter
instrumentieren oder den gesamten Kern auseinandernehmen. Die Probe darf erst
nach der fachlichen Freigabe in Etappe 1 implementiert werden. Kleine,
semantikerhaltende Vorarbeiten sind davon getrennt und dÃ¼rfen den Prototyp
nicht durch einen monatelangen Infrastrukturumbau blockieren.

## ZustÃ¤ndigkeiten und Migrationsgrenze

Die folgenden Verantwortlichkeiten sind Zielgrenzen, keine bereits existierenden
Klassen oder vorgeschriebenen Dateinamen:

| Bereich | Verantwortung | Darf nicht Ã¼bernehmen |
|---|---|---|
| Simulationsuhr und Scheduler | Ereigniszeit, deterministische Reihenfolge, ungÃ¼ltige EintrÃ¤ge, Fortsetzung | Kamera, fachliche Entscheidung oder implizites Ãœberspringen |
| Individuum und BedÃ¼rfnisse | IdentitÃ¤t, BedÃ¼rfnisse/Raten, Gesundheit, persÃ¶nliche TÃ¤tigkeit und Termine | gemeinsame Warenkonten als Ersatz individueller ZustÃ¤nde |
| AktivitÃ¤t und Unterbrechung | ÃœbergÃ¤nge, Fortsetzung, Ziele und AbhÃ¤ngigkeiten | Produktion oder Lohn nur als Nebenwirkung jeder Entscheidung |
| Bewegung und Navigation | zeitabhÃ¤ngige individuelle Position, Ankunft, Routen und Blockaden | kameraabhÃ¤ngige Aktivierung oder Teleports |
| Betrieb und Accounting | ArbeitsbeitrÃ¤ge, Produktions-/LohnansprÃ¼che, fachlich fÃ¤llige Buchungen | ungeregeltes Zusammenfassen konkurrierender Zugriffe |
| Haushalt/Siedlung | gemeinsame VorrÃ¤te, Bilanz und Termine nach freigegebenen Regeln | individuelle BedÃ¼rfnisse und Besitz verdecken |
| Ã„nderungszustellung | betroffene TÃ¤tigkeiten und Wege deterministisch wecken/invalidieren | fehlerhafte Zustellung durch seltenes Polling verstecken |
| Persistenz | versionierter maÃŸgeblicher Zustand und Fortsetzung | abgeleitete Caches als ungeprÃ¼fte Wahrheit behandeln |

Bestehende Uhr, Heap `(time, seq)`, AkteurszustÃ¤nde, Epochen, zeitbasierte
Pfade, Navigation, Indizes und Tests zunÃ¤chst wiederverwenden. Bei jeder
Auslagerung Zustandsbesitz, Lese-/Schreibzugriffe, Lebensdauer, Schnittstellen
und AbhÃ¤ngigkeiten benennen. Keine zweite autoritative Kopie von Pfad, Job,
Bestand, Geld, RNG oder AktivitÃ¤t einfÃ¼hren. Kleine kohÃ¤rente Extraktionen
statt pauschaler Datei-Zerlegung; kein Architekturframework oder ECS als Ziel
an sich. Ein Adapter darf wÃ¤hrend der Migration nur eine Richtung der
ZustÃ¤ndigkeit haben; alte und neue Pfade dÃ¼rfen denselben Arbeitsbeitrag nicht
doppelt abrechnen.

## Etappe 0 â€“ Referenz und sicherer Zuschnitt

**Voraussetzungen:** keine. Umfang auf den zu erprobenden Arbeitsablauf
begrenzen; weitere Risiken in den bestehenden Karten verfolgen.

- [x] Bestand und Tests fÃ¼r gewÃ¶hnliche Holzarbeit, Batch- und Lohnreste,
      Eingriffe, Bestandszugriffe und Save-Fortsetzung prÃ¼fen. Laufende
      Ã„nderungen anderer Personen erhalten.
- [x] Den kontrollierten Referenzfall mit festen Seeds, tatsÃ¤chlichen Jobs,
      normalen Bestands-/KapazitÃ¤tsregeln und mehreren Arbeitern je Betrieb
      vorbereiten. Aktive Arbeit, Produktion, BestÃ¤nde und SÃ¤ttigung ausweisen;
      weder unendliche Ressourcen noch ausgeschalteten Verbrauch als
      Performance-Regel einfÃ¼hren.
- [x] Den logischen Testvertrag fÃ¼r Arbeitseintritt, laufende Abrechnung und
      Austritt festhalten. Semantikerhaltende Extraktion nur mit gleichem
      Ereignisverlauf, RNG-Verbrauch, Zustand und Save-Fortsetzung. Falls die
      Extraktion die Probe nicht erleichtert, nicht kÃ¼nstlich vorziehen.
- [x] Kalten und warmen Benchmark getrennt nach WW-03 vorbereiten; die bereits
      vorliegenden Befunde nicht als neue Messung ausgeben.

**Abnahme:** reproduzierbarer Referenzfall und dokumentierte Verantwortungen;
keine Ã„nderung von Gameplay, Reihenfolge, RNG oder Save-Vertrag durch eine
semantikerhaltende Vorarbeit. Bei nicht erklÃ¤rbarer Abweichung stoppen.

## Etappe 1 â€“ Fachliches Entscheidungsgate vor dem Prototyp

Vor Implementierung 2â€“3 konkrete, technisch durchdachte Alternativen mit
Beispielen zur Entscheidung vorlegen. Insbesondere:

1. **Produktionssichtbarkeit:** bisherige verzÃ¶gerte Being-Abrechnung,
   feste betriebliche FÃ¤lligkeiten oder ein zeitbasiertes Konto mit korrekter
   Materialisierung vor jedem relevanten Zugriff. Nenner und Zeitpunkt von
   ArbeitsbeitrÃ¤gen, Lagergrenzen, Ressourcenverbrauch und Resten festlegen.
2. **Konkurrenz und Gleichzeitigkeit:** Reihenfolge bei mehreren Arbeitern,
   Ressource, Entnahme, Kauf, Ankunft und Unterbrechung zum selben Tick.
   Der bestehende Heap nutzt `(time, seq)`; neue PrioritÃ¤tsklassen Ã¤ndern
   mÃ¶glicherweise Ergebnis und RNG-Verbrauch. Ereignisreihenfolge und
   RNG-Verbrauch zunÃ¤chst erhalten; Abweichungen nicht ohne ausdrÃ¼ckliche
   Freigabe und versionierten Vertrag einfÃ¼hren.
3. **LÃ¶hne:** FÃ¤lligkeit, individuelle Reste, begrenzte Stadtkasse und
   GeldschÃ¶pfung im aktuellen Modell sowie Reihenfolge bei Zahlungsengpass.
   Die spÃ¤tere WW-12-Wirtschaft ist keine bereits implementierte Regel.
4. **Migration:** alter Save, neue Simulationsversion, laufende Arbeit und
   unverarbeitete Termine; Version eindeutig speichern oder inkompatible
   ZustÃ¤nde sichtbar ablehnen. Keine stillen Defaults.

Zu jeder Alternative Auswirkungen auf ZwischenbestÃ¤nde, WarenverfÃ¼gbarkeit,
Konkurrenz, LÃ¶hne, Balance, RNG, Save und Aufwand nennen. Entscheidung und
zulÃ¤ssige Abweichungen protokollieren. Bis zur Freigabe ist nur Analyse,
Testvorbereitung und nach Etappe 0 semantikerhaltende Arbeit zulÃ¤ssig.

## Etappe 2 â€“ Begrenzter Betriebskonto-Prototyp

**Voraussetzungen:** Etappe 0 und die ausdrÃ¼ckliche Entscheidung in Etappe 1.
Nur normale Holzarbeit am gÃ¼ltigen Arbeitsplatz; bestehende Verantwortungen
gezielt auslagern. Carrier, Builder, Jagd, Schlachtung, andere Berufe,
Haushaltswirtschaft und Routing bleiben zunÃ¤chst auf dem alten Pfad.

- [ ] Pro Betrieb ein Konto fÃ¼r tatsÃ¤chlich anwesende individuelle
      ArbeitsbeitrÃ¤ge und freigegebene FÃ¤lligkeiten. Beginn, Ende und
      Unterbrechung zum tatsÃ¤chlichen Zeitpunkt abrechnen. Keine doppelte
      Buchung zwischen altem und neuem Pfad.
- [ ] Vor jedem betroffenen konkurrierenden Lesen oder Ã„ndern von Bestand,
      Ressource oder Lohnkasse alle nach der gewÃ¤hlten Regel bis dahin fÃ¤lligen
      Wirkungen in der vereinbarten Reihenfolge ausfÃ¼hren. Keine zukÃ¼nftigen
      Waren vorziehen und keine bereits fÃ¤lligen verstecken.
- [ ] Individuelle BedÃ¼rfnisse, Arbeitsziele, AnsprÃ¼che und ZustÃ¤nde erhalten;
      arbeitslose oder abwesende Akteure zÃ¤hlen nicht als arbeitend. Echte
      Produktions- und Lohntermine sind keine automatische AktivitÃ¤tswahl.
- [ ] Probe zunÃ¤chst nur in einem kontrollierten, ausdrÃ¼cklich markierten
      Testaufbau. Alte Logik bleibt Referenz und Standard. Eine Aktivierung im
      normalen Weltlauf erfordert zusÃ¤tzlich die vollstÃ¤ndigen Zustellungs-
      und Persistenztests aus Etappen 3 und 4; keine unvollstÃ¤ndige automatische
      Fallback-Erkennung als Sicherheitsversprechen.

### Messbares Probe-Gate

- [ ] Mindestens 100 echte, lebende Holzarbeiter in mindestens zwei gÃ¼ltigen
      Betrieben mit jeweils mehreren zugewiesenen Arbeitern. Fester Seed,
      identischer Startzustand und Warm-up; mindestens 600 simulierte Sekunden
      Messfenster in der Arbeitsphase. TatsÃ¤chlich arbeitende Personen,
      Produktion, Ressourcen, LagerfÃ¼llung und SÃ¤ttigungszeiten ausweisen.
      Kein deaktivierter Verbrauch, keine unendliche KapazitÃ¤t und kein
      kÃ¼nstliches Entfernen von Ereignissen. Wenn der Bestand sÃ¤ttigt oder
      zu wenige Arbeiter tatsÃ¤chlich aktiv sind, Fenster entsprechend als
      unzureichend ausweisen und realistische Last herstellen.
- [ ] Alle im Fenster tatsÃ¤chlich verarbeiteten physischen Ereignisse fÃ¼r
      die ausgewÃ¤hlte Arbeit zÃ¤hlen: Being-Wake-ups **und** Betriebs-/
      Accounting-Ereignisse einschlieÃŸlich veralteter EintrÃ¤ge. Gleiche
      Messgrenzen und Akteurs-/Betriebsmenge fÃ¼r beide Varianten.
      Ziel: mindestens **50 % weniger** solcher Ereignisse als im alten
      Pfad; Nenner, Rohzahlen und Messung je Variante berichten.
- [ ] ZusÃ¤tzlich Wandzeit, maximalen Step und p95/p99 bei gleicher Last,
      Seed, Warm-up und Cachezustand vergleichen; mindestens drei gepaarte
      Wiederholungen. Kalten Aufbau/Restore separat ausweisen. Echte
      Hunger-/Ankunftswellen und ein konkurrierender Zugriff sind eigene
      Vergleichsfenster, kein Ersatz durch das ruhige Fenster.
- [ ] Waren-/Ressourcenbilanz, individuelle LÃ¶hne und Reste, Determinismus
      und Unterbrechungen testen. Bei bewusster RegelÃ¤nderung nicht volle
      Gleichheit zur alten Variante verlangen oder behaupten: vereinbarte
      Zwischenwerte und Abweichungen prÃ¼fen; innerhalb jeder Variante bei
      gleichem Simulationszeitpunkt reproduzierbare Ergebnisse verlangen.
- [ ] Tests fÃ¼r einen Kauf zwischen zwei Produktionsterminen, begrenzte
      gemeinsame Ressource, volles Lager, gleichzeitige Arbeiter, leere
      Lohnkasse, Unterbrechung unmittelbar vor/am/nach Termin und Wiederaufnahme.
      Alt-/Neu-Pfad bei gemeinsamer Ressource auf Doppelbuchung prÃ¼fen.

**Abbruch:** fehlende 50-%-Reduktion, unkorrekte Bilanz, unzustellbare
Unterbrechung, nicht reproduzierbare Reihenfolge/Save-Fortsetzung oder kein
Ã¼ber wiederholte vergleichbare Messungen erkennbarer End-to-End-Nutzen.
Dann nicht ausrollen; Ursache und Alternativen vor erneuter Entscheidung
berichten. Das Gate ist ein Prototypziel, kein M2-/M3-Versprechen.

## Etappe 3 â€“ Wake-ups, PrioritÃ¤ten und Bewegung

**Voraussetzung fÃ¼r normale Weltaktivierung:** alle relevanten Ã„nderungsquellen
fÃ¼r die jeweils migrierte TÃ¤tigkeit sind abgedeckt, nicht nur der Einzelfall.

- [ ] Matrix mit Quelle, betroffenem Zustand, Zeitpunkt, EmpfÃ¤ngermenge,
      Version/Epoche, Reihenfolge, Fortsetzung und Test erstellen: Gefahr,
      Hunger/Energie, Jobwechsel, GebÃ¤udeentfernung/-verlagerung, Wegblockade,
      Bestands-/RessourcenÃ¤nderung, Tod und Restore.
- [ ] Ereigniszeitgenaue Abrechnung bis zum Eingriff; alte Events dÃ¼rfen
      weder Weltzustand noch RNG Ã¤ndern. Gleichzeitige Eingriffe und
      fachliche PrioritÃ¤ten nach der freigegebenen Regel testen.
- [ ] Bewegliche Gefahr und Bewohner: Eintritt in Reichweite Ã¼ber die Zeit
      korrekt erkennen, nicht nur beim Entstehen der Gefahr. Betroffene Wege
      bei Blockaden finden; alternative Routen nicht teleportieren. Indizes
      mÃ¼ssen vollstÃ¤ndige Kandidaten liefern und deterministische GleichstÃ¤nde
      haben. Ein Safety-Intervall ersetzt keine zuverlÃ¤ssige Zustellung.
- [ ] Positionsleser bei Bewohner-, Tier-, Kampf- und anderen Interaktionen
      inventarisieren und zum Ereigniszeitpunkt prÃ¼fen. Pauschales `on_advance`
      erst reduzieren, wenn alle betroffenen Leser, Darstellung und
      BatchgrÃ¶ÃŸen-Vergleiche abgesichert sind.

**Abnahme:** gezielte Interruptionstests, gleichzeitige Termine und bewegte
Begegnungen bei feinen/groben Advances sowie mehreren Seeds; keine
kameraabhÃ¤ngigen Unterschiede. Nicht abgedeckte FÃ¤lle blockieren die
Aktivierung fÃ¼r diese FÃ¤lle oder die gesamte Aktivierung.

## Etappe 4 â€“ Persistenz und Fortsetzung

- [ ] Versionierte AktivitÃ¤t, Betriebskonten, individuelle BeitrÃ¤ge und
      Reste, ausstehende Termine, Epochen, Event-Reihenfolge, RNG und
      verhaltensrelevante Konfiguration speichern oder deterministisch
      rekonstruieren. Bestehende Saves explizit migrieren oder sichtbar
      ablehnen; Restore darf keine Doppelbuchung erzeugen.
- [ ] Kontrolllauf gegen Speichern/Laden vor und nach Produktion, Lohn,
      Eingriff und wÃ¤hrend Reise vergleichen â€“ jeweils Ã¼ber weitere
      Ereignisse hinaus. Auch gemischten alten/neuen Pfad und gleiche
      Tick-Reihenfolge testen.
- [ ] Navigations- und AbhÃ¤ngigkeitsindizes nach Restore rekonstruieren;
      RoadGraph-/Pathfinder-Risiko und KartenÃ¤nderungen nach WW-02 prÃ¼fen.

**Abnahme:** Fortsetzungsvergleich, Bilanz und Version-/FehlerfÃ¤lle bestehen;
kein bloÃŸer Snapshot-Roundtrip.

## Etappe 5 â€“ Entscheidung Ã¼ber Ausweitung

- [ ] Erst nach erfolgreich abgeschlossenen Etappen 2â€“4 je weitere TÃ¤tigkeit
      einzeln entscheiden: Ressourcen, Tiere, TrÃ¤gerreservierungen und Bau
      benÃ¶tigen eigene Konflikt- und AbrechnungsvertrÃ¤ge.
- [ ] Anhand identischer Lasten und realer Restkosten beurteilen, ob
      schrittweise Migration weitertrÃ¤gt. Bei strukturellem Scheitern
      gezieltes Refactoring und begrenzten Kern-Rebuild erneut mit Aufwand,
      Korrektheit, Risiken und Messbelegen vergleichen; keinen vollstÃ¤ndigen
      Rewrite automatisch beginnen.
- [ ] M2 und M3 unabhÃ¤ngig nach WW-11 prÃ¼fen. Kurze/headless/technische
      Dichteprofile und die 50-%-Probe sind keine Abnahme.

## Ãœbergabe je Teiletappe

Umfang und explizite Freigabe; geÃ¤nderte ZustÃ¤ndigkeiten; unverÃ¤nderte und
bewusst geÃ¤nderte Semantik; Tests mit Befehlen und Ergebnissen; Rohdaten und
Messbedingungen; Save-/RNG-/Balancefolgen; offene Risiken; nÃ¤chster kleiner
Schritt. ErfÃ¼llte Punkte erst nach Evidenz abhaken.

### 2026-11-07 - WW-13 Etappe 0: Referenz und Zuschnitt

- Bestand geprueft: normale Holzarbeit (_settle_work), Batch-/Lohnreste
  (work_seconds, wage_seconds), Bestandszugriffe, Event-/Save-Tests und
  der deaktivierte Stable-Work-Prototyp.
- Kontrollierter Referenzfall:
  - Seed 823, zwei Holzarbeiter-Betriebe, je mehrere Arbeiter,
    begrenzte Baumressourcen, normale Abrechnung.
  - 6-Arbeiter-Integrationstest: alle 6 aktiv, beide Betriebe produzieren,
    Ressourcen werden verbraucht, Loehne gezahlt, Reste bleiben begrenzt.
  - Kalter/warmer Benchmark (100 Arbeiter, 2 Betriebe, 600 Ticks):
    kalt 8.945 us, warm 19.373 us, 100 aktiv, Holz 60/60,
    Loehne 500, Ressourcen 19.880, 475 Events.
  - Der Benchmark ist ein Vorbereitungs-/Vorauswahlmittel, kein M2/M3-Nachweis.
- Keine Accounting- oder Prioritaetsregel geaendert; keine Extraktion
  erzwungen. stable_work_enabled bleibt aus.
- Tests: 507 gruen; Main-Smoke folgt.

### Etappe 1 - Entscheidungsgate (vorbereitet, nicht entschieden)

**Alternative A: Verzoegerte individuelle Abrechnung (Referenz)**
- Produktion/Lohn werden am naechsten zulaessigen Being-Event abgerechnet.
- Warenverfuegbarkeit: verzoegert; Bestand aendert sich erst beim Event.
- Konkurrenz: bestehende (time, seq)-Reihenfolge; keine neue Prioritaet.
- Loehne: individuelle Reste wie bisher, Stadtkasse/Geldverhalten unveraendert.
- RNG: keine neue Zufallsnutzung.
- Save: bestehender Vertrag; keine Konten noetig.
- Aufwand/Risiko: klein; kein Performancegewinn.

**Alternative B: Betriebskonto mit festen Accounting-Terminen**
- Pro Betrieb ein Konto; Arbeitsbeitraege werden an festen Betriebsterminen
  materialisiert; vor konkurrierenden Lesezugriffen werden faellige Buchungen
  deterministisch nachgezogen.
- Warenverfuegbarkeit: genauer zu festen Terminen, nicht kontinuierlich.
- Konkurrenz: Reihenfolge nach Termin, Betrieb-ID, Arbeiter-ID/seq;
  keine RNG-Tiebreaks.
- Loehne: individuelle Lohnreste je Arbeiter, Zahlung in deterministischer
  Reihenfolge; begrenzte Kasse/Minting bleibt.
- RNG: keine neue Zufallsnutzung, sofern nur IDs/Seq als Gleichstand gelten.
- Save: Betriebskonten, individuelle Beitraege, Reste und Version noetig;
  Migration alter Saves erforderlich.
- Aufwand/Risiko: mittel; neue Zeitpunkte und Zustellungs-/Materialisierungslogik.

**Alternative C: Kontinuierliche Intervallkonten mit Lazy Materialisierung**
- Arbeit wird als Zeitintervall je Arbeiter/Betrieb gefuehrt; vor jedem
  Bestands-/Lohnzugriff wird bis zum Zugriffszeitpunkt materialisiert.
- Warenverfuegbarkeit: am aktuellsten; Zugriffe sehen den genauen Stand.
- Konkurrenz: komplexe Grenz- und Reihenfolgefragen bei gleichzeitigem
  Zugriff; deterministische Reihenfolge muss explizit definiert werden.
- Loehne: genaue Intervallansprueche; Kasse/Minting grenzen weiterhin.
- RNG: keine neue Zufallsnutzung, aber jede Grenzentscheidung braucht eine
  feste, dokumentierte Ordnung.
- Save: Intervalle, Anspruchsreste, Materialisierungsmarke, Version und
  Migration; aufwendigste Variante.
- Aufwand/Risiko: hoch; groesste Semantik- und Save-Komplexitaet.

**Nicht freigegeben:** Accounting-, Prioritaets-, Wirtschafts- oder
Aktivierungsaenderungen. Die Wahl und alle bewussten Abweichungen muessen
dokumentiert werden.

### 2026-11-07 - B3-Kontokomponente (isoliert, deaktiviert)

Implementiert in core/economy/wood_work_account.gd:
- stabile Eintrittsliste, kein Dictionary-Iterationsschluessel fuer die Reihenfolge
- Cursor als Teilnehmer-ID; neue Teilnehmer hinten; Austritt erhaelt Pending-
  Beitraege; Cursor rueckt nach dem ersten bearbeiteten Teilnehmer weiter
- Term-Rotation, Pending-Materialisierung, Save/Load des Cursors und der
  Teilnehmer
- 30-Tick-Termine als Konstante

Noch **nicht** in den normalen Being-Pfad aktiviert. Produktion/Lohn werden
durch diese Komponente noch nicht automatisch materialisiert; das bleibt
Bestandteil der naechsten Integration. stable_work_enabled und die alte
Konfiguration bleiben unveraendert.

Messung:
- alter Referenzbenchmark (100 Arbeiter, 2 Betriebe, 600 Ticks):
  475 Events, warm 19.373 us.
- isolierte Kontokomponente: 40 Konto-Termine, 2.000 Beitragsintervalle,
  2.515 us; nur Scheduling-/Rotationsmessung, kein Produktions-/Lohnnachweis.
- Grenzfalltests: stabile Eintrittsreihenfolge, Cursorrotation, Austritt-
  Pending, einmalige Materialisierung, Save/Load.
- 515 Tests gruen; Main-Smoke sauber.

Nicht behauptet: 90-%-Eventeinsparung, vollstaendige Alt-/Neu-Produktions-
gleichheit, M2/M3.
### 2026-11-07 - B3-Integration Holzarbeit (deaktiviert)

- Konto-Termine laufen als wood_account-Events im Scheduler; 30-Tick-Regel.
- Teilnehmende Holzarbeiter werden im echten Being-Pfad nicht mehr ueber
  _settle_activity abgerechnet; die Konto-Termine rufen _settle_work auf.
- Austritt/Unterbrechung sichert offene Intervalle und materialisiert sie
  sofort; keine doppelte Buchung.
- Betriebskonto-Zustand wird im Being-System-Snapshot gespeichert
  (wood_accounting_enabled, wood_accounts); alte Saves ohne diese Felder
  bleiben Referenzmodus.
- 2 Betriebe/100 Arbeiter/600 Ticks:
  - alt: 475 Events, warm 18.177 us, Holz 60/60, Loehne 500
  - neu: 515 Events, warm 29.321 us, Holz 60/60, Loehne 500,
    40 Konto-Termine, 2.000 Beitragsintervalle
- Keine Eventeinsparung und kein Performancegewinn in diesem Profil; die
  neue Reihenfolge/Accounting ist eine versionierte Verhaltensaenderung.
- Grenzfalltests: volles Lager bleibt gekappt, fehlende Ressource erzeugt
  nichts, keine Doppelentnahme; Rotations-/Pending-/Save-Tests der Komponente.
- 522 Tests gruen; Main-Smoke folgt.

Nicht aktiviert, nicht M2/M3, keine allgemeine Aktivierung ohne
zuverlaessige externe Wake-ups und vollstaendige Migrations-/Lohnkassentests.