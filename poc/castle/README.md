# A2 Burg-ISO

Eigenstaendiges Burg-POC auf der housekit-Pipeline. Die Kurtine wird spaeter
aus den bestehenden Stadtmauer-/Turm-Modulen (`poc/props`) zusammengesetzt;
hier entstehen nur die neuen Burgteile.

## Dateien

- `blockout/build_castle_iso.py` — Blender-ID-Render, 4 Rotationen, Meta.
- `blockout/embed_castle_iso.py` — Bake nach `blockout/castle_iso_data.js`.
- `paint_castle_iso.js` — Stein/Schiefer, Fenster, Tore, Fahnen, Schnee.
- `iso_castle.html` — Lab mit Bauwerk/Rotation/Palette/Schnee/Zoom/Masken,
  Tageszeit/Jahrestag (`?time=`, `?doy=`), `?normalView=1` (RGB-Normalen
  mit Face-ID-Labels/Kanten) und `?masks=1`.
- `shots/` — Tag/Nacht plus Bauwerk-Screenshots.

## Assets

| Key | Footprint | Hoehe | Form | Mauer-Sockets |
|---|---|---|---|---|
| `keep` | 5×5 | 14,5 m | offen, Wehrgang, 20 Zinnen, 4 Ecktuerme | 4 auf 4,8 m |
| `keep_roof` | 5×5 | 15,0 m | Schieferpyramide, Ecktuerme, Kamin | 4 auf 4,8 m |
| `palas` | 8×12 | 13,2 m | Satteldach, Fenster, Portal, Strebepfeiler | 4 auf 4,8 m |
| `gatehouse` | 4×2 | 7,95 m | Bogen 2,0×3,2 m, Zugbruecke, Portcullis | 2 auf 4,8 m |
| `chapel` | 3×4 | 10,0 m | kleines Schiff, Dachreiter, Kreuz | 4 auf 4,8 m |
| `well_court` | 2×2 | 3,1 m | Steinbecken, Wasser, Rad, Dach | — |
| `flag` | 1×1 | 6,33 m | Mast, Tuch, Metallspitze | — |
| `flag_long` | 1×1 | 6,73 m | langer Wimpel | — |

Alle Footprints sind im Meta als `spec.footprint` hinterlegt und werden im
Selbsttest gegen `audit.size` geprueft. Bei 90°/270° tauschen x/y wie bei
jeder Rotation; der Test vergleicht deshalb die rotierte Footprint-Form.

## Mauer-Anschluss 4,8 m

`meta.walls.attach_height = 4.8`, Raster 1,0 m. Die Sockets liegen auf den
Seitenkanten bei `z = 4,8`:

- Keep 5×5: `(±2,5, 0)` und `(0, ±2,5)`.
- Palas 8×12: `(±4,0, 0)` und `(0, ±6,0)`.
- Torhaus 4×2: `(±2,0, 0)`; die Kurtine laeuft in y-Richtung an.
- Kapelle 3×4: `(±1,5, 0)` und `(0, ±2,0)`.

Die bestehenden `city_wall`-Module haben ihre Sockets auf der Modulkante
`±0,5`. Ein Modul schliesst mit seinem Rand an die Burgkante an; der
Modulmittelpunkt liegt damit eine halbe Kachel ausserhalb der Burgseite.
Die Sockets sind als `socket_points` und `socket_vertices_px` im Meta
enthalten; der Selbsttest prueft `z = 4,8` und die Seitenkanten.

## IDs

1 Holz · 3 Stein · 4 Metall · 8 Wehrgang · 9 Tuch · 11 Wasser ·
13 Schlitz · 14 Fenster · 15 Schiefer.

Schiefer nutzt die Metall-Rampe der Palette, damit er unabhaengig von den
Dachziegel-Paletten grau bleibt. Fenster und Schlitze liegen auf der
Outline-Rampe und bleiben auch im Schnee dunkel.

## Zugbruecke / Portcullis

Die Zugbruecke ist hochgezogen (geschlossen) und bleibt innerhalb des
4×2-Footprints. Das Portcullis sitzt davor im Bogen. In 0°/270° verdeckt
der nahe Seitenpier den Bogen in der 2:1-ISO-Projektion; in 90°/180° sind
Zugbruecke und Gitter sichtbar. Der Selbsttest fordert Sichtbarkeit in
mindestens einer Rotation; `castle_gate.png` nutzt 90°.

