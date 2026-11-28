# V4 Church-Lab (POC)

Eigenständiger Asset-POC für Sakralbauten aus derselben 2:1-ISO-Pipeline wie
`housekit` und `props`: Low-Poly-Körper → projizierte Face-IDs →
Blender-ID-Render → `faces_px`/Normalen → Index-Painter. Kein LOD, keine
Sichtbarkeitsfilter, keine Sonderpfade.

## Start

```powershell
python -m http.server 8771 --bind 127.0.0.1 --directory poc
```

```
http://127.0.0.1:8771/church/iso_church.html
```

- `?selftest=1` — Selbsttest, Banner `CHURCH_ISO_OK`
- `?snow=1` — Schnee
- `?normal=1` — RGB-Normalen plus Face-ID-Labels und sichtbare Face-Kanten
- `?time=12&doy=172` — Ephemeride, Schatten-Shading
- `?palette=p02` — Palette
- `?seed=7` — deterministische Muster Variation
- `?zoom=1|2|3` — Detailansicht
- `?masks=1` — Roh-IDs statt Painter
- `?shot=chapel|parish|town|cathedral|cathedral_front|cathedral_tower|monastery|snow|normal|apse|entrance|temple|tower|dusk` —
  Screenshot-Fokus

## Bauwerke

| Asset | Footprint | Körper | Besonderheit |
|---|---|---|---|
| `church_chapel` | 3×6 | 4,0 m / First 6,0 m | Glockengiebel, Apsis |
| `church_parish` | 5×10 | 5,2 m / First 7,6 m | Turm 3×3, Spitze, Portal |
| `church_town` | 7×14 | 6,0 m / First 9,0 m | Turm 3×3, Spitze, Strebepfeiler |
| `church_cathedral` | 12×24 | 8,0 m / First 12,0 m, 27,3 m | 5 Geschosse, zwei Türme 3×3 und 19 m, zwei Spitzen, Rosette, zurückgesetzte Westfront |
| `church_monastery` | 12×16 | 5,0 m / First 7,5 m | Kreuzgang, Garten, Brunnen, Turm |
| `temple` | 6×10 | 4,8 m / First 8,0 m | Säulen, Stufen, Goldfinial |
| `shrine` | 2×3 | 2,4 m | offener Schrein, Goldfinial |

Die Türme stehen vollständig im jeweiligen Footprint; die Kirchenteile
bleiben innerhalb der exakten Außenkante. Die Westfront der Kathedrale
trägt die Rosette zwischen den beiden Türmen oberhalb des Portals. Die
Apsis sitzt am Ostende außerhalb des Schiffs, mit eigenem Kegeldach und
Anschluss an die Rückwand; das Nave-Dach endet davor und überlappt nicht.
Beim Tempel sitzt die Tür an der Cella, nicht am äußeren Portikus. Eckige
Türme tragen einen umlaufenden Parapetkranz; der Kegel steht mit voller
Turmbreite auf der Krone statt eingerückt darin.

Fenster: Das unterste Geschoss bleibt fensterlos (nur die Kapelle hat
eine Ausnahme). Bei zwei Geschossen sitzt die Fensterreihe im oberen
Geschoss; ab drei Geschossen laufen hohe, spitz zulaufende Fenster über
die oberen beiden Geschosse. Die Pfarrkirche hat fünf Fenster je
Längsseite. Die Kathedrale hat fünf Geschosse, höhere Türme und eine um
0,35 m zurückgesetzte Westfront; die Fronttürme stehen davor, Tür und
Rosette liegen in der zurückgesetzten Ebene.

## Gemeinsame Bauteile

| Asset | Footprint | Form |
|---|---|---|
| `nave_bay` | 5×5 | Schiff-Joch, Fenster, Strebepfeiler |
| `tower` | 3×3 | Turm, Belfried, Zinnen |
| `spire` | 3×3 | Schiefer-Spitze, Metallkreuz |
| `portal` | 2×1 | Portal, Bogen, Holztür |
| `apse` | 3×2 | Apsis, Schieferkegel |
| `buttress` | 0.9×1.2 | gestufter Strebepfeiler |

Tempel und Schrein verwenden dieselben Bauteile; nur Dach, Portal und
Finial wechseln. Die Nation/Glaube-Auswahl kann daraus Kirche, Tempel oder
Schrein wählen.

## Pipeline

```powershell
blender.exe -b --factory-startup -P blockout/build_church_iso.py -- `
  --out blockout/proj
