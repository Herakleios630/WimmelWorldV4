# V4 Siedlungswachstum — Konzept (Diskussionsgrundlage)

Status: Entwurf 2026-11-27, keine Implementierung. Entscheidungsvorlage für den
Siedlungs-Track (ersetzt die "Stadt konstruieren"-Pipeline ab S4).

## 1. Ziel und Rahmen

- 3 Nationen, zusammen ca. 100.000 Einwohner, verteilt auf Weiler bis
  Großstadt/Metropole. Alles beginnt als Weiler.
- Referenz: Münster mit 10–15k Einwohnern ist das Vorbild für die größten
  Städte; Köln (~50k) bleibt gedankliche Ausnahme, nicht Maßstab dieses
  kleinen Kontinents.
- Der "Ist"-Zustand der Welt wird mit klaren Zielen generiert: X Städte,
  Y Dörfer, Z Kirchen/Märkte/Mauern sind vorgegeben. Simuliert wird der Weg
  dorthin, nicht ob ein Ziel existiert.
- Die Welt ist eine echte Heightmap (1 Kachel = 1 m später im Spiel);
  Siedlungen entstehen auf echten Bauplätzen.
- Determinismus: gleicher Seed + gleiche Regeln + gleiche Jahre = gleicher
  Zustand. Kein `Math.random`/`Date`.
- Einmal backen (IndexedDB), danach lesen. Die spätere Simulation darf ab dem
  gebackenen Zustand weiter wachsen/schrumpfen; der Weg dorthin darf nicht
  verbaut werden.
- Jeder Ort hat eine abrufbare Historie (Chronik-Datenbank).

## 2. Fünf Ebenen

1. Bauplatzsuche (Gelände + Lage)
2. Kern (Burg, Kirche, Kloster, leeres Zentrum)
3. Wachstum zum vorgegebenen Ziel (Jahresschritte, Attraktoren, Rechte)
4. Mauer und Erweiterung (Vorstadt, Verdichtung, Abriss/Upgrade)
5. Persistenz (Bake, Historie/API, spätere Simulation)

## 3. Bauplatzsuche

Score-Kandidaten auf dem gerasterten Gelände (Kandidatenzellen ~50–100 m):

- Wasser: Fluss/Quelle/Brunnen in Reichweite, nicht im Überschwemmungsbereich;
  Flussmündung/Furt/Brücke als Bonus.
- Ebene: mittleres Gefälle und lokale Flachheit; ausreichend große Fläche
  unter 5–8 % Gefälle (Baugrund).
- Fruchtbarkeit: Bodenqualität/Biom/Vegetation (aus Klima/Biom-Schritt).
- Verkehr: Straßenknoten, Pass, Furt, Brücke.
- Schutz: Hügel/Burg, natürliche Barrieren.
- Konkurrenz: Mindestabstand zu bestehenden Orten, abhängig von deren
  Zentralität (Christaller), keine Doppelgründung.

Ausgabe: gewichteter Score pro Kandidat, deterministisch sortiert; die
Nationen vergeben die vorgegebenen Ziele (Tier/Größe/POIs/Rechte) an die
besten Kandidaten.

## 4. Der Kern

Varianten (deterministisch nach Lage/Score):

- Burgkern: Burg + Burgsiedlung, später Markt davor.
- Kirchenkern: Kirche/Kloster + Kirchplatz, Häuser siedeln um den Platz.
- Marktkern: Marktplatz als Keimzelle (geplante Gründung), Kirche daneben.
- Leeres Dorfzentrum: Weiler/Dorf ohne Monumentalbau, nur Platz/Brunnen.

Der Kern belegt nur wenige Kacheln; der Rest entsteht durch Wachstum.

## 5. Wachstum zum Ziel

Jahresschritt (z. B. 5–10 Jahre, konfigurierbar). Pro Ort:

- Bevölkerungsziel (Potenzial) ist vorgegeben; Wachstum logistisch, 0,4–1,8 %
  pro Jahr je nach Frieden, Markt, Boden, Ereignissen.
- Bedarf/Attraktivität: Wohnen (Nähe Zentrum/Weg/Wasser/Baugrund), Arbeit
  (Werkstatt, Mühle, Hafen, Markt), Glaube (Kirche), Handel.
