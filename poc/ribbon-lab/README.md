# Ribbon Lab

Browser-POC fuer ein terrain-adaptives Flussprofil: Wasserspiegel bevorzugt aus
v2-`waterElevation`, isoton geglaettet, cut-first im Kanal ohne `C_max`,
Levee/Backswamp/Floodplain-Zonen, slope-matched T-Rampe und eine Aue aus
v2-`floodplainWidth` bzw. Ratio-Fallback. Kein Build, klassische Scripts.

## Dateien

| Datei | Inhalt | Zeilen |
| --- | --- | --- |
| `lab.js` | Basis/Terrain, Grid-Write, Partition, Konfluenz, Metriken | 482 |
| `river.js` | Spline/Sampling, `terrainFeatures`, `buildRiver`, `W`, `targetAt`, Rampen | 356 |
| `render.js` | Hillshade, Wasser/See, Displacement, Weight/Gradient/Laplace, Mesh | 523 |
| `brush.js` | UI, Presets, Sektionen, Terrain-Generatoren, Auto-Tal | 618 |
| `index.html` | Layout, Regler, Sektions-Buttons, Scripts | 126 |
| `tools/export_sections.js` | v2-Basisgelände, Fensterwahl, f32/JSON-Export | 468 |

Jede Datei <800; `river.js` ist der Split des alten Profil-/Build-Teils.

## Modell

**W(s) aus v2-Wasserstand, isoton.** Pro Sample bevorzugt `rawW = points[][2]`
(v2-`waterElevation`), sonst `min(base an ±bank) - freeboard`; danach
`W[0]=rawW[0]`, `W[i]=min(W[i-1]-minDrop*ds, rawW[i])` und zweifach
1D-C2-geglaettet. Ein Bett-Cap `W <= base + depth - 0.02` haelt `bedErr` bei
0. `q.W` ist absoluter Wasserspiegel; Bett = `W - depth(u)`, `depth` faellt von
`q.depth` am Kanalmittelpunkt auf 0 an `bankEnd`.

**Aue direkt aus v2-Edge.** `riverLine` liefert Edge-Objekte mit `width`,
`depth`, `order`, `floodplainWidth` und `[x,y,z]`-Punkten. Bei vorhandener
`floodplainWidth` gilt einseitig `a = floodplainWidth/2 - bankEnd` (kein
Ratio); sonst `a = 0.5*ratio*edgeWidth - bankEnd` mit Ratio 5.5 (Gebirge),
7.5 (Ebene), 9 (Delta), gedämpft durch `min(1, talW/T0)` und je `vf`
geklemmt. `CmaxAue` 2.0-3.5 m, `Fmax` 0.25-0.7 m, `f=max(32,1.5*a)`; die
Kurven werden 1D-C2-geglaettet. Daraus `leveeW=clamp(0.12*a,3,12)`,
`swampW=clamp(0.25*a,5,30)`, Levee 0.08-1.0 m, Backswamp 0.04-0.32 m
(Gebirge ~0).

**Kanal/Bank cut-first, kein C_max.** `T = min(base, W - depthProfile(u))`
mit `srcFade` nur fuer manuelle Linien; Edge-Kanten bleiben an Knoten
nahtlos. `hw0 = edgeWidth*scale*S.scale/2`. Die Kanalwand darf steil bleiben
(Gebirge ~19 m als Wand, nicht als breite Δ-Fläche).

**Aue-Zonen + T-Rampe.** Bis `leveeEnd` ein schmaler Peak
`base + leveeH*peakShape`, bis `swampEnd` eine flache Senke
`base - swampDrop*dip`, danach Floodplain `T ≈ base` (kein W-Plateau).
`softClamp` ist innerhalb `[base-CmaxAue, base+Fmax]` exakt, ausserhalb weich;
nur die Aue wird geklemmt. Fuer `u>aueEnd`: `T = lerp(Tedge, Bext,
smoother5(t))` mit `Bext = base(edge) + grad(base)(edge)·(p-edge)`
(slope-matched). `w=1` bis `aueEnd`, Quintic bis `aueEnd+f`, aussen 0:
`h = base + (T-base)*w`; Δ und ∇Δ am Rand ~0.

