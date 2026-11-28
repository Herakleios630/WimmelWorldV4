# WW-12 – Haushalte, Arbeit und Grundwirtschaft

**Priorität:** P2 · **Status:** Planungsrichtung abgestimmt, Zahlen und
Abnahmemodell offen · **Voraussetzungen:** Simulations-/Save-Verträge aus
WW-01/02, Messbasis aus WW-03 und Performanceleitplanken aus WW-04.

## Ziel

Eine nachvollziehbare Grundwirtschaft mit Haushalten, Ausbildung, saisonaler
Produktion, lokalen Vorräten und physischem Handel planen. Die Welt soll
Knappheit und Überschuss ausweisen können, ohne Einzelteile und Mahlzeiten
mikroskopisch zu verbuchen. Diese Karte hält Designentscheidungen fest; sie
ist keine Freigabe, alle Phasen gleichzeitig umzusetzen.

Der begrenzte Betriebskonto-Prototyp in [WW-13](13-kernmigration.md) prüft
zunächst bestehende Arbeit und eine separat freizugebende Buchungsregel.
Er implementiert nicht automatisch diese Haushalts-, Saison- oder
Lohnwirtschaft. Auswirkungen geänderter Fälligkeiten auf Bestände,
Konkurrenz, verfügbare Löhne und Balance müssen vor Umsetzung entschieden
und nachher gegenüber der Referenz ausgewiesen werden.

## Abgestimmte Leitplanken

### Zeit und Arbeit

- Der Simulationskalender bleibt bei 365 Tagen pro Jahr. Bei Taste 3 und
  20 realen Minuten pro Sim-Tag dauert ein Simulationsjahr 121 Stunden und
  40 Minuten (rund 122 Stunden); eine Ausbildung über drei Sim-Jahre
  ungefähr 365 reale Stunden (rund 15,2 Tage). Jahreszeiten und ihre genauen
  Grenzen sind noch festzulegen.
- Berufe werden nicht sofort erlernt. Eine Ausbildung dauert pauschal drei
  Sim-Jahre. Sie beginnt im artenspezifischen Jugendalter, mit 14 Jahren als
  Fallback, und erreicht linear 100 Prozent Produktivität.
- Lehrlinge arbeiten bereits mit ihrer jeweiligen Produktivität und erhalten
  einen niedrigeren Lohn. Ausbildung wird bei absehbarer Vakanz oder
  begründetem Mehrbedarf begonnen. Regulär hat jede Person einen Beruf.
- Haushaltseinkommen und Grundversorgung werden gemeinsam betrachtet;
  individuelle Berufe und Löhne bleiben sichtbar. Haushalte bestimmen anhand
  von Bedarf, Einkommen, Betreuung, Gesundheit und persönlichen Präferenzen,
  wer erwerbstätig ist. Entscheidungen sind geschlechtsneutral.
- Arbeitslosigkeit bedeutet nicht automatisch Betteln. Freiwillige
  Nichterwerbstätigkeit, Betreuung und Lebensphasen wie Schwangerschaft und
  Erholung sind eigene Gründe/Status. Arbeit kann in einfachen Phasen
  reduziert oder pausiert werden; keine automatische Kündigung.
- Löhne starten als einfache Grundlöhne pro Beruf. Eine spätere graduelle
  Anpassung kann Knappheit, Qualifikation und Betriebsertrag berücksichtigen.
  Kleine Handwerksbetriebe sind meist selbstständig/haushaltsgeführt; größere
  Betriebe können Beschäftigte und Lehrlinge haben.
- Selbstständiges Haushaltseinkommen ist der Erlös nach Rohstoff-, Betriebs-
  und Instandhaltungskosten sowie Rücklagen. Private Arbeitgeber zahlen aus
  Einnahmen, öffentliche Stellen aus der Stadtkasse. Bei fehlender Finanzierung
  drosseln oder pausieren Betrieb/Beschäftigung; keine automatische
  Geldschöpfung. Übergangshilfe und Grundversorgung sind separat und
  transparent zu planen.

### Waren und Ressourcen

- Rohstofffamilien: pflanzliche Rohware, tierische Rohware, Holz, Stein und
  Erz. Für Textilien werden Pflanzen- und Tierfasern als zwei grobe Inputs
  unterschieden; Fleisch und Fisch teilen sich Tiernahrung und sind keine
  Fasern.
- Verarbeitete Kategorien bleiben grob: Pflanzennahrung, Tiernahrung,
  Textilwaren, Holzprodukte, Steinprodukte und Metallwaren/Werkzeuge.
  Einzelteile wie Säcke oder Mühlsteine werden nicht als eigene Waren geführt.
- Pflanzennahrung und Tiernahrung sind getrennte Lagerwaren. Haushalte haben
  eine Präferenz, können bei Knappheit aber auf die andere Kategorie
  ausweichen.
- Saisonale Ernte erzeugt pflanzliche Rohware und einen noch zu bestimmenden
  Anteil Pflanzenfaser. Versorgte Viehzucht erzeugt periodisch Tierfaser;
  Schlachtung erzeugt Tiernahrung, nicht automatisch Fasern.
