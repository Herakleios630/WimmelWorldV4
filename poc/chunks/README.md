# Chunk-City-Lab (Architektur C, 6 Hauptstrassen)

Top-down-Prototyp einer ummauerten Stadt. Das Hauptnetz besteht nur aus
vier Torrouten zum Markt plus je einem Hauptast zu Kirche und Burg; die
Bezirks-Blöcke dazwischen werden per BSP und Gassenpacking gefüllt. Chunks
sind Raster-/Streaming-Einheiten, die Welt hängt nicht von der Chunk-Größe
ab.

## S3b: Engine-Stadt im Chunk-Labor

- Die UI rendert jetzt `SETTLEMENT_ENGINE.generateSite({ tierKey }, site,
  seed)` aus `poc/settlements/engine.js`; die alte `chunks.js`-Build-Ausgabe
  ist nicht mehr die Anzeige.
- Geladen werden `../world/gen.js`, `../settlements/tier_configs.js`,
  `../settlements/engine.js`, `../settlements/settlements.js`, danach
  `chunks.js` und `ui.js`. Die S1a-Sites kommen aus
  `WORLD_SETTLEMENTS.build(WORLD_GEN.buildWorld(seed))`.
- Auswahl: Seed, 7 Engine-Tiers (`weiler` bis `metropole`), S1a-Site
  (gefiltert nach S1a-Tier; Metropole nutzt alle Sites), Chunk-Raster 100/50
  und die Debug-Schalter Chunk-Grenzen, Ports, POIs, Blockkanten.
- Gerendert werden Tiles, Straßen (main/Gasse), Häuser, Werkstätten, Plots,
  Blöcke, Tore, POIs und Ports im bisherigen Look. Die Ports für 100/50 m
  kommen aus `SETTLEMENT_ENGINE.portsFor`; es gibt keine zweite Portlogik.
- Wasser: `generateSite` baut den Plan ohne Wasser. Die UI zeigt deshalb
  `site.feat.river`/`site.feat.coast` als **Site-Wasser** in Auswahl, HUD,
  Legende und Status; in die Engine-Kacheln wird kein Wasser gezeichnet und
  die Engine-Wasserlogik bleibt unverändert.
- `chunks.js` bleibt als 50/50-Referenz erhalten. Das UI-Auto-Init ist über
  `window.CHUNK_CITY_NO_UI` abgeschaltet (eine Guard-Bedingung); der
  UI-SelfTest ruft `CHUNK_CITY.selftest()` mit der festen Referenz
  Seed 7 / Wasser `river` auf.
- Seed 7 · Kleinstadt · Site 6 ergibt `9dc34fba`; zwei Builds liefern
  denselben Hash. Der UI-SelfTest prüft alle 7 Tiers (Build, Häuser,
  Mauer/Tore/Markt, Hash) plus die 50/50-Referenz.

## POIs in 100-m-Chunks

- Markt 44x40, Kirche 30x26 und Burg liegen vollständig in je einem
  100-m-Chunk mit mindestens 8 m Rand; keine 100-m-Grenze schneidet einen
  POI. 50-m-Chunks sind nur Raster.
- Markt, Kirche und Burg liegen in je einem 100-m-Chunk; die Burg steht an
  der Wand als 56x66-Rechteck (rotiert). Ihr Vorplatz ist eine öffentliche
  PLAZA außerhalb des Burg-Footprints; der Innenhof bleibt GARDEN.
- Marktbrunnen ist ein Zeichen-Overlay, kein WATER-Tile.

## Hauptnetz: Rückgrat, POI-Docking, Merge

- Rückgrat sind die vier durchgehenden ROAD_MAIN-Torrouten (N/S/W/E ->
  Markt). Danach werden die POIs sequenziell angedockt, in fester Ordnung
  Markt > Kirche > Burg > Rathaus/Gilde/Markthalle > Kloster/Spital >
  Rest, innerhalb einer Stufe nach Distanz zum Markt.
- Jeder POI sucht den nächsten Punkt auf dem wachsenden 7-m-Graph (eine
  Torroute oder eine bereits gebaute POI-Strasse), legt einen kurzen
  orthogonalen 7-m-Ast mit 1-2 Knicken und erweitert damit den Graph.
  POI-an-POI-Andocken ist erlaubt; ein Rücksprung zur Hauptstrasse ist
  nicht nötig. Neue Einträge in `plan.pois` mit Rechteck werden automatisch
  mitgedockt.
- Merge danach: parallele 7-m-Abzweige mit < 32 m Abstand und > 30 m
  Überlappung werden zusammengelegt, Knoten auf die behaltene Linie
  gesnappt und redundante 7-m-Segmente entfernt. Torrouten bleiben dabei
  unangetastet.
- Torrouten sind orthogonal mit 2-4 Knicken, Abzweige mit 1-2 Knicken.
  Knicklagen werden pro Seed/Route deterministisch gejittert und meiden
  100-m-Grenzen.
