# V4 Nächste Schritte



Status: Arbeitsplan. Kein V4-Spielcode, solange M1/M2 nicht abgenommen sind.

Regel: erst Art „halbwegs gut", dann neue Version bauen.



## Voraussetzung: V3-Pin (erledigt)



Tag `v3-pin-v4` = `0d97fc0c9e2b1e9b5b15c4d7aa695068771835df`, Arbeitsbaum clean,

104 Dateien / 12.912 Zeilen Simulationskern. Details und Tree-Hashes in

`v4-pin.md`.



Kopierregel: Kern **unverändert** nach `V4/src/` übernehmen, danach

Parity-Test (gleicher Seed → gleiche Makro-Welt, gleiche Event-Hashes,

gleiches Save/Load-Ergebnis).



## B0 — Messblatt (Blockout-Vorgaben)



Ein kurzes Blatt, keine Implementierung:



- 1 Kachel = 1 Einheit = 16 px; Footprint 6×6; Geschoss 2 Einheiten;

  Dachneigung ~56° (Dachhöhe 4,5 Einheiten bei 6×6).

- Shear: Achse Y, Shear-Achse Z, Faktor −0,5625, **nach** der Rotation.

- Kamera: orthographisch, senkrecht von oben; `ortho_scale` × 16 = Renderbreite;

  kein AA; View Transform „Standard"; Film transparent.

- Zielwerte: Wand 36 px, Fernschräge 7,5 px, Okklusion 2,25 Tiles, Sprite 132 px.

- Abnahme: Messblatt von dir freigegeben.



## B1 — Ein Haus als Blockout → Masken



- 6×6, 2 Geschosse, Satteldach H, Fachwerk.

- Vier Ansichten (S/O/W/N) durch Modellrotation.

- Ausgabe: Silhouette, Face-IDs, Anker (Tür, Schornstein, Traufe/First),

  Footprint-Rect, Okklusionsband, `sort_y`.

- Abnahme:

  - 36 px Wand, 7,5 px Fernschräge, 2,25 Tiles Okklusion, 132 px Sprite,

  - IoU Silhouette gegen die aktuelle POC-Silhouette ≥ 0,98,

  - 4 PNGs + JSON, deterministischer Hash über zwei Renderläufe.



## B2 — Painter konsumiert die Masken



- Painter füllt Face-IDs mit Rampen/Mustern, 1:1, kein Downsampling.

- Abnahme:

  - Regressions-PNG gegen den aktuellen POC,

  - 21 bestehende Checks + Masken-Checks (Face-IDs vollständig, Alpha 1-Bit,

    Anker im Footprint, Okklusionsband korrekt),

  - 1 PNG, 1 Hash, ≤ 5 Kennzahlen.



**M1 ist erreicht, wenn B1+B2 deckungsgleich sind.** Dann ist die Pipeline

bewiesen und alle weiteren Häuser sind Daten.



## B3 — Dachformen und Details



- Sattel H, Sattel V (Giebel eingerückt + sichtbare Schrägen), Walm,

  Krüppelwalm.

- Schornstein auf der Dachlinie, Gaube, Traufuntersicht, Seitenkante 2 px.

- Abnahme: 4 Ansichten × 4 Formen, je 1 PNG; Anker geprüft.



## B4 — Kit und Paletten



- 4 Bauweisen, 3 Fronten/Größe, 1–2 Geschosse, 12 Paletten, Höfe

  (Garten ×3, Schmiede, Bäckerei, Stall, Schuppen, Brunnen), Reihenhaus-Naht.

- Abnahme: Kontaktbogen, Palettengrid, 0 offene Slots, Bake ≤ 5 s,

  ≤ 2 Atlas-Seiten, Draws ≤ 3.



**M2 ist erreicht, wenn ein 16-Häuser-Straßenbild in 6 Paletten wie die

Referenz wirkt.** Danach beginnt die V4-Integration.



## B5 — Hand-Vorlagen (später)



- Export pro Modul: indiziertes Graustufen-PNG, Band-Ruler, Flat-ID-Map, JSON.

- `hand/<id>.png` schlägt `generated/<id>.png`; Validator + Report.

- Abnahme: ein handgemaltes Modul im Set, Rest generiert, Haus bleibt valide.



## B6 — Sonderbauten (später)



- Burg, Kirche/Kathedrale, Rathaus als Blockouts, gleiche Pipeline.

- Abnahme: 1 PNG, Atlas-Budget geprüft, eigene Seite falls nötig.



## L1–L6 — L-Shells und Handwerkshöfe (nach B2/B6)



| Stufe | Inhalt | Abnahme |

|---|---|---|