python blockout/embed_church_iso.py
```

- 1 Tile = 1 m, `MARGIN=6`, `tile_w=32`, `tile_h=16`,
  `height_px_per_unit=9`.
- Vier Rotationen `0/90/180/270`, orthographisch, Emission-IDs, EXR,
  `raw.bin` + `meta.json` + `index.json`.
- `faces_px`, `faces_depth`, `faces_vdepth`, `faces_normal`, `faces_uv`
  pro Rotation. Normalen werden aus dem Face-Winding berechnet und über
  den lokalen Körper-/Innenreferenzpunkt ausgerichtet; Winding und Normale
  sind immer konsistent.
- `audit` mit Bounding-Box, Footprint, Höhe, Face-Zählern, Kegel-Normalen,
  Sliver-Check, `normal_mismatch`, `roof_down`, `door_tilt`,
  `window_tilt`, Apsis-Bounds/-Normale, Threshold-Normale, Tür- und
  Turmspitzen-Bounds, Kronen-Face-Zähler, Fenster-Bounds/-Öffnungen/
  Strebenabstand, Rosetten-Y sowie sichtbaren Backface-, Floor-, Door-
  und Apsis-Pixeln; `spec` mit Footprint, Geschossen, Türmen, Spitzen
  und Glaube.
- Inkrementell: `--only church_cathedral,church_town`.
- `church_iso_data.js` enthält Meta + top-down gedrehte Masken als
  Base64; die Datei wird beim Laden einmal dekodiert.

## Painter

`paint_church_iso.js` ist eigenständig (eigene Bänder, Paletten, LUT,
Masken-Dekoder). Materialien:

- Stein: Ashlar mit Lagen, Fugen, drei Tonstufen und Kantenlicht.
- Heller Stein: Platten/Sockel für Türme, Portale und Kreuzgang.
- Schiefer: Reihen, Fugen, drei Tonstufen; Schnee nur auf Oberseiten.
- Glas: kleine Fenster mit Bleiruten; Rosette separat mit Ringen/Speichen.
- Holz: Portalflügel; Metall: Kreuze, Knäufe, Finiale.
- Laub/Wasser: Klostergarten und Brunnen.

Der Painter rastert die Face-Polygone einmal pro Ansicht in Normalen- und
UV-Puffer. Er nutzt per-Pixel-Depth aus `faces_vdepth`, schreibt nur
Flächen der in der Rohmaske sichtbaren ID und füllt verbleibende
Silhouetten-Randpixel aus dem Nachbarn. Dadurch können keine verdeckten
Rückseiten oder falschen Wandnormalen durchscheinen. Die UVs kommen aus
dem Bake (`faces_uv`) in echten Oberflächenkoordinaten: Stein/Schiefer mit
horizontalen Lagen, Schiefer entlang Traufe/First, Kegel nach Meridian und
Ring. Dadurch bleiben Fugen über Wände, Giebel und Dachkanten hinweg
ausgerichtet. Die Glasflächen sind einzelne, wandbündige Panele; die
Fensterregel erzeugt je nach Geschosszahl eine obere Reihe oder hohe
spitze Fenster über die oberen zwei Geschosse. Der Abstand zu den
Strebepfeilern wird beim Setzen geprüft; die Pfarrkirche erhält fünf
Fenster je Längsseite, die Kathedrale fünf Geschosse. Das bleibt
deterministisch. Seed verschiebt nur die Muster, nie Geometrie, Masken
oder Events.

Licht: `sunFor(time, doy)` liefert die Ephemeride, `lightRGBA` schattiert
jede Fläche über `N·L` mit Sonne, Mond und Ambient; Glas und Rosette
glühen in der Dämmerung. `normal=1` zeigt die Roh-Normalen als RGB,
zusätzlich Face-ID-Labels je sichtbarer ID und Face-Kanten nur auf
sichtbaren Flächen.

Schnee: `nz > 0.36`, weiche Dither-Deckung, Schiefer fast vollständig
gedeckt, keine künstliche Geometrie. `?snow=1` verändert jede der 52
Ansichten.

## Selbsttest

`?selftest=1` prüft 27 Gruppen über 13 Assets × 4 Rotationen:

- Masken: 100 % Deckung, keine `bad_alpha`/`bad_id`, keine
  Silhouetten-Löcher (eingeschlossene Transparenz wird im Bake gefüllt).
- Normalen und `faces_px` für jede genutzte ID.
- Footprints exakt (auch gespiegelt bei 90°/270°).
- Türme/Spitzen: Anzahl, Lage im Footprint, Höhe, Schiefer + Metall.
- Kathedrale: zwei Türme und Rosette.
- Vier Rotationen vorhanden, Breite konsistent, erwartete
  Unterscheidbarkeit.
- Schnee verändert alle Ansichten, nur Oberseiten, keine flachen Treffer.
- Determinismus: zweiter Painter-Lauf identischer Hash; Seed variiert.
- Kloster: Kreuzgang, Garten, Wasser, heller Stein.
- Tempel/Schrein aus demselben Baukasten.
- Alle sechs Bauteile vorhanden.
- Rohmasken und IDs vollständig.
- Fenster je Geschoss: unterstes Geschoss ohne Fenster (Kapelle
  ausgenommen), obere Reihe bei zwei Geschossen, hohe Fenster über die
  oberen beiden Geschosse ab drei Geschossen; Kapelle 1, Pfarr-/Stadtkirche
  2, Kathedrale 5 Geschosse.
- Fenster ohne Streben: Fenster bleiben innerhalb der Wand und mit
  positivem Abstand zu den Strebepfeilern.
- Pfarrkirche mehr Fenster: mindestens zehn Öffnungen, mehr als die
  Kapelle.
- Kathedrale 5 Geschosse/Turmfront: fünf Geschosse, Türme 19 m + 7,5 m
  Spitze, 27,3 m Gesamthöhe; Türme stehen vor der zurückgesetzten Front,
  Tür und Rosette in derselben zurückgesetzten Ebene.
- Kegel-Normale: alle Kegel-/Pyramidendreiecke zeigen nach außen, keine
  Nullflächen oder Sliver.
- Textur-Umlauf: `faces_uv` vollständig und endlich; jede Kegelbasis
  umläuft 360°.
- Normalen aus Geometrie: gespeicherte Normale == Face-Winding, kein
  Mismatch.
- Boden/Dach/Tür/Fenster: Dächer nach oben, Türen vertikal, Fenster nur in
  Wänden, Threshold-Oberseite nach oben, Eingangsboden und Tür sichtbar.
- Apsis außen: eigenes Dach, `apse_bad=0`, erreicht das Ostende des
  Footprints, kein eingebettetes Modell.
- Keine Durchsicht: kein 5×5-Backface-Block, keine maskierten Pixel ohne
  Geometrie nach dem Rand-Fill.
- Tempel-Tür: Türmitte liegt an der Cella-Front, nicht am äußeren
  Portikus.
- Turm-Dach/Parapet: Spitzengrund erreicht die Turmkörperbreite,
  Parapetkranz vorhanden; der Glockenturm-Bauteil behält seinen
  Zinnenkranz.

Ergebnis: `CHURCH_ISO_OK 27/27`.

## Screenshots

`shots/church_chapel.png`, `shots/church_parish.png`,
`shots/church_town.png`, `shots/church_cathedral.png`,
`shots/church_cathedral_front.png`, `shots/church_cathedral_tower.png`,
`shots/church_monastery.png`, `shots/church_snow.png`,
`shots/church_normal.png`, `shots/church_apse.png`,
`shots/church_entrance.png`, `shots/church_temple.png`,
`shots/church_tower.png`, `shots/church_dusk.png`,
`shots/church_selftest.png`.

Die Bauwerks-Shots zeigen jeweils Hero-Ansicht plus vier Rotationen.
`church_normal.png` zeigt RGB-Normalen mit Face-IDs, `church_parish.png`
die obere Fensterreihe, `church_apse.png` die Pfarrkirchen-Apsis am
Ostende, `church_cathedral.png` die hohen Fenster und die Turmfront,
`church_cathedral_front.png` die zurückgesetzte Westfront mit
vortretenden Türmen, `church_cathedral_tower.png` die erhöhten Türme,
`church_entrance.png` das Portal, `church_temple.png` die Tempeltür an der
Cella hinter dem Portikus, `church_tower.png` den Zinnen-/Parapetkranz,
`church_snow.png` die geschlossene Schneedecke, `church_dusk.png` die
Kathedrale um 20:00 und `church_selftest.png` den Banner
`CHURCH_ISO_OK 27/27`. Stand 2026-11-26.

## Offene Punkte

- Platzierung, Kollision, Friedhof und Instancing sind nicht Teil dieses
  POC.
- Die Rosette ist ein verglastes ID-Fenster mit Steinring und
  Kreuzbalken; echte Maßwerk-Geometrie und Innenraum folgen erst mit dem
  Stadt-POC.
- Weitere Glaubensstile können später nur über Portal/Dach/Finial und
  Palette ergänzt werden.