- Hauptknoten sind ausschließlich die Knick- und Andockpunkte der Routen;
  es gibt keinen Knoten pro Chunk. Ports werden erst nach dem Hauptnetz aus
  ROAD_MAIN/Gasse abgeleitet.
- Die Toröffnung wird 8 m breit bis 8 m Tiefe in den Innenraum geführt
  (Torhals), damit 7-m-Routen auch bei gestufter Wand sauber anschließen.
- Hauptstrassenanteil <= 40 % der Gesamtstrassenlänge; Segmente laufen
  nicht auf 100-m-Grenzen (kein Segment < 3 m neben einer 100-m-Linie
  über > 15 m).

## Wasser, Bezirks-Blöcke, Werkstätten

- Wasser ist ein gerades Band über die volle Weltbreite:
  `waterY = maxWallY + 6`; darüber Land, darunter river 16 m / sea 28 m.
  Kein Moat, kein Wasser in der Stadt. Südtor: Straße bis `waterY`, dann
  6 m BRIDGE über das Wasser.
- Freie Innenfläche ohne Wasser/Wand/POIs/Hauptstraßen wird in Bezirke
  geflutet. BSP erzeugt orthogonale Blöcke 20-60 m (Split entlang der
  längeren Achse, Fraktion 0,30-0,70, 4 m Gasse). 20 % der Splits werden
  ganz ausgelassen; Orientierung und Offset variieren pro Distrikt.
  Splitlinien klippen an Bezirksgrenzen; Blöcke mit < 60 % freier Fläche,
  < 400 m², Sliver oder ohne Frontage werden verworfen. Unregelmäßige
  Restflächen werden lokal in Streifenblöcke 26-50 m gepackt. Ziel sind
  100-190 Blöcke (statt 237).
- Gassen 4 m; Stummel < 14 m werden entfernt, parallele Gassen < 18 m mit
  Überlappung >= 20 m zusammengelegt; tote Enden erhalten eine kleine
  PLAZA-Kappe. Kein globales 26-m-Raster.
- 8 Werkstätten 6x6 m, eigene Farbe, Typ `craft`, Tür auf ROAD/PLAZA,
  reservierter 1-m-Hof, Mindestabstand 40 m. Jede Werkstatt liegt an
  mindestens einer 4-m-Gasse; sie werden nach der Platzfront und vor der
  Haupt-/Gassenfüllung platziert.

## Hausfronten

- Reihenfolge: zuerst Markt/Kirche/Burg-Vorplatz (Platzrand exakt
  getilte Häuser mit Tür zum Platz), dann ROAD_MAIN, dann Gassen. Die
  Frontpriorität ist Platz > Haupt > Gasse.
- Kein Haus grenzt mit einer Seite an einen Platz, ohne dort eine Tür zu
  haben; Seitentüren bevorzugen PLAZA vor ROAD. Die Platzfront-Metrik
  zählt bebaubare Randkacheln (Randlücken < 4 m, Ecken und Zufahrten
  ausgenommen).
- Häuser 4-6 m Front x 10 m Tiefe, 12 % deterministische 1-2-m-Lücken,
  Rückseiten-Garten 2-4 m, 6-m-Wand-Inset. Danach normale Füllung.
- Metriken: bebaut 50-70 %, Garten 18-30 %, Front >= 92 %, 100/50 gleiche
  Welt, deterministischer contentHash, Build < 500 ms im Self-Test.

## Ports

- `portsFor(plan, chunkSize)` gruppiert alle kontinuierlichen ROAD-Kacheln
  an jeder Chunk-Grenze: `main` (ROAD_MAIN) oder `gasse`, Breite aus der
  Gruppe. Beide Seiten ROAD, nie WALL; max. 3 main-Ports pro Seite.
- Anzeige: main-Ports blau, Gassenports hellblau, Tore gelb, Knoten grün,
  Blockkanten grün. Stats: Häuser/Werkstätten, Flächen, Straßenlänge,
  Ports main/gasse, Bezirke/Blöcke, Tore, Build ms, Hash.

## Start und Tests

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

```
http://127.0.0.1:8768/chunks/index.html
```

`?selftest=1` zeigt den ausführlichen SelfTest; ohne Parameter läuft er
trotzdem nach dem ersten Build und setzt die Badge `S3B_OK · CHUNK_CITY_OK`.
Der Marker `CHUNK_CITY_OK` bleibt damit erreichbar. Der SelfTest enthält die
Engine-Prüfungen (Build, Häuser > 0, Mauer/Tore/Markt tierabhängig, Hash
stabil) und die unveränderte 50/50-Referenz aus `chunks.js`:

- Determinismus, 100/50-Rasterunabhängigkeit, Maske/Wand/Wandtreppe
- Gerades Wasser, Südtorbrücke
- 4 Tore, Torstraßen, POI-Chunks, Plätze, Platzfront >= 95 %
- Hauptnetz: 4 Torrouten als Rückgrat, POI-Docking in fester Reihenfolge,
  Abzweige 1-2 Knicke, Torrouten 2-4 Knicke
- POI-Docking-Reihenfolge deterministisch, POI-Ast am Hauptgraph,
  Merge ohne parallele Main-Paare (< 32 m/> 30 m), Anteil <= 40 %,
  keine 100-m-Grenzen
- Alle POIs mit ROAD_MAIN am Platzrand und per ROAD_MAIN erreichbar
- BSP-Blockmaße 20-60 m/>= 5 Größen, 100-190 Blöcke, keine globale
  26-m-Linie, Gassenparallelität/-POIs/Sackgassen
- Wandstreifen 3 m ohne grünen Innenstreifen
- Häuser ohne Überlappung, Türen, 6-m-Inset, >= 600 Häuser,
  8 Werkstätten mit Gassenanschluss, Hausfront zum Platz, Front >= 92 %,
  bebaut/Garten
- Ports beidseitig ROAD/nicht WALL, max. 3 main/Seite, >= 20 inkl. Gassen,
  main-Ports auf dem Hauptnetz
- Build < 500 ms

```powershell
node --check "poc\chunks\chunks.js"
node --check "poc\chunks\ui.js"
node "poc\settlements\engine_test.js"
$tmp = Join-Path $env:TEMP ("kilo\edgeprof_" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
& $edge --headless=new --disable-gpu --no-first-run --user-data-dir="$tmp" `
  --virtual-time-budget=40000 --dump-dom `
  "http://127.0.0.1:8768/chunks/index.html?seed=7&tier=kleinstadt&site=6"
```

`node poc\settlements\engine_test.js` endet mit `ENGINE_TEST_OK`
(einschließlich `Chunk-POC 50/50 CHUNK_CITY_OK`). Im DOM der Headless-URL
stehen `S3B_OK · CHUNK_CITY_OK`, der Status mit `Hash: 9dc34fba` und die
`Site-Wasser`-Zeile; ein zweiter Lauf liefert denselben Hash.

## Screenshots

`shots/s3b_chunks_engine.png` (Engine-Stadt Seed 7/Kleinstadt/Site 6,
100-m-Raster) und `shots/s3b_chunks_debug.png` (50-m-Raster mit
Chunk-Grenzen, Ports, POIs, Blockkanten). Die älteren Architektur-C-Aufnahmen:
`shots/c_new_100_river.png`, `shots/c_new_100_none.png`,
`shots/c_new_50_none.png`, `shots/c_new_debug.png` (Chunks/Ports/Knoten/
POIs), `shots/c_new_dock.png` (POI-Andockpunkte an Torrouten),
`shots/c_new_market.png`, `shots/c_new_church.png`,
`shots/c_new_castle.png` (Burg-Vorplatz mit ROAD_MAIN),
`shots/c_new_wall.png`, `shots/c_new_blocks.png` (Chunk-Grenzen +
Blockkanten + Ports + Werkstätten).

## Bekannte Punkte

- BSP splittet 20-60 m mit 20 % ausgelassenen Splits, damit bebaut
  50-70 % und Garten 18-30 % erreicht werden; Ziel 100-190 Blöcke.
- Unregelmäßige Restflächen werden lokal in Streifen 26-50 m gepackt; das
  Hauptnetz bleibt davon unberührt.
- Hauptknoten sind nur die Knickpunkte der Haupt-/Abzweigrouten; es gibt
  keinen Knoten pro Chunk. Die Knoten werden mit den Routen gejittert.
- Weitere POIs werden sequenziell an den nächsten Punkt des wachsenden
  7-m-Graphs angedockt (nicht zwangsweise an den Markt); der Test prüft
  Reihenfolge, Graph-Anschluss und alle `plan.pois`-Rechtecke generisch.
- Die Platzfront-Metrik ignoriert unbaubare < 4-m-Randlücken, Ecken und
  Straßenzufahrten; die Phase-1-Häuser decken die baubaren Ränder.
- Seed 7 ist die Abnahme-/Screenshot-Konfiguration. Andere Seeds bauen
  ebenfalls deterministisch; ohne Burg entfällt nur der Burg-Andockpunkt.
- Ohne Burg (manche Seeds) entfällt der Burg-Andockpunkt; die vier
  Torrouten und der Kirchen-Andockpunkt bleiben erhalten.
- Der Merge läuft nach dem Docking; bei der Seed-7-Stadt sind aktuell
  0 redundante 7-m-Segmente zu entfernen.
- Der erste kalte Build im Edge-Profil lag je nach Lauf bei ca. 400-570 ms;
  der Self-Test-Build (warm) liegt bei ca. 180-350 ms und besteht < 500 ms.
