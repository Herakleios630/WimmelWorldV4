# V4 Master-Roadmap — Scope-Freeze und Abarbeitung

Stand: 2026-11-26. **Ab jetzt keine neuen Features**, bis diese Liste abgearbeitet
ist. Neue Ideen kommen ausschließlich in „Nicht jetzt“. Details:
`v4-assets-roadmap.md` (Assets), `v4-terrain.md` (Welt/Terrain), `v4-city.md`
(Stadt), `v4-decisions.md` (Entscheidungen; Encoding separat bereinigen).

## Ziel

Ein deterministischer V4-Kern: Welt/Terrain (71 km, 0–1200 m, Flüsse, Biome) →
3 Nationen/~90 Siedlungen → Tier-Siedlungen (Weiler/Dorf/Kirchdorf/Kleinstadt/
Mittelstadt/Großstadt) mit POIs, Straßen, Plots → echte Häuser/Props/Scatter →
eine 2:1-Szene mit Sonne/Zoom/LOD → V3-Sim (Haushalte/Agenten/Wirtschaft/
Reisen) → 100k, M2/M3 getrennt.

## Scope-Freeze / „Nicht jetzt“

- Sichtbares Z (Terrassen/Slope-Tileset/Mesh): später; Höhe nur als Daten.
- Neue Asset-Familien außerhalb der P0/P1-Roadmap.
- Neue Gameplay-Systeme, Nationen, Renderer oder Kartenebenen.
- Weitere Haus-/POI-Varianten jenseits der Roadmap.
- Alles Neue landet in dieser Liste, nicht im aktuellen Scope.

## Offene Arbeit (Reihenfolge)

### Welt (P0)

- **W1 Makro-Höhe:** 71 km, 0–1200 m; Makro-Template + Noise, Sea-Level,
  Kontinent/Küste, Gebirge/Gipfel, Becken; 3 Nationen, ~90 Siedlungsstandorte
  (Tier/Lage).
- **W2 Hydrologie:** Priority-Flood/Seen, D8, Akkumulation, Flüsse/Seen/
  Mündungen/Ufer; Höhe entlang des Flusses fallend; keine Uphill-Flüsse.
- **W3 Material/Biome:** Höhe/Steigung/Wasser/Feuchte/Temperatur; Wasser, Sand,
  Gras, Wald, Fels, Schnee, Sumpf; lokale 4 Stadt-Level.
- **W4 Terrain-Render:** Height/Material/Wasser/Relief + Sonne (T1 fertig);
  Wetter/Schnee-Layer (Akkumulation/Schmelze/Refill); Zoom/LOD; flach.

### Siedlungen (P0)

- **S1 Tier-Generator:** Weiler/Dorf/Kirchdorf ohne Mauer (Dorfplatz, Kapelle,
  Mühle, Höfe); Kleinstadt–Großstadt mit Mauer/Markt/POIs; gleiche Straßen-/
  Plot-/POI-/Höhenlogik, tierabhängige Regeln/Anzahlen/Größen.
- **S2 Straßennetz:** 4 Torrouten + Markt/Kirche/Burg als Rückgrat; übrige POIs
  sequenziell andocken (Option 1 + Merge): nächster Punkt am wachsenden
  7-m-Graph, kurzer 7-m-Abzweig, POI-an-POI erlaubt; danach nahe Parallelen
  zusammenlegen; keine parallelen Hauptstraßen; BSP 20–60 m, Wandstreifen
  2–3 m, Gassen 4 m.
- **S3 Plots:** echte Footprints S/M/L/XL/W, Tiefen/Geschosse; Kern hoch/Rand
  niedrig; L/XL/W als Einzelparzelle; Werkstatt 6×6; freie Lots/Gärten; Fronten.
- **S4 POIs:** Identität + Wiederholungen (Markt/Burg/Kathedrale/Kloster/Hafen);
  Märkte/Kirchen/Klöster mehrfach; Closes/Plätze; Höhenanker; jeder POI mit
  mindestens einer 7-m-Verbindung.

### Assets und Platzierung (P0)

- **A1 Kirchen/Tempel:** Kapelle, Pfarrkirche, Stadtkirche, Kathedrale (Shared
  Parts); Tempel/Schrein je Glaube; Kloster mit Kreuzgang.
- **A2 Burg-Hybrid:** Keep 5×5, Palas 8×12, Torhaus 4×2 mit Zugbrücke,
  Burgkapelle, Hofbrunnen; Mauer/Türme wiederverwenden.