| **L1** | L-Blockout: zwei Flügel, zwei Dächer, Kehle; Footprint-Kachelmaske, Hofkacheln, Anker | 1 PNG, Kehle korrekt, Masken 100 %, Hof begehbar |

| **L2** | einstöckige Variante (gleiche Neigung) + offener Schuppen als Prop | 1 PNG, Wand 18 px, Schuppen sortiert |

| **L3** | Hof-Slot + 3 Berufe (Schmiede, Bäckerei, Weberei) als Props | 1 PNG, Mindestfläche und Zugang geprüft |

| **L4** | L-Parzelle im Stadtgenerator (Ecke + Handwerksparzelle), Begehbarkeitsmaske | 1 Stadt-PNG, 1–2 Betriebe/Block |

| **L5** | Fade/Cutaway für den Hof | 1 PNG, Hof bei Fade sichtbar |

| **L6** | Front-Overrides (Ladenfenster, Tor, Schild) | 1 PNG, 0 offene Slots |



Jede Stufe: 1 PNG, 1 Hash über zwei Läufe, ≤ 5 Kennzahlen, kein „OPEN".



L-ISO-Test (2026-11-25): Hauptflügel 6×3 / 2 Geschosse, Ladenflügel 3×3 /

1 Geschoss, Hof 3×3 mit Esse, Kamin, Amboss, Holzstapel. Sprite 194×134 (0°),

166×125 (90°), 194×123 (180°), 166×147 (270°); Parzelle 192×96. Der Anschluss

ist geschlossen: volle gemeinsame Wand plus Nordgiebel des Ladenflügels; das

niedrigere Dach schließt an. Laden und Hof sind bei 0°/270° sichtbar, bei

90°/180° hinter dem Hauptflügel (Dach-Fade/Generatorpräferenz). Bogen:

`poc/housekit/blockout/proj/sheets/l_iso.png`; Zoom der Naht:

`l_iso_junction.png`; Seite: `poc/housekit/l_iso.html`.



ISO-Painter (2026-11-25): L-Masken + `faces_px`, flächenlokale UVs für

Wände, Dächer, Giebel; Laden/Hof als große Farbflächen. Preview:

`poc/housekit/iso_l.html` (4 Rotationen, 4 Bauweisen, 12 Paletten, Gitter,

Face-IDs, Export, Selbsttest). 28/28 Checks, 100 % Maskendeckung, Sprites

194×134 / 166×125 / 194×123 / 166×147. Masken werden beim Einbetten auf

top-down gedreht (Blender-Render ist bottom-up). Mehrere Flächen pro Face-ID

werden per `pickPoly` getrennt (Ladenwand/-dach, Giebel); Gemischt nur 2+

Geschosse, unten Stein/oben Fachwerk (D4-026); Props gemustert. Fenster

werden pro Wandfläche und Geschoss seedbar verteilt (oben/unten unabhängig,

nicht identisch); nur vollständig sichtbare Fenster werden gesetzt

(D4-029). Türen bleiben gemalt; Türanker für den Eingang folgen mit dem

Generator.



Normalen (2026-11-25): Die Außenrichtung wird jetzt pro Flügel/Box über einen

lokalen, mitrotierten Innenpunkt bestimmt (Hauptflügel, Ladenflügel, jede Box).

Damit ist die Südwand +y (nicht mehr fälschlich -y), die Esse-Oberseite +z

statt -z, die Dächer zeigen nach oben und in allen vier Rotationen zeigen

Wände/Props zur Kamera. Der Normal-Map-View zeigt die grünen Südflächen

konsistent.



Beleuchtung (2026-11-25): Sonne für Münster (51,96° N) mit Deklination und

Stundenwinkel; Aufwachen standardmäßig ~6:00 (Seed), Schlafen 21,8–23,3 h.

Fensterlicht folgt der **Dunkelheit** (`darkness` aus dem Sonnenstand) und

der Anwesenheit, nicht einer festen Uhrzeit: im Winter morgens und nach

16:30 an, im Sommer morgens aus und erst in der Dämmerung an. Ein stetiger

Dämmerungsfaktor (`elev` → twi) blendet Sonne, Mond, Ambient, Tint und

Schneefarbe weich; kein harter Tag/Nacht-Sprung. Schnee ist flächig hell

(Dach/Boden nahezu gleich) mit nur drei subtilen Stufen; das Höhenrauschen

stört fast nur die Glitzer-Normalen. Glitzer folgt Sonne/Mond, ist nachts

deutlich dezenter und leicht bläulich. Die Esse nutzt eine animierte

10-Stufen-Rampe (dunkelrot bis fast weiß), kurze Flammenzungen und Funken;

Fenster flackern ruhig als Kerzenlicht. Esse und Fenster werfen ein weiches,

