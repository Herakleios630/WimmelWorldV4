# V4 Nature-Lab (POC)

Roadmap P1: neues Asset-POC `poc/nature/` parallel zu `poc/props/`.
Gleiche Pipeline: Low-Poly-Koerper → projizierte Face-IDs → Blender-ID-Render →
`faces_px`/Normalen → Index-Painter. 1 Tile = 1 m, 2:1-ISO, vier Rotationen,
Schnee auf Oberseiten, Kontur, deterministisch. Keine Animation, kein LOD.

## Start

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

```
http://127.0.0.1:8768/nature/iso_nature.html
```

- `?snow=1` — Schnee
- `?time=0..24` / `?doy=1..365` — Ephemeride Muenster 51,96 N
- `?normalView=1` — RGB-Normalen mit Face-ID-Labels/Kanten
- `?selftest=1` — Selbsttest (11 Checks, 76 Ansichten)
- `?zoom=1|2|3` — Detailansicht
- `?palette=p03` — andere Palette
- `?mask=1` — Face-IDs
- `?shot=animals|vegetation|boat|snow|zoom` — Screenshot-Fokus
- `?asset=horse&rot=0` — einzelnes Asset / einzelne Rotation

## Assets

| Gruppe | Asset | Footprint | Hoehe | Form |
|---|---|---|---|---|
| Tiere | `horse` | 1×1 | 1,62 m | Koerper, Hals, Kopf, Maehne, Schweif |
| Tiere | `ox` | 1×1 | 1,28 m | massiger Koerper, Hoerner, Nacken |
| Tiere | `cow` | 1×1 | 1,26 m | Koerper, Hoerner, Schwanz |
| Tiere | `pig` | 1×1 | 0,62 m | runder Koerper, Schnauze, Ohren |
| Tiere | `sheep` | 1×1 | 0,84 m | weiche Wolle, dunkler Kopf/Beine |
| Tiere | `chicken` | 1×1 | 0,60 m | Koerper, Kamm, Schnabel, Schwanzfedern |
| Tiere | `dog` | 1×1 | 0,64 m | Koerper, Schnauze, Ohren, Rute |
| Tiere | `cat` | 1×1 | 0,44 m | kleiner Koerper, Ohren, Schwanz |
| Tiere | `bird` | 1×1 | 0,30 m | winziger Vogel mit Fluegeln |
| Vegetation | `bush` | 1×1 | 0,85 m | Laubkugeln, Stamm |
| Vegetation | `hedge` | 2×1 | 0,98 m | geschlossene Hecke mit Buckeln |
| Vegetation | `stump` | 1×1 | 0,42 m | Stumpf, Wurzeln, Splitter |
| Vegetation | `woodpile` | 1×1 | 0,56 m | gestapelte Rundhoelzer |
| Vegetation | `fruit_tree` | 1×1 | 1,72 m | Stamm, Krone, rote Fruechte |
| Vegetation | `field_bed` | 2×1 | 0,46 m | Erde, Furchen, Reihen |
| Vegetation | `veg_bed` | 1×1 | 0,40 m | Erde, Kohlkoepfe, Stroh |
| Boot | `boat` | 2×1 | 0,48 m | spitzer Kahn, Boden, Ruderbank, Riemen |
| Ruine | `ruin` | 2×2 | 2,10 m | gebrochene Steinmauern, Schutt |
| Geruest | `scaffold` | 2×2 | 2,30 m | Pfosten, Riegel, Diagonalen, Leiter |

## IDs und Materialien

| ID | Material | Painter |
|---|---|---|
| 1 | Holz | Planken, Maserung, Hirnholz |
| 2 | Laub | Cluster dunkel/hell |
| 3 | Stein | Bruchstein, Ashlar fuer Ruine |
| 7 | helles Laub | helle Cluster |
| 9 | Stoff | Wolle (Schaf), Kamm (Huhn), Stoff |
| 10 | Heu/Stroh | Halme, Schnabel, Beine |
| 11 | Wasser | Rippen (Reserve) |
| 14 | Fell | kurze Striche, Kuheflecken, Katzenstreifen |
| 15 | Federn | Schuppenreihen, Fluegelkanten |
| 16 | Erde | Beetfuellung, Furchen |

Die neuen IDs 14/15 liegen ausserhalb der Housekit-Baender. Der Painter
erweitert die LUT lokal um Fell, Federn, Wolle und Haut; die Grundtoene
werden aus der aktiven Palette abgeleitet. `poc/housekit/` bleibt unveraendert.

## Bake

```powershell
blender.exe -b --factory-startup -P build_nature_iso.py -- `
  --out "C:\coding\WimmelWorld\poc\nature\proj"
