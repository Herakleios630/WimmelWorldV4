# Ribbon Lab

Browser-POC: Delta im Terrain-Grid, ein Hoehenfeld, Cut/Fill-limitiertes
U-Profil mit cross-slope, breiter C2-Falloff, SourceTaper, Partition-of-Unity-
Konfluenz und Debug-Views. Kein Build, klassische Scripts.

## Dateien

| Datei | Inhalt | Zeilen |
| --- | --- | --- |
| `lab.js` | Profil, Build, Spline-Projektion, Grid-Write, Partition | 642 |
| `render.js` | Hillshade/Draw, Displacement, Weight/Gradient/Laplace, Section | 383 |
| `brush.js` | UI, Presets, Zeichnen, Terrain (PNG/f32), Auto-Tal | 436 |
| `index.html` | Layout, Canvas, Regler, Scripts | 129 |

Jede Datei <800.

## Cut/Fill-Profil

Regler `C_max` (Default 3 m), `F_max` (0.5 m), `aueOffset` (-0.3..0.5).
Kanal/Bank cut-first: `T = clamp(min(base, W - depthProfile(u)), base-C_max, base)`;
Aue `T_aue = W + aueOffset - gentleLateral(u)`, dann
`T = clamp(T_aue, base-C_max, base+F_max)`. Keine absolute flache Aue ueber
den Hang; die Aue folgt dem Wasser mit Cross-Slope und wird relativ zur
Basis begrenzt.

Wall/Falloff: eine C2-Quintic von der Aue-Kante zur Basis. `f = Influence x Aue`
(Default 1 -> 39.4 m, >=32-40); `h = base + (T-base)*w`, `w=1` bis Aue-Kante,
Quintic bis f; ausserhalb 0. SourceTaper 40-80 m (Default 60): Aue/f/Depth
gleichzeitig gegen 0, ohne radialen Pool/Faecher. Noise nur im aeusseren
Falloff, Maske `sin^2`/`4w(1-w)` an beiden Raendern 0.

Konfluenz: Partition of Unity `wSum`/weighted T; Oeffnung mit `a_eff` weich;
keine harten Ecken.

## Views

- `displacement`: Rot=Cut, Weiss=0, Gruen=Fill; 384er-Gitter mit duennen
  Linien alle 4 Zellen; Legende Delta-Min/Max; keine Hillshade, kein Mesh.
- `weight`: w 0..1 grau. `gradient`: |grad Delta| grau (harte Kanten).
  `laplacian`: |lap Delta|. `height`: eine Hillshade aus hFinal.
- `section`: alt (harte Zonen) vs neu (cut-limitiertes U).

## Shots

`python -m http.server 8768 --directory poc` + Edge `Start-Process -Wait`;
Float-Bin + `river=auto`, `influence=1`, C_max 3, F_max 0.5, `shot=1`.

| Shot | View | Messwerte |
| --- | --- | --- |
| `lab_cut_grid.png` | displacement | Delta -3.00/+0.49 m; maxCut 3.00; maxFill 0.49; f 39.4; edge 0.06 |
| `lab_cut_height.png` | height | maxGrad 0.782; maxKnick 3.614 |
| `lab_cut_weight.png` | weight | w-Feld |
| `lab_cut_gradient.png` | gradient | |grad Delta| |

Vorher (Influence 1, ohne Caps): Delta -5.02/+1.74 m, maxGrad 1.883,
maxKnick 7.023, maxCut 5.02, maxFill 1.74.
Nachher: maxCut 3.00 <= C_max+0.2; maxFill 0.49 <= F_max+0.1;
maxGrad 0.782; maxKnick 3.614 (<40). Der Canyon ist weg (Cut-Cap/Cut-first);
die Hoehe zeigt eine saubere Rinne statt der tiefen Kerbe.

Grid/Height per Read geprueft: Grid-Linien sichtbar, Rot/Gruen-Intensitaet,
kein Mesh; Height ohne Canyon. Weight-/Gradient-Shots sind gerendert
(`lab_cut_weight.png`, `lab_cut_gradient.png`).

Der Auto-Tal-Start liegt im zentralen Hochbereich; die W2-Base ist monoton,
daher eine Steilabstiegs-Linie. Ein manuelles `valley`-Preset entlang der
niedrigsten Zellen ist nicht separat implementiert.

## Checks / Zeit

- `node --check lab.js`, `render.js`, `brush.js` OK; kein BOM; keine
  Kommentare; jede Datei <800.
- Virtual-Time-Headless: 0 ms (nicht belastbar); vorherige reale Messung
  ~133 ms, Groessenordnung <1 s.

## Offene Punkte

- Cut-Cap sitzt auch auf Kanal/Bank (Cut-first + C_max), damit maxCut <=3.2;
  die Rinne ist dadurch lokal flacher.
- Confluence-Partition ist implementiert, aber die Shots nutzen eine Linie;
  kein Konfluenz-Shot in dieser Runde.
- Manuelles `valley`-Preset fehlt; Auto-Tal folgt der monotonen Base.
- Weight/Gradient-Shots wurden gerendert, aber im 24-Call-Budget nicht mehr
  per Read geprueft.
- Keine Aenderung an `poc/world-v2`.
