# V4 Fluss-, Auen- und Wassersystem: Gesamtkonzept

Stand: 2026-11-29
Grundlage: Referenzbilder (Längsprofil Quelle→Delta, Mäander-Erosion/Deposition,
Yazoo-Floodplain, Bluffs/Alluvium, Flusskurs) und die POC-Erkenntnisse aus
`poc/ribbon-lab` sowie `poc/world-v2`.

## 0. Kurzfassung

- **Terrain = Bett/Tal** (Höhenfeld, 1 m).
- **Wasser = eigene Oberfläche** (Level + Maske + Tiefe + Fließrichtung), gezeichnet
  als **Wasser-Material-Tiles**; Shader später nur als Optik auf denselben Daten.
- **Aue = Floodplain (Terrain)**, nicht ein Wasser-Plateau: Kanal, Bank, natural
  levee, backswamp, Terrasse, Bluff.
- **Flussgröße aus Drainage/Ordnung**; Aue ca. 5–10× Wasserbreite; 1-km-Ziele unten.
- **Mäander asymmetrisch** (Prallhang/Gleithang); Ober-/Mittel-/Unterlauf; Delta.
- Deterministisch, kein Post-Blur/Noise; AOI/Chunk 1:1; Wimmelbild-tauglich.

## 1. Ziele

- Realistischer Fluss mit geländeabhängiger Aue:
  - Gebirgsbach: enges V, wenig/keine Aue, steile Hänge, Geschiebe.
  - Ebene: breite, flache Floodplain, sanfte Ufer, weite Übergänge.
- Nahtlose C1/C2-Einbettung ins Terrain; keine harten Kanten, kein Canyon,
  kein aufgelegter Streifen.
- Wasser als eigene Oberfläche, später animierbar (Shader), aber logisch als
  Wasser-Tiles/Furt/Brücke/Flut nutzbar.
- Alle Daten deterministisch, AOI-fensterinvariant, 1-m-Tiles, <1 s pro 1 km²
  im POC.

## 2. Zwei getrennte Ebenen

### 2.1 Terrain (Bett/Tal)
- Höhenfeld: Kanalbett, Bank, natural levee, backswamp, Floodplain, Terrasse,
  Talwand/Bluff.
- Der Pinsel schreibt Δ ins Terrain (Bett/Tal), nicht in die Wasseroberfläche.
- Aue/Floodplain ist Terrain; Flut später über Wasserlevel/Maske.

### 2.2 Wasser (Oberfläche)
- Wasserstand pro Zelle/Region: Fluss `W(s)`, See, Meer.
- Wasser-Maske/Coverage (wo Wasser ist), Tiefe = Level − Bett, Fließrichtung.
- Darstellung als **Wasser-Material-Tiles** (flach am Level); Shader später
  (Wellen, Reflexion, Strömung, Schaum) auf denselben Tiles.
- Wasser NICHT in die Terrainhöhe backen.

### 2.3 Material/Tiles
- 7 Grundmaterialien + Shader-Overlays + Vegetation; Wasser ist ein eigenes
  Material.
- Wasser-Tiles liegen als Oberflächenschicht über dem Bett; Ufer/Bank bleiben
  Terrain.

## 3. Referenzmorphologie (aus den Bildern)

- **Längsprofil:** Quelle/Gletscher → dendritisches Netz → Wasserfall/Stromschnellen
  → Geschiebe/Kies → Mäander → Floodplain/Terrassen → Altarm → Delta.
  Kanalbreite/-tiefe und Aue wachsen flussabwärts; Geschiebe wird feiner.
- **Mäander:** Erosion am Außenufer (Prallhang/River Cliff), Ablagerung am
  Innenufer (Gleithang/Point Bar/Slip-off Slope); Linie des schnellsten Flusses
  außen; Asymmetrie.
- **Floodplain (Yazoo):** natural levees direkt am Kanal, dahinter Backswamp,
  Mäanderschlingen, Altarme, Terrassen, Bluffs am Talrand.
- **Bluffs/Alluvium:** flacher Talboden (Alluvium) zwischen Talwänden/Bluffs;
  Altarm/Backswamp; darunter/an den Rändern älteres Material.
- **Kurs:** Oberlauf (V, steil, wenig Aue), Mittellauf (Mäander, erste Aue),
  Unterlauf (breite Mäander, Altarm, Backswamp, Delta).

### 3.1 Maßstabstabelle

| Typ | Wasserbreite | Tiefe | Aue gesamt | 1-km-Beispiel |
|---|---|---|---|---|
| Bach | 1–3 m | 0,2–0,5 m | 10–30 m | 2 m / 20 m |
| Gebirgsbach | 2–10 m | 0,2–1 m | 5–30 m | 5–10 m / 20–30 m |
| Gebirgsfluss | 10–50 m | 0,5–3 m | 20–200 m | 20 m / 100 m |
| Hügelland | 30–100 m | 1–5 m | 100–500 m | 40 m / 300 m |
| Ebene | 50–300 m | 2–10 m | 200–2000 m | 80 m / 600 m |

- Faustregel: **Aue ≈ 5–10× Wasserbreite**; der Fluss nimmt nur ~5–10 % der
  Talbreite ein.
- 1 km²: Bach 2/20, kleiner Fluss 15/100, mittlerer Fluss 40/300.
- Der aktuelle POC (Kanal ~4 m, Aue 123 m ≈ 30×) ist ein Bach-Kanal in einem
  Mittellauf-Tal: Kanal/Aue-Verhältnis korrigieren.