- Neue Häuser besetzen die attraktivsten freien Parzellen, Front zur Straße/
  Platz; Hinterhöfe/Gärten bleiben.
- Rechte (Markt, Mauer, Stadtrecht, Kirchenbau) sind historische Ereignisse in
  der Chronik, keine reinen Bevölkerungsschwellen. Der Ort wächst danach in
  die Zielwerte hinein.
- POI-Ziele (Anzahl Kirchen/Märkte/Mauern/Werkstätten) sind Teil der
  vorgegebenen Ziel-Spec; die Simulation baut sie nach und nach, wenn Recht/
  Bevölkerung/Platz es tragen.
- Eingemeindung: Nachbarort in Reichweite wird Vorstadt/Teilort; alter Kern
  bleibt sichtbar.
- Wachstum kann am Ziel stoppen/verlangsamen; in der späteren Live-Simulation
  darf es durch Spielereingriffe auch über das Ziel hinaus oder zurück gehen.

Modell: Hybrid ohne echte Haushalts-Agenten (siehe Abschnitt 10) —
Potenzial + Distriktwachstum + Platzierung entlang bestehender Straßen.

## 6. Mauer und Erweiterung

- Mauer ist an ein Recht/Ereignis gebunden (Befestigungsrecht), nicht an eine
  harte Einwohnerzahl; Richtwert ~3.000, aber pro Ort in der Ziel-Spec
  vorgesehen oder nicht.
- Ring um den bebauten Kern mit Reserven; Tore an den Hauptstraßen.
- Nach Mauerbau: außen Vorstadt/Höfe, innen Verdichtung, Abriss/Upgrade.
- Zu enge Mauer: Neubau/Erweiterung; alte Mauerzüge bleiben als Straßen/
  Türme sichtbar ("Echo" der Mauer).
- Kein Wachstum durch die Mauer ohne neue Befestigung.

## 7. Historie und Ereignisse

- Pro Ort ein Ereignisjournal: Jahr, Typ, Auslöser, Wirkung, optional Text.
- Die Historie ist eine abrufbare Datenbank/API der WorldSimEngine
  (`getHistory(settlementId)`, `getEvents(yearRange)`); spätere Spiele/RPGs
  können sie lesen (z. B. Chronik in der Kirche).
- Gespeichert werden Ursachen + Seed, nicht jede Gebäudeänderung. Für die
  Live-Simulation zusätzlich Snapshot + Aktionslog, damit Spielereingriffe die
  Rekonstruktion nicht brechen.
- Ereignistexte aus Templates + Parametern generieren (lesbar, klein, stabil).

## 8. Datenmodell und Bake

- Siedlung: id, Nation, Gründungsjahr, Kern-Typ, Ziel-Spec (Tier, Ziel-Pop,
  POI-Ziele, Rechte), Parzellen, Häuser (Footprint, Typ, Baujahr, Zustand),
  Straßen/Wegenetz, POIs, Mauer/Tore, Umland (Höfe/Felder), Bevölkerung,
  Historie.
- Jahresschritt als reine Funktion (Zustand, Jahr) → Zustand; Hash pro Jahr;
  Bake in IndexedDB mit Key inkl. Seed/Regelversion.
- Live-Simulation setzt am Endzustand an (Snapshot + Events + Aktionslog),
  ohne Rekonstruktion des gesamten Gebäudebestands.

## 9. Parameter (Vorschlags-Defaults, Münster-kalibriert)

- Jahresschritt: 5–10 Jahre; Start ~1000, Ende ~1500.
- Zellgröße Kandidaten: 50–100 m; Parzellen 6–12 m Front.
- Bevölkerungstabelle:
  - Weiler 60–320
  - Dorf 330–900
  - Kirchdorf/Marktort 950–2.500
  - Kleinstadt 2.600–5.000
  - Mittelstadt 5.000–10.000
  - Großstadt (Münster-Modell) 10.000–15.000
  - Metropole 15.000–20.000 (max. 1–2)
- 100k-Verteilung (Vorschlag): 1–2 Großstädte (10–15k), 3–5 Mittelstädte,
  8–12 Kleinstädte, Rest Dörfer/Weiler.
