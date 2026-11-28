# WW-07 – Maßstab, Reisen, Weltgröße und Natur

**Priorität:** P2 · **Status:** offen · **Voraussetzungen:** zunächst Analyse;
Welt-/Balanceänderungen auf WW-01/02 und Messbasis WW-03 aufbauen.

## Festgelegte Planungsrichtung

- WimmelWorld: ein Tile steht **grob für 5 × 5 m**; Gebäudesymbole können
  Grundstück und Umgebung umfassen und sind keine exakten Grundrisse.
- Der aktuelle Code beschreibt noch 1 × 1 m pro Tile. Die neue Richtung ist
  eine Designentscheidung, keine bereits erfolgte technische Umstellung.
- Cursed Beyond: **1 × 1 m pro Tile** als Ziel für detaillierte Level. Ein
  WimmelWorld-Ausschnitt ist eine geografische Vorlage, kein fertiges Level.
- Die aktuelle Großwelt 1024 × 768 entspräche bei 5 m etwa 5,12 × 3,84 km.
  Weltgröße soll schrittweise wachsen und nicht unbedacht als Vollraster.
- Ein Online-Welttag soll 20 reale Minuten dauern; Missionen typischerweise
  20–40 Minuten. Reisen nahegelegener Orte können Stunden, Fernreisen einen
  oder mehrere Welttage dauern. Dies ist spielerisch zu kalibrieren.

## Aufgaben

- [ ] Die Bewegungsschnittstelle aus [WW-13](13-kernmigration.md) bei jeder
      späteren Reisemodelländerung berücksichtigen: individuelle zeitgenaue
      Positionen, sichtbare kontinuierliche Wege, Blockaden und Wake-ups.
      Maßstab und Routing bleiben eigenständige Designentscheidungen.
