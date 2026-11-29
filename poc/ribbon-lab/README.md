# Ribbon Lab

Browser-POC fuer ein terrain-adaptives Flussprofil: isotoner Wasserspiegel aus
dem Talweg, cut-first im Kanal ohne `C_max`, weiche Aue-Caps, slope-matched
T-Rampe und eine Aue, die mit Querneigung und Talbreite waechst. Kein Build,
klassische Scripts.

## Dateien

| Datei | Inhalt | Zeilen |
| --- | --- | --- |
| `lab.js` | Basis/Terrain, Grid-Write, Partition, Konfluenz, Metriken | 453 |
| `river.js` | Spline/Sampling, `terrainFeatures`, `buildRiver`, `W`, `targetAt`, Rampen | 303 |
| `render.js` | Hillshade, Displacement, Weight/Gradient/Laplace, Doppel-Section, Mesh | 437 |
| `brush.js` | UI, Presets, Terrain-Generatoren (Gebirge/Ebene/Adaptiv), Auto-Tal | 496 |
| `index.html` | Layout, Regler, Scripts | 121 |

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

## Shots

Server `python -m http.server 8768 --directory poc`, Edge headless,
`--virtual-time-budget=12000`, Float-Bin `terrain/w2_base_1km.f32` + `river=auto`.
`grid`/`height` nutzen Float-Bin + Auto-Linie; die Auto-Linie im W2-Tal ist
`vf≈0`, daher zeigt `lab_adaptive_section.png` den Ge/Be-Vergleich auf dem
synthetischen `adaptive`-Preset. `lab_adaptive_section_float.png` ist dieselbe
Section auf der Float-Bin-Auto-Linie (a 54 vs 151 m, vf 0.00/0.02).

| Shot | View | Messwerte |
| --- | --- | --- |
| `lab_adaptive_grid.png` | displacement | W2: Delta -2.26/+0.41 m, maxGrad 0.280 |
| `lab_adaptive_height.png` | height | W2: maxGrad 0.280, maxKnick 1.909 |
| `lab_adaptive_section.png` | section | Gebirge a 9.7 (vf 1.00) vs Ebene a 123.5 m (vf 0.00) |
| `lab_adaptive_section_float.png` | section | Float-Bin: a 54.3 vs 150.9 m, vf 0.00/0.02 |

Per Read geprueft: Grid zeigt einen duennen Kanal-Cut (nicht aufgefuellt) und
ein breites, hangabhaengiges Aue-Band; keine Mesh-Linien im Delta. Height zeigt
die Basisreliefs (W2) mit glattem, flachem Cut (maxGrad 0.280). Section:
Gebirge schmal/steil (a 9.7, bank 3.0), Ebene breit/flach (a 123.5, bank 12.0).
Der W2-Auto-Schnitt ist eine reliefarme Talsohle, daher dort `vf≈0`.

## Abnahme / Messwerte

| Metrik | Alt (README) | Adaptiv neu | Float-Bin W2 neu |
| --- | --- | --- | --- |
| Bettfehler | - | 0.000 m | 0.000 m |
| maxCut (Kanal) | 3.00 | 19.51 | 2.26 |
| maxCut Aue | - | 2.12 | 1.78 |
| maxFill | 0.49 | 0.15 | 0.41 |
| maxGrad | 0.782 | 3.569 | 0.280 |
| maxKnick | 3.614 | 8.566 | 1.909 |
| Δ Rand | 0.06 | 0.006 | 0.005 |

Der Kanal-Cut ist bewusst nicht mehr durch `C_max` begrenzt (cut-first); die
19.5 m entstehen nur in der steilen Gebirgsrinne des synthetischen Presets,
die Aue-Caps bleiben mit 2.12 m <= CmaxAue(2.05)+0.2. Der W2-Lauf ist mit
2.26 m Cut, 0.41 m Fill, 0.280 Grad und 1.909 Knick deutlich smoother als der
alte Stand. `a vs cs`: Gebirge 14 m / Ebene 123 m (vf 1.00/0.00).

## Checks / Zeit

- `node --check lab.js river.js render.js brush.js` OK; kein BOM; keine
  Kommentare; jede Datei <800 Zeilen.
- Determinismus: Delta-Hash zweimal identisch (`a6031c36` adaptive,
  `cccf4ba5` Float-Bin W2).
- Reale Renderzeit adaptiv 471-780 ms (erster Lauf inkl. Terrain), <1 s;
  im Headless-Virtual-Time wird der async Float-Lauf als 0 ms gemeldet.
- Keine Aenderung ausserhalb `poc/ribbon-lab`.

## Offene Punkte

- `bank` wird in tiefen Rinnen ueber die 2-4-m-Spanne hinaus verbreitert, um
  die Wandsteigung zu begrenzen (Teil des Cut-first-Kompromisses).
- Die Float-Bin-Auto-Linie liegt in einer reliefarmen Talsohle (`vf≈0`); ein
  Gebirge/Ebene-Section-Shot darauf zeigt nur die Talbreiten-Variation.
- Seen an der Konfluenz sind nicht implementiert; Konfluenz-Shots fehlen in
  dieser Runde.
