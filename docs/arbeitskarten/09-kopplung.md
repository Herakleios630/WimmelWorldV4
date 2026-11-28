# WW-09 – Cursed Beyond, Serverwelt und Missionen

**Priorität:** P3 · **Status:** Zukunftsplanung, nicht zur Implementierung
freigegeben · **Voraussetzungen:** stabile Grundlagen aus WW-01/02 und
konkrete Spiel-/Serverplanung. Andere Projekte nicht ungefragt verändern.

## Vision und beschlossene Rahmenbedingungen

- WimmelWorld und Cursed Beyond sind zwei eigenständige Spiele; die gemeinsame
  Welt ist eine optionale spätere Verbindung.
- WimmelWorld soll eine dauerhaft laufende, autoritative Serverwelt sein;
  Ereignisse entstehen auch ohne Spieler und Missionsergebnisse wirken zurück.
- Ein Online-Welttag dauert 20 reale Minuten. Eine Mission dauert etwa
  20–40 reale Minuten, entsprechend ungefähr ein bis zwei Welttagen.
  Echtzeit-Gameplay gegenüber beschleunigter Weltzeit ist eine bewusste
  Abstraktion.
- Zunächst ist eine Gruppe von Freunden vorgesehen; später mehrere gleichzeitig
  spielende Gruppen mit je exklusiven Aufträgen. Exklusivität des Auftrags
  allein löst gemeinsame Ressourcen-/Ortskonflikte nicht.
- Die Auftragsfrist beginnt mit dem Weltereignis. Vor Annahme läuft das
  Ereignis selbstständig. Nach Annahme ist die konkrete Ausgangslage für die
  Gruppe bis Missionsstart oder Fristablauf geschützt.
- Während einer Mission oder einer Pause der Begegnung läuft die übrige Welt
  weiter; die Auftragsfrist läuft ebenfalls weiter. Eine angegriffene Karawane
  kann durch die Begegnung aufgehalten werden.
- Die genaue Frist, Verhalten beim Timeout, Eingriffe anderer Weltereignisse
  und Details nach Missionsstart sind offen. Fünf Tage waren nur ein Beispiel.
- Geografische Grundlage: WimmelWorld-Tile grob 5 × 5 m, Cursed-Beyond-Tile
  als Ziel 1 × 1 m. Maßstab und Levelabbildung müssen erst geplant werden.

## Leitszenario

1. Eine reale Karawane hat Nahrung aus einem Lager übernommen und fährt zu
   einer konkreten Zielstadt.
2. Ein Angriff entsteht als reales Weltereignis. Ohne Annahme entwickelt er
   sich selbstständig und kann zu Verlusten führen.
3. Ein Auftrag verweist auf reale Akteure, Ort, Zustand, Waren und Frist. Nach
   Annahme wird die Ausgangslage wie vereinbart geschützt.
4. Die Gruppe erlebt die konkrete Begegnung in Cursed Beyond; nur die
   Begegnung kann pausiert werden, nicht Welt und Frist.
5. Ein autoritativ übernommenes Ergebnis verändert dieselben Akteure und
   Waren. Rettung erlaubt die Weiterreise; Verlust oder Teilverlust verändert
   die tatsächliche Lieferung und Versorgung.

## Designaufgaben – keine Implementierung ohne Freigabe

- [ ] Grenzen von Server, WimmelWorld, Cursed Beyond und Gruppen skizzieren:
      autoritative Zuständigkeiten, eindeutige IDs, Datenbesitz und
      Versionsvertrag; beide Spiele weiterhin unabhängig betreibbar.
- [ ] Zustandsautomat für Weltereignis, Angebot, Annahme/Reservierung,
      Missionsstart, Pause, Ergebnis und Fristablauf entwerfen. Übergänge,
      Zeitquelle, geschützte Felder und Zuständigkeiten explizit festlegen.
- [ ] Regeln für Timeout, fehlenden Missionsstart, Scheitern, Teilerfolg,
      Disconnect, Abbruch, Serverneustart und veraltete Ergebnisse mit dem
      Nutzer entscheiden. Keine automatische Annahme über diese Ausgänge.
- [ ] Gleichzeitige Gruppen und Konflikte um dieselbe Karawane, Waren,
      Siedlung oder sich überschneidende Ereignisse modellieren; echte
      Exklusivität atomar und zeitlich begrenzt prüfen.
- [ ] Ergebnisse validieren und genau einmal wirksam machen: IDs,
      Berechtigungen, Dubletten, Reihenfolge, Wiederholungen und
      Wiederherstellung nach Teilausfall als Vertrag vorsehen.
- [ ] Karten-/Levelvertrag entwerfen: Ausgangsort und Umgebung, relevante
      Wege und Gelände, Seed/Version und generierte Detailkarte. Keine
      Gleichsetzung eines groben Tiles mit einem fertigen Raum.
- [ ] Echtzeit-Spiel und Weltzeit sowie Dauer und Fortschritt einer pausierten
      Begegnung gegenüber weiterlaufenden Weltereignissen präzisieren.
      Überlastung, Uhrdrift und Wiederanlauf auf Serverebene planen.
- [ ] Save/Replay, Ereignisprotokoll und Simulationseingaben versionieren;
      externe/LLM-Entscheidungen nur validiert und mit Zeitpunkt protokolliert
      übernehmen. Keine automatische Determinismusgarantie für LLM-Abfragen.
- [ ] Bestehende Architektur von Cursed Beyond erst bei Freigabe erneut
      read-only prüfen; Abweichungen zur Vision und notwendige Änderungen
      dokumentieren. Keine vorzeitige Änderung des anderen Projekts.

## Spätere Abnahmeszenarien

- [ ] Ohne Spielereingriff wird das Ereignis nachvollziehbar autonom aufgelöst.
- [ ] Eine Gruppe rettet die Karawane; Waren werden höchstens einmal geliefert
      und Stadtversorgung reagiert auf die tatsächliche Menge.
- [ ] Verlust/Teilerfolg und Fristablauf folgen dokumentierten Regeln; keine
      doppelten oder verschwundenen Waren.
- [ ] Welt und Frist laufen bei Begegnungspause weiter; konkurrierende Gruppen,
      Wiederholungen und Neustart wahren den vereinbarten Zustand.
- [ ] Replay reproduziert akzeptierte Eingaben und Ergebnisse für dieselbe
      Simulationsversion; Sicherheits-/Autorisierungsgrenzen sind getestet.

## Fortschritt

- 2026-11-06: Nutzerentscheidungen und offene Fragen dokumentiert; keine
  Server-, Multiplayer- oder Spielintegration implementiert.

