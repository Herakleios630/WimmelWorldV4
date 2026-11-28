# WW-08 – Wirtschaft, Politik, Krieg und Weltentwicklung

**Priorität:** P2 · **Status:** offen · **Voraussetzungen:** betroffene
Simulations- und Save-Verträge aus WW-01/02; Messbasis für größere Systeme
aus WW-03. Abgestimmte Haushalts- und Grundwirtschaftsplanung liegt separat
in [WW-12](12-wirtschaft-arbeit.md); ihre Regeln sind noch nicht implementiert.
Jede Funktion benötigt vor Umsetzung ein eigenes Teilkonzept.

## Ziel

Aus nachvollziehbaren Einzelentscheidungen, realen Waren und Interaktionen
sollen beobachtbare Geschichten und langfristige Entwicklungen entstehen.
Systeme laufen weltweit und kamerunabhängig. Mehr Komplexität darf nicht
unbemerkt Determinismus oder Performance verschlechtern.

## Wirtschaft und Karawanen

- [ ] WW-12 phasenweise umsetzen; zunächst Grundversorgung, Saisonernte,
      Futter, lokale Lagerbilanz und physischen Handel. Keine Vorwegnahme der
      späteren Verarbeitungs-/Instandhaltungsphase oder Bank-/Dienstleistungs-
      berufe.
- [ ] Bestehende B3-/B4-Basis überprüfen und erhalten: physische Waren,
      Karawanenrouten und Ankunft; Handelsvertrag/Allianz, Embargo für neue
      Fraktionslieferungen und Preisindex bei Knappheit.
- [ ] Warenbilanz und Eigentum über Lager, Akteure, Transport und Verluste
      definieren. Fehlende, geplünderte oder verspätete Lieferungen sollen
      tatsächliche Folgen haben und nachvollziehbar sein.
- [ ] Produktion, Nachfrage, Preise, Nahrungsmangel und Erholung anhand von
      Szenarien kalibrieren. Produktions-/Nachfragereaktion auf ausbleibende
      Lieferungen vertiefen.
- [ ] Zölle, Handelsabgaben und Schmuggel als mögliche spätere Ausbaustufen
      einzeln konzipieren; Auswirkungen auf Save, Balance und Tests angeben.
- [ ] Ausbau von Karawanenüberfällen, Schutz, Eskorte und Konsequenzen zunächst
      als Weltereignisse planen; konkrete Kopplung an Missionen gehört zu WW-09.

## Politik, Fraktionen und Krieg

- [ ] Rest von A1 konkretisieren: allgemeine kriegsfähige Fraktionen,
      Fronten, Ziele, Frieden und Diplomatie statt harter Spezialfälle.
- [ ] Intrigen, Verträge, Tribut, Allianzen, Koalitionen, Kriegsmüdigkeit und
      politische Interessen als einzelne Aufgaben priorisieren.
- [ ] A11 als regel- bzw. skriptgesteuerte Politik-KI entwerfen:
      langfristige Ziele und Reaktionen auf Knappheit, Krieg und Nachbarn;
      Entscheidungen und Gründe beobachtbar machen.
- [ ] Weitere Spezies, Kulturen und Fraktionen datengetrieben prüfen; Save und
      bestehende JSON-Definitionen beachten.

## Langfristige Weltentwicklung

- [ ] Krankheiten, Epidemien, Heilung und Versorgung als Ideen zu eigenen
      Designkarten ausarbeiten: Ursachen, Ausbreitung, Gegenmaßnahmen,
      gesellschaftliche/ökonomische Auswirkungen, Grenzen und Tests.
- [ ] Weitere mögliche Systeme – Bildung, Kultur, Religion, Handwerk und
      soziale Netze – erst nach Bestätigung und Priorisierung konkretisieren.
- [ ] Optionale LLM- oder andere externe Herrscherentscheidungen langfristig
      untersuchen. Modellantworten sind untrusted externe Eingaben, keine
      deterministische Spielregel: validieren, zulässige Aktionen begrenzen und
      angenommene Entscheidung samt Simulationszeit für Replay speichern.
      Keine aktuelle LLM-Implementierung.
- [ ] Weltchronik und Erklärbarkeit ausbauen: Ursache, Beteiligte und Folgen
      eines Ereignisses nachvollziehbar machen, ohne unendliche Logs zu
      unterstellen.

## Abnahme je Teilfeature

- [ ] Eigenes Ziel, Regeln, Zustandsmodell, betroffene Systeme, Save-Migration,
      Tests, Beobachtbarkeit und Performancebudget sind beschrieben.
- [ ] Gleichzeitige Ereignisse, RNG und mehrere Seeds sind getestet; Eingriffe
      beeinflussen reale Zustände und nicht nur Text.
- [ ] Ergebnisse, Einschränkungen und Roadmap-/Kartenstatus sind aktualisiert.

## Fortschritt

- 2026-11-06: Bestand und langfristige Featureideen geordnet; keine neuen
  Systeme implementiert.