- Landwirtschaft nutzt Aussaat, Pflege und eine jährliche Ernte statt
  täglicher Vollernte. Fischerei ist saisonal und nutzt einen begrenzten,
  erneuerbaren Bestand. Viehzucht verbraucht Pflanzennahrung als Futter;
  geschlachtet wird erst ab Mindestalter und unter Erhalt eines tragfähigen
  Zuchtbestands. Fütterungs-, Alters- und Ertragswerte sind offen.
- Lagerbestände sind lokal und endlich; Verderblichkeit ist zunächst
  ausgeschaltet. Haushalte verbrauchen regelmäßig abstrakt aus lokalen
  Lager-/Marktbeständen; einzelne Mahlzeiten werden nicht mikroskopisch
  verbucht. Sichtbare Beschaffungswege können diese Versorgung darstellen;
  deren Zuordnung zu Haushalt und Warenentnahme ist noch zu spezifizieren,
  ohne zusätzliche Doppelentnahme oder neue Einzelmahlzeit-Buchhaltung.
- Bei Knappheit gilt als Planungspriorität: Saatgut und Betriebsmittel
  reservieren, menschliche Grundversorgung, Futter für einen tragfähigen
  Zuchtbestand; Verarbeitung und Export nutzen Überschüsse.
- Knappheit wird fair und deterministisch zugeteilt. Versorgung sinkt,
  Preise/Notversorgung reagieren und Hungerfolgen entstehen schrittweise.
  Handel zwischen Siedlungen bleibt physisch; zuerst wird die lokale
  Mindestreserve gesichert, danach werden Überschüsse transportiert.
- Mühlen verarbeiten pflanzliche Rohware zu Pflanzennahrung und benötigen
  regelmäßig Steinprodukte und Textilwaren als abstrakte Betriebsmittel.
  Weitere Gebäude können periodisch allgemeine Holz-/Steinprodukte zur
  Instandhaltung benötigen. Verbrauchsintervalle und Lagerregeln sind offen.

### Anbieterwahl, Beschaffung und Arbeit

