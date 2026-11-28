# V4 Asset-Kit: Bäume, Zäune, Mauern, Tore, Sonderbauten

Status: Vertrag und erster Pipeline-Beweis (Baum, Zaun, Mauer, Torhaus)
in `poc/props/`. Grundlage sind D4-025 (große, simple Props), D4-028
(2:1-ISO) und D4-029 (Fenster/Türen).

## Gemeinsame Pipeline

Jedes Asset durchläuft denselben Pfad wie das L-Haus:

1. **Blender-Blockout**: 1 Kachel = 1 m, 1 Geschoss = 2,4 m; einfache
   Boxen/Prismen, keine Mikrodetails; Außenrichtung pro Box über den
   Box-Innenpunkt, mit der Geometrie rotiert.
2. **ID-Render**: vier Rotationen (0/90/180/270), orthographisch,
   Top-View, kein AA, Emission-IDs; Maske + `raw.bin`.
3. **Meta**: `faces_px`, `faces_depth`, `faces_normal`, Anker, Footprint,
   Okklusionsband, Sprite-Bounds; Masken beim Einbetten top-down drehen.
4. **Index-Painter**: Materialbänder/Palette, flächenlokale UVs, Kontur,
   Schnee auf `nz`-Flächen, Emissive-Anker (Laternen/Fenster).
5. **Atlas/Instancing**: ein Kit-Atlas, gespiegelte Sprites, keine
   Einzeltexturen, keine LOD-/Sichtbarkeitsfilter.

**Harte Regeln:** dünne Teile mindestens 2–3 px; große, lesbare
Silhouetten; keine 1-px-Streben; Schnee nur auf echten Oberseiten;
Determinismus (Seed nur für Varianten, nicht für Geometrie).

## Bäume

- **Footprint:** 1×1 Kachel (Krone bis ~3 m breit), Stamm 0,3×0,3 m,
  Höhe 4–6 m. Kollision: 1 Kachel; Krone darf Nachbarkacheln optisch
  überdecken, nicht begehbar machen.
- **Geometrie:** Stamm-Box + 2–3 versetzte Kronen-Boxen/Prisma. Kein
  Windgras, keine Blattanimation; der Zoom ist zu weit außen.
- **IDs:** 1 Stamm (Holz), 2 Krone (Laub), optional 3 Kronen-Highlight.
- **Painter:** Laub in 5–7 Stufen, clusterartig; Stamm dunkel; Schnee auf
  `nz > 0.4` mit drei Stufen und Dither; Kontur nur außen.
- **Varianten:** 3–4 Kronenformen + 2 Paletten; Rotation reicht.
- **Akzeptanz:** 1 PNG pro Variante, 4 Rotationen, Schnee an/aus, keine
  Löcher in der Maske, < 5 s Bake pro Variante.

## Zäune

- **Modul:** 1×1, Höhe ~1,1 m, Pfosten 0,15–0,2 m, 2–3 Riegel.
- **Zustände:** gerade, Ende, Ecke, Tor; 2 Achsen + Spiegel.
- **Sockets:** linker/rechter Anschluss am Modulrand; Tor-Socket 1 Kachel.
- **Material:** Holz (primär), Stein/Strauch als Varianten.
- **Painter:** Riegel 2–3 px, Pfosten kontrastreich, Schnee auf oberen
  Riegeln; Kontur außen.
- **Akzeptanz:** lückenlose Kette in beiden Achsen, Tor passt, keine
  sichtbaren 1-px-Fugen.

## Mauern

- **Modul:** 1×1 oder 2×1, Höhe 2,5–3 m, Dicke 0,5 m; Zinnen optional.
- **Zustände:** gerade, Ende, Ecke, T-Stück; Mauer-Tor 3×2/4×2.
- **Sockets:** Maueranschluss an beiden Enden; Torhaus als eigener
  Baukörper, kein Zaun-Tor.
- **Painter:** Steinbänder, Reihen 3–4 px, Kantenlicht; Schnee auf der
  Mauerkrone; keine Mikrofugen.
- **Akzeptanz:** geschlossene Mauerringe, Torhaus bündig, Okklusion/
  Sortierung gegen Häuser korrekt.