python embed_nature_iso.py
```

- `build_nature_iso.py` erzeugt `proj/<asset>/<rot>/raw.bin`, `meta.json` und
  `proj/index.json`. Inkrementell mit `--only horse,cow,boat`.
- `embed_nature_iso.py` schreibt `nature_iso_data.js` mit
  `window.HK_NATURE_ISO` (Meta + top-down Masken als Base64).
- `MARGIN=6`, `ROTS=0/90/180/270`, `tile_w=32`, `tile_h=16`,
  `height_px_per_unit=9`.
- Jede Ansicht wird als ID-EXR gerendert, auf ID 0..16 geprueft und
  vertikal gespiegelt eingebettet.

## Painter

- `paint_nature_iso.js`: Face-Polygone + Depth-Pick + Normalen; flaechenlokale
  UVs fuer Holz, Laub, Stein, Fell, Federn, Wolle, Erde und Heu.
- Fell: kurze Striche, Kuheflecken grossflaechig, Katze gestreift, Hund
  gefleckt, Schwein mit Hautband.
- Federn: Schuppenreihen, Fluegelkanten, Huehnerkamm als Stoff.
- Schnee auf `nz > 0.38` (Holz/Stein) bzw. `> 0.50` (Fell/Federn) mit
  Adhaesion fuer Laub/Fell/Federn und Dither. Jede Ansicht erhaelt
  Schneepixel.
- Kontur: 1-px-Rand aus dem Housekit-Outline-Band.
- Maskenansicht zeigt die Roh-IDs als feste Materialfarben.

## Selbsttest

`?selftest=1` prueft 76 Ansichten (19 Assets × 4):

1. Masken: 76 Ansichten, Alpha/ID 0, Deckung 1.
2. Normalen: alle Face-Normalen normiert.
3. Footprints: 1×1, 2×1, 2×2 laut Spezifikation.
4. 4 Rotationen: alle Ansichten vorhanden und verschieden.
5. Schnee: jede Ansicht erhaelt Schneepixel.
6. Determinismus: zweiter Lauf gleicher Painter-Hash.
7. Kontur: jedes Sprite besitzt Randpixel.
8. Tag/Nacht: Sonne/Mond erzeugen unterschiedliche Lit-RGBA.
9. Normal-View: RGB-Normalen vorhanden und vom Lit-Bild verschieden.
10. Detail-/AO-Pass: Sockel, Moos/Efeu, Risse, Kontaktschatten an Ruine
    und Geruest; zusaetzlich drei Geometrie-Audits (Normalen 1e-3, Sliver,
    innere Faces). Insgesamt 13 Checks.

Ergebnis: `NATURE_ISO_OK`. Nur bestehende Materialbaender; Per-Face-Licht,
Cache, Normal-View, Tag/Nacht und Schnee bleiben erhalten.

## Screenshots

1500×950, headless Chrome:

- `shots/nature_day.png` — Pferd 3×, 12 h
- `shots/nature_night.png` — Pferd 3×, 22 h
- `shots/nature_detail.png` — Ruine 2×2, 3×, 12 h (Detail-/AO-Pass)
- `shots/nature_normal.png` — Pferd 3×, Normal-View
- `shots/nature_animals.png` — 9 Tiere × 4 Rotationen
- `shots/nature_vegetation.png` — 7 Vegetations-Assets × 4 Rotationen
- `shots/nature_boat.png` — Kahn 2×1, 3× Detail
- `shots/nature_snow.png` — alle 19 Assets mit Schnee, 1× Uebersicht
- `shots/nature_zoom.png` — Pferd 3×, 4 Rotationen

## Performance

Gleiche Optimierung wie Castle: Face-Beleuchtung ueber
`HK.ephem.litRGBAFaces`, Lit-RGBA-Cache je 0,25-h-Stufe, Offscreen-Canvas +
Dirty-Flag, 40-ms-Slider-Throttle und Rendering nur sichtbarer Karten.
Painter-Hashes und die 13 Selbsttest-Checks bleiben unveraendert.

## Normal-Audit

Randpixel ohne enthaltendes Face-Polygon nutzen jetzt das naechste Face
desselben IDs (Normalen/UVs statt Fallback). Loecher in Kahn, Ruine und
Geruest sind offene Geometrie; Ochse/Hund haben zusammen 3 tolerierte
Rand-Backface-Pixel. Masken/Polygone/Depth blieben unveraendert.
Shots: `shots/nature_normal_audit.png`, `shots/nature_edge_fix.png`.

## Grenzen

- Keine Animation, keine neuen Gameplay-Features ausserhalb P1.
- Keine Aenderungen an anderen POCs oder an `poc/housekit/`.
- Determinismus: gleicher Seed/Palette/Schnee → gleicher Painter-Hash.
