# Ribbon Lab

Browser-POC fuer ein terrain-adaptives Flussprofil: isotoner Wasserspiegel aus
dem Talweg, cut-first im Kanal ohne `C_max`, weiche Aue-Caps, slope-matched
T-Rampe und eine Aue, die mit Querneigung und Talbreite waechst. Kein Build,
klassische Scripts.

## Dateien

| Datei | Inhalt | Zeilen |
| --- | --- | --- |
| `lab.js` | Basis/Terrain, Grid-Write, Partition, Konfluenz, Metriken | 452 |
| `river.js` | Spline/Sampling, `terrainFeatures`, `buildRiver`, `W`, `targetAt`, Rampen | 302 |
| `render.js` | Hillshade, Wasser/See, Displacement, Weight/Gradient/Laplace, Mesh | 519 |
| `brush.js` | UI, Presets, Sektionen, Terrain-Generatoren, Auto-Tal | 601 |
| `index.html` | Layout, Regler, Sektions-Buttons, Scripts | 126 |
| `tools/export_sections.js` | v2-Basisgelände, Fensterwahl, f32/JSON-Export | 444 |

Jede Datei <800; `river.js` ist der Split des alten Profil-/Build-Teils.

## Modell

**W(s) isoton aus dem Talweg.** Pro Sample `rawW = min(base an ±bank) -
freeboard`; dann `W[0]=rawW[0]`, `W[i]=min(W[i-1]-minDrop*ds, rawW[i])` und
zweifach 1D-C2-geglaettet. `q.W` ist absoluter Wasserspiegel; Quelle/Muendung
folgen der Sample-Reihenfolge. Bett = `W - depth(u)`, `depth` faellt von
`q.depth` am Kanalmittelpunkt auf 0 an `bankEnd`.

**Gelaendeabhaengige Aue.** Querprofil ±120 m in 2-m-Schritten liefert
`cs=max|h-hc|/dist`, `talW` bis `h-hc>H_rise` (3 m) oder `|slope|>s_break`
(0.35), `conc=2hc-hL-hR`, `vf=smoother5(clamp((cs-0.04)/0.12,0,1))`
(1=Gebirge, 0=Ebene), danach 1D geglaettet. `aRaw =
a0/(1+lambda*cs) * clamp(talW/T0,wmin,wmax) * (1+0.01*max(0,conc))`; alle
Kurven (`a,f,Cmax,depth,bank`) werden 1D-C2-geglaettet. Mix Gebirge/Ebene:
a 10-30/80-160 m, Bank 2-4/8-16 m, depth 1.5-2.5/0.8-1.4 m,
CmaxAue 1.0-1.5/3-4 m, Fmax 0.2/0.5-0.8 m, `f=max(32,1.5*a)`.

**Kanal/Bank cut-first, kein C_max.** `T = min(base, W - depthProfile(u))`.
Die Bankoberkante blendet zwischen Wasserspiegel und Gelaende (Proximity
`prox` aus `base-(W+aueOffset)` relativ zu `CmaxAue`), damit auf steilen
Haengen kein Sprung entsteht. In tiefen Erosionsrinnen wird `bank` lokal auf
`cut/2.2` verbreitert; die Wandsteigung bleibt dadurch < 3.6 m/m.

**Weiche Aue-Caps + T-Rampe.** `flat = W + aueOffset - aueSlope/100*(u-bankEnd)`;
`Ta = softClamp(flat, base-CmaxAue, base+Fmax, k=1.5)` (exponentielle weiche
Klemme, nie ausserhalb der Grenzen), `T = base + (Ta-base)*prox`. Fuer
`u>aueEnd`: `T = lerp(Tedge, Bext, smoother5(t))` mit
`Bext = base(edge) + grad(base)(edge)·(p-edge)` (slope-matched), danach weich
auf `[base-CmaxAue, base+Fmax]` geklemmt. `w=1` bis `aueEnd`, Quintic bis
`aueEnd+f`, aussen 0: `h = base + (T-base)*w`; Δ und ∇Δ am Rand ~0.

**Quelle/Muendung/Konfluenz.** SourceTaper und ein kurzer Muendungstaper
skalieren `a,f,depth,bank` gemeinsam und blenden den Kanal-Cut gegen das
Gelaende (kein Quell-/Muendungsloch). Konfluenz: ein Pegel pro Knoten (beide
W blenden auf `min`), PoU mit weicher Oeffnung; Seen sind nicht implementiert.

## Parameter (UI)

