?# V4 Art: Index-Kit, 2,5D-Projektion, Masken-Pipeline

Status: Konzept + POC-Referenz, keine Endimplementierung.
POC: `../../poc/housekit/` (Index-Art, Paletten, Projektion, Selbsttests).

## 1. Index-Art

Ein Pixel trägt **keine Farbe**, sondern einen **Material-Index**. Der Grauwert
ist nur der Speicherträger; Farbe entsteht über eine Palette.

```
Index-Bild (R = Index, A = Deckung) + Palette (256 Farben) = farbiges Haus
```

Regeln:

- R = Index 0–255, A = 0 oder 255 (keine Kantenglättung, keine halbtransparenten
  Index-Pixel).
- Keine Mipmaps, keine VRAM-Kompression, `filter_nearest`.
- Der Index-Atlas braucht einen eigenen Sampler **ohne** `source_color`
  (sRGB-Dekodierung würde Indizes verbiegen). Deshalb: Index-Kit und farbige
  Props/Agenten sind zwei Materialien = 2 Draws.
- Geworfener Schatten ist ein separater RGBA-Layer (Alpha 0,22), kein Index.

## 2. Index-Bänder

| Bereich | Material | Stufen |
|---|---|---|
| 0 | transparent | – |
| 1–7 | Kontur/Silhouette | 7 |
| 8–15 | Holz | 8 |
| 16–23 | Stein | 8 |
| 24–31 | Metall | 8 |
| 32–39 | Putz/Fassade | 8 |
| 40–47 | Dachziegel | 8 |
| 48–55 | Stroh/Reet | 8 |
| 56–63 | Glas | 8 |
| 64–71 | Laub/Bepflanzung | 8 |
| 72–79 | Erde/Weg | 8 |
| 80–87 | Tuch/Markise/Banner | 8 |
| 88–95 | Schattendetail im Bild | 8 |
| 96–103 | Fachwerkbalken | 8 |
| 104–255 | Reserve | – |

Pro Material: 5 Kernstufen (dunkel, Schatten, Basis, Licht, Highlight) + 3
Reserve (Kontur, Specular, Verwitterung).

## 3. Paletten

Eine Palette deckt **alle Bänder eines Gebäudes** ab (Wand, Dach, Holz, Metall,
Glas, Tuch). Der Pool enthält 12–24 Paletten; pro Gebäude wird eine gewählt,
Bezirke bekommen Palettenfamilien.

```
palette: id, name, wood[8], stone[8], metal[8], facade[8],
         roof[8], thatch[8], glass[8], foliage[8], earth[8],
         cloth[8], beams[8], outline[7]
```

- Kompakte Definition (Basisfarbe je Material), 8er-Rampe deterministisch
  abgeleitet (Faktoren 0,45 … 1,32, geclampt).
- LUT: 256 × N RGBA (N = Palettenzahl), 32 KB bei N = 32.
- Laufzeit: Per-Instanz-Palette in `COLOR.r` (0–31, 1/32-Schritte sind in 8 Bit
  exakt), `COLOR.a` bleibt Layer-Alpha (Dach-Fade/Cutaway).
- Palettenwechsel (Jahreszeit, Bezirk, Mod) ist ein LUT-Tausch ohne neuen Bake.

## 4. Kit-Achsen

| Achse | Werte |
|---|---|
| Größe/Footprint | S 4×4, M 5×5, L 6×6 (w×d frei im Datenmodell) |
| Bauweise | Holz, Fachwerk, Stein, gemischt (nur 2+ Geschosse: unten Stein, oben Fachwerk) |
| Front | 3 pro Größe (Tür links/mittig/rechts; Markise/Ladenschild) |
| Dachform | Sattel H, Sattel V (Giebelhaus), Walm, Krüppelwalm |
| Geschosse | 1–2 |
| Naht | frei, links geteilt, rechts geteilt, beidseitig |
| Hof | Garten ×3, Schmiede, Bäckerei, Stall, Schuppen, Brunnen |
| Rolle | Haus + Hof-Element (Schmied = Haus + Esse/Amboss), kein eigener Typ |

## 5. 2,5D-Projektion (Kabinett)

> **D4-028 (2026-11-25):** **2:1-ISO (Diamant) ist für V4 bindend.** Die
> Kabinett-Formeln in diesem Abschnitt bleiben als historische Referenz; Maße,
> Okklusion und Atlanten werden auf 32×16-ISO umgestellt (POC L-Haus:
> 194×134 / 166×125 / 194×123 / 166×147, 1 Tile = 32×16 px).

