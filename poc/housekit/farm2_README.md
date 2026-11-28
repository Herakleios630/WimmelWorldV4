# Farm2 ISO

Kleine Reetdach-Farmfamilie, unabhaengig von der alten Farm-Pipeline.

## Dateien

- `blockout/build_farm2_iso.py` — Blender-ID-Render, 4 Rotationen, Meta.
- `blockout/embed_farm2_iso.py` — Bake nach `blockout/farm2_iso_data.js`.
- `paint_farm2_iso.js` — Materialien, Reet-Straengen, Varianten, Fenster/Tuer.
- `iso_farm2.html` — Viewer, Selbsttest, Screenshot-Modus.
- `ephem.js` — gemeinsame Ephemeride (Muenster 51,96 N) fuer die Asset-Labs.

## Assets

| Key | Footprint | Geschosse | Form |
|---|---|---|---|
| hut | 3x4 | 1 | Kate, Reet, Tuer, Fenster, Kamin |
| farmhouse_s | 4x6 | 2 | EG Stein / OG Fachwerk, Reet, Kamin |
| barn_s | 4x6 | 1.5 | Scheunentor, Heu, Holzbohlen/Steinsockel |
| stable | 4x6 | 1 | offene Pfosten, Krippe/Heu, kein Rauch |
| farmhouse_l | 5x8 | 2 | grosses Bauernhaus, EG Stein/OG Fachwerk |
| barn_l | 5x8 | 1.5 | Scheunentor, Seitentuer, Heu, kein Rauch |
| longhouse | 5x9 | 2 | Wohnhaus+Stall unter einem Reetdach |
| farm_L | 9x9 | 2 | Haus+Scheune im 90-Grad-Winkel, Hof |
| farm_U | 10x10 | 2 | Haus+Scheune+Stall um einen Hof |

## IDs

Flächen: Holz 1, Stein 3, Metall 4, Boden 20, Tuer 37, Scheunentor 40,
Heu 41, Reet 43. Reet nutzt lokale Rampen im Painter; `palettes.js`
bleibt unveraendert.

## Reet

Varianten `thatch=fresh|aged|old` (beige/gold, graubraun, dunkelgrau/braun)
sind im Meta und in der UI waehlbar. Die Halme laufen als 1-px-Straengen
von First zu Traufe, mit Welligkeit, Lagen-Ueberlapp, ca. 0,3 m dicker
ausgefranster Traufe und runder Firstkappe. Das Muster ist je Asset seedbar.

Giebel und Dach sind gekoppelt: Giebelschraege = Dachschraege, Apex =
Firsthoehe, Giebelbasis schliesst den Wandkopf, Bargeboards decken die
Dachkante an beiden Giebeln. Kein Spalt/Versatz an Giebel oder Traufe.

Schnee liegt nur auf ID 20 (Boden) und ID 43 mit nz > 0,2 (Reetdach,
Traufenoberkante, First); die Normale wird fuer die Schneeprobe angehoben,
mit Dither. Vertikale Traufenfaschen, Wandkoepfe, Tueren, Tore, Heu und
Holzteile bleiben schneefrei. Die Traufe sitzt ueber der Wandkante und
deckt sie mit einer vertikalen Faschenkante ab. Licht/Normal-Map bleiben
unveraendert.

## Fenster

Kleine Oeffnungen mit 12x8 px (ca. 0,67 x 0,89 m), Holzrahmen, kein Glas.
Zwei Fenster je Front bei 0,30/0,70 der Fassade (Rand >= 0,8 m), eines
zentriert; Front/Rueck gleich. Sommer: dunkler/offener Innenraum. Winter
(`snow=1`): mit Stroh/Heu zugestopft, grob und ausgefranst. Nachts leuchten
Sommerfenster warm, Strohfenster gedaempft warm, ohne Glasreflex. Scheune
und Stall bleiben ohne Strohfenster.

## Pipeline

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" --background --python poc/housekit/blockout/build_farm2_iso.py
python poc/housekit/blockout/embed_farm2_iso.py
```

## Selbsttest

```powershell
chrome --headless=new --disable-gpu --virtual-time-budget=20000 --dump-dom "file:///C:/coding/WimmelWorld/poc/housekit/iso_farm2.html?selftest=1"
```

Erwartet: 24 PASS und `FARM2_ISO_OK`.

## Screenshots

`shots/farm2_hut.png`, `farm2_house.png`, `farm2_barn.png`,
`farm2_stable.png`, `farm2_snow.png`, `farm2_night.png`,
`farm2_thatch_fresh.png`, `farm2_thatch_aged.png`, `farm2_thatch_old.png`,
`farm2_thatch_snow.png`, `farm2_thatch_zoom.png`, `farm2_window_zoom.png`,
`farm2_snow_night.png`, `farm2_sliver_fix.png`, `farm2_roof_fix.png`,
`farm2_roof_fix_zoom.png`, `farm2_L.png`, `farm2_U.png`,
`farm2_L_zoom.png`, `farm2_U_zoom.png`, `farm2_large_snow.png`,
`farm2_large_night.png`, `farm2_farmhouse_l.png`, `farm2_barn_l.png`,
`farm2_longhouse.png`.
`housekit_normal.png` — RGB-Normal-View aus `iso_l.html` (4×, Rauch aus).
