# V4 City-Plan (Settlement-Engine, Top-down + ISO)

Der City-Plan rendert jetzt den Engine-Plan aus
`SETTLEMENT_ENGINE.generateSite` statt eines festen Makro-Plans. Der
**Top-down-Plan** zeigt Tiles, Häuser und Plots farbig; die **2:1-ISO-Ansicht**
zeigt dieselben Engine-Daten mit Wänden, Dächern, Häusern, POIs und Bäumen.

## Start

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

```
http://127.0.0.1:8768/cityplan/index.html?seed=7
http://127.0.0.1:8768/cityplan/index.html?seed=7&view=top
```

Links: Seed, Tier, S1a-Site, Top-down/ISO, Anzeige-Toggles, Plan-JSON.
Rechts: Zielbild.

## S3c: Engine-Plan mit dynamischen POIs

Default: Seed **7**, Engine-Tier **kleinstadt** auf der ersten Fluss-S1a-Site
dieses Tiers (`#6`, 3164 EW). Tier und Site sind im Panel wählbar; die Site
kommt aus `WORLD_GEN.buildWorld(7)` + `WORLD_SETTLEMENTS.build`.

Datenfluss:

- `poc/world/gen.js` -> S1a-Welt
- `poc/settlements/settlements.js` -> Sites/Tiers
- `poc/settlements/engine.js` -> `generateSite({tierKey}, site, seed)`
- `poc/cityplan/cityplan_engine.js` -> Adapter auf City-Plan-Daten
- `poc/cityplan/cityplan.js` -> Top-down-/ISO-Rendering, Panels, SelfTest

Dynamisch aus der Engine:

- Markt bzw. Dorfplatz (`pois.market` / `pois.green`), inkl. Engine-Fountain
- Kirche/Kathedrale/Kapelle (`pois.worship` + `building`)
- Burg mit `keep`/`courtyard`/`forecourt`
- Mauer aus `tiles`, Tore aus `gates` (tiergekoppelt an `config.wall` und
  `config.gateCount`)
- Straßen, Häuser (`houses`), Blöcke (`blocks`), Plots (`plots`), Ports
- Bäume deterministisch aus Garten-Tiles abgeleitet (die Engine exportiert
  keine Baumliste); Türme deterministisch aus äußeren Mauer-Tiles abgeleitet

Entfallene feste Elemente aus dem alten `buildPlan`:

- `CASTLE_POLY`, `MARKET_POLY`, `CATHEDRAL_POLY`, `CASTLE_KEEP_POLY`
- `CLOSE`, `FOUNTAIN`
- `WALL_POLY`, `GATES`, `MAIN_ROADS`, `LANES`, `ROAD_ROWS`, `DIAGONALS`
- `RIVER`, feste Brücke, `windmill`

Der feste `buildPlan(seed)` und alle festen Polygon-Konstanten sind entfernt.
Keep, Close und Fountain existieren nur noch als Engine-POI-Daten, nicht als
fest verdrahtete Geometrie. Die Engine-Dateien wurden nicht verändert.

SelfTest (`window.CITYPLAN_ENGINE_OK`):

- Engine-Build (Häuser/Blöcke > 0)
- POI-Identität gegen das rohe `generateSite`-Ergebnis (Markt, Kult, Burg)
- Mauer/Tore gegen Tier-Config (`wall`, `gateCount`, Wandtiles)
- POI-Tiles (Markt = PLAZA, Kultbau = CHURCH, Keep = CASTLE)
- Hash-Determinismus (zweiter Build identisch zu `contentHash`)
- Canvas-Sichtbarkeit; Badge/Selftest grün mit `CITYPLAN_ENGINE_OK`

Screenshots: `shots/s3c_cityplan_top.png`, `shots/s3c_cityplan_iso.png`.

Offene Punkte: ISO-Maßstab zeigt die 600×600-m-Site vollständig; Gebäudehöhen
sind weiterhin Platzhalter. Die S1a-Site liefert der Engine nur Metadaten
(Population wird wie im S3a-Adapter nicht als `houseTarget` übergeben).

