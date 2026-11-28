# V2 Feature-Parität zu V1

Status: verbindliche Planung, 2026-11-09.

V2 bleibt eine eigenständige Implementierung. V1 ist ausschließlich funktionale
Referenz und Messvergleich. Es werden keine V1-Dateien, Assets oder Daten
importiert.

> **Korrektur 2026-11-09:** V1-Code und V1-Planung unterscheiden sich bei
> Landwirtschaft und Jahreszeiten. Der V1-Code mit 24-h-Feldern ist ein
> Prototyp; V1 plante eine jährliche Ernte. V2 hat inzwischen einen Jahres-
> Feldzustand (Brache/Aussaat/Pflege/Ernte) und 15-%-Saatgutreserve; die\n> vollständige Nahrungs-/Futterbilanz ist weiterhin offen.
> Verbindliche, detaillierte Aufstellung, Roadmap und TODOs stehen in
> `V1_PARITY_ROADMAP.md`.
## Verbindliche visuelle Grundentscheidungen

Stand: 2026-11-09.

- **Tile-basiert, 3 x 3 m pro Tile, 8 px pro Tile**, V1-nah.
- **4096 x 4096 Tiles**, 12.288 x 12.288 km, 32 x 32-Tile-Chunks.
- **Prozedurale Pixel-Art im Code**, keine Binär-Assets als Voraussetzung.
- **V1-nahe Top-down-Kamera** mit freier Bewegung und Zoom.
- Welt/Simulation bleiben **headless und modular**; der Renderer liest nur
  Snapshots.
- Großer zusammenhängender Kontinent mit Küste und wenigen Biomen.
- Siedlungen deterministisch aus Seed; feste Testseeds für Vergleiche. Jedes Wohnhaus muss über das Straßennetz erreichbar sein.
- Terrain/Walkability chunk-lazy aus Seed; globale Siedlungen/Straßen/Agenten
  existieren unabhängig von geladenen Chunks; Rendering/Objekte chunkweise lazy.
- Ein früher rein visueller V1-naher Welt-Slice ist ausdrücklich erwünscht,
  damit Menschen ihn prüfen können.
- Terrain, Gebäude, Ressourcen, Wege und Agenten werden als getrennte
  Darstellungs-Layer aufgebaut.
- Visuelle LOD-/Chunk-Entscheidungen dürfen niemals Simulationszustand oder
  Events filtern.

## Arbeitsregel pro Feature

Vor jedem neuen Feature:

1. 2–3 Verbesserungsvorschläge gegenüber der naheliegenden Standardlösung
   vorlegen, oder ausdrücklich feststellen, dass die vorhandene Lösung bereits
   gut ist.
2. Kurz Umfang, Zustandsbesitzer, Determinismus, Save/Load, Events und
   Akzeptanzkriterien festlegen.
3. Erst danach implementieren.
4. Tests, Headless-Smoke und ggf. Rohdaten aktualisieren.

Keine stillen Feature-, Balance- oder Prioritätsänderungen.

## Paritätsbereiche