**Quelle/Muendung/Konfluenz.** SourceTaper und ein kurzer Muendungstaper
skalieren bei manuellen Linien `a,f,depth,bank` gemeinsam und blenden den
Kanal-Cut gegen das Gelaende. v2-Edge-Kanten bleiben an gemeinsamen Knoten
ohne per-Edge-Taper nahtlos. Konfluenz: ein Pegel pro Knoten (beide W blenden
auf `min`), PoU mit weicher Oeffnung; Seen sind nicht implementiert.

## Parameter (UI)

| Regler | Default | Bereich | Wirkung |
| --- | --- | --- | --- |
| `a0` | 120 | 40-260 | Aue-Basis vor `1/(1+lambda*cs)` |
| `lambda` | 10 | 0-30 | Querneigungs-Daempfung der Aue |
| `T0` | 90 | 20-240 | Referenz-Talbreite |
| `wmin/wmax` | 0.35/1.6 | 0-1 / 1-3 | Tal-Gate |
| `freeboard` | 0.4 | 0-2 | W unter der niedrigeren Bank |
| `minDrop` | 0.0015 | 0-0.01 | min. Laengsgefaelle von W |
| `aueOffset` | 0.2 | -0.3-0.5 | Alt-UI, aktuell ohne Wirkung (Aue = Basis) |
| `aueSlope` | 1.5 | 0-5 | Alt-UI, aktuell ohne Wirkung |
| `sourceTaper` | 60 | 40-80 | Quell-/Muendungstapert |
| `roughness` | 0.05 | 0-0.6 | Noise nur im aeusseren Falloff |
| `xa/xc` | 20/8 | - | longitudinales Kernel-X |
| `scale` | 0.5 | 0.25-1.5 | Modellmassstab |

Presets `Gebirge`, `Ebene`, `Adaptiv` erzeugen synthetische Terrainvarianten
und setzen `a0/lambda/T0/wmin/wmax`; `Adaptiv` ist links Gebirge, rechts Ebene.

## v2-Sektionen (Basisgelände)

`tools/export_sections.js` baut v2 mit `seed=7, res=1024`, nimmt nur
`sampleMonotone(core.heightGrid) * 1000` (Meter, **kein** v2-Carve) und
exportiert je 1 km x 1 km als 384x384 Float32 (cellM 2.604) plus JSON. Die
Fenster sind auf einen v2-Profilpunkt zentriert (Kante `order >= 1`), damit der
Fluss sichtbar im Fenster liegt.

| Sektion | xM / yM | Hoehe min-max | Auswahl |
| --- | --- | --- | --- |
| Gebirge | 38250 / 40750 | 594.5-796.8 m | max. Relief (208 m) mit Talteufe > 6 m, kein Wasser, 591 Profilpunkte / 2569 m Fluss |
| Ebene | 19000 / 14000 | 185.2-196.9 m | min. Relief (11.9 m) mit Fluss, Land ringsum, kein Wasser, 289 Punkte / 1418 m |
| Delta | 27000 / 57000 | 2.6-76.1 m | Flusspunkt <= 3 px am Meer, Seeanteil 29.8 %, 304 Punkte / 1757 m, 27 Muendungspunkte |

JSON: `width/height/min/max/unit`, `xM/yM/sizeM/cellM`, `riverLine` (alle
Profilkanten im Fenster, lokal in Metern; je Edge `edgeId`, `order`, `width`,
`depth`, `floodplainWidth` und Punkte `[x,y,waterElevation]`),
`riverLineNote`, `waterMask` (base64 Uint8, 1 = v2 `mask==0` Meer oder
`lakeGrid>=0` See), `waterLevel` (Meer 0) und `lakeLevels`. Alle drei Fenster
haben echte Profilkanten im Fenster; kein Fallback noetig.

## Shots

Server `python -m http.server 8768 --directory poc`, Edge headless,
`--virtual-time-budget=15000`, `?section=mountain|plain|delta&shot=1`.