- [ ] Das [abgestimmte Reisemodell aus WW-04](04-performance.md#abgestimmtes-such--ziel--und-reisemodell-2026-11-07)
      als getrennte Designetappe berücksichtigen: schnellste erreichbare Route,
      Straßen mit lokalen Anschlusswegen und erlaubten Abkürzungen; bekannte
      begehbare Route behalten, Verbesserungen bei der nächsten Reise prüfen,
      Blockaden sofort berücksichtigen. Hierarchisches Fernrouting nur nach
      Bestands-/Kostenanalyse; keine pauschalen Umwege über Siedlungszentren.
      Normale Versorgungssuche durch noch abzustimmende Reisezeit begrenzen,
      Notversorgung getrennt behandeln. Keine Maßstabsänderung dafür vorziehen.

- [ ] Bestehende Einheiten inventarisieren: Tiles, Wege, Geschwindigkeit,
      Ereignisuhr, Gebäudegröße, Jagd-/Kampfradien, Tiere und Karawanen.
      Auswirkungen auf Saves und bestehende Balance festhalten.
- [ ] Streckenlänge, Aufenthalte, Bewegung und Handelsrhythmus gemeinsam
      untersuchen. Nicht unterstellen, dass aktuelle Karawanengeschwindigkeit
      bereits zu Missionen oder realistischen Maßstäben passt.
- [ ] Beispielrouten mit Distanz, simulierten Stunden und realer Dauer bei
      Online-Zeit erstellen. Konkrete Geschwindigkeiten und Zielweltgröße
      erst nach Designentscheidung festlegen.
- [ ] Speicher-, Navigations- und Rendering-Skalierung für größere Karten
      messen. Chunking, lokale Daten, hierarchische Überlandrouten und
      Übergänge zwischen Regionen auf Basis echter Anforderungen bewerten.
- [ ] Kontinent natürlicher gestalten: Buchten, Halbinseln und Küste; ohne
      ungewollte Zersplitterung. Optionale Binnenseen gesondert prüfen.
- [ ] Siedlungsabstände, Dichte, Häuser-Mindestgrößen und Erreichbarkeit
      prüfen; wirtschaftliche Auslastung und Job-/Wohnplatzbalance betrachten.
- [ ] Für WW-11 ein belastbares 10.000er-Lastprofil mit realistischen
      Wohn-/Arbeitsmöglichkeiten und getrennt davon einen technischen
      Dichtestress planen. Bestehende Kartengröße und Weltaufbau zuerst prüfen;
      die frühe Skalierungsmessung darf nicht von einem kompletten
      Weltgenerierungs-Neudesign abhängig sein.
- [ ] Biome, Waldtypen, Feuchtgebiete, Fels, Ressourcenregeneration,
      Populationen und Wanderrouten planen; Persistenz von Höhe/Feuchtigkeit
      aus WW-02 vor davon abhängigen Features klären.
- [ ] Flüsse, Jahreszeiten, Biodiversität und Naturkatastrophen als spätere
      Features einzeln definieren. Ein zweiter Kontinent, Häfen, Schiffe und
      Seehandel erst nach ausdrücklicher Entscheidung.
- [ ] Erst nach Abstimmung einen konkreten groben Kartenausschnitt als
      Grundlage für spätere Levelgenerierung beschreiben; Cursed Beyond dabei
      nicht ungefragt ändern.

## Abnahme

- [ ] Einheiten und Beispielrouten sind konsistent dokumentiert; bestehende und
      geplante Werte sind unterscheidbar.
- [ ] Für jede tatsächliche Maßstabs-/Weltänderung sind Save-Migration,
      Ereigniszeiten, Tests und messbare Speicher-/Performancefolgen geklärt.
- [ ] Keine unfreigegebene Großkarte oder technische Änderung allein aufgrund
      des groben 5-m-Designwerts.

## Fortschritt

- 2026-11-06: Designrichtung und offene Auswirkungen festgehalten.

- 2026-11-06: Diagnose der unerreichbaren Arbeitswege: 1.839 Bewohner /
  30 Arbeitsplätze, alle Start-Ziel-Paare in getrennten Komponenten, Ziele
  begehbar. Ursache ist die Weltgenerierung: Nur Häuser werden nach
  Komponenten gepruned, Arbeitsplätze nicht. Keine stille Job-Filterung;
  ein solcher Versuch verschlechterte den Lauf auf 16,4 s und wurde
  verworfen. Nächster Korrekturschritt ist Pruning/Relokalisierung der
  isolierten Arbeitsplätze mit Erreichbarkeitstest.
### 2026-11-06 - Weltkorrektur

- _prune_unreachable_buildings durch deterministische Reparatur ersetzt:
  Hauptkomponente je Siedlung aus Hausanteil, Anker in dieser Komponente,
  Relokalisierung von Häusern/Arbeitsplätzen mit freiem Footprint und
  erreichbarem Eingang; Wandöffnung als zulässiger Anschluss.
- Arbeitsplatz-Platzierung prüft bereits die erreichbare Komponente ab
  Siedlungszentrum und setzt einen erreichbaren Eingang.
- Feste Seeds 940/941/942 validieren Erreichbarkeit, Gebäudetypen,
  Kapazitäten, Überlappungen und deterministische Generierung.
- **Restrisiko:** 1k 2, 10k 34 unerreichbare Ziele in der künstlich
  überpackten Welt. Keine pauschale Löschung; zielgerichtete Restfall-
  Verbindung bleibt offen.
- 2026-11-06: Reparierte Wanddurchgänge werden als echte Tore geführt
  (Typ, Farbe, Gesundheit, kein Blockieren, Gebäudeindex). Restrisiko:
  2/1.000 und 34/10.000 unerreichbare Ziele in technisch überpackten
  Siedlungen; keine pauschale Löschung/Jobfilterung.
### 2026-11-06 - Restziel behoben

- Ursache der 2/34 Restfälle: Hauszuweisung fiel bei ungültigem
  uilding.entrance auf _find_entrance zurück und wählte eine isolierte
  Randtasche. Jetzt werden nur validierte, begehbare Gebäudeeingänge
  verwendet.
- Zusätzlich werden unbrauchbare Häuser ohne gültigen Eingang gezielt
  entfernt, nicht pauschal.
- 1k und 10k: **0 unerreichbare Ziele**, 0 abgelehnte Jobs.
- 10k: 5.486 Einheiten, 641 Batches, 72 Obdachlose im technischen Profil.
- 1k: 5.444 Einheiten, 631 Batches, 0 Obdachlose.