- Markt-/Mauer-Recht: Richtwert ~3.000, aber über Ziel-Spec/Ereignis
  vergeben, nicht als harte Schwelle.
- Flachlandziel: ≥ 25–30 % der Landfläche unter 5 % Gefälle als Baugrund.

## 10. Offene Entscheidungen

1. Wachstumsmodell: Hybrid Potenzial + Distrikt + Platzierung (Empfehlung aus
   externer KI-Analyse); keine echten Haushalts-Agenten.
2. Sichtbarkeit: nur Endzustand backen oder Jahreszustände für Timeline.
3. Zielgröße hart (Deckel) oder weich (Wachstumsrate sinkt) — Tendenz weich,
   damit die spätere Simulation weiter wachsen kann.
4. Ereignisse: nur Chronik-Flavor oder auch gameplay-relevant.
5. Live-Simulation: Echtzeit oder Neu-Bake bei Bedarf (Datenmodell für beides
   offen halten).
6. Nationen-Steuerung der Gründungen (gleichmäßig vs. hauptstadtlastig).

## 11. Voraussetzung: Klima/Biome/Vegetation

Vor dem Siedlungs-Track: Klimazonen, Biome, Vegetation und Baumgrenzen
(`v4-world-climate-biomes.md`). Erst daraus ergeben sich Fruchtbarkeit,
Baumaterial, Weideland und damit ein sinnvoller Bauplatz-Score.

## 11a. Externe Referenzen (2026-11-28)

