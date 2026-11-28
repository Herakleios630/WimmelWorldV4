# POC Shared Asset Pipeline

Verbindliche Helfer für neue Asset-Familien. Die Regeln stehen in
`V4/docs/v4-asset-pipeline.md`; das L-Haus ist der Benchmark.

## Inhalt

- `blockout.py` — Blender-Helfer: Box/Dach/Giebel/Zylinder/Kegel, Rotation,
  Normalen aus dem Innenpunkt, Face-ID/UV/Rohmasken, Embed/Hash. Jede Fläche
  wird gegen den Innenpunkt geprüft; Boden/Dach/Tür bleiben korrekt.
- `pipeline.js` — Painter-/Preview-Helfer: Per-Face-Licht (gemeinsame
  Ephemeride), Normal-View, Schnee, Lit-Cache, Normal-Audit, Preview-State.
  `auditNormals` prüft Build-Daten; `auditView` prüft je Ansicht Boden/Dach/
  Tür, Innenflächen, Löcher, Faces-/Depth-Lücken, UVs und Normalenlängen;
  `drawFaceIds` legt Face-ID-Labels und Kanten über den Normal-View.
- `../housekit/ephem.js` — gemeinsame Sonnen-/Mond-Ephemeride.

## Nutzung

1. Blockout-Skript mit `Builder(interior)`; `box`, `roof`, `gable`,
   `cylinder`, `cone`; danach `mesh_faces(builder, rot)` für jede Rotation.
2. Embed → `<family>_iso_data.js` (`window.HK_<FAMILY>_ISO`).
3. Painter nutzt `HK.Pipe.lit/normalRGBA/snowable` und die Ephemeride.
4. Preview mit Zeit/Doy/Normal/Schnee/Masken/Zoom; Selbsttest mit
   `HK.Pipe.auditNormals` plus Masken-/Footprint-/Rotations-/Schnee-/
   Determinismus-Checks.
5. QA nach `V4/docs/v4-asset-pipeline.md`, erst dann Roadmap abhaken.

## Regeln

- Normale immer aus dem Gebäudeinneren, nie Weltursprung/Y-Level.
- Boden up, Dach up, Wände außen, Türen/Portale separat, keine Sliver,
  keine Durchsicht, Apsis außen.
- UVs flächenlokal; Kegel nach Meridian/Ring; Wände in Lagen/Brettern.
- Deterministisch, UTF-8 ohne BOM, keine Code-Kommentare.
- Per-Face-Licht mit Cache; keine Per-Pixel-Beleuchtung großer Sprites.

## Normal-Audit POCs

Housekit, Props, Castle, Nature nutzen `HK.Pipe.auditView` in ihren
Selbsttests; L-Haus bleibt Benchmark. Offene Bauwerke (Keep, Hof-L/U,
Leiter/Stege/Gerüst) sind als solche in den Tests ausgenommen.
Shots: `housekit_normal`, `props_normal_audit`, `castle_normal_audit`,
`nature_normal_audit` plus je ein Fix-Shot.
