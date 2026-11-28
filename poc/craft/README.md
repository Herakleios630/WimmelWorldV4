# Craft-POC · L-Haus A5

Der Craft-POC nutzt jetzt das urspruengliche ISO-L-Haus aus
`poc/housekit/` als Basis: Hauptfluegel 6x3 mit zwei Geschossen,
Ladenfluegel 3x3 mit einem Geschoss, freier Hof 3x3. Der Footprint
bleibt 6x6. Waende, Daecher, Giebel und die Ladenfront sind unveraendert
uebernommen; getauscht werden nur die Hof-Props, das Schild und die
Berufs-Palette.

## Inhalt

- 10 Berufe: Schmiede, Baeckerei, Weberei, Brauerei, Boettcherei,
  Tischlerei, Gerberei, Toepferei, Metzgerei und Fisch, Apotheke und
  Schreiber.
- Hof-Props je Beruf, darunter Esse/Amboss/Kohle, Ofen, Webstuhl,
  Faesser, Gerbergruben, Block und Trockengestelle.
- Schild am Laden mit Berufs-Glyphe und eigener Randfarbe.
- Tuer zur Strasse am Laden und Tueren zum Hof an Laden und Hauptfluegel.
- Vier Rotationen, Bauweisen Fachwerk/Stein/Holz/Gemischt, 12
  Paletten, Tageszeit und Jahrestag, Normal-View, Schnee.
- Feuer, Glut, Funken, Flackern und Licht wie im ISO-L-Haus:
  Esse/Ofen/Kiln bei Schmiede, Baeckerei und Toepferei, Dampf an der
  Brauerei, Schornsteinrauch an jedem Haus. Die Effekte sind
  deterministisch aus Phase und Seed berechnet, ohne Physik.

## Bedienung

`iso_craft.html` im Browser oeffnen. Der Selbsttest laeuft mit
`?selftest=1` oder ueber den Button. Er prueft L-Haus-Shell, Hof und
Props je Beruf, Tueren/Schild, vier Rotationen, Normalen, Schnee,
Tag/Nacht, Paletten und Determinismus, zusaetzlich Feuer-Pixel,
Feuer-/Rauch-Animation, Rauchfarbe Tag/Nacht, Schornsteinrauch und die
Schalter je Beruf. Erfolg: Banner `CRAFT_ISO_OK`.

Die Effekte sind pro Beruf im UI und per Query schaltbar:
`fire=0|1`, `smoke=0|1`, `sparks=0|1`, `animate=0|1`.
Fuer statische Screenshots wird `phase` fest gesetzt.

`shot_craft.html` erzeugt einzelne Ansichten ueber Query-Parameter:

- `trade=smithy|bakery|weaving|brewery|cooper|carpentry|tannery|pottery|butcher|apothecary`
- `rot=0|90|180|270`
- `time=0..24`, `doy=1..365`
- `snow=1`, `normal=1`
- `style=fachwerk|stone|wood|mixed`
- `palette=p01..p12`
- `fire=0|1`, `smoke=0|1`, `sparks=0|1`, `phase=<sekunden>`
- `focus=fire` fuer den Feuer-Ausschnitt, `zoom=1..8`

## Pipeline

```
blender.exe -b --factory-startup -P build_craft_iso.py
python embed_craft_iso.py
python render_shots.py
```

`build_craft_iso.py` schreibt `proj/craft_iso/<trade>/<rot>/view.bin`
und `view.json` sowie `proj/craft_iso/index.json`.
`embed_craft_iso.py` erzeugt daraus `craft_iso_data.js`.
`render_shots.py` legt die Screenshots in `shots/` ab.

## Screenshots

`shots/craft_smithy.png`, `craft_bakery.png`, `craft_weaving.png`,
`craft_brewery.png`, `craft_tannery.png`, `craft_snow.png`,
`craft_normal.png`, `craft_night.png`, `craft_smithy_zoom.png`.

Das L-Haus in `poc/housekit/` bleibt unveraendert und dient nur als
geometrische und malerische Referenz.