## Pipeline

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" --background --factory-startup --python poc/castle/blockout/build_castle_iso.py
python poc/castle/blockout/embed_castle_iso.py
```

## Selbsttest

```powershell
chrome --headless=new --disable-gpu --virtual-time-budget=60000 --dump-dom "file:///C:/coding/WimmelWorld/poc/castle/iso_castle.html?selftest=1"
```

Erwartet: 24 PASS und `CASTLE_ISO_OK`. Geprueft werden Masken, Normalen,
Footprints, Keep offen/Dach, Palas, Torhaus mit Zugbruecke/Portcullis,
Kapelle, Brunnen, Fahnen, 4 Rotationen, Schnee, Determinismus, der
4,8-m-Maueranschluss, Tag/Nacht-Differenz ueber Sonne/Mond, RGB-Normal-View
sowie der Detail-/AO-Pass.

Detail-/AO-Pass: Sockel/Plinthe, Eckquader, Gurt-/Kranzgesims, Fenster-
gewaende/Sohlbank/Sturz, Balkenkoepfe/Maueranker, Konsolen, Traufe,
Basis-/Nordmoos, Efeu, Risse, Wasser-/Russraender und Kontaktschatten.
Nur bestehende Materialbaender; Per-Face-Licht, Cache, Normal-View,
Tag/Nacht und Schnee bleiben erhalten.

## Screenshots

`shots/castle_day.png` (Keep 180°, 12 h), `shots/castle_night.png`
(Keep 180°, 22 h), `shots/castle_detail.png` (Palas 180°, Zoom 2, 12 h),
`shots/castle_normal.png` (Keep 180°, Normal-View),
`castle_keep.png` (180°), `castle_palas.png` (180°),
`castle_gate.png` (90°), `castle_chapel.png` (180°),
`castle_well.png` (0°), `castle_snow.png` (0°, Schnee).

## Performance

Headless Chrome, 1500x950, Keep 172x215 px, Hero-Flaeche 900x720 (Zoom 3:
2700x2160), gleiche Palette/Schnee/Seed. Vorher wurde pro Pixel beleuchtet und
jeder Slider-Schritt baute das komplette Grid neu. Nachher beleuchtet
`HK.ephem.litRGBAFaces` pro Face, Lit-RGBA liegt je Sprite in einem
0,25-h-Cache, Offscreen-Canvas + Dirty-Flag und 40-ms-Throttle verhindern
Mehrfacharbeit, `IntersectionObserver` rendert nur sichtbare Karten.

| Messung | Vorher | Nachher |
|---|---|---|
| Lit je Keep (172x215) | 0,88 ms | 0,22-0,34 ms |
| Grid-Neuaufbau Zoom 1 | 392-467 ms | 1,1-2,6 ms |
| Grid-Neuaufbau Zoom 3 | 398-448 ms | 1,2-3,4 ms |
| Sichtbarer Render-Pass Zoom 1 (516x645) | im Neuaufbau | 1,2-1,4 ms |
| Sichtbarer Render-Pass Zoom 3 (1720x2150) | im Neuaufbau | 1,7-2,3 ms |
| Slider 0..24 h, 25 Schritte | 11.804 ms | 36-50 ms synchron |
| Slider je Schritt | 472 ms | 1,45-2,0 ms |

Die Grid-Zeiten nachher sind der synchrone Aufbau; Pixel-Rendering laeuft im
40-ms-Takt und nur fuer sichtbare Karten. Die reine Event-Verarbeitung der
25 Slider-Schritte (State, URL, Dirty-Flag) dauert 3-11 ms.

## Grenzen

Keine Aenderungen an anderen POCs oder Docs. Keine Kurtine, keine
Stadtmauer-Duplikate; die bestehenden Module bleiben die Quelle fuer die
spaetere Zusammensetzung. Neue Dateien sind UTF-8 ohne BOM und ohne
Kommentare.

## Normal-Audit

Pyramiden- und Giebelnormalen (ID15) waren fest auf 45° gesetzt. Jetzt aus
Firsthoehe/Halbbreite berechnet: Keep-Dach 0,693, Kapelle 0,600/0,371,
Palas 0,707. Neubake aenderte ausschliesslich ID15-Normalen; Masken/Polygone/
Depth blieben identisch. Keep (offen) und Torhaus (Bogen) sind als offene
Innenflaechen im Audit ausgenommen.
Shots: `shots/castle_normal_audit.png`, `shots/castle_pyramid_fix.png`.