| Regler | Default | Bereich | Wirkung |
| --- | --- | --- | --- |
| `a0` | 120 | 40-260 | Aue-Basis vor `1/(1+lambda*cs)` |
| `lambda` | 10 | 0-30 | Querneigungs-Daempfung der Aue |
| `T0` | 90 | 20-240 | Referenz-Talbreite |
| `wmin/wmax` | 0.35/1.6 | 0-1 / 1-3 | Tal-Gate |
| `freeboard` | 0.4 | 0-2 | W unter der niedrigeren Bank |
| `minDrop` | 0.0015 | 0-0.01 | min. Laengsgefaelle von W |
| `aueOffset` | 0.2 | -0.3-0.5 | Aue ueber W |
| `aueSlope` | 1.5 | 0-5 | sanfte Querneigung der Aue |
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
Profilkanten im Fenster, lokal in Metern, Punkte `[x,y,waterElevation]`),
`riverLineNote`, `waterMask` (base64 Uint8, 1 = v2 `mask==0` Meer oder
`lakeGrid>=0` See), `waterLevel` (Meer 0) und `lakeLevels`. Alle drei Fenster
haben echte Profilkanten im Fenster; kein Fallback noetig.

## Shots

Server `python -m http.server 8768 --directory poc`, Edge headless,
`--virtual-time-budget=15000`, `?section=mountain|plain|delta&shot=1`.

| Shot | View | Messwerte |
| --- | --- | --- |
| `lab_section_mountain.png` | height | W 633.96 m, a 18.7 m, vf 0.09 (Ge/Be 4/22, vf 1.00/0.03), Bettfehler 0.000, maxGrad 3.376, maxKnick 8.512, maxCut 18.98, hash 560f8284 |
| `lab_section_plain.png` | height | W 186.11 m, a 166.3 m, vf 0.00, Bettfehler 0.000, maxGrad 0.357, maxKnick 1.979, maxCut 2.10, hash 20e084e1 |
| `lab_section_delta.png` | height | W 55.60 m, a 126.9 m, vf 0.00, Bettfehler 0.000, maxGrad 0.433, maxKnick 2.670, maxCut 2.92, hash eef51e65 |

Per Read geprueft: Gebirge zeigt das reale v2-Hochrelief mit zwei Fluessen in
breiten, dunklen Talzuegen, schmaler Aue (a 18.7, vf 0.09) und ohne
Mesh-Linien. Ebene ist glattes Flachland (11.9 m Relief) mit Fluss quer durchs
Fenster, breiter Aue (a 166.3) und ohne Facetten. Delta zeigt das geglaettete
Meer (29.8 % Seeanteil) und eine Muendung rechts der Mitte; Fluss-Wasser kommt
aus dem POC-Modell. Die Height-Ansicht glaettet fuer Float-Terrain nur die
Hillshade-Normalen (sigma 6 Zellen) und die Wasserdecke (sigma 12), um die
Dreiecks-/Maskenkanten des 69-m-v2-Rasters nicht als Mesh-Linien zu zeigen;
Geometrie und Metriken bleiben unveraendert.

## Presets

Buttons `Sektion Gebirge/Ebene/Delta` bzw. `?section=mountain|plain|delta`
laden `terrain/w2_sec_<name>.f32` + `.json`, setzen `riverLine` (sonst
Auto-Tal), `view=height` und die Sektionsparameter (`a0/lam/T0/wmin/wmax`).
Die bestehende Aue (chi, isotones W, softCaps) bleibt unveraendert; Wasser
wird nur dargestellt, nicht modelliert.

Die Hoehenskala (`terrainscale`) wird je Sektion aus `min/max` gesetzt
(Gebirge ~208 m, Ebene ~12 m, Delta ~74 m); der Regler ist nur Override.
`?section` braucht den HTTP-Server; ohne Server faellt der POC nicht mehr
still aufs alte Terrain zurueck, sondern meldet den Fehler und leert die
RiverLine.

## Abnahme / Checks

- `node --check lab.js river.js render.js brush.js tools/export_sections.js`
  OK; kein BOM; alle Dateien <800 Zeilen.
- Export deterministisch: Terrain-Hash `93d449fd`, Sektions-Hashes
  `560f8284` / `20e084e1` / `eef51e65`.
- Headless gerendert mit `--window-size=900,900`, Screenshots per Read
  geprueft; keine Aenderung ausserhalb `poc/ribbon-lab`.

## Offene Punkte

- `bank` wird in tiefen Rinnen ueber die 2-4-m-Spanne hinaus verbreitert, um
  die Wandsteigung zu begrenzen (Teil des Cut-first-Kompromisses); im
  Gebirge entsteht dadurch maxCut 18.98 m und maxGrad 3.376.
- `sampleMonotone` liefert das v2-Raster (69 m); das 1-km-Fenster wirkt im
  Height-Shot reliefarm, weil nur die grossen Formen erhalten sind.
- `waterMask` ist 1 Bit pro 2.6-m-Zelle aus dem 69-m-v2-Raster; die
  Anzeige glaettet, das JSON nicht. Wasserlevel ist nur als See-/Meerwert
  exportiert, nicht pro Zelle.
- POC-Massstab ist 1024 Einheiten fuer 1000 m; `riverLine` wird beim Laden
  mit 1024/1000 skaliert.
- Keine M2-/M3-Abnahme; dies ist ein POC-Sichtcheck, kein Vollsuite-Lauf.