## Tore / Torhäuser

- **Footprint:** 3×2 oder 4×2, Höhe 4–6 m; Bogenöffnung ~2 m; zwei
  Torflügel; Laternenanker.
- **Funktion:** eigener Baukörper, Tür-/Tor-Anker (`gate_tile`,
  `gate_dir`), Anbindung an Straße/Mauer; kein reines Deko-Prop.
- **Normals/Painter:** Stein + Holz; Bogen als mehrere Facetten; Schnee
  auf Krone und Fenstersimsen; Laternen emissive.
- **Akzeptanz:** begehbare Öffnung, Kollision nur an Flügeln/Pfosten,
  Torflügel als separate Frames oder statisch.

## 6×6-Standardhaus (nächster Haus-Bake)

- **Footprint:** 6×6, 2 Geschosse (4,8 m), Satteldach H/V, First 56°.
- **Fronten:** Tür links/mittig/rechts; Fenster pro Geschoss seedbar
  (D4-029), nur vollständig sichtbar; Tür-Anker `door_tile`/`door_dir`.
- **Wiederverwendung:** L-Hauptflügel-Geometrie als Basis; keine zweite
  Dachgeometrie; Giebel als eigene Fläche.
- **Akzeptanz:** 4 Rotationen, 100 % Maske, keine halben Fenster,
  Sprite-Bounds im 6×6-Raster, Tür an Straße testbar.

## Sonderbauten

### Wassermühle

- **Basis:** normales Haus (Shell) + Wasserrad + Mühlgraben; Site-Regel:
  mindestens 1 Wasserrand-Kachel, Rad im Wasser, Gebäude auf Land.
- **Wasserrad:** 8–12 Frames, separate Ebene, Vorder-/Hinterteil für
  Okklusion; Splash/Schaum optional; kein Schnee auf bewegten Teilen.
- **IDs:** Haus wie Standard; Rad Holz/Metall; Graben Wasser.
- **Akzeptanz:** Rad sichtbar drehend, Haus occludiert korrekt, Site-
  Validator lehnt Bebauung ohne Wasser ab.

### Windmühle

- **Eigenes Modell:** Turm (8-seitig oder rund), Kappe, 4 Flügel;
  Footprint 3×3/4×4, Höhe 8–12 m.
- **Flügel:** 8–12 Frames oder separater Flügel-Layer mit Vorder-/Hinter-
  Teil; Rotation frame-basiert, kein Shader-Warp; deterministischer Wind.
- **Painter:** Stein/Holz/Tuch; Schnee nur auf Turm/Kappe, nicht auf
  Flügeln; Fenster emissive.
- **Akzeptanz:** Flügel vor/hinter Turm korrekt, 1 PNG pro Frame,
  Frame-Zeit im Budget.

### Türme

- **Typen:** Wall-/Tor-Turm (2×2/3×3), Kirchturm (später).
- **Modular:** Sockel + Schaft + Krone (Zinnen/Dach); 4 Rotationen;
  runde Türme als 8-Eck mit mehr Facetten.
- **Anker:** Tor-/Tür-/Laternenanker; Okklusionsband pro Ansicht.
- **Akzeptanz:** Anschluss an Mauer/Tor, Schnee/Emissive, lesbare
  Silhouette.

## Reihenfolge

1. Baum + Zaun (kleinster Bake, prüft die Generalisierung der Pipeline).
2. Mauer + Torhaus.
3. 6×6-Haus (Art-Basis für die Stadt).
4. Wassermühle (Haus + Rad).
5. Wall-/Tor-Türme.
6. Windmühle; Kirche/Burg später (O4-006).

## Tests

- Maske/Deckung 100 %, vier Rotationen, deterministischer Bake.
- Normalen: Wände/Props zur Kamera, Dächer/Kronen `nz > 0` (wo sinnvoll).
- Schnee: nur Oberseiten, drei Stufen, Dither; Abschalten reproduzierbar.
- Sockets: lückenlose Ketten, Tor passt, Site-Validator.
- Performance: Bake < 5 s pro Variante, Atlas-Draws ≤ 3.
