# Farmstead POC (A6, neue Pipeline)

Stand: 2026-11-26. `farm_L` und `farm_U` sind gebaut, gebacken und getestet.
Die alten `farm2`-L/U in `poc/housekit` bleiben unverändert; `housekit` wird
nur gelesen (Core, Paletten, Ephemeride).

## Dateien

- `blockout/build_farmstead_iso.py` — Blender-Blockout mit
  `poc/_pipeline/blockout.py`: Boxen, Wände, Giebel, Dächer, Türen, Heu,
  Kamin, Boden/Hof; Normalen aus dem jeweiligen Innenpunkt; `farm_L` und
  `farm_U`.
- `blockout/embed_farmstead_iso.py` — flippt die Rohmasken, schließt
  1-px-Rasterfugen an Dach/Giebel-Kanten und schreibt
  `farmstead_iso_data.js` (`window.HK_FARMSTEAD_ISO`).
- `farmstead_iso_data.js` — generierte Masken, Polygone, Tiefen, Normalen,
  Audit-Gruppen, Marker (UTF-8 ohne BOM).
- `paint_farmstead_iso.js` — Face-lokaler Painter, Fenster/Türen, Reetdach,
  Bargeboards, verdeckter Wandkopf, Hof, `HK.Pipe`-Licht/Schnee/Normal-View,
  `FARMSTEAD_ISO_OK`-Selbsttest für beide Assets.
- `iso_farmstead.html` — Preview mit Asset/Rotation/Palette/Seed/Zeit/Doy/
  Schnee/Normal-View/Masken/Zoom, PNG/Index-PNG/JSON und Shot-Modus.
- `shots/` — Screenshots.

## farm_L-Geometrie

- Site 9×9. Haus 4×6 West (`x 0..4`, `y 0..6`), First N-S, Giebel N/S.
- Scheune 4×6 Nord (`x 1..7`, `y 5..9`), First E-W, Giebel W/E.
- Hof 5×5 SO (`x 4..9`, `y 0..5`) plus östlicher Seitenhof 2×4
  (`x 7..9`, `y 5..9`); das Scheunentor im Ostgiebel (`x 7`) öffnet in
  den Seitenhof, das Hausportal in der Ostwand in den Haupthof.
- Überlappung Haus/Scheune 3×1; Dächer treffen als Kehle, ohne sichtbare
  Durchdringung. Hausfirst 7,765 m, Scheunenfirst 5,984 m.
- Heu im Ostgiebel über dem 2,8×3,2-m-Tor, Unterkante 3,7 m, Oberkante
  4,4 m, unter der Dachkante (5,27 m). Kamin auf dem Hausdach.
- Türen sind eigene Faces (IDs 4/5), keine Wandnormal-Übernahme; Boden/Hof
  `nz=+1`; Wände außen; Dächer up; keine Sliver/Löcher.

## farm_U-Geometrie

- Site 10×10. Haus 4×6 West (`x 0..4`, `y 0..6`), First N-S, Giebel N/S,
  Traufe 4,8 m, 56°, First 7,765 m.
- Scheune 10×5 Nord (`x 0..10`, `y 5..10`), First E-W, Giebel W/E,
  Traufe 3,6 m, 50°, First 6,579 m.
- Stall 2×6 Ost (`x 8..10`, `y 0..6`), First N-S, Giebel N/S,
  Traufe 2,8 m, 50°, First 3,992 m.
- Hof 4×5 (`x 4..8`, `y 0..5`), offen nach Süden; drei Türen zum Hof:
  Hausportal in `x=4`, Scheunentor in `y=5`, Stalltür in `x=8` (IDs 4/5/8).
- Überlappungen Haus/Scheune 4×1 und Stall/Scheune 2×1; beide Dachecken
  treffen als Kehle, der Stallfirst taucht unter die Scheunenfläche.
- Heu im Ostgiebel der Scheune (`x=10`, `y 8,0..9,2`, `z 3,8..4,4`,
  Unterkante unter der Dachkante 4,55 m); Kamin auf dem Hausdach.
- Türen eigene Faces, Boden/Hof up, Dächer up, Wände außen; keine
  Sliver/Durchsicht; 4 Rotationen aus der Geometrie.

## Bauen und Testen

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" -b `
  --factory-startup -P blockout/build_farmstead_iso.py -- `
  --asset farm_L --out blockout/proj
& "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" -b `
  --factory-startup -P blockout/build_farmstead_iso.py -- `
  --asset farm_U --out blockout/proj
python blockout/embed_farmstead_iso.py
```

`iso_farmstead.html` öffnen; der Selbsttest läuft automatisch für das
gewählte Asset und endet mit `FARMSTEAD_ISO_OK`. `farm_L` hat 17 Checks,
`farm_U` 20 (17 Basis + U-Footprint/Hof, drei Flügel/Türen, beide
Dachecken). Geprüft: 4 Rotationen, Masken/Löcher, `auditNormals`,
Footprint, Dach-/Giebelneigung inkl. echter Normalen, Dachdeckung,
Heu/Tor/Dach, Türen distinct, Hof frei, Rotation-Hashes, Schnee nur up,
Normal-View, Determinismus, Palette/Seed, 100 % Maskendeckung,
Performance.

Screenshots (headless Chrome, Shot-Modus, `farm_U` mit `rot=90&zoom=3`):

```powershell
chrome --headless=new --allow-file-access-from-files --hide-scrollbars `
  --force-device-scale-factor=1 --window-size=1236,744 `
  --screenshot=shots/farmstead_U.png `
  "file:///.../iso_farmstead.html?shot=1&asset=farm_U&rot=90&zoom=3&mode=color"
```

Varianten: `farmstead_U_zoom.png` (`zoom=5`, 2060×1240),
`farmstead_U_snow.png` (`mode=snow&snow=1`), `farmstead_U_normal.png`
(`mode=normal`).

## Nächster Schritt

`farm_U` ist abgeschlossen; offen bleiben nur Viewer-/Szenenintegration und
die gemeinsame Trim-/Decal-Bibliothek.
