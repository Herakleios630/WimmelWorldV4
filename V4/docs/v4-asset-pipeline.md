# V4 Asset-Pipeline — verbindlich für alle Kits

Stand: 2026-11-26. Diese Pipeline ist ab jetzt der Standard für jedes neue
Asset (Haus, Farm, Kirche, Burg, Town, Craft, Natur, Props). Bestehende POCs
werden darauf migriert; das L-Haus ist der Qualitätsbenchmark.

## 1. Verbindliche Geometrie- und Normalregeln

- **Referenzpunkt ist immer das Gebäudeinnere** (lokaler Innenpunkt je Box/
  Flügel), niemals Weltursprung, Y-Level oder Kamera. Jede Fläche bekommt
  ihre Normale per Kreuzprodukt und wird gegen den Innenpunkt geprüft:
  `dot(normal, faceCenter - ref) > 0`, sonst umdrehen.
- **Boden:** `nz = +1`. **Dächer:** `nz > 0`. **Wände:** nach außen.
  **Türen/Portale:** eigene Faces, nie Wandnormal. **Fenster:** nur in
  Wänden, nie über Geschossgrenzen. **First/Traufe/Giebel:** Neigung exakt
  koppeln, keine Sliver, keine Lücken, keine Durchdringung.
- **Apsis/Anbauten** sitzen außen am Gebäude, nicht im Schiff; Anschluss
  mit eigenem Dach und ohne Überlappung.
- **Keine Durchsicht:** Winding, Faces-Reihenfolge, Depth beim Bake und
  beim Painter prüfen. Jede Fläche muss von außen sichtbar sein.
- **Footprint exakt**, Origin am Kachelzentrum/Boden, Z nach oben; 4
  Rotationen aus der Geometrie, nicht aus gespiegelten Sprites.

## 2. UV-/Texturregeln

- Flächenlokale UVs in echten Oberflächenkoordinaten. **Wände:** horizontale
  Lagen (Stein) bzw. vertikale Bretter (Holz). **Satteldach:** über
  First/Traufe, nicht flach aufgezogen. **Kegel/Turmspitze:** nach Meridianen
  und Ringen, nie als flache Fläche. **Zylinder:** um den Umfang, Deckel
  separat. Giebel/Wand fugenlos, Eaves-Topfaces vermeiden.
- Einheitliche Texeldichte; Paletten/Index-Bänder bleiben die Farbquelle.
- Trim-/Decal-/AO-Pass (Sockel, Eckquader, Gesimse, Fenstergewände,
  Sohlbänke, Balkenköpfe, Maueranker, Moos, Risse, Wasserränder) ist Teil
  des Painters, nicht der Geometrie.

## 3. Pipeline-Schritte und Dateien

1. **Blockout:** `blockout/build_<family>_iso.py` — Blender, ID-Render,
   `faces_px`, Face-Normalen, UVs, Rohmasken, 4 Rotationen, MARGIN.
   Gemeinsame Helper: `poc/_pipeline/blockout.py` (Box, Dach, Giebel,
   Zylinder, Kegel, Rotation, Normal-/Innenpunkt-Check, Render, Embed).
2. **Embed:** `blockout/embed_<family>_iso.py` → `<family>_iso_data.js`
   (`window.HK_<FAMILY>_ISO`) mit Meta/Views/Hash; UTF-8 ohne BOM.
3. **Painter:** `paint_<family>_iso.js` — nutzt `poc/_pipeline/pipeline.js`:
   Face-Local-Bänder, Materialien, Fenster/Türen, Reet/Stein/Holz, Schnee,
   Kontur, **Per-Face-Licht** mit gemeinsamer Ephemeride
   (`poc/housekit/ephem.js`), Normal-View, Masken.
4. **Preview:** `iso_<family>.html` — Asset/Rotation/Palette/Seed, Zeit/Doy,
   Schnee, Normal-View, Masken, Zoom; Selbsttest + Screenshots.
5. **Viewer:** zentrales `poc/index.html` bindet alle Familien mit
   denselben Optionen ein (Kategorie → Asset → Optionen).
6. **Review:** Tests, Screenshots, Determinismus, Performance, Sichtprüfung
   gegen L-Haus; erst dann Roadmap-Punkt abhaken.

## 4. QA-Pflicht je Asset/Familie

- Masken: 100 % Deckung, Alpha/ID 0 außerhalb, keine Löcher.
- Normalen: alle normiert, außen, Boden up, Dach up, Tür/Portal separat,
  keine flipped/Sliver; Normal-View sauber.
- Keine Durchsicht/kein See-through; Dach deckt alle Wände; Giebel = Dach-
  neigung; Apsis außen.
- Footprint exakt; 4 Rotationen sichtbar; Schnee auf allen Ansichten;
  Determinismus (zweiter Lauf gleicher Hash); Palette/Seed-Varianten.
- Fenster: Spalten aus Breite/1,0–1,5 m, Zeilen je Geschoss, nur sichtbare,
  keine Wandüberquerung; Türen auf Straße/Hof.
- Performance: Per-Face-Licht, Lit-Cache pro Zeitstufe, Offscreen/Dirty,
  Slider gedrosselt; Budget im POC-Rahmen.
- Screenshots je Asset + Day/Night/Normal/Snow; per Read geprüft.

## 5. Performance und Darstellung

- Kein Per-Pixel-Licht über große Sprites; Licht pro Face, gecacht.
- Schatten: texturierte AO/Kontaktschatten/Basisverschmutzung jetzt;
  geworfene Schatten später zusammen mit Terrain/ISO-Szene.
- Tageszeit überall über dieselbe Ephemeride (Münster 51,96° N), inkl.
  Dämmerung/Nacht und Schnee.

## 6. Konventionen

- Dateien: `build_*_iso.py`, `embed_*_iso.py`, `*_iso_data.js`,
  `paint_*_iso.js`, `iso_*.html`, `shots/`, `README.md`.
- Neue IDs nur mit Eintrag in `FACE_NAMES`, Lab-Legende und Painter-Band.
- 1 Kachel = 1 m; Geschoss 2,4 m; Satteldach 56°, Reet 50–56°; 2:1-ISO.
- Deterministisch (Seed/Hash), kein `Math.random`/`Date`; UTF-8 ohne BOM;
  keine Code-Kommentare.

## 7. Bestehende Familien und Migration

- Fertig/nahe: Housekit (L/Row/Farm2), Props, Church, Castle, Town, Craft,
  Nature. Die laufenden Fix-Tasks (Church-Normals/Apsis, Town-Fenster/Detail/
  Mühlen, Craft-Feuer, Performance, Viewer, Normal-Audit Housekit/Props/
  Castle/Nature) ziehen die Familien auf diese Regeln.
- A6 (Farm-L/U) wird als erster Neubau mit dieser Pipeline gebaut
  (`poc/farmstead`), nicht mehr aus kleinen Assets komponiert.
- Neue Assets nur noch mit `poc/_pipeline/` und diesem Dokument; die
  Roadmap bleibt der Scope-Freeze.

## 8. Offene Punkte

- Geworfene Schatten (später, Terrain/ISO).
- Trim-/Decal-/AO-Bibliothek als gemeinsame Textur-Assets.
- Viewer-Performance bei vielen Assets.
- Migration der bereits gebauten POCs auf die Shared-Helper (schrittweise,
  ohne Tests zu brechen).