unregelmäßiges (kein Spot-)Licht auf die direkte Umgebung, nachts stärker.

Rauchkugeln werden pro Pixel über eine Kugelnormal verschattet und folgen

Tag/Nacht. Nächster Schritt: derselbe Painter für das 6×6-Standardhaus, danach

Größen (3×5/4×6) und weitere Hausvarianten.



## P1 — 2:1-Projektionsexperiment



Vor jedem Weltumbau, nach den B-/L-Stufen:



- Ein 6×6-Haus plus kurze Straße (4–6 Häuser) auf 2:1-Grundfläche.

- A (Diamant, Yaw 45°, 30°, 32×16) und B (achsenparallel, y×0,5) als

  Umschalter auf demselben Blockout.

- Vier Rotationen, Okklusion/Sort pro Ansicht, Vergleich mit der

  Kabinett-Version.

- **Logik unverändert:** Kacheln, Wegfindung, Events, RNG, Save/Load,

  Determinismus. Nur Screen-Transform, Sort, Input, Anker, Atlas.

- Abnahme: Tiefenwirkung, klare Footprint-Raute, keine Perspektivverzerrung,

  1 PNG je Variante, Entscheidung A/B/Kabinett.



P1-Ergebnis (2026-11-25, dasselbe 6×6-Haus, 2 Geschosse, Satteldach):



| Variante | Sprite 0°/180° | Sprite 90°/270° | Footprint | Boden |

|---|---:|---:|---:|---|

| Kabinett | 100×132 | 96×174 | 96×96 | 1:1 |

| A Diamant | 194×149 | 194×149 | 192×96 | 2:1 Raute |

| B achsenparallel | 200×132 | 192×174 | 192×96 | 2:1 Rechteck |



Wandhöhe 36 px in allen Varianten. A ist für alle vier Rotationen

framegleich; B und Kabinett unterscheiden 0°/180° (Traufe) und 90°/270°

(Giebel). Bögen: `poc/housekit/blockout/proj/sheets/{cabinet,iso,y2}.png`;

Vergleich: `poc/housekit/projection_compare.html`. **Entscheidung: A Diamant

(2:1-ISO), D4-028**; Kabinett bleibt Referenz. Der Weltumbau (Screen-

Transform, Sort, Input, Anker, Atlanten) ist eigener Meilenstein; die

Simulation bleibt in Kachelkoordinaten.



## Verifikation des POC (aktueller Stand)



```

# alle Befehle aus C:\coding\WimmelWorld

# öffnen

poc/housekit/index.html



# Selbsttest

chrome --headless=new --disable-gpu --dump-dom \

  "file:///C:/coding/WimmelWorld/poc/housekit/index.html?selftest=1"



# Screenshot

chrome --headless=new --disable-gpu --hide-scrollbars \

  --window-size=1600,1000 --screenshot="...\shots\b1.png" \

  "file:///C:/coding/WimmelWorld/poc/housekit/index.html?view=element&size=L&style=fachwerk&storeys=2&roof=gable_h&palette=p01&seed=1&zoom=6"



# Syntax

node --check poc/housekit/*.js

```



Historischer Kabinett-POC (vor D4-028):



- Analytischer POC (`index.html`): 21/21 Selbsttests, S 4×4 / M 5×5 / L 6×6,

  Wand 18/36 px, Sprite 132 px bei 6×6/2 Geschossen, Okklusion 2,25 Tiles.

- Blockout-Pipeline (`blockout/`): Blender 5.0, Shear + Top-Ortho, EXR-IDs;

  Süd-Bounds 100×132, Wand 36 px, Fernschräge 7 px, vier Ansichten, zwei Läufe

  byte-identisch.

- B2-Painter (`blockout_preview.html`): 12/12 Selbsttests, 100 %

  Maskendeckung, Palettenwechsel, Kontur nur außen.

- Debug-Overlay `plan=1`: Grundriss (6×6) und Dachplan (6×6) deckungsgleich,

  um 36 px (Wandhöhe) versetzt; im Giebelbild zusätzlich der Dachanstieg.



Offen: L-Shells (L1) und Berufshöfe (L3); Entscheidungen D4-018…D4-022.



```

# B1 Blockout + Masken

blender.exe -b --factory-startup \

  -P poc/housekit/blockout/build_house.py -- --out poc/housekit/blockout/out

python poc/housekit/blockout/verify.py

python poc/housekit/blockout/embed.py



# B2 Preview

poc/housekit/blockout_preview.html?selftest=1

```



## Terrain- und City-POC (2026-11-25)