| Bereich | V1-Referenz | V2-Ziel | Status |
|---|---|---|---|
| Welt | Karte, Biomes, Siedlungen, Gebäude, Wege, Ressourcen | Eigene V2-Karte und Weltobjekte mit Versionen | TerrainWorldMap ist Runtime-/Content-Owner; Catalog validiert, Builder liefert Daten |
| Darstellung | Prozedurale Welt, Kamera, Minimap, UI | Snapshot-basierte Weltansicht und HUD | Terrain-LOD + globaler Objekt-Layer im Smoke vorhanden |
| Bevölkerung | Spezies, Traits, Fraktionen, Alter, Bedürfnisse | Eigene V2-Daten und Agentenlebenszyklus | Agenten-/Need-Grundlage vorhanden |
| Arbeit | Berufe, Arbeitsplätze, Arbeitswege, Tagesablauf | Jobbindung, Arbeitsfenster, Pendeln, Accounting | teilweise: Arbeitsplätze/Pendeln/Tagesfenster vorhanden; Jobauswahl, Ausbildung, Löhne offen |
| Wirtschaft | Produktion, Verbrauch, Lager, Löhne, Kasse | Externe SettlementEconomy mit expliziter Config | teilweise: Grain-Stock/Verbrauch/Accounting; Markt, Preise, Haushalte offen |
| Tiere | Wild-/Nutztiere, Jagd, Zucht | Eigene V2-Tierdomäne | teilweise: Nutztierherden, Futter, Pflege, Zucht, Schlachtauftrag, Optik; Wildtiere/Fischerei offen |
| Fraktionen | Politik, Diplomatie, Krieg | Eigene V2-Fraktionslogik | offen |
| Persistenz | Save, Restore, Messungen | Versionierter V2-Save/Replay | teilweise: Binär-Save für Runtime/Welt/Felder/Herden; Migration/Replay/Keyframes offen |
| Abnahme | M2/M3, 10k, gleiche Last | M2 headless, M3 visuell, identische Szenarien | M2 nur PARTIAL |

## Geplante Reihenfolge

1. **Paritätsmatrix und Szenariovertrag** (dieses Dokument).
2. **Visueller Welt-Slice** aus Snapshots.
3. **Weltinhalt**: Siedlungen, Gebäude, Ressourcen, Wege, Karte.
4. **Bevölkerung**: Spezies/Traits/Fraktionen, Lebenszyklus.
5. **Arbeit und Wirtschaft**: Jobkatalog, Betriebe, Produktion/Verbrauch,
   Lager, Löhne, Kasse.
6. **Tiere, Fraktionen, Konflikte, Handel**.
7. **Persistenzparität** für Welt, Agenten, Wirtschaft und Replay.
8. **M2/M3** erst nach definierter Paritätslast.

## Erste Feature-Vorschläge

### Visueller Welt-Slice

1. **Snapshot-basierte Primitivdarstellung (empfohlen):** Welt, Gebäude,
   Ressourcen und Agenten als einfache Formen; strikt lesend; schnellster
   sichtbarer Fortschritt ohne Assets.
2. **Tilemap mit prozeduralen Tiles:** bessere Optik, benötigt aber
   Tile-Semantik, Chunk-/Instancing-Entscheidungen und zusätzliche Tests.
3. **Sprite-/Asset-Pipeline:** näher an V1-Optik, aber vorbereitende
   Asset-/Lizenz- und Renderentscheidungen nötig.

### Weltinhalt

1. **Explizite V2-Weltrecords mit Versionen** (empfohlen): Siedlung, Gebäude,
   Ressource, Weg getrennt; keine V1-Kopie.
2. **V1-Daten übernehmen:** schneller, aber widerspricht der eigenständigen
   V2-Datenbasis und ist ohne Lizenzklärung blockiert.
3. **Rein prozedurale Welt:** flexibel, aber weniger direkte V1-Parität und
   zusätzliche Determinismus-/Seed-Tests.

### Arbeit und Wirtschaft

1. **Jobkatalog + SettlementEconomy als externe Config** (empfohlen): klare
   Trennung von Entscheidung, Arbeit, Buchung und Darstellung.
2. **Runtime-eigene Wirtschaft:** stärker integriert, aber mehr Kopplung und
   Save-/Ownership-Aufwand.
3. **Vollständige Marktwirtschaft:** Preise, Haushalte, Handel; erst nach
   Grundlagen und Messung sinnvoll.

## Nicht Ziele

- keine V1-Codekopie
- keine V1-Datenkopie ohne separate Entscheidung
- keine Kamera-/LOD-abhängige Simulation
- keine M2-/M3-Abkürzung aus Kurzläufen
- keine Balancewerte ohne Config und Entscheidung