```
x_screen = x
y_screen = y − k · z          mit k = 0,5625 (9/16)
```

1 Kachel = 1 Einheit = 1 m (Kabinett 16 px, ISO 32×16 px). 1 Geschoss =
2,4 Einheiten = 2,4 m; Tür 2,0; Fenster 1,2 (D4-027).

| Größe | 3D | Screen |
|---|---|---|
| 1 Geschoss | 2 Einheiten | 18 px |
| 2 Geschosse | 4 Einheiten | 36 px |
| Okklusionsband | 4 Einheiten | 36 px = 2,25 Tiles |
| 6×6-Footprint | 6×6 | 96×96 px |
| Sprite (2 Geschosse) | – | 132 px (S/N), 174 px (E/W) |

Dach (6×6, Neigung ~56°, Dachhöhe 4,5 Einheiten):

```
D            = 96 px
H (screen)   = k · 4 · 16      = 36 px
Dachanstieg  = k · 4,5 · 16    = 40,5 px
hintere Traufe y = fy − 36
First          y = fy + 48 − (36 + 40,5) = fy − 28,5   → Fernschräge 7,5 px
vordere Traufe y = fy + 96 − 36 = fy + 60
Dachfläche     = 96 px (= D)
sort_y         = fy + 96 (Footprint-Unterkante)
occluded_rows  = 36/16 = 2,25 (ceil 3)
```

Die drei Tiles hinter dem Haus sind **begehbar**; sie werden nur vom Dach
überdeckt. Der Generator darf dort keine Gebäude planen, aber Straßen/Gärten
sind erlaubt.

**Sprite-Bounds und Okklusion sind ansichtsabhängig** (dieselbe 6×6-Grundfläche):

| Ansicht | Sprite | Okklusion | Ursache |
|---|---:|---:|---|
| Süd/Nord (Traufe) | 100×132 | 36 px = 2,25 Tiles | nur Wandhöhe über dem Footprint |
| Ost/West (Giebel) | 96×174 | 78 px = 4,875 Tiles | zusätzlich der Dachanstieg (40,5 px) über dem fernen First |

Die Grundfläche ist in allen vier Ansichten 96×96 px. Die Giebelansicht ist
höher, weil der ferne First bei z=8,5 liegt und `k·8,5·16 = 76,5 px` über den
Grund projiziert; die Traufenansicht endet an der Rücktraufe bei
`k·4·16 = 36 px`. Die Okklusion muss daher **pro Ansicht** exportiert und vom
Generator verwendet werden. Debug: `blockout_preview.html` mit `plan=1` zeigt
Grundriss und Dachplan als deckungsgleiche 6×6-Rechtecke.

## 6. 3D-Blockout → Masken

Blender-Setup (offline, deterministisch):

1. 1 Kachel = 1 Einheit; Footprint 6×6; Geschoss 2 Einheiten; Dach ~56°.
2. Materialien nur als IDs (Wand, Dach vorn, Dach hinten, Giebel, Traufe, Tür,
   Fenster, Schornstein, Gaube).
3. Pro Ansicht: Modell 90° um die Footprint-Mitte drehen, **danach**
   Shear-Modifier (Achse Y, Shear-Achse Z, Faktor −k).
4. Kamera: orthographisch, senkrecht von oben; `ortho_scale` × 16 = Renderbreite;
   kein AA (Filter ≈ 0,01), View Transform „Standard", Film transparent.
5. Ausgaben pro Ansicht:
   - Alpha/Silhouette,
   - Face-ID-Pass (jede Fläche eine ID),
   - optional Tiefenpass,
   - JSON: Footprint-Rect, Traufe/First, Anker (Tür, Schornstein, Gaube),
     Okklusionsband, `sort_y`, Flächenpolygone.
6. Vier Ansichten = vier Rotationen, gleiche Kamera, gleicher Anker.

Blender ist **Offline-Bake**: PNG/JSON werden committet, das Spiel lädt sie wie
heute. Kein Blender zur Laufzeit.

## 7. Painter (1:1)

- Liest Silhouette + Face-IDs + Anker.
- Füllt jede Fläche mit den 8er-Rampen und Mustern (Ziegelreihen, Planken,
  Ziegelsteine, Fachwerk), geclippt durch die Face-ID-Maske.