- **Terrain-Lab** `poc/terrain/`: vereinfachter Tile-ID-Ground-Shader in

  WebGL2, 64×64-m-Karte mit 0,5-m-Detail-ID (130×130), 2×2-Gewichte,

  Weltmuster, Schnee-/Wear-Masken, vier deterministische Läufer,

  Prewarm 180 s. Kein Tileset, kein Windgras, kein Bevel; Schnee ist eine

  stetige Decke mit subtiler Körnung. Selbsttest 8/8,

  `TERRAIN_PREVIEW_OK`. Bilder: `poc/terrain/shots/terrain6_winter.png`,

  `terrain3_summer.png`.

  Start: `python -m http.server 8768 --directory poc`, dann

  `/terrain/index.html`.

- **City-Lab** `poc/city/`: Grid-Generator 80×80, Blöcke 24×24, Straßen 2,

  46 Häuser (26 Reihe, 15 Garten, 5 L), zentraler Platz, Gärten

  hinten/seitlich/vorn, Türpfad (`PATH`), `door_tile`/`door_dir`, alle

  Türen an Pfad/Straße, 0 Überlappungen, 84,0 % Frontabdeckung, 61,2 %

  Gartenanteil, Build ~1–3 ms, Hash `42ce57bd`. ISO-Schema + Top-down.

  Selbsttest 9/9, `CITY_PREVIEW_OK`. Bilder:

  `poc/city/shots/city4_iso.png`, `city4_top.png`.

- **City-Plan** `poc/cityplan/` (Top-down + ISO, Referenzvergleich):

  120×100 Tiles, unregelmäßige Mauer mit Türmen, 3 Torhäuser mit

  Durchfahrt, Fluss/Brücke, Burg, Markt mit Brunnen, Kathedrale mit

  Platz/Rundweg (Close-Ellipse), Hauptachsen und 7 H/V-Gassen; Häuser H/V.

  119 Häuser, 23,0 % Gartenanteil, 42 Bäume, alle Türen an Straßen,

  Build ~40–50 ms, Hash `50bebca5`. Häuser als kleinere Platzhalter

  (4–5 m Front, 5 m tief); das Art-Kit folgt mit 4–6 × 8–10 m. Top-down und 2:1-ISO mit

  Platzhalterhäusern, Mauer, Burg, Kathedrale, Windmühle; Referenzbilder

  rechts im POC. Selbsttest 8/8, `CITYPLAN_PREVIEW_OK`. Bilder:

  `poc/cityplan/shots/plan_top8.png`, `plan_iso8.png`. Dichte erreicht

  das Ziel (119 Häuser); nächster Schritt: organischere Gassen, echte

  Torhaus-Details und das Reihenhaus-Art-Kit.

- **Settlement-Map** `poc/cityplan/tier_map.html`: Tiers Weiler/Dorf/
  Kleinstadt/Stadt/Großstadt, genau ein Primär-POI, optionale POIs nach
  Budget/Seed, Sektor-Anker; Weiler/Dorf ohne Mauer/Burg/Kathedrale.
  Top-down und 2:1-ISO, POI-/Tür-Anschluss, 7/7 Selbsttests. Beispiele:
  Dorf 35 Häuser (Kapelle + Windmühle), Stadt 129 Häuser (Markt + Kirche
  + Wassermühle). Bilder `tier_dorf_iso.png`, `tier_stadt_iso2.png`.
- **Props-Lab** `poc/props/`: Baum, Zaun, Mauer, Torhaus als einfache

  Blender-Boxen durch dieselbe ID-/Normalen-/Index-Painter-Pipeline.

  Materialmuster: Holzmaserung/Planken, Baumrinde, Steinmauerwerk,

  Laubcluster; 4 Props × 4 Rotationen, 100 % Maske, Schnee auf

  Oberseiten; Selbsttest 5/5, `PROPS_PREVIEW_OK`. Bilder:

  `poc/props/shots/props_summer6.png`, `props_snow7.png`. Der Baum ist ein

  bewusster Topiary-Boxbeweis, noch keine finalen Kronen-Varianten.

- **Offen:** 6×6-Haus-Painter und Sprite-Assembly, echte Zaun-/Mauer-

  Sockets und Tor-Öffnung, Wassermühle/Türme/Windmühle. Vertrag:

  `v4-assets.md`. City-Plan-Dichte (C2/C3) und ISO-Übersetzung nach

  Layout-Freigabe.



## Nicht tun



- Kein V4-Spielcode vor M2.

- Kein Render-Downsampling als Endart (D4-011).

- Keine neue Generatorvariante neben der bestehenden (D4-015).

- Keine neuen Dokumente ohne Entscheidung; dieses Set bleibt die Quelle.

- **2:1-ISO ist bindend (D4-028); Kabinett ist nur historische Referenz.**