## 4. Flussgröße und Lauf

- Kanalbreite/-tiefe aus **Drainage/Einzugsgebiet/Strahler-Ordnung**, nicht fix.
- Aue = 5–10× Kanalbreite; Talbreite (Bluffs) größer.
- Oberlauf: V, kaum Aue, Wasserfälle/Steine.
- Mittellauf: Mäander, Prallhang/Gleithang, erste Floodplain.
- Unterlauf: breite Mäander, Altarm, Backswamp, Delta.
- `vf/χ` aus lokalem Querschnitt (Neigung/Talweite) plus Drainage/Ordnung;
  Aue/Kanal wachsen flussabwärts.

## 5. Aue/Floodplain-Modell

- **Kanal/Bank cut-first** an den Wasserspiegel; `W(s)` isoton aus dem Talweg
  (Monotonie flussabwärts), kein C_max auf Kanal/Bank.
- **Bank** führt vom Bett zur Floodplain; **natural levee** schmal und leicht
  erhöht (0,5–2 m, 5–20 m breit), dahinter **Backswamp** flach/tiefer.
- **Terrasse/Bluff** am Talrand; ältere Floodplain-Ebene.
- **Aue ist die Floodplain**, kein Wasser-Plateau; der frühere breite „Berm" ist
  eine zu breite/regelmäßige Levee und wird ersetzt.
- **Mäander-Asymmetrie:** Außenufer steiler Prallhang (Cut), Innenufer flacher
  Point Bar (Fill); Aue/Bank asymmetrisch.
- **Weiche Caps** (smin/smax/softClamp) und **T-Rampe** zur slope-matched Basis;
  breiter C²-Übergang `f ≥ max(32 m, 2–4× Aue)`.
- Floodplain ist flach-ish, aber nicht perfekt: Levee, Backswamp, Altarme,
  Scrolls, Terrassen.

## 6. Wasser-Modell

- Daten pro Tile/Region: `waterLevel`, `waterMask/coverage`, `depth`, `flow`.
- Wasser-Oberfläche flach am Level (Fluss in kleinen Schritten), Seen/Meer flach.
- **Wasser-Tiles** (Material) als Oberflächenschicht; Shader später für Optik.
- Wasserfälle: Level-Sprung, Wasser-Tile mit Stufe/Schaum, Bett darunter.
- Flut: Aue über Level/Maske (später); Furt/Brücke/Schwimmen über Wasser-Maske.
- Wasser bleibt getrennt vom Terrain-Heightfield.

## 7. Pipeline / Daten

- Global: Terrain (dandrino), Hydrologie, Netzwerk, Topologie, Mäander, Profil,
  Carve, Wasser, Seen/Küste.
- Detail/AOI/Chunk (1 m): Bett-Heightfield, Wasserlevel/Maske, Materialien,
  Wasser-Tiles; AOI-fensterinvariant, Chunk 1:1.
- POC `poc/ribbon-lab`: Validierung von χ-Aue, isotonem W, Cut-first, SoftCaps,
  T-Rampe, Wasser-Maske.
- Produktion `poc/world-v2`: N-Serie + Wasser/Material/AOI/Chunk.
- Determinismus, stabile IDs, keine doppelten Pfade, <800 Zeilen/Datei.

## 8. Parameter/Startwerte

- Wasser/Aue: Tabelle 3.1; Aue 5–10× Kanal; 1-km-Ziele.
- Gebirge: Aue 5–30 m, Bank steil, Cmax 1–1,5 m, f 24–32 m.
- Ebene: Aue 100–300 m, Bank sanft, Cmax 3–4 m, f 100–300 m.
- Levee: 0,5–2 m hoch, 5–20 m breit; Backswamp 0,5–2 m tiefer.
- W isoton: `rawW = min(Basis quer) − freeboard`; `minDrop` klein; 1D C².
- Mäander: Prallhang steil, Point Bar flach; Aue innen breiter.
- Wasser: Level/Maske; Tiles; Shader optional.

## 9. Phasen

- **P0 POC:** Flussgröße/Drainage, Aue=Floodplain (Levee/Backswamp/Terrasse),
  Mäander-Asymmetrie, Ober-/Unterlauf, Wasser-Level/Maske/Tiles.
  Abnahme: Aue/Kanal 5–10×; Kanal erreicht W; maxCut nur Aue; maxFill; maxGrad/
  maxKnick; Levee/Backswamp; Wasser-Tiles; Determinismus; <1 s.
- **P1 v2:** Profil/Carve/Wasser, AOI/Chunk, Seen/Küste, Materialien, Wasser-Tiles.
- **P2 Spiel:** Wasser-Shader, Siedlungen/Historie, Brücken/Furten, Flut.

## 10. Offene Entscheidungen

- Drainage-/Ordnungsdaten für Kanalbreite (global).
- Levee/Backswamp-Parameter und Mäander-Asymmetrie.
- Wasser-Level-Schritte, Wasserfälle, Flutregeln.
- Wasser-Tiles vs. Shader als Default; Material-/Renderpfad.
- POC→v2-Port und Performance.

## 11. Referenzen

- Referenzbilder: Längsprofil, Mäander, Yazoo-Floodplain, Bluffs, Flusskurs.
- POC: `poc/ribbon-lab` (Shots `lab_adaptive_*`, `lab_cut_*`, `lab_*`).
- Doku: `V4/docs/v4-terrain-rebuild.md`, `v4-terrain-status.md`,
  `v4-settlements-growth.md`, `v4-world-tiles-aoi.md`.