- Kontur aus der Alpha-Kante (Index 1–7), keine Glättung.
- Ziegel: Reihen 4 px, Stoßfugen alle 4 px versetzt, Lagenhighlight/Schatten,
  Rampe First hell → Traufe dunkel, Fernschräge dunkler.
- Traufe: 2 px Untersicht, 2 px Schatten auf der Wand, Karnies.
- Seitenkante: 2 px dunkler an der rechten Wand-/Dachkante.
- Kein Downsampling, keine Skalierung: Renderauflösung = Zielpixel.
- **ISO-Flächen-UV**: Der Blockout exportiert die projizierten Flächenpolygone
  (`faces_px`). Der Painter löst für jeden Maskenpixel die lokalen (u,v) im
  Polygon und malt Muster in Flächenkoordinaten: Wandbalken folgen der schrägen
  Wandkante, Ziegelreihen der Dachschräge. Ohne diese UVs würden horizontale
  Bildschirmlinien die Perspektive brechen.
- Laden, Vorplatz und Berufs-Requisiten bleiben flache, große Farbflächen
  (D4-025); Wände, Dächer und Giebel werden gemustert.
- **Orientierung:** Masken und `faces_px` sind top-down; der Blender-Render ist
  bottom-up und wird beim Einbetten gedreht. Ohne diese Drehung landen
  Wand-/Dachmuster auf den falschen Pixeln (der erste L-Preview stand kopf).
- **Mehrere Flächen pro Face-ID:** Haupt- und Ladenwand teilen sich IDs 1/3/4,
  beide Dächer 5/6, beide Giebel 7/8. Der Painter sucht pro Pixel das
  **enthaltende Polygon** (`pickPoly`), nicht das erste; sonst bleiben
  Ladenflächen auf der Fallback-Farbe.
- **Giebel/Props-UV:** Giebel nutzen die echte Dreiecksfläche (baryzentrisch),
  Props ihre Vierecksflächen; keine Bounding-Box-UVs, sonst laufen
  Rafter/Steinreihen gegen die Perspektive.
- **Gemischt** (D4-026): nur 2+ Geschosse, unten Stein, oben Fachwerk;
  einstöckige Bereiche Stein. Giebel bleiben Fachwerk.
- **Props** (Esse, Kamin, Holzstapel) bekommen flächenlokale Muster und
  Face-Shades; die Esse zusätzlich eine Feueröffnung.

## 8. Layer- und Runtime-Vertrag

Pro Gebäude 5 Instanzen: `shadow`, `floor`, `wall_lower`, `wall_upper`, `roof`.
Y-Sort an der Footprint-Unterkante; Dach bleibt eigener Layer (Fade/Cutaway).
Ein MultiMesh, ein Material für das Index-Kit (+1 für farbige Props/Agenten).

## 9. Module als Graustufen-Vorlagen (Hand-Override)

Jedes Modul ist ein eigenes indiziertes PNG plus JSON:

```
id:            wall_front_6x6_2s_fachwerk_south
slot:          front | side_left | side_right | back | gable |
               roof_front | roof_far | roof_side | door | window |
               chimney | dormer | base | cornice
canvas:        [96, 36]
anchor:        [x, y]
door_tile:     [x, y]        (nur Front)
allowed_bands: [wood, stone, facade, ...]
layer:         wall_lower | wall_upper | roof | floor
source:        generated | hand
hash:          …
```

Auflösung beim Bake: **`hand/<id>.png` → `generated/<id>.png` → Fallback**.
Granular pro Slot/Größe/Geschoss/Material/Orientierung; man kann also erst nur
die Südwand von Hand ersetzen.

Format für Handarbeit:

- PNG im **Indexed-Modus** mit 256-Farben-Graustufenpalette, deren Einträge nach
  Bändern benannt sind (Holz 8–15, Stein 16–23 …). Optisch grau, technisch
  indexiert; Aseprite/Photoshop verschieben keine Werte.
- Zusätzlich: Band-Ruler-PNG, Flat-ID-Map als Strukturvorlage.
- Validator: Canvas-Größe, Alpha nur 0/255, Indizes in erlaubten Bändern,
  Anker vorhanden, `screen_bounds` aus Alpha neu berechnet, Hash aktualisiert.
- Report: „x von y Modulen handgezeichnet".