## POI-Modell

Jeder Tier hat eine gewichtete Primärliste; der Primär-POI ist der
Makro-Anker (Burg/Kathedrale = höchste bebaubare Zelle, Markt =
zentral-hoch). Weitere POIs liegen in Sektoren. Ab Kleinstadt ist der
Hauptmarkt **immer** vorhanden, aber nicht automatisch primär.

| Tier | Primär | Märkte | Kult | Klöster | Burg | Kathedrale |
|---|---|---|---|---|---|---|
| Weiler | Kapelle, Dorfplatz | 0 | 1 | 0 | 0 | 0 |
| Dorf | Pfarrkirche, Dorfplatz, Mühle | 0–1 | 1 | 0 | 0 | 0 |
| Kleinstadt | Markt, Burg, Kloster | 1 + 0–1 | 2–3 | 0–1 | 0–1 | 0 |
| Stadt | Markt, Burg, Kathedrale | 1 + 1–2 | 3–5 | 1–2 | 0–1 | 0–1 |
| Großstadt | Markt, Kathedrale, Burg, Hafen | 1 + 2–4 | 5–8 | 1–3 | 0–1 | 0–1 |

`faith` (Kirche/Tempel/Schrein) steuert alle Kultbauten; Klöster tragen
denselben Stil. Burg, Kathedrale und Hafen höchstens einmal; Kathedrale nur
am Bischofssitz, Hafen nur mit Fluss. Statt `used`/`maxPois` zählen
Kategorien und Budget.

## Kit-Footprints

Die Katalogwerte folgen der Roadmap `V4/docs/v4-assets-roadmap.md`:

| POI | Footprint | Close/Platz |
|---|---|---|
| Hauptmarkt | 20×20–30×30 + Ring | Marktring/Stände |
| Nebenmarkt | 10×10–14×14 + Stände | Platzfläche |
| Kapelle | 3×6 | kleiner Platz |
| Pfarrkirche | 5×10 + Turm 3×3 | Friedhof/Close |
| Stadtkirche | 7×14 + Turm | Close |
| Kathedrale | 12×24 + 2 Türme | großer Close/Friedhof |
| Kloster | 12×16 + Kreuzgang | Kreuzgang/Garten |
| Burg | Keep 5×5 + Palas 8×12 + Torhaus 4×2 | Vorplatz/Kurtine |
| Rathaus | 8×10 | Marktfront |
| Gildenhaus | 6×8 | Marktnähe |
| Markthalle | 8×12 | Markt |
| Gasthaus | 6×8 + Stall/Schild | Hauptstraße/Tor |
| Spital | 8×12 + Kapelle | Rand |
| Badstube | 5×7 | Gasse/Wasser |
| Kornspeicher | 6×8 | Rand/Hafen |
| Lagerhaus | 8×12 | Hafen/Hauptstraße |
| Wassermühle | 4×6 + Rad | Wasser |
| Windmühle | 4×4 | Rand |

Die alten Platzhalter (Kathedrale 18×30, Burg 15×15–30×30, Markt
12×12–20×20, Kirche 5×9, Markthalle 7×10, Gildenhaus 5×7) sind ersetzt.
Alle Haupt-POIs liegen mit Footprint und Close/Platz vollständig innerhalb
der Wand; nur Wassermühle und Windmühle sind als `outside:true` markiert.
Der Pflicht-Markt wird zuerst gesetzt, danach der Primär-POI, dann der Rest;
jede Reserve wird gegen alle bereits reservierten Flächen geprüft.

## Haus-Kits

| Typ | Front × Tiefe | Einsatz |
|---|---|---|
| S | 3 × 5–6 | Reihen, Gassen, Rand |
| M | 4 × 6–8 | Standard, Hauptstraßen |
| L | 4 × 7–9 | Einzelparzelle |
| XL | 5 × 9–12 | Einzelparzelle, Markt/Rathaus |
| Werkstatt | 6 × 6 | Einzelparzelle mit Hof |

