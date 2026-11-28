# WW-05 – Exakter Schnellvorlauf

**Priorität:** P1, größeres Folgeprojekt · **Status:** offen ·
**Voraussetzungen:** Entwurf unabhängig möglich; Umsetzung auf den
Ereignis-, Vergleichs- und Persistenzverträgen von WW-01/02 aufbauen.

## Ziel und Abgrenzung

Langfristig soll ein schneller Lauf denselben relevanten Weltzustand erzeugen
wie der normale Lauf, bei gleichem Ausgangszustand, Seed, Simulationsversion,
Konfiguration, gleichen Eingaben zu gleichen Simulationszeitpunkten und
gleicher verstrichener Simulationszeit. Zielhorizont sind fünf simulierte
Jahre. Die spätere Onlinewelt mit 20 Minuten pro Tag benötigt hierfür keinen
erzwungenen Schnellvorlauf.

Der aktuelle Makromodus wird ab Geschwindigkeitstaste 6 aktiviert und vereinfacht
Bewohner- und Tierverhalten. Er ist daher **nicht** der angestrebte exakte
Schnellvorlauf. Geschwindigkeitstaste und interner Zeitskalenwert unterscheiden.

## Aufgaben

- [ ] Unterschiede im aktuellen Makromodus dokumentieren: Entscheidungen,
      Wege, Waren, Tiere, Tagesereignisse, RNG, Save und Wechsel in/aus dem
      Modus.
- [ ] Kanonischen Weltzustandsvergleich definieren: relevante Akteurszustände,
      Positionen, Waren, Beziehungen, Karte, RNG und ausstehende Events.
      Kamera und Anzeige-Geschwindigkeit getrennt behandeln; numerische
      Unterschiede sichtbar machen, nicht ohne Begründung wegfiltern.
- [ ] Exakten Schnelllauf mit denselben Ereignissen und derselben Reihenfolge
      entwerfen; Beschleunigung durch weniger Darstellung, überflüssige
      Abfragen und wiederholte Arbeit statt anderer Weltregeln.
- [ ] Vergleiche stufenweise ausbauen: kurze Ereignisse, ein Tag, mehrere Tage,
      ein Jahr und fünf Jahre. Gleiche Eingaben an den gleichen
      Simulationszeitpunkten einspeisen; nicht jahrelang in Echtzeit warten.
- [ ] Wechsel zwischen normalem Lauf und Schnelllauf sowie Save/Load während
      des Schnelllaufs testen. Physische Karawanen, Geburten/Tode, Krieg,
      Wirtschaft und Tierentscheidungen in geeigneten Szenarien berücksichtigen.
- [ ] Laufzeit, Speicher und Fortschrittsanzeige messen. Falls exakte
      Fünf-Jahre-Läufe zu langsam sind, Engpässe und erreichte Testdauer
      transparent ausweisen.
- [ ] Einen optionalen weiterhin abweichenden Makromodus nur nach gesonderter
      Entscheidung anbieten; Auswirkungen explizit anzeigen und getrennt
      testen. Nicht als exakte Beschleunigung bezeichnen.

## Abnahme

- [ ] Für die dokumentierten Szenarien ergeben normaler und exakter schneller
      Lauf nach gleicher Simulationszeit denselben relevanten Zustand und
      dieselben Folgeereignisse. Etwaige numerische Vergleichsregeln sind
      dokumentiert und dürfen abweichende Entscheidungen nicht verdecken.
- [ ] Fünf Jahre sind mit explizitem Kalendervertrag getestet; in einem
      365-Tage-Kalender wären dies 1825 Tage. Testdauer, Seeds, Weltgröße
      und Grenzen sind genannt.
- [ ] Kein automatischer Wechsel zu einem ungleichwertigen Modell; bei nicht
      erreichtem Fünf-Jahre-Ziel bleibt die Karte offen.

## Fortschritt

- 2026-11-06: Exaktheit als Ziel dokumentiert; bestehender Makromodus weicht ab.