| Shot | View | Messwerte |
| --- | --- | --- |
| `lab_section_mountain.png` | height | W 648.12 m, a 84.6 m, Aue/W 7.9 [6.6-8.4], Bettfehler 0.000, AueCut 0.21, maxCut 14.78, maxFill 1.95, maxGrad 3.886, maxKnick 19.942, Levee 1.00, Backswamp 0.32, hash 70d6b88f |
| `lab_section_plain.png` | height | W 186.31 m, a 84.1 m, Aue/W 7.0 [6.9-7.0], Bettfehler 0.000, AueCut 0.32, maxCut 2.20, maxFill 0.63, maxGrad 0.519, maxKnick 2.211, Levee 1.00, Backswamp 0.32, hash 55e3eceb |
| `lab_section_delta.png` | height | W 55.34 m, a 54.6 m, Aue/W 7.7 [7.0-7.9], Bettfehler 0.000, AueCut 0.32, maxCut 7.99, maxFill 1.53, maxGrad 1.812, maxKnick 8.088, Levee 0.97, Backswamp 0.32, hash c03bf128 |

Per Read geprueft: Gebirge zeigt zwei Fluesse in dunklen Talzuegen, schmalen
Kanal und steile Kanalwand (maxKnick ~19.9 m). Ebene zeigt den Fluss quer
durchs Fenster, breite Aue (Aue/W 7.0) mit sichtbarer Levee-Signatur
(maxFill 0.63). Delta zeigt das geglaettete Meer (29.8 % Seeanteil), Muendung
rechts der Mitte und ruhigere Δ-Werte ausserhalb der steilen Kanalwand. Die
Height-Ansicht glaettet fuer Float-Terrain nur die Hillshade-Normalen
(sigma 6 Zellen) und die Wasserdecke (sigma 12), um die Dreiecks-/Maskenkanten
des 69-m-v2-Rasters nicht als Mesh-Linien zu zeigen; Geometrie und Metriken
bleiben unveraendert.

## Presets

Buttons `Sektion Gebirge/Ebene/Delta` bzw. `?section=mountain|plain|delta`
laden `terrain/w2_sec_<name>.f32` + `.json`, bauen aus `riverLine` Edge-Objekte,
setzen `view=height` (Override per `?view=...`) und die Sektionsparameter
(`a0/lam/T0/wmin/wmax`). Manuell gezeichnete Linien und Presets werden zu
Edge-Objekten mit `width=S.cw`, `depth=S.tiefe` (Default 1.2), `order=2`,
`floodplainWidth=null`; sie nutzen damit den Ratio-Fallback. Wasser wird nur
dargestellt, nicht simuliert.

Die Hoehenskala (`terrainscale`) wird je Sektion aus `min/max` gesetzt
(Gebirge ~208 m, Ebene ~12 m, Delta ~74 m); der Regler ist nur Override.
`?section` braucht den HTTP-Server; ohne Server faellt der POC nicht mehr
still aufs alte Terrain zurueck, sondern meldet den Fehler und leert die
RiverLine.

## Abnahme / Checks

- `node --check lab.js river.js render.js brush.js tools/export_sections.js`
  OK; kein BOM; alle Dateien <800 Zeilen (max. 618).
- Export deterministisch: Terrain-Hash `93d449fd`; Sektions-Hashes der
  gerenderten Δ-Ansicht `70d6b88f` / `55e3eceb` / `c03bf128`.
- Headless gerendert mit `--window-size=768,768`,
  `--virtual-time-budget=20000`, Screenshots per Read geprueft; keine
  Aenderung ausserhalb `poc/ribbon-lab`, `poc/world-v2` unveraendert.

## Offene Punkte

- Der Kanal bleibt bewusst ohne `C_max` cut-first; im Gebirge entstehen
  maxCut 14.78 m und maxGrad 3.886 m als steile Kanalwand, nicht als breite
  Aue-Fläche (AueCut 0.21 m).
- `a0/lam/T0/wmin/wmax` wirken nur noch im Ratio-Fallback fuer manuelle
  Linien; v2-Kanten nutzen `width`/`depth`/`floodplainWidth` direkt.
- `sampleMonotone` liefert das v2-Raster (69 m); das 1-km-Fenster wirkt im
  Height-Shot reliefarm, weil nur die grossen Formen erhalten sind.
- `waterMask` ist 1 Bit pro 2.6-m-Zelle aus dem 69-m-v2-Raster; die
  Anzeige glaettet, das JSON nicht. Wasserlevel ist nur als See-/Meerwert
  exportiert, nicht pro Zelle.
- POC-Massstab ist 1024 Einheiten fuer 1000 m; `riverLine` wird beim Laden
  mit 1024/1000 skaliert.
- Keine M2-/M3-Abnahme; dies ist ein POC-Sichtcheck, kein Vollsuite-Lauf.