Die am 2026-11-07 abgestimmten allgemeinen Such-/Reiseregeln stehen zentral
in [WW-04](04-performance.md#abgestimmtes-such--ziel--und-reisemodell-2026-11-07):
Vorrat zuhause, eigene Siedlung, danach Nachbarsiedlungen; bekannte lokale
Anbieter, aktueller Bestand am Ziel, stabile Reiseziele und begrenzte
Wiederholung erfolgloser Suche. Die Regeln gelten auch für andere Waren/Dienste.
Keine Warenreservierung wurde beschlossen. Arbeitsziele bleiben dauerhaft
gebäudegebunden; stabile Tätigkeiten sollen anlassbasiert statt ständig neu
entschieden werden, ohne Produktion, Löhne oder Verbrauch auszusetzen.

- [ ] Die Anbieterwahl mit Haushaltsvorräten, abstraktem Verbrauch,
      Knappheitszuteilung und physischen Wegen verbinden; sichtbare Reise
      bedeutet nicht automatisch zusätzliche Warenentnahme.
- [ ] Vor Umsetzung Anbieter-/Siedlungsreihenfolge, Reisezeitgrenze,
      Notversorgung, Warte-/Meidedauer und Sicherheitsprüfung abstimmen.
- [ ] Verhaltensänderungen getrennt von semantikbewahrender Optimierung
      abnehmen. Diese Ergänzung gibt weder die vollständige Wirtschaft noch
      sämtliche neuen Such-/Entscheidungsregeln pauschal zur Umsetzung frei.

## Phasen

### Phase 1 – Grundversorgung

- [ ] Jahreskalender, Jahreszeiten, Einheiten, Ernte-/Fischerei-/Tierzyklen
      und Startzustand mit ausreichenden Vorräten spezifizieren.
- [ ] Warenbilanz je Siedlung festlegen: Bestand, Produktion, Verbrauch,
      Reservierung, Transport, Verlust, Lagerkapazität und Versorgungstage.
- [ ] Saisonale Pflanzenproduktion, Saat/Pflege und jährliche Ernte planen.
- [ ] Mühle als minimale notwendige Verarbeitungskette in Phase 1 planen.
      Sie braucht Steinprodukte und Textilwaren; festlegen, wie dieser Bedarf
      vor der späteren Ausbauphase erfüllt wird (Startbestand, minimale
      Zulieferung oder anderer expliziter Übergang).
- [ ] Saisonale Fischerei und begrenzte Bestandsregeneration spezifizieren.
- [ ] Viehzucht einschließlich Futterverbrauch, Mindestalter, Zuchtbestand,
      periodischer Tierfaser und Tiernahrung aus Schlachtung planen.
- [ ] Abstrakten Haushaltsverbrauch, Nahrungsvorliebe/Ersatz, faire
      deterministische Knappheit, Preise und Notversorgung definieren.
- [ ] Lokale Mindestreserven und physischen Handel mit Überschüssen integrieren.

### Phase 2 – Verarbeitung und Instandhaltung

- [ ] Textilwaren aus Pflanzen- und Tierfasern als gemeinsame Warenkategorie
      planen; Kleidung und Betriebsbedarf konkurrieren um denselben Bestand.
- [ ] Schmied: Erz plus geeigneten Brenn-/Holzinput zu Metallwaren/Werkzeugen.
- [ ] Steinmetz und Zimmermann: Stein bzw. Holz zu den jeweiligen
      Produktfamilien.
- [ ] Abstrakte Betriebsmittel und periodische Instandhaltung für Mühlen,
      Häuser und weitere Betriebe definieren; keine Stücklisten für jedes
      Einzelteil.
- [ ] Prüfen, ob ein Bäcker oder weitere Nahrungsverarbeitung echten Mehrwert
      bringt, ohne die Versorgungskette unnötig zu verlängern.

### Phase 3 – Berufe und Dienste erweitern

- [ ] Berufe mit physischer Funktion ergänzen, etwa Lagerverwaltung und Handel.
- [ ] Bank, Geldverleih, Schreiber/Verwaltung und weitere nicht-körperliche
      Tätigkeiten erst nach stabilen Grundwarenketten entwerfen.
- [ ] Löhne langsam nach lokaler Knappheit, Qualifikation und nachhaltigem
      Betriebsertrag anpassen; Kredite bleiben ein separates Designprojekt.

## Noch zu entscheiden und zu messen

- [ ] Saisonlänge und genaue Jahreszeiten sowie artspezifische
      Jugend-/Erholungsphasen.
- [ ] Nahrungseinheiten, Grundbedarf je Person/Haushalt, Futterbedarf,
      Ertrag je Fläche, Saatgutreserve, Ernte- und Fangwerte anhand
      nachvollziehbarer Richtwerte.
- [ ] Lagerkapazität, Mindestreserve, Haushaltszugriff, faire Zuteilung bei
      gleichzeitiger Knappheit sowie Preis-/Notversorgungseffekte.
- [ ] Mühlen-Betriebsstoffversorgung in Phase 1, bevor Textil-/Steinprodukte
      vollständig ausgebaut werden.
- [ ] Selbstständigkeits-/Betriebsdaten: Eigentum, Einnahmen, Kosten,
      Lohnverpflichtung, Rücklage und Haushaltstransfer.
- [ ] Schwangerschafts-/Erholungsphasen, Betreuung und Unterstützungsregeln
      einfach und artgerecht festlegen, ohne pauschale Arbeitsunfähigkeit.

## Performance, Persistenz und Abnahme

- [ ] Saisonale und periodische Änderungen ereignisgetrieben/aggregiert
      abbilden; keine täglichen Vollscans über alle Felder oder Individuen.
- [ ] Haushalts-, Berufs-, Ausbildungs-, Waren- und Betriebszustände in
      Save/Load und Replay aufnehmen; Schema-/Migrationsregeln dokumentieren.
- [ ] Warenbilanz muss Bestände über Produktion, Verbrauch und Transport
      erklären; keine Doppelproduktion, stillen Verluste oder kostenlosen Inputs.
- [ ] Gleicher Seed und Zustand müssen bei gleicher Sim-Zeit deterministische
      Ausbildung, Ressourcenwahl, Knappheitszuteilung und Warenflüsse ergeben.
- [ ] Mehrjahresprofile prüfen: Ernte bis zur nächsten Ernte, Futter und
      Zuchtbestand, Haushaltsversorgung, Lagertrends, Betriebsmittel,
      Ausfälle bei Berufstod und Nachwuchsausbildung.
- [ ] 1k/10k-Messprofile aus WW-03 verwenden; Produktionsqualität und
      Performance getrennt berichten. Keine geänderte Balance als reine
      Optimierung ausweisen.

## Fortschritt

- 2026-11-07: Planungsrichtung in mehreren Abstimmungsrunden mit dem Nutzer
  festgelegt. Keine Implementierung und keine Ertrags-/Preiswerte freigegeben.
  Phase 1 Grundversorgung; Phase 2 Verarbeitung/Instandhaltung; Phase 3
  Dienste/Bank. Offene Abhängigkeit: Phase-1-Mühle braucht vor der vollen
  Verarbeitungskette eine explizite Betriebsmittel-Übergangslösung.

### 2026-11-07 - Abstimmung mit dem Termin-/Routinenentwurf (WW-04)

- Der Entwurf in [WW-04](04-performance.md#2026-11-07---entwurf-individuelle-logische-termine-statt-default-polling)
  trennt Abrechnungstermine (Produktion, Lohn) von Entscheidungsterminen.
- Mahlzeiten bleiben abstrakt: Die sichtbare Pause/Mahlzeit nutzt die
  bestehende Haushalts-/Marktversorgung und darf keine zweite Entnahme
  erzeugen.
- Anzahl, Uhrzeiten, Pausenlaenge und zusaetzliche Wege fuer Mahlzeiten
  sind nicht beschlossen; keine Implementierung in WW-12 ohne separate
  Freigabe.
- Haushaltsverbrauch, Reservierungen und Warenbilanz bleiben getrennte
  Abnahmepunkte. Der Prototyp darf keine Wirtschaftsphase vorwegnehmen.