L/XL/Werkstatt erhalten eine reservierte Ringfläche und stehen nie in einer
Reihe. Die Tier-Karten sind auf die Kit-Maße skaliert:
Weiler 48×40, Dorf 72×56, Kleinstadt 128×100, Stadt 176×136,
Großstadt 224×176.

## Höhenfeld

Pro Seed entsteht ein deterministisches 10-m-Raster mit Level 0–4 und
Klassen Wasser/Sumpf/Ebene/Hügel/Fels, Steilheit, Klippen und Baubarkeit.
Wasser und Mühlen liegen niedrig; der Markt zentral-hoch; Burg/Kathedrale
auf der höchsten bebaubaren Zelle. Die Mauer folgt der Höhenkontur, Tore
liegen an Übergängen, Klippen sind unpassierbar. Der Plan exponiert
`height` (Meter 0–40), `heightLevel` (0–4) und `classes`.
Die normale Ansicht bleibt flach; `Höhen-Debug` zeigt Level-Farben,
Konturen und Klippen.

## POI-Planer

`poi_plan.html` ist der seedbare Tier-/POI-Prototyp mit Map-Größe,
Hauszahl, POI-Anzahlen, Primär-POI, Glaube, Budget, Kit-Footprints und
Close/Platz. Selbsttest 19/19 (`POI_PLAN_OK`): Determinismus, Marktpflicht,
Anzahlen, Duplikate, Glaube, Kit-Footprints, Close/Platz, Wandlage,
Außen-Ausnahmen, überlappungsfreie Reserven, Primär/Markt getrennt,
Marktgrößen, Primär-Alternativen, Höhen-Determinismus, Burg/Kathedrale am
Maximum, Markt zentral-hoch, Wasser niedrig.

Bilder: `shots/poi_primary_castle.png`,
`shots/poi_primary_cathedral.png`, `shots/poi_multi_markets.png`,
`shots/poi_height.png`.

## Settlement-Map

`tier_map.html` ist der eigentliche Tier-Karten-POC: gleiche Tier-/POI-
Auswahl wie im Planer, aber mit Tiles, Wegen, Häusern, Gärten und
POI-Gebäuden in **Top-down und 2:1-ISO**. POI-Reserven werden als
Close/Platz/Garten reserviert, bevor Häuser und Gärten gefüllt werden.
Selbsttest 25/25 (`TIER_MAP_OK`): Determinismus, ein Primär-POI,
Marktpflicht, Anzahlen, Duplikate, Kit-Footprints, Close/Platz,
überlappungsfreie Reserven, alle POIs in der Wand, Außen-Ausnahmen,
kein Placement-Fallback, Primär/Markt getrennt, Marktgrößen,
Primär-Alternativen, Burg/Kathedrale am Maximum, Markt zentral-hoch,
Wasser niedrig, Höhen-Exposition, Tore an Übergängen, Hausmaximum,
Haus-Kits, L/XL/Werkstatt als Einzelparzelle, Werkstatt 6×6, Türen und
POI-Anschluss.

Gemessene Hauszahlen (12 Seeds): Weiler 3–14, Dorf 12–29,
Kleinstadt 21–43, Stadt 85–110, Großstadt 140–225.

Bilder: `shots/tier_map_multi.png`.

## Screenshots

- `shots/poi_primary_castle.png` — Burg als Primär-POI
- `shots/poi_primary_cathedral.png` — Kathedrale als Primär-POI
- `shots/poi_multi_markets.png` — Hauptmarkt + Nebenmärkte
- `shots/poi_height.png` — Höhen-Debug
- `shots/tier_map_multi.png` — Tier-Karte mit Kit-Footprints

## Offene Punkte

- Dichte und Gartenanteil nach den größeren Kit-Footprints weiter messen.
- ISO-Darstellung der neuen Close-/Platzflächen verfeinern.
- Echte Marktstände/Props statt reiner Platzflächen.