- **A3 Öffentliche POIs:** Rathaus, Gildenhaus, Markthalle, Inn/Taverne, Spital,
  Badstube, Kornspeicher, Lagerhaus, Mühlen, Hafen.
- **A4 Markt/Straße:** Stände, Tische, Waage, Körbe/Waren, Marktkreuz, Fahnen/
  Banner, Schilder, Portcullis, Treppen, Laternen, Straßenkleinkram.
- **A5 Handwerk:** 6×6-Hüllen + Berufsprops, Storefront-Overrides, 4×6-Klein-
  werkstätten.
- **A6 Farm:** frisches `farm_L`/`farm_U`, Bauernhof-Site; P1-Tiere/Vegetation/
  Boote/Ruinen. **Status:** L/U-Neuaufbau blockiert (wiederholte Leerläufe,
  alter Platzhalter bleibt sichtbar); nächster Versuch als minimales
  Ein-Datei-Blockout (`poc/farmstead_mini`, nur eine L-Geometrie + ein Render),
  danach Pipeline/Painter/Tests.
- **A7 Platzierung:** Plot → Kit-Chooser (Größe/Tiefe/Geschosse, Kern/Rand,
  L/XL/W, Werkstatt, POI); Props/Scatter nach Kontext (Markt, Taverne, Schmiede,
  Stall, Tor, Garten, Fluss).

### Render und Simulation (P0)

- **R1 Szene:** Terrain + Häuser/Props in einer 2:1-Szene, gleiche Sonne/Zeit;
  Kamera-Zoom 1/2/4/8/16 m + Rendering-LOD; 71-km-Karte separat; flach.
- **R2 Performance:** Instancing/Marker, Chunk-Streaming, 100k-taugliche Sicht.
- **M1 Sim-Anbindung:** V3-Kern + Welt/Siedlungen/Häuser/Agenten; Belegung,
  Haushalte, Wirtschaft, Reisen, Events, Save/Load; Determinismus; Höhe als
  Daten, keine Z-Logik.
- **M2/M3:** 100k/M2/M3 getrennt, echte Last, keine Abkürzungen.

### Validierung und Docs (P1)

- **V1 Tests:** Welt (Flüsse abwärts, 90 Siedlungen, 3 Nationen), Stadt (Tiers,
  POIs, Frontage, L/XL einzeln), Placement, Render, Sim (100k, Determinismus,
  Performance, Save/Load).
- **V2 Docs:** Master-Roadmap, Assets/Terrain/City, Entscheidungen, alte Docs-
  Encoding, README/POC-Tabelle, Abschlussberichte.

## Aktueller Stand

- Fertig: Row-Haus S/M/L/XL, L-Haus, Farm2 klein/groß/Langhaus; Props
  (Bäume, Zäune, Mauern, Stadtmauer, Türme, Tor, Scatter, Brücken, Markt/
  Straße); Terrain-T1 (Height/Relief/Sonne); POI-Planer mit Kit-Footprints/
  Anzahlen/Höhe und Wand-/Overlap-Fix; Chunk-Docking/Merge (50/50);
  Kirchen/Tempel (13), Burg (Keep/Palas/Torhaus 15), öffentliche POIs (14),
  Handwerk (10 Berufe, 15), Natur (19 Assets, 7).
- Blockiert: A6 Farm-L/U (mehrere Leerläufe; alter Platzhalter sichtbar;
  nächster Versuch minimal/separat).
- Offen (Reihenfolge): W1–W4, S1–S4 (Tier-Siedlungen, Dörfer, Plots),
  A7 (Platzierung), R1–R2, M1–M2, V1–V2; Hafen-Deko als A3-Rest.

## Risiken

- **Wiederholte Fehler / Duplikate:** Wenn ein Fehler zum zweiten Mal auftritt,
  wird gestoppt und die bestehende Loesung (z. B. Chunk-Engine) wiederverwendet;
  keine neuen Parallel-Implementierungen. Externe KI oder Rueckfrage an den
  Nutzer statt Weiterprobieren. Prozessregel in `AGENTS.md`.

- Große Chunk-Tasks laufen ins Output-Limit → kleinere, klar umrissene Schritte.
- Getrennte POC-Datenmodelle → gemeinsames Welt-/Siedlungsmodell vor der
  Integration.