- **ocyj/city-growth** (MIT, MATLAB; Semboloni 2008 „Hierarchy, cities size
  distribution and Zipf's law"): hierarchischer Wirtschaftsfluss in einer
  Nation erzeugt Zipf/Rank-Size; Migration und räumliche Störungen getestet.
  Übernehmen: Rank-Size als Verteilungsregel der Ziel-Specs (1–2 große Städte,
  viele kleine), hierarchischer Fluss + Migration als spätere
  Simulationsmechanik. Kein Code-Import.
- **abrightmoore/ProceduralSettlementsInMinecraft** (2019) +
  **GDMC2020_ChronicleChallenge**: modulare Struktur-Generatoren
  (House/TownSquare, chosenVariant), materialgetriebene Gebäudetypen
  (Wasser→Farm, Holz→Cottage, Erz→Mine, Stein→Festung), Agenten mit eigenem
  Stil (Kinder erben), terrain-agnostisches Bauen via Stelzen/Cluster,
  Chronik/Almanach mit Ereignissen, Bauherren und Orten.
  Übernehmen: Material→Gebäudetyp-Regeln, Stelzen/Cluster als
  Hanglagen-Antwort, Chronik-Ereignisstrom mit Almanach-Struktur.
- **aldrinminosa/Team-Keimusho-GDMC-Submission**: Multi-Biom-Siedlungen,
  Terrain-Reforming, Straßennetz. Referenz für terrain-adaptierte Straßen.
- **simonkarman/drifts-of-decades** (TS): geschichtete Weltgenerierung
  (Wälder, Siedlungen, Flüsse). Referenz für die Layer-Trennung.
- **CVersi/aether-world-workbench**: Siedlungsplanungs-Tool. Referenz für den
  Settlement-Inspector.

Konsequenzen:
- Ziel-Specs folgen einer Rank-Size-Verteilung statt fester Quoten.
- Gebäudetypen entstehen aus Biom/Material (Erweiterung der Ziel-Specs).
- Hanglagen: Stelzen/Cluster als Ergänzung zu Ebnung/Stützmauern.
- Chronik/History-API mit Almanach-Struktur (Siedlungsname, Bauherren,
  Ereignisse, Orte).
- Libs/DB: POC-Core bleibt libfrei/deterministisch; Godot/Spiel darf SQLite
  und Libraries für Chronik/UI/Rendering nutzen, Core-Algorithmen bleiben
  portabel.

## 12. Ablauf und Prüf-Schritte (visuell)

Grundsatz: Jeder Schritt ist einzeln prüfbar, möglichst visuell, mit
Rücksprung/Neu-Rendern vor dem nächsten Schritt.

### Werkzeug (durchgängig)
- Weltkarte, zoom-/klickbar; Siedlungen und Kandidaten anklickbar.
- Inspektor-Panel: Standort-Score, Ziel-Spec, Bevölkerung, POIs, Rechte,
  Historie, Hash, Build-ms.
- Flächen-Vorschau: Baugebiet, Flachheit, Wasser, Kernposition.
- Jahres-/Schritt-Slider mit Vor/Zurück; Vorher/Nachher-Vergleich.
- Schritt-Gate: „Übernehmen" oder „Neu berechnen" (Parameter ändern) pro Schritt.

### Schritte (klein, einzeln testbar)

Jeder Schritt wird erst nach Abnahme implementiert; das jährliche Wachstum ist
ab dem ersten Jahr testbar (Orientierung: Vorgehen der Geländegeneration).

| # | Schritt | Test/Abnahme |
|---|---|---|
| T1 | Kandidaten-Score (Wasser/Ebene/Fruchtbarkeit/Verkehr/Schutz) | Score-Karte, Determinismus, Statistik |
| T2 | Site-Auswahl + Ziel-Spec (Tier, Ziel-Pop, POIs, Rechte) | gewählte Sites, Verteilung, 100k-Summe |
| T3 | Inter-Settlement-Graph (Nachbarschaft/Handelsrouten) | Konnektivität, keine Doppelkanten |
| T4 | Wege/Straßen (Furten, Brücken, Pässe) | Pfade, Kreuzungen, Umwege |
| T5 | Kern je Ort (Burg/Kirche/Markt/leer) | Kernlage, Fläche, Anbindung |
| T6 | Erstes Jahr: Bevölkerung + erste Parzelle | 1 Jahr, Werte, Hash |
| T7 | Jahres-Wachstumsschleife + Platzierung | N Jahre, Dichte, Fronten, keine Löcher |
| T8 | Rechte/Ereignisse (Markt, Stadtrecht, ...) | Chronik-Einträge, Effekte |
| T9 | Mauer (Recht, Ring, Tore) | Ringgeometrie, Tore, alt/neu |
| T10 | Vorstadt/Verdichtung | Wachstum außen/innen, Abriss/Upgrade |
| T11 | Bake + Historie/API | Endzustand, Chronik abrufbar, Determinismus |

Jeweils mit Gate „Übernehmen/Neu berechnen", Vorher/Nachher und
Einzelort-Override. Kein Schritt startet automatisch den nächsten.

### Recherche: nutzbare Projekte (2026-11-27)

- **Jameson040/procedural-medieval-city-generator** (MIT, TypeScript/React/Vite):
  Voronoi-Planung, Fortifikation (Mauern/Tore/Moats), Straßenhierarchien,
  Distrikte, Burgage-Parzellen, Tiers (Hamlet 10–150 … Megacity 18k+),
  deterministisch. Sehr nah an unserem Plan; Code nicht direkt nutzbar
  (TS/Deps/kein Build), aber Algorithmen und `docs/ARCHITECTURE.md`/
  `docs/RESEARCH.md` als Referenz portierbar.
- **abgnydn/the-town** (MIT, TypeScript): deterministische Dorf-Welt
  (mulberry32), benannte Gebäude, sternförmige Wege vom Marktplatz,
  Gebäudekatalog. Gut für Dorf-Layout/Kern-Referenz.
- **AlexBauman1/SynthCitySim** (Python): leichte Bevölkerungs-
  wachstums-Simulation; Ideen für Wachstumsraten.
- **dandrino/terrain-erosion-3-ways**: bereits fürs Terrain genutzt.

### Interventionspunkte
- Parameter je Schritt (Score-Gewichte, Wachstumsrate, Rechte-Jahre,
  Mauer-Richtwert, Dichte-Ziele).
- Einzelort-Override (Ziel, Recht, Kern-Typ) vor dem Neu-Rendern.
- Freigabe-Gate: kein Schritt startet automatisch den nächsten, solange nicht
  „Übernehmen".

## 13. Externe-KI-Prompt

Siehe `v4-settlements-growth-ai-prompt.md` (Analysen von Copilot/Grok sind
eingeflossen; offene Punkte siehe Abschnitt 10).