Anker bleiben autoritativ: Handmalerei darf die Silhouette ändern, aber Tür,
Schornstein und Traufe müssen im JSON bleiben, sonst laufen Agenten gegen
Wände.

## 10. L-Shells, Höfe, Berufe

Ein L-Haus ist ein Blockout aus zwei Wandboxen und zwei Dachprismen. Die Kehle
entsteht als Schnittlinie; die Maske liefert sie als Grenze zwischen zwei
Neigungsflächen.

- **Footprint als Kachelmaske**: Gebäudekacheln (nicht begehbar), Hofkacheln
  (begehbar, Teil der Parzelle), Außenkacheln. Kein Rechteck mehr.
- **Face-Rollen** statt fester IDs: `wall_street`, `wall_yard`, `wall_side`,
  `gable`, `roof_slope(axis, side)`, `valley`, `annex_roof`. Die Achse steuert
  die Ziegelreihen (x = horizontal, y = vertikal); ein generisches Dachface
  würde einen Flügel falsch kacheln.
- **Okklusion pro Flügel**: jedes Dach verdeckt ein Band hinter seinem Flügel;
  Hofkacheln können darin liegen und bleiben begehbar.
- **Sortierlinie** an der vordersten Flügelkante; der Hof liegt dahinter und
  wird über die vorhandene Dach-Fade sichtbar.
- **Hof-Slot**: Berufsrequisiten (Esse, Ofen, Webstuhl, Fässer) sind Props im
  Hof, keine Gebäudeflächen. Eigene Y-Sortierung und Anker.
- **Front-Override**: Ladenfenster, breites Tor, Markise, Schild am
  Straßenflügel; **Dach-Addon**: Esse/Kamin, Aufzugsbalken, Gaube.
- **Einstöckig**: gleiche Neigung, nur `H = 2 Einheiten` (18 px).
- **Freistehende Wohnhäuser tiefer als breit** (3×5, 4×6), damit sie in der
  Iso-Perspektive nicht zu breit wirken; der L-Ladenflügel bleibt 3×3
  (D4-024).
- **Anschluss-Regel**: Bei versetzten Flügeln wird die gemeinsame Wand **voll**
  gezeichnet; das niedrigere Dach schließt an diese Wand an. Kein Spalt, keine
  transparente Fuge (der erste L-Test hatte genau dort ein Loch).
- **Berufs-Requisiten groß und klar** (Esse, Ofen, Amboss), keine kleinen
  Streuteile (D4-025).
- **Berufs-Datenblatt**: Mindesthof-Fläche, Zugang, Wasser/Feuer, Elementliste,
  Anker, Front-Override, Dach-Addon. Fehlt der Platz → Fallback Garten und
  Report-Eintrag, kein stilles Weglassen.
- **Scheunen/Anbau**: offener Schuppen als Prop (Pfosten, Pultdach), kein
  Wandanschluss an die Shell.

## 11. Atlas und Budget

- Elemente statt Kombinationen: ~70–90 Bilder für das Grundkit; Kombinationen
  entstehen zur Laufzeit (Form × Palette × Hof × Naht → tausende).
- Nie Kombinationen backen: 1.700 Varianten × ~14 Bilder ≈ 24.000 Bilder
  sprengen den 2.048-px-Atlas.
- Sonderbauten (Burg, Kirche) bekommen eigene Atlas-Seiten.

## 12. Risiken

1. Shear-Reihenfolge (erst Rotation, dann Shear).
2. Pixel-Alignment: Footprint-Unterkante auf ganze Pixel, sonst wandern die vier
   Ansichten um ein halbes Pixel.
3. Determinismus: Workbench/flat, kein AA, kein Sampling; Ausgaben committen.
4. Masken ≠ Kunst: ohne Rampen/Muster bleibt es „3D mit Pixelkanten".
5. Zwei Materialien (Index vs. farbige Props) = 2 Draws; nicht in eine
   sRGB-Textur quetschen.
6. 1-Bit-Alpha: weiche Pinsel zerstören Indizes; Validator blockiert.
7. L-Kehle/Tal: Naht aus der Maskengrenze, Ziegelachse pro Fläche; ein
   generisches Dachface kachelt einen Flügel falsch.
8. Hof verdeckt: Süd-Öffnung + Dach-Fade; keine Sichtbarkeitsfilter.
9. Face-ID-Budget: ~30 IDs für L-Shells; Burgen später 16-Bit-IDs oder
   zweiter Pass.

## 13. 2:1-Projektion (entschieden)