- Performance 71 km/100k → LOD nur fürs Rendering, Simulation vollständig.
- Asset-Lücken → Platzhalter-Reserven im Stadtplan, Assets parallel produzieren.

## Nächste konkrete Schritte

1. **Abschluss klein:** Dorf-Wege/POI-Anbindung (S1b), danach Kleinstadt/Stadt;
   A6 ist fertig; Viewer-Re-Check erfolgt.
2. **Worldgen-Feinschliff:** laufender Fix (Fluss-/Seegrößen, organische
   Nationsgrenzen) abschließen, dann **Method 3 River-Network** als primäres
   Gelände (Kontinent + seed-deterministisch) und Erosion/Bake auf **4096²
   (17 m)**, Runtime 2048², 1-m-AOI; Details in `v4-terrain.md`.
3. **S1c/S2–S4 + A7:** Stadt-Generator, Straßennetz/Docking, echte Plots,
   Häuser-/Prop-Platzierung (Craft/Farm/Felder).
4. **Parallel klein:** Feld-Tiles/Feld-Props (fertig), Rest-Trim/AO, Viewer.
5. **R1/R2 + M1/M2 + V1/V2:** eine Render-Szene, Sim-Anbindung, 100k/M2/M3,
   Validierung; A6-L/U und alte farm2-Dateien bereinigen.

## Nachtrag 2026-11-27 — Weltpolitur und Siedlungswachstum

Neue Planung, dokumentiert in `v4-settlements-growth.md` und
`v4-world-climate-biomes.md`:

- **Vor den Siedlungen:** Klima, Biome, Vegetation und Baumgrenzen als
  eigener Welt-Schritt (W3 erweitert); daraus Farm-/Holz-/Weide-/Baugrund-Score
  für die Bauplatzsuche.
- **Siedlungen werden nicht konstruiert, sondern wachsen zielgetrieben:**
  vorgegebene Ziel-Spec (X Städte/Dörfer, Kirchen/Märkte/Mauern), Simulation
  des Wegs dorthin. Rechte (Markt/Mauer/Stadtrecht) sind Chronik-Ereignisse,
  keine harten Bevölkerungsschwellen (Mauer-Richtwert ~3.000).
- **Bevölkerung Münster-kalibriert:** größte Städte 10–15k, Metropole max.
  1–2 (15–20k), 100k gesamt über 3 Nationen; die alten S2-Werte (32–64k) sind
  überholt.
- **Historie als abrufbare Chronik-Datenbank/API** (WorldSimEngine), nutzbar
  für spätere Spiele/RPG (Chronik in der Kirche).
- **Spätere Live-Simulation darf weiter wachsen/schrumpfen:** Datenmodell
  offen halten (Snapshot + Events + Aktionslog), keine Rekonstruktion, die
  Spielereingriffe blockiert.
- **S1–S4 bleiben als Baukasten** (Engine/Assets/Kits); die S4-Stadt-
  konstruktion wird durch das Wachstumsmodell ersetzt.
- **1-m-Tiles/AOI vor den Siedlungen:** Basis 17–69 m bleibt global, 1-m-
  Details deterministisch pro AOI (Mikrorelief, Ufer, Vegetation); Tiles siehe
  `v4-world-tiles-aoi.md` (Boden, Wasser, Vegetations-Overlay,
  Simulations-Attribute). Schritte D1–D6, jeweils visuell abzunehmen.
- **Jameson als Ziel-Referenz:** Unsere Wachstumssimulation wächst auf die von
  Jameson beschriebene Zielstruktur (Tier, Dichte, POIs, Mauern) zu; keine
  Code-Übernahme, nur portierte Algorithmen.
- **Höhen in der Stadt:** Nach D1–D3 bekommen Städte echte Höhenstufen
  (Straßenprofil, Gebäude-Ebnung, gestaffelte Mauern, Terrain-/Mesh-Shader-
  Umbau); Details in `v4-city-heights.md`. Erst danach Siedlungswachstum.
- **Nachtrag 2026-11-28 — Hydrologie-Neubau:** W1b/W2/W3/W4/W5/W6 sind
  abgenommen; die externen Reviews (DeepSeek/Grok) empfehlen einen gezielten
  Neubau nur des Fluss-/Wasser-Subsystems (Graph → konfliktfreie Topologie →
  Mäander XY → monotones Profil → Carve → Water → Presentation), mit Flag
  `riverPipeline: legacy|v2` und A/B-Hash-Gate. Details/Fahrplan:
  `v4-terrain-status.md`.