Ziel: prüfen, ob eine orthographische 2:1-Grundfläche die Tiefenwirkung
verbessert, ohne die Simulation zu ändern.

**Unverändert (Logik):** Kachelraster, Koordinaten, Wegfindung, Events,
Reihenfolge, RNG, Save/Load, Determinismus. Die Simulation arbeitet im
Kachelraum, nicht im Bildschirmraum.

**Geändert (visuell/Plan):** Screen-Transform, Kachelform (Raute oder
2:1-Rechteck), Sortierschlüssel, Maus→Kachel, Sprite-Anker, Okklusionsbänder,
Atlas, Culling, Kamera.

| Variante | Kamera | Kachel | 90°-Rotation | Straßen auf dem Bildschirm |
|---|---|---|---|---|
| **A Diamant** | ortho, Yaw 45°, 30° | 32×16-Raute | symmetrisch | diagonal |
| **B achsenparallel** | ortho, Yaw 0, y×0,5 | 32×16-Rechteck | **nicht** symmetrisch | H/V |

A ist die einzige rotationskonsistente Variante; B ist billiger, lässt dasselbe
Haus aber je nach Orientierung breit oder tief wirken.

Kachelauflösung: 32×16 hält die Okklusion in Tiles (2,25/4,78) und kostet 4×
Atlas; 16×8 halbiert die Bildhöhe und verdoppelt die Okklusion in Tiles
(4,5/9,6).

Experiment: ein 6×6-Haus plus kurze Straße (4–6 Häuser), vier Rotationen,
A und B als Umschalter, Vergleich mit der Kabinett-Version. Abnahme:
Tiefenwirkung, klare Footprint-Raute, Okklusion/Sort, keine Perspektiv-
verzerrung; erst danach die Entscheidung über den Weltumbau.

Falls A gewinnt: Weltumbau als eigener Meilenstein (Boden, Input, Sort,
Agenten 8 Richtungen, Props/Zäune/Mauern, Tests). Der Sim-Kern aus dem
V3-Pin bleibt unberührt.

**Entscheidung 2026-11-25: A (Diamant) gewinnt, D4-028.** Der Weltumbau ist
ein eigener Meilenstein; die Simulation bleibt im Kachelraum.

## 14. Terrain und Vegetation (Plan)

- **Terrain:** Tile-ID-Grid + Ground-Shader, keine Übergangs-Tilesets.
  Material-ID R8 mit 1-Tile-Rand, 2×2-Gewichte und Schwelle für gerundete
  Ecken, Materialmuster in Weltkoordinaten (2 Noise-Oktaven), harte
  1-Texel-Kanten. Erste Fassung ohne Bevel/Höhenrelief/Shore; das ist die
  vereinfachte Variante des Cursed-Beyond-Shaders.
- **Schnee:** Winter-Layer mit Schneetiefe + Wear-Maske, drei Stufen,
  Dither; nur Boden, nicht Dächer (Dächer bleiben Index-Sprite).
- **Wege/Wear:** 8×8-Mikro-Zellen (Start: 1 Tile) aus dem Straßen-/Türgraph;
  Simulation schreibt Wear, der Shader liest sie nur. Statischer Basis-Bake
  + dynamische Agenten-Schritte, Schneefall füllt auf. Kein Per-Pixel-Decals.
- **Vegetation/Bäume:** gleiche Pipeline wie Häuser: super simples
  3D-Blockout (Stamm + Kronen) in Blender → ID-Maske + Flächenpolygone/
  Normalen → Index-Painter → Palette/Schnee. Kein im Wind bewegtes Gras;
  Zoom ist deutlich weiter außen, Bäume sind große, klare Silhouetten.
- **Props/Zäune/Mauern/Tore:** gleiche Blockout-Pipeline, aber mit
  Footprint, Sockets und Verbindungszuständen (gerade/Ecke/Ende/Tor);
  dünne Teile mindestens 2–3 px.
- **Sonderbauten:** Wassermühle = Haus-Shell + Wasserrad/Mühlgraben;
  Windmühle = eigenes Turmmodell mit 8–12 Flügel-Frames oder separatem
  Flügel-Layer; Türme = eigene Blockouts mit modularer Krone.
- **Performance:** ein Ground-Draw, Dirty-Chunk-Updates, keine
  Full-Texture-Uploads; Fillrate mit Noise-Taps auf integrierter GPU messen.

