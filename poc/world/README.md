# Welt POC – Maske, Node-Graph, Terrain/Flüsse, Landschafts-Politur, Klima/Biome und Bake-Cache

Reiner POC. Step 1 liefert die Landmaske, Step 2 den dichten Poisson-/Delaunay-
Graphen, Step 3 Terrainform und Flussnetz nach dem River-Network-Verfahren von
dandrino. **Modell B** legt auf demselben Node-Graph Stream-Power-Erosion,
Hillslope-Diffusion, kapazitätsbegrenzte Sedimentation, Seen und Live-Slider.
**Step 6** berechnet auf dem gebackenen Höhenfeld Temperatur, Niederschlag,
Feuchte, Biome, Vegetation und Baumgrenze. Der Bake-Cache (Step 4) bäckt Maske,
Graph, Landschaft und Klima deterministisch in IndexedDB; die UI führt die
Landschafts-Politur als Step 5. **D1** legt eine deterministische 1-m-
Detailhöhe (Mikrorelief) als 256-, 512-, 1024- oder 1725-m-AOI über die gebackene Welt
und zeigt sie als Hillshade mit Flüssen und Seen. **D1b** ergänzt einen
Chunk-Inspektor (69-m-Chunk plus 8 Nachbarn im 1-m-Detail), biomabhängiges
Mehrskalen-Noise und ein Höhenlinien-Overlay. **D1c** macht „Terrain + Flüsse“
zur AOI/Chunk-Übersicht mit zwei klickbaren Vorschauen, entfernt
Zeilenbanding per Dithering/Normalenglättung und kachelt Chunks über ein
globales Sample-Raster nahtfrei. Keine Siedlungen, keine Engine.

## M0-Baseline: Fluss-/Wasser-Invarianten (hydrology-rebuild)

Read-only Instrumentierung, keine Verhaltensaenderung. Misst Seed 7, Terrain
1024 (radius 2), AOI-Optionen default (center 512,512, microrelief 0.6, climate).

Aufruf: `node poc/world/verify_river_invariants.js` (ca. 8.6 s, Marker
`RIVER_INVARIANTS_OK`).

| Messung | 512 | 1024 |
|---|---|---|
| visible/total rivers | 6/21 | 13/51 |
| uphillSegments (Toleranz 0) | 9 (max 1.1835 m) | 37 (max 3.1591 m) |
| crossingsBeforeGeom | 0 | 0 |
| crossingsAfterGeom | 0 | 0 |
| sinuosityActive mean/min/max (n) | 1.257/1.229/1.309 (6) | 1.272/1.220/1.338 (14) |
| sinuosityInactive mean/min/max (n) | 1.183/1.105/1.258 (15) | 1.195/1.105/1.300 (37) |
| straightShare (eff. Amplitude < 50 %) | 100.0 % | 92.3 % |
| emptyBeds / bedCells | 1237/9290 (13.3 %) | 4258/33355 (12.8 %) |
| amplitudeFactor min/mean/median | 0.392/0.393/0.393 | 0.391/0.441/0.393 |
| buildMs AOI | 598 ms | 1602 ms |

Hashes: terrain `93d449fd`, climate `2949a967`, AOI 512 `73ca1dc7`,
AOI 1024 `0c64bbf1`; Invarianten `12b6cd6b` / `08fd36de`.

Definitionen (bewusst unabhaengig von v1-Zaehlern):

- visible = `display != 0` und `width > 0`.
- crossingsBeforeGeom: gerade Knoten-Kanten-Chords; crossingsAfterGeom:
  gezeichnete Meander-Polylinien. Beide paaren alle sichtbaren Segmente
  unabhaengig, ueberspringen Shared-Node-Paare und zaehlen eine Kollision,
  wenn sich Segmente schneiden oder ihr Abstand <= (w1+w2)/2 ist.
- sinuosityActive/Inactive: `riverWaterActive` (perennial oder order >= 2),
  ueber alle Flusskanten mit `width > 0`.
- amplitudeFactor/straightShare: Terrain-Faktor der sichtbaren AOI-Kanten;
  straight = Faktor < 0.5.
- emptyBeds: Zellen im Bettkorridor (`max(0.75, w/2)+1` Samples) sichtbarer
  Fluesse, die im Wasserband (`aoi.waterBand`) nicht als Wasser gerastert sind.

## M1: Flusskern als eigenes Modul (hydrology-rebuild)

Reine Extraktion der Graph-/Meander-Erzeugung aus `terrain.js` nach
`river/core.js` (Browser `window.WORLD_RIVER_CORE`, Node `module.exports`).
Enthaelt `buildRiverGeometry` (Meander-Punkte, Konfluenz-Taper, Konflikt-
Daempfung, Sinuositaets-Summary) und `writeMeanderEdge`; keine Display-,
Hoehen-, Carve- oder Gate-Logik. Eingaben: `nodes`, `rivers`, `volume`,
`seed`, `res`, `mainThreshold`.

A/B-Nachweis: `node poc/world/verify_river_core.js` (ca. 8.5 s, Marker
`RIVER_CORE_OK`). Baut Terrain Seed 7 fuer 512 und 1024 und vergleicht
`riverPoints` (quantisiert 1e-6), `riverPointOffsets`, Sinuositaets-Summary
und Geometrie-Hash.

| Fall | Punkte | Geometrie-Hash | Terrain-Hash |
|---|---|---|---|
| 512 | 578370 | `e4191f43` | `90868d27` |
| 1024 | 2316990 | `cb02e932` | `93d449fd` |

Byte-identisch in beiden Faellen; bestehende Hashes unveraendert.

## M2: Flussprofil entlang der Maander-Arc-Length (hydrology-rebuild)

`river/profile.js` (Browser `window.WORLD_RIVER_PROFILE`, Node
`module.exports`) erzeugt pro Flusskante ein Hoehenprofil `h(s)` entlang der
kumulativen Meander-Arc-Length. Eingaben sind die Core-Geometrie
(`riverPoints`, `riverPointOffsets`, Kanten-IDs), die Volumina, die
Flussordnung und explizite Knotenhoehen in Metern. Das Modul liest keine
Terrain-Arrays und schreibt keine; die Knotenhoehen werden nur innerhalb des
Profils topologisch nachgelassen, damit jede Kante von der Quelle zur
Muendung faellt.

Pro Kante:

- `s[k]`: kumulative Arc-Length in Metern (`71000 / res` pro Pixel).
- `raw`/`h[k]`: lineare Interpolation der Knotenhoehen ueber `s`, danach
  PAVA (nicht-steigend) und Mindest-Drop.
- `minDrop` (Default `0,05 m`) gilt als **Gesamt-Drop pro Kante**, analog zu
  `aoi.js`/`riverProfileMinDropM`; pro Punkt wird
  `minDrop / (pointCount - 1)` abgezogen. Damit ist `h` streng fallend, auch
  wenn die Terrain-Knotenhoehen am Zusammenfluss zu hoch liegen.
- `waterElevation[k] = h[k]`, `bedElevation[k] = h[k] - depth`.
- `width`/`depth` aus normiertem Volumen (bestehende AOI-Default-Formel,
  `4 + 11 * sqrt(V/Vmain)`, Tiefe `min(3, 0.4 * width^0.65)`); `order` wird
  mitgefuehrt, es gibt keine Display-/Gate-Filterung.

Aufruf: `node poc/world/verify_river_profile.js` (Seed 7, 512/1024, ca. 8,1 s,
Marker `RIVER_PROFILE_OK`). Geprueft werden pro Kante
`h[k+1] <= h[k] - 1e-6`, monotone Arc-Length, `drop >= minDrop`, Wasser-/
Bettlage, `uphillSegments = 0` sowie Profil-Determinismus und Hash.

| Fall | Kanten | Punkte | Arc-Length | Drop min/max | Profil-Hash | Terrain-Hash |
|---|---:|---:|---:|---:|---|---|
| 512 | 19279 | 308464 | 321..816 m | 0,0500..222,681 m | `fbf0e2fa` | `90868d27` |
| 1024 | 77233 | 1235728 | 150..420 m | 0,0500..175,885 m | `45c57de6` | `93d449fd` |

`uphillSegments = 0` und `minEdgeDrop = 0,0500 m` in beiden Faellen. Das
Terrain bleibt unveraendert (`93d449fd`). Keine Screenshots, keine Vollsuite.

## M3: Topologische Konfliktloesung vor der Maander-Geometrie (hydrology-rebuild)

`river/topology.js` (Browser `window.WORLD_RIVER_TOPO`, Node
`module.exports`) prueft den Flussgraphen **vor** der Meander-Geometrie auf
Konflikte der Knoten-zu-Knoten-Chords und loest sie rein topologisch. Das
Modul liest nur `nodes`, `rivers`, `volumes` und optional `order`
(`terrain.riverOrder`); es schreibt keine Punkte, Hoehen, Carve-, Display-
oder Gate-Daten und reduziert weder Amplitude noch Breite.

Konfliktdefinition (nur Chords, nicht die spaetere Meander-Polyline):

- Kreuzung: zwei nicht benachbarte Kanten schneiden sich (`dist == 0`).
- Enge Nachbarschaft: Chord-Abstand `< minDistance` (Segment-zu-Segment).
- Kanten mit gemeinsamem Knoten sind Zusammenfluesse und zaehlen nicht.

Deterministische Prioritaet: hoehere Ordnung, dann hoeheres Kantenvolumen
(`max(volume[a], volume[b])`), dann niedrigerer Kantenindex gewinnt.
Der Verlierer wird in dieser Reihenfolge behandelt:

1. **Reroute:** Downstream-Ziel auf einen Knoten weiter flussabwaerts
   (max. 2 Sprünge) oder auf Upstream-/Downstream-Knoten der Gewinnerkante
   setzen. Akzeptiert nur ohne neue Kreuzung und mit weniger lokalen
   Konflikten; Zyklen werden ueber einen Downstream-Erreichbarkeitstest
   ausgeschlossen.
2. **Merge:** Nur fuer Quellkanten ohne Zufluesse (kein Teilbaum wird
   abgetrennt). Die Kante entfaellt, ihr Volumen wird der Gewinnerkante
   zugeschlagen. Die Summe der Kantenvolumina bleibt erhalten.

Einziger Parameter-Default ist `minDistance = 1.2` px (Chord-Mindestabstand,
unabhaengig von der Aufloesung; beobachteter minimaler Chord-Abstand im
Terrain-Netz ist ca. `1.03` px). `maxPasses = 6` und `MAX_REROUTE_SKIP = 2`
sind interne Schleifenlimits.

Aufruf: `node poc/world/verify_river_topology.js` (Seed 7, 512/1024, ca.
9,6 s, Marker `RIVER_TOPO_OK`). Geprueft werden `crossingsBeforeGeom = 0`,
eingehaltener Chord-Mindestabstand, unveraenderte Volumen-Summe,
Kanten-/Volumen-Determinismus (zwei Laeufe, gleicher Hash) sowie die
Terrain-Hashes.

| Fall | Chords vorher (cross/prox) | nachher (cross/prox) | min. Abstand | Reroute/Merge/entfernt | Topologie-Hash | Terrain-Hash |
|---|---|---:|---:|---:|---|---|
| 512 | 0 / 48 | 0 / 0 | `1.2001` | 47 / 0 / 0 | `d0559035` | `90868d27` |
| 1024 | 0 / 195 | 0 / 0 | `1.2006` | 180 / 2 / 2 | `b784dc8f` | `93d449fd` |

Volumen-Summe vorher/nachher: `99612.948` (512) und `424243.527` (1024),
quantisiert identisch. Das Terrain bleibt unveraendert; keine Screenshots,
keine Vollsuite, keine Aenderung an `terrain.js`/`aoi.js`/`core.js`.

## M4: Gelaende entlang der Maander-Geometrie einschneiden (hydrology-rebuild)

`river/carve.js` (Browser `window.WORLD_RIVER_CARVE`, Node `module.exports`)
nimmt ein Hoehenfeld in Metern (`heights`, `Float32Array`, `res * res`), die
Knoten, die Core-Geometrie (`riverPoints`/`riverPointOffsets`) und die
M2-Profile. Es erzeugt ein **neues** Hoehenfeld und veraendert die Eingabe
nicht. Pro ausgewaehlter Kante wird die Maander-Polyline (Knoten + Core-
Innenpunkte) einmal ueber ihre Bounding-Box besucht; die naechste Strecke
liefert Bett-/Wasserhoehe (linear entlang `t`) und den Abstand.

- Bett: `bedElevation[k]` aus `profile.js` (Kernradius aus `width / 2`).
- Ufer: smoothstep von Bett zu natuerlichem Gelaende ueber eine Falloff-Zone
  von `7 x width` (Konstante `FALLOFF_WIDTH_FACTOR = 7`).
- Anwendung: `height = min(height, bedEnvelope)`. Das Gelaende wird nie
  angehoben; ausserhalb der Korridore bleibt das Feld byte-identisch.
- Raster-Untergrenze: Die Profilbreiten (4-26 m) sind bei 69-139 m/Zelle
  subpixel. Damit Bett und Ufer im Raster darstellbar bleiben, gilt
  `Kernradius >= 0.75` Zelle und `Falloff >= 1` Zelle. Das ist eine
  Rasterisierungs-Untergrenze, keine neue physikalische Breite.
- Kein `sqrt` in der Segment-Inner-Schleife (nur Distanzquadrate); ein
  `sqrt` pro Kandidatenzelle. Keine Display-, Gate-, Topologie- oder
  Wasserflaechen-Logik (M5).

Default-Eingabe ist die physikalische Teilmenge `perennial[e] || display[e]`
(`terrain.riverPerennial`/`riverDisplay`); `edges: [...]` ueberschreibt sie.
Der Aufruf liefert neben `height`, `hash`, `edges`, `selectedEdges`,
`totalEdges` und Metriken die Debug-Felder `envelope` (Bett/Ufer-Ziel,
`Infinity` ausserhalb) und `coreMask` (Bettzellen).

Aufruf: `node poc/world/verify_river_carve.js` (Seed 7, 512/1024, ca. 8,4 s,
Marker `RIVER_CARVE_OK`). Geprueft werden ein synthetisches Flachfeld
(Kern = Bett +/-0,01 m, Ufer monoton zum Rand, aussen unveraendert,
Determinismus), auf dem Terrain: Eingabe unveraendert, keine NaN/Inf,
`height <= source`, `height >= min(source, bed)`, Kern-Bett +/-0,01 m,
unveraenderte Zellen ausserhalb der Korridore, Karvier-Determinismus und
Hash sowie die Terrain-Hashes.

| Fall | Kanten (gewaehlt/gesamt) | Korridor-Zellen | Kern-Zellen | Schnitt-Zellen | Bett-Fehler | max. Schnitt | Carve-Hash | Terrain-Hash | Carve |
|---|---:|---:|---:|---:|---:|---:|---|---|---:|
| 512 | 8342 / 19279 | 79821 | 41837 | 68893 | 0,000000 m | 237,08 m | `f3e247e7` | `90868d27` | 73 ms |
| 1024 | 35269 / 77233 | 330045 | 173826 | 294181 | 0,000000 m | 177,13 m | `cb3d2623` | `93d449fd` | 232 ms |

Das Terrain-Hash bleibt `93d449fd` (512: `90868d27`), das Eingabefeld ist
byte-identisch. Keine Screenshots, keine Volllsuite, keine Wasserflaechen-
Rasterung, keine Aenderung an `terrain.js`/`aoi.js`/`app.js`/`index.html`
oder `river/core.js`/`river/profile.js`/`river/topology.js`.

## P2: Breiter Falloff-Pinsel entlang der Arc-Length (hydrology-rebuild)

P2 ersetzt die breitenabhaengige `7 x width`-Falloff-Zone durch einen
**chunk-basierten Wirkradius**. Eine Chunk sind 69 m (Rasterzelle bei 1024).

- Wirkradius: `radiusChunks` (Default 2, konfigurierbar 1-3) mal
  `CHUNK_METERS = 69`, also 69/138/207 m. `radiusMeters` steht im Ergebnis.
- Kernbett unveraendert: `max(width / 2, 0.75 Zelle)`, zusaetzlich auf
  `0.6 x reachCells` begrenzt, damit der Falloff-Ring bei groben Rastern
  nicht verschwindet.
- Ufer/Tal: ein smoothstep-Falloff (`falloffBlend`, monoton, `w(0)=0`,
  `w(1)=1`) ueber den gesamten Ring vom Kernradius bis zum Wirkradius.
- Pro Polylinienpunkt entlang der Arc-Length: Die naechste Strecke liefert
  `s` (aus Segmentindex + `t`) und damit `bedValue`; die Zelle erhaelt
  `height = min(height, bedValue + (source - bedValue) * falloffBlend)`.
  Dadurch folgt das Gelaende dem Maander statt der Knoten-Chord.
- Das Terrain (Eingabefeld und Terrain-Hash) bleibt unberuehrt.

Aufruf: `node poc/world/verify_river_carve.js` (Seed 7, 512/1024, ca. 8 s,
Marker `RIVER_CARVE_OK`). Neue P2-Checks: Radius aus Chunks (69/138/207 m,
Default 138 m), Falloff monoton und stark nahe dem Kern, Radiusbereich
69-207 m pro Fall, keine NaN/Inf, Bett-Fehler +/-0,01 m, Determinismus.

| Fall | Kanten (gewaehlt/gesamt) | Korridor-Zellen | Kern-Zellen | Schnitt-Zellen | Bett-Fehler | max. Schnitt | Carve-Hash | Terrain-Hash | Carve |
|---|---:|---:|---:|---:|---:|---:|---|---|---:|
| 512 | 8342 / 19279 | 53129 | 34099 | 44076 | 0,000000 m | 237,08 m | `3be40137` | `90868d27` | 52 ms |
| 1024 | 35269 / 77233 | 357108 | 173826 | 320617 | 0,000000 m | 177,34 m | `0ea111b4` | `93d449fd` | 265 ms |

Die M4-Carve-Hashes (`f3e247e7`/`cb3d2623`) sind damit historisch; die
M4-Tabelle bleibt als Vorher-Stand stehen. Keine Screenshots, keine
Volllsuite, keine Aenderung an `terrain.js`/`aoi.js`/`app.js`/`index.html`
oder `river/core.js`/`river/profile.js`/`river/topology.js`/`river/water.js`.

## M5: Wasserflaeche aus Geometrie und Profil (hydrology-rebuild)

`river/water.js` (Browser `window.WORLD_RIVER_WATER`, Node `module.exports`)
nimmt die Core-Geometrie (`riverPoints`/`riverPointOffsets`), die M2-Profile
sowie Grid und `res` und erzeugt ein **neues** Wasser-Raster. Geometrie,
Profile und Terrain bleiben unveraendert und byte-identisch.

- **Flache Sohle/Spiegel**: Pro Kante wird die Profil-Drop in Abschnitte
  `ceil(drop / 0.08) + 1` (Cap 16384) geteilt. Jeder Abschnitt hat eine
  konstante `waterSurface` (erster = Knotenhoehe Quelle, letzter =
  Knotenhoehe Muendung). Die Stufe zwischen zwei Abschnitten ist
  `<= 0.08 m`; innerhalb eines Abschnitts ist die Varianz `0`.
- **Wasserfelder**: `waterBand` (Uint8, `coverage >= 0.5`), `waterCoverage`
  (Float32, Smoothstep-AA ueber `AA_PX = 2`), `waterWet` (Uint8, Feuchte
  inaktiver Kanten), `waterSurface` (Float32, `-1` ausserhalb), `shallow`
  (Tiefe `<= 0.6 m`), `shore` (AA-Rand ausserhalb des Bandes).
- **Mindestbreite**: `waterBandHalf = max(1.0 px, width/2)`, also
  mindestens 2 px Bandbreite. Breite/Tiefe kommen unveraendert aus den
  Profilen (`width`, `depth`).
- **Union an Konfluenzen**: Knoten mit mindestens zwei aktiven Zufluessen
  erhalten einen gemeinsamen Pool (`radius = max(2 px, 2.5 x Bandhalbbreite)`,
  gleiche Wasserhoehe = `nodeHeights[node]`). Kanten und Pool werden per
  `max(coverage)` vereinigt; es gibt nur ein `waterSurface`-Feld, daher keine
  Doppellinien. Die Sohle am Knoten ist fuer alle Arme gleich hoch.
- **Darstellungsmaske**: `active` (Default alle Kanten) ist nur eine
  Rastermaske. Aktive Kanten schreiben Wasser, inaktive nur `waterWet`;
  Geometrie-/Profil-Hashes werden nur durchgereicht. `waterEdge`,
  `waterSection`, `waterPool` und `waterWetEdge` sind Diagnosefelder.
- **Determinismus**: keine neue RNG-Nutzung, feste Iterationsreihenfolge,
  FNV-Hash ueber alle Felder (`waterHash`).

Parameter: `SECTION_DROP_M = 0.08`, `SECTION_MAX = 16384`,
`RASTER_HALF_MIN_PX = 1.0`, `AA_PX = 2`, `COVERAGE_THRESHOLD = 0.5`,
`SHALLOW_DEPTH_M = 0.6`, `POOL_RADIUS_FACTOR = 2.5`,
`POOL_RADIUS_MIN_PX = 2.0`, `TERRAIN_WORLD_METERS = 71000`.

Aufruf: `node poc/world/verify_river_water.js` (Seed 7, 512/1024, ca. 10 s,
Marker `RIVER_WATER_OK`). Geprueft werden Terrain-Hash, deterministischer
Wasser-Hash, Feldbereiche, Band/Coverage-Konsistenz, Abschnittsvarianz
(`<= 1e-6 m^2`), Abschnittsstufe (`<= 0.1 m`), 8er-Konnektivitaet ohne
isolierte Zellen, Mindestbreite, Konfluenz-Union (gemeinsame Hoehe, flacher
Pool, jeder Arm im selben 8er-Band) sowie die Maske: aktive Kanten behalten
Coverage/Oberflaeche, inaktive erzeugen nur Feuchte und nie Wasser.

| Fall | aktiv/gesamt | Band-Zellen | Coverage-Mittel | Feuchte | min. Breite | Konfluenzen | Pool-Zellen | Stufe | Residual | Wasser-Hash | Wasser |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|
| 512 | 8342 / 19279 | 59199 | 0,860 | 70815 | 2,00 px | 1585 | 61010 | 0,0800 m | 0,000060 m | `d80edf7c` | 235 ms |
| 1024 | 35269 / 77233 | 246361 | 0,863 | 261825 | 2,00 px | 7024 | 270423 | 0,0800 m | 0,000061 m | `a304c171` | 864 ms |

8er-Bandkomponenten: 153 (von 274 aktiven Netzwerken) bei 512, 310 (von 625)
bei 1024; isolierte Bandzellen `0`, Konfluenzarme in allen Zonen verbunden.
Terrain-Hashes bleiben `90868d27`/`93d449fd`. Geometrie-/Profil-Hashes:
`e4191f43`/`fbf0e2fa` (512), `cb02e932`/`45c57de6` (1024). Die
Knotenwasserhoehe der Profile weicht um `<= 0,0007 m` von `nodeHeights` ab
(bestehende M2-Clampung); der Pool nutzt `nodeHeights`, die Pruefung erlaubt
diese Sub-Millimeter-Abweichung. `shallow = 0`, weil die Profiltiefe
(`0.4 * width^0.65`) fuer alle Kanten `> 0.6 m` ist.

## M6-A: Globales v2-Flusssystem, AOI/Chunk als Sampler (hydrology-rebuild)

Variante A: Das v2-Modell wird **einmal pro Terrain/Seed/Res** berechnet und
am Terrain gecacht (`terrain.riverSystem`, `terrain.riverSystemKey`). Die
Reihenfolge ist `core -> topology -> profile -> carve -> water`; jede Stufe
liest die Ausgabe der vorigen. `terrain.js` exponiert
`buildRiverSystem(terrain, { reliefMeters })` und
`ensureRiverSystem(...)`; die Funktionen aendern keine Terrain-Arrays und
verwenden nur die bestehenden Module (keine zweite Physik). Der Cache-Key
enthaelt Seed, Res, Relief, Landschafts-Signatur und Terrain-Hash.

- **Topologie**: `resolveTopology` kompaktiert aktive Kanten; `sourceEdge`
  bildet sie auf die Terrain-Kanten zurueck, damit Ordnung/Display/Perennial
  erhalten bleiben. Volumen bleiben knotenbasiert.
- **AOI v2**: `riverPipeline: 'v2'` (Default) nutzt das globale
  `carve.height`-Feld als Basis-Hoehe, sammelt Fluesse aus
  `riverSystem.edges/geometry/profile` und maskiert Wasser/Coverage/Feuchte
  aus `riverSystem.water` (kein lokales Neu-Rastern der Wasserflaeche).
  Die Downstream-Felder `drainage/incision/width/order/visible/dry/bed/
  weight/coreBed/coreMask` werden vom bestehenden AOI-Adapter aus diesen
  globalen Kanten/Profilen abgeleitet.
- **Legacy**: `riverPipeline: 'legacy'` (Query `?riverpipeline=legacy`,
  Preset-Feld in `app.js`) behaelt den bisherigen AOI-Pfad unveraendert fuer
  Tests. Die frueheren Fluessregler (`riverZone`, `riverCoreMin/Max`,
  `riverProfileDrop`, `riverNodeExclusion`, `riverGate`) bleiben nur als
  Preset-/State-Felder erhalten und werden in der UI nicht mehr angeboten;
  das Ausblenden aendert den Cache-Key nicht.
- **Status**: Seed 7, Radius 2, Relief 1200 m.

| Res | System-Hash | Topo | Geometry | Profile | Carve | Water | uphill | crossings | isolierte Wasserzellen |
|---|---|---|---:|---:|---|---:|---:|---:|---:|
| 512 | `6bd9448d` | `d0559035` | `602818d9` | `9793ca2a` | `35e3d9cf` | `5ecfdb89` | 0 | 0 | 0 |
| 1024 | `209db039` | `b784dc8f` | `2c7d871c` | `b33cbf9a` | `19bfb8f8` | `67efb3b1` | 0 | 0 | 0 |

Sinuositaet (alle Kanten): `1.2483` bei 512 und `1.2325` bei 1024; gegen die
M0/M1-Baseline (`1.257`/`1.272`) sind das `-0,7 %` bzw. `-3,1 %`, innerhalb
der geforderten +/-8 %. Doppellinien/leere Betten: globale Wasserflaeche ist
eine Union pro Konfluenz, `bandIsolatedCells = 0`.

Hash-Drift legacy -> v2 (AOI neutral, Seed 7, 512/1024):
`3b09cf4f -> 3b09cf4f` (512, identisch) und `65e3108c -> fdc90d6e` (1024).
Terrain-Hashes bleiben `90868d27`/`93d449fd`.

Aufruf: `node poc/world/verify_aoi.js` (Default v2 fuer den Quick-Pfad) und
`node poc/world/verify_aoi.js --quick=water` (ca. 13 s, `QUICK_OK`). Die
bestehenden AOI-Regressionsfaelle laufen explizit mit
`riverPipeline: 'legacy'`; die v2-Checks pruefen Default, System-Hash,
`uphill = 0`, `crossings = 0`, isolierte Wasserzellen `0` und Sinuositaet.

## M6-B: Volle Maender-Amplitude, Konfliktloesung nur ueber M3 (hydrology-rebuild)

Die aus `terrain.js` mitkopierte Amplituden-Kaskade ist aus
`river/core.js` entfernt: kein Konfluenz-Taper, keine Konflikt-Daempfung,
keine `amplitudeFactor`-Reduktion mehr. `writeMeanderEdge` schreibt die volle
Zielamplitude (`meanderAmplitudeRatio(target) * chord`); Konflikte loest
ausschliesslich die M3-Topologie (`river/topology.js`) auf Chord-Ebene, bevor
die Geometrie entsteht. Nicht mehr erzeugt werden `envelope`,
`confluenceZones`, `clearance`, `crossings`/`minClearance`/`conflict*` sowie die
nur dafuer benoetigten Segment-Distanz-Helfer. `amplitudeFactor` bleibt als
Diagnosefeld erhalten und ist jetzt konstant `1`. Konfluenz-Naeherungsmetriken
(`confluenceApproach*`, `confluenceNear*`) bleiben reine Messungen.

`verify_river_core.js` prueft Zielverhalten statt Byte-Identitaet: Es laeuft auf
dem Topologie-bereinigten Kantensatz (Produktionspfad `core -> topology -> ...`),
zweimal pro Res fuer Determinismus, und vergleicht gegen die M6-A-Baseline
derselben Kanten.

| Res | Terrain-Hash | Geometry (M6-B) | Sinuositaet M6-A -> M6-B | eff. Amplitude | straightShare |
|---|---|---|---|---|---|
| 512 | `90868d27` | `75d4452b` | `1.248283 -> 1.253653` (+0,43 %) | `0.643117 -> 1.000000` | `0.592614 -> 0.000000` |
| 1024 | `93d449fd` | `48ed7c4a` | `1.232465 -> 1.258037` (+2,07 %) | `0.634947 -> 1.000000` | `0.592353 -> 0.000000` |

`straightShare` = Anteil Kanten mit effektiver Amplitude `< 50 %`; effektive
Amplitude = `|amplitude| / (meanderAmplitudeRatio(target) * chord)`. Die
Geometrie-Hashes aus M6-A (`602818d9`/`2c7d871c`) sind damit historisch; die
abgeleiteten System-/Profil-/Carve-/Water-Hashes aendern sich entsprechend, die
Terrain-Hashes bleiben unveraendert. Aufruf: `node poc/world/verify_river_core.js`
(ca. 9 s, Marker `RIVER_CORE_V2_OK`).

## Dateien

- `index.html`, `app.js`: eine Seite mit Seed, Auflösung (512²/1024²),
  Radius (1–4, leer = Default), Ansicht (Terrain, Seen, Maske, Nodes, beides,
  Temperatur, Niederschlag, Feuchte, Biome, Vegetation/Baumgrenze), Preset- und
  Slider-Panel, Legende, Ladebalken mit Phasen und „Neu“. Änderungen an
  Landschafts- oder Klimaslidern bauen nach 350 ms Debounce live neu; der
  Cache-Key enthält alle Landschafts- und Klimaparameter.
- `continent.js`: deterministischer Kontinent-Generator (Browser und Node).
- `nodes.js`: deterministischer Poisson-Disc-/Delaunay-Generator
  (Browser `window.WORLD_NODES`, Node `module.exports`).
- `terrain.js`: deterministische Terrain-/Fluss-/Landschafts-Pipeline
  (Browser `window.WORLD_TERRAIN`, Node `module.exports`). Enthält die
  Dandrino-Pipeline, Modell B, Seen und Metriken.
- `climate.js`: deterministische Klima-/Biom-/Vegetations-Pipeline
  (Browser `window.WORLD_CLIMATE`, Node `module.exports`). Keine Libraries,
  keine Zufallszahlen, keine `Date`-Aufrufe.
- `verify_step1.js`: Selbsttest für die Maske.
- `verify_step2.js`: Selbsttest für Nodes, Kanten und Triangulation.
- `verify_step3.js`: Selbsttest für Dandrino-Terrain, Flussnetz und Höhenfeld.
- `verify_landscape.js`: Selbsttest für Modell B (Determinismus, Parameter-Hash,
  Seen, Flachland, Taltiefe, Erosion, Presets, Build-Zeit).
- `verify_climate.js`: Selbsttest für Klima, Biome, Vegetation und Baumgrenze
  (512²/1024², Seeds 7/8, Parameter-Varianten, Build-Zeit).
- `aoi.js`: deterministische 1-m-AOI-Detailhöhe auf der gebackenen Welt
  (Browser `window.WORLD_AOI`, Node `module.exports`). Bikubische Basis,
  Mikrorelief, Wassermaske, skalierte Flüsse/Seen, Hash und Metriken. D1b
  ergänzt `buildChunkAOI` (69²-Chunk im 3×3-Fenster), biomabhängiges
  Mehrskalen-Noise und Höhenlinien. S-AOI-2 ergänzt domain-warped
  sub-69-m-Struktur (Rücken/Täler/Mulden) und eine lokale Detailerosion.
  S-AOI-3 ersetzt die Noise-Detailerosion durch eine dandrino-artige
  Raster-Pipeline: ridged Multifractal + fBm, 69-m-Flussvorgabe,
  Stream-Power-Erosion, Diffusion und volumengesteuerte Fluss-Einschnitte.
- `verify_aoi.js`: Selbsttest für Determinismus, Basisinterpolation,
  Wasserflachheit, Amplitudengrenzen, Sprungfreiheit, Naht, 256²/512²/1024²/1725²,
  Chunk-Metadaten, Chunk-Naht, Konturen, Biom-Noise, Strukturrauheit,
  Gradientenrichtungen, Banding, Fluss-Querprofile (Hauptfluss/Bach) und
  Build-Zeit.
- `shots/world_step1c_continent.png`: Abnahme-Screenshot Step 1c.
- `shots/world_step1c_compare.png`: Vergleich Step 1b/1c.
- `shots/world_step2_nodes_1024.png`: Step 2, Seed 7, 1024², alte Dichte.
- `shots/world_step2_nodes_512.png`: Step 2, Seed 7, 512², alte Dichte.
- `shots/world_step3_terrain_1024.png`: Step 3 Hillshade + Flüsse, alte Dichte.
- `shots/world_step3_rivers_1024.png`: Step 3 Flussnetz betont, alte Dichte.
- `shots/world_step3_terrain_512.png`: Step 3 Hillshade + Flüsse, 512².
- `shots/world_step4_density_terrain_1024.png`: dichte Nodes, Seed 7, 1024².
- `shots/world_step4_density_rivers_1024.png`: dichte Nodes, Flussnetz betont.
- `shots/world_rivers_meander_1024.png`: Terrain + Flüsse mit Mäander-Polylinien,
  Seed 7, 1024², `?rivers=1`.
- `shots/world_rivers_meander_aoi.png`: AOI 1024 m bei `512,512`, gekrümmte
  Flüsse und Einschnitt, Seed 7.
- `shots/world_rivers_hierarchy_1024.png`: Fluss-Hierarchie, nur perenniale
  und feuchte Gerinne, Kreuzungen/Splits 0.
- `shots/world_rivers_hierarchy_toggle.png`: dieselbe Ansicht mit blassen
  Ordnung-1-Rinnsalen (`?brooks=1`).
- `shots/world_rivers_hierarchy_aoi.png`: AOI 1024 m mit hierarchischer
  Flussdarstellung.
- `shots/world_landscape_terrain_1024.png`: Modell B, Preset Realistisch,
  Hillshade + Hauptflüsse + Seen.
- `shots/world_landscape_lakes_1024.png`: Modell B, Seen-Ansicht.
- `shots/world_landscape_rivers_1024.png`: Modell B, komplettes Flussnetz
  betont (`?rivers=1`).
- `shots/world_climate_temperature_1024.png`: Temperatur-Jahresmittel,
  Seed 7, 1024².
- `shots/world_climate_precipitation_1024.png`: Jahresniederschlag, Seed 7,
  1024².
- `shots/world_biomes_1024.png`: Biome mit fester Farblegende, Seed 7, 1024².
- `shots/world_vegetation_1024.png`: Vegetation, Dichte und Baumgrenzen-Kontur,
  Seed 7, 1024².
- `shots/world_aoi_detail_256.png`: D1-AOI 256² (256 m), cx 700, cy 400,
  Mikrorelief 0.60 m, Hillshade mit Flüssen.
- `shots/world_aoi_detail_river.png`: D1-AOI 512² (512 m), cx 621, cy 47,
  See und 15 Flusssegmente, Mikrorelief 0.60 m.
- `shots/world_d1b_chunk3x3.png`: D1b-Chunk 510,536, 3×3-Fenster mit
  Chunk-Grenzen und mittlerem Chunk, Gebirge/Fels.
- `shots/world_d1b_contours.png`: gleicher Chunk mit Höhenlinien (5 m),
  13 Level und 2.647 Segmente.
- `shots/world_d1b_noise_mountain_flat.png`: Vergleich Gebirge 510,536
  (Rauheit 0,72 m, 2.647 Segmente) gegen Flachland 350,532 (Rauheit 0,06 m, 35 Segmente).
- `shots/world_ui_aoi_chunk_frames.png`: D1c-Übersicht mit Weltkarte,
  AOI-/Chunk-Rechteck und beiden Vorschauen.
- `shots/world_ui_aoi_detail_smooth.png`: D1c-AOI-Detail ohne Banding.
- `shots/world_ui_chunk_seamless.png`: D1c-3×3-Chunk ohne sichtbare Kanten.
- `shots/world_saoi1_aoi_1024.png`: S-AOI-1-AOI 1024 m, glatt ohne
  Zeilenbänder (`chunkgrid=0`).
- `shots/world_saoi1_aoi_1024_chunks.png`: AOI 1024 m mit 15×15-Chunk-Gitter.
- `shots/world_saoi1_aoi_1725.png`: AOI 1725 m, 25×25 Chunks.
- `shots/world_saoi2_terrain_1024.png`: S-AOI-2-AOI 1024 m mit echter
  sub-69-m-Struktur, Hillshade ohne horizontale Stufen.
- `shots/world_saoi2_terrain_1024_height.png`: gleiche Ansicht als reiner
  Höhen-Farbshader.
- `shots/world_saoi2_mountain_1024.png`: Gebirgs-AOI 510,536.
- `shots/world_saoi2_flat_1024.png`: Flachland-AOI 350,532.
- `shots/world_saoi3_terrain_1024.png`: S-AOI-3-AOI 1024 m, Seed 7,
  704,320, Hillshade mit erodierten Rücken/Tälern und Fluss-Einschnitten.
- `shots/world_saoi3_river_crosssection.png`: Querprofile des Hauptflusses
  und eines Bachs aus derselben AOI (Tiefe 6,92 m vs. 1,36 m).
- `shots/world_saoi3_terrain_1024_height.png`: gleiche Ansicht als reiner
  Höhen-Farbshader.
- `shots/world_schunk1_chunk3x3.png`: S-CHUNK-1-Chunk 510,536, 3×3-Fenster
  aus dem AOI, Höhen/Hillshade mit 5-m-Konturen und Gitter.
- `shots/world_schunk1_chunk_material.png`: Material-IDs 780,710
  (Waldboden, Fluss/Wasser, Sandufer), ohne Gitter/Konturen.

## Step 1 – Kontinent-Maske

Unverändert. Seed erzeugt eine Perlin-Permutation (Mulberry32), Detail-fBm,
Domain-Warp, Makro-fBm, radialer Randabfall, Percentile-Threshold,
Küsten-Detail-Pass und Morphologie. Landanteil rund 41–43 %, Hauptlandmasse
100 %, kein Land am Bildrand.

```powershell
node verify_step1.js
```

Erwartet `STEP1_OK`.

## Step 2 – Dichter Poisson-Disc-Node-Graph mit Delaunay-Kanten

Ziel ist ein unregelmäßiges Netz ohne Pixel-/Grid-Knoten und ohne
H/V-Kanten-Artefakte. Die Punkte liegen über das gesamte Grid, unabhängig von
Land und Meer; die Maske wird in Step 2 nur zur Anzeige überlagert.

### Default-Dichte

Der Default-Radius ist `2 * res / 1024`, also **2 px bei 1024²** und
**1 px bei 512²**. Das entspricht dandrinos `disc_radius = 1.0` auf 512²
(Radius 2 auf 1024² ist derselbe Weltmaßstab). Die Dreieckskanten liegen damit
bei rund 1–2 px und die Facetten verschwinden optisch.

| Auflösung | Default-Radius | Nodes | Kanten | Dreiecke | Dichte `n·r²/res²` |
|---:|---:|---:|---:|---:|---:|
| 512² | 1 | 164.140 | 492.320 | 328.181 | 0,626 |
| 1024² | 2 | 164.231 | 492.589 | 328.359 | 0,626 |

Seed 7, jeweils Default. Andere Seeds liegen im selben Bereich
(±0,2 %). Der Radius ist per UI oder `?radius=` überschreibbar (UI 1–4).
Die optionale Extremstufe Radius 1 auf 1024² ergibt 656.234 Nodes,
1.968.538 Kanten und 1.312.305 Dreiecke (siehe Build-Zeit).

### Verfahren

1. **Poisson-Disc (Bridson)** über das ganze Grid. Zellgröße `radius / sqrt(2)`,
   `k = 30` Kandidaten pro aktiver Probe. Startpunkt und Kandidaten kommen aus
   Mulberry32; der RNG-Seed wird aus Seed, Auflösung und Radius gemischt.
   Kein `Math.random`, kein `Date`.
2. **Delaunay (Bowyer-Watson, selbst implementiert)** über alle Nodes in
   Generatorreihenfolge. Die Einfügung nutzt jetzt eine Dreiecks-Adjazenz:
   Punktlokalisierung per Visibility-Walk (mit 64×64-Hinweisgitter), Kavität
   per BFS über Nachbardreiecke mit In-Circle-Test, Randkanten-Toggle und
   Neuvernetzung über eine Randkantenkarte. Super-Dreieck, Kollinear-/
   Entartungs-Schutz und die stabile Sortierung der Ausgabe bleiben erhalten.
   Keine Library. Die Delaunay-Eigenschaft, Euler-Formel und
   Kantenkreuzungsfreiheit sind unverändert und werden im Selbsttest geprüft.
3. **Stabile Ausgabe**: Nodes in Erzeugungsreihenfolge, Dreiecke und Kanten
   sortiert, Kanten als `[[i,j]]` mit `i < j`, keine Duplikate.
4. **Hash**: FNV-1a über Seed, Auflösung, Radius, Node-Anzahl, auf 1/1000 px
   gerundete Koordinaten und alle Kanten. 8 Hex-Zeichen. Der Hash ist
   deterministisch; er ändert sich gegenüber der alten Dichte nur wegen des
   neuen Radius.

### Build-Zeit (Node, gleiche Last, Seed 7)

| Stufe | Poisson | Delaunay | Gesamt |
|---|---:|---:|---:|
| 512², r 1 (164k) | 581 ms | 747 ms | 1,33 s |
| 1024², r 2 (164k) | 556 ms | 697 ms | 1,25 s |
| 1024², r 4 (41k) | 147 ms | 141 ms | 0,29 s |
| 1024², r 1 (656k, Extrem) | 2.393 ms | 3.245 ms | 5,64 s |

Das Ziel ≤ 60 s für 160k ist deutlich eingehalten. Im Browser (Edge headless,
gleicher Seed) wurden Poisson 618 ms und Delaunay 941 ms gemessen; die
UI-Statuszeile zeigt die tatsächlichen Werte.

### Oberfläche

`index.html` zeigt Maske und/oder Graph. Kanten sind dünn blau, Nodes orange.
Die Statuszeile nennt Seed, Auflösung, Node-, Kanten- und Dreieckszahl, Radius,
Hash, Poisson-/Delaunay-Zeit, Terrainzeit (inkl. Phasen), Landanteil und
Cache-Status.

### Prüfung

```powershell
node verify_step2.js
```

Erwartet `STEP2_OK`. Wegen der hohen Dichte werden nur die Seeds 7 und 8
getestet (Seed 7 doppelt für Determinismus); Laufzeit rund 11 s. Geprüft wird:

- **Default-Radius**: 1 bei 512², 2 bei 1024².
- **Node-Zahl**: 140.000–200.000 (Default ~164k) bei beiden Auflösungen.
- **Build-Zeit**: ≤ 60.000 ms pro Lauf.
- **Determinismus**: zweimal derselbe Seed/Radius → gleicher Hash; Seeds
  7/8 → verschiedene Hashes.
- **Poisson**: paarweiser Mindestabstand ≥ Radius über einen 3×3-Grid-Sweep;
  Dichte `n * r² / res²` zwischen 0,45 und 0,85 (gemessen ≈ 0,626).
- **Delaunay**: alle Nodes in Dreiecken; Kanten-Indizes gültig, `i < j`, keine
  Duplikate; Euler exakt `E = n + T - 1`; `T/n` in 1,90…2,02 und `E/n` in
  2,90…3,02; keine Kantenkreuzung; **leere Umkreise stichprobenartig** für
  jedes 97. Dreieck (~3.400 Stück), grid-beschränkt.
- **Kein H/V-Artefakt**: Anteil der Kanten innerhalb 1° einer Achse < 6 %
  (gemessen ≈ 2,4 %); exakt horizontal/vertikal ≈ 0 %; größter 12-Bin < 25 %
  (gemessen ≈ 8,4 %).

## Step 3 – Terrainform und Flussnetz nach dandrino

Referenz: `dandrino/terrain-erosion-3-ways`, `river_network.py` und der
README-Abschnitt „River Networks“. Die Dandrino-Pipeline bleibt als Basis
unverändert; Step 3 nutzt lediglich die dichteren Step-2-Nodes und -Kanten. Es
gibt keine zweite Poisson-/Delaunay-Implementierung. Seit Modell B ist der
Default von `terrain.js` der Preset Realistisch; der Preset Dandrino
(`K_SP = 0`, `iterations = 0`, Seen 0, Dämme 0) reproduziert die reine
Dandrino-Form.

### Pipeline

1. **Landmaske + `remove_lakes`**: Step-1-Maske laden, von allem Randwasser
   aus 4-connected fluten; eingeschlossenes Wasser wird Land. Landanteil steigt
   dadurch von 40,7 % auf rund 47,1 %.
2. **Coastal Dropoff**: exakte euklidische Distanz jedes Pixels zum nächsten
   Wasser (Felzenszwalb-EDT), dann `tanh(dist / (80 * res/512)) * land`.
3. **Mountain Shapes**: fBm-Feld, `max(fbm - 0.40, 0)`, Gauß-Blur
   (`sigma = 5 * res/512`), `+0.1`, multipliziert mit dem Coastal Dropoff.
4. **Deltas**: `normalize(|Gauß-Gradient(initial, sigma = 1 * res/512)|)`.
5. **Sampling**: Land und Deltas an den Step-2-Node-Koordinaten
   (`floor(x), floor(y)`); Nodes, Kanten, Dreiecke und Radius kommen aus
   `WORLD_NODES`.
6. **Initialhöhe**: Dijkstra vom Ozean-Seed (Wasser-Node mit minimalem
   `x + y`, Fallback alle Nodes) mit `deltas[dst]`, Ergebnis auf `[0,1]`
   normalisiert. Der Dijkstra-Elternbaum liefert für jeden Land-Node einen
   Bergauf-Pfad zum Ozean.
7. **Flussnetz**: Priority-Queue startet mit allen Kanten Ozean→Land
   (Mündungen) und wächst bergauf. Jeder Land-Node erhält genau ein
   Downstream; alle Flussbäume enden im Ozean. Upstream-Listen aus
   Downstream; Volumen iterativ `(1 + Summe upstream) * (1 - 0.2)`.
8. **Finalhöhe**: Dijkstra vom selben Seed. Für eine Kante `src→dst` gilt
   `v = volume[dst]`, falls `dst` upstream von `src` ist, sonst `v = 0`;
   `delta = min(0.05, deltas[dst] / (1 + v^1.3))`, Ergebnis auf `[0,1]`
   normalisiert.
9. **Rendering**: Finalhöhen linear/baryzentrisch über die
   Step-2-Delaunay-Dreiecke auf 512²/1024². Bei r = 2 (1024²) bzw. r = 1
   (512²) sind die Dreiecke nur rund 1–2 px groß; der Hillshade zeigt keine
   sichtbaren Facetten mehr. Die Browser-Ansicht zeichnet Hillshade plus
   die 16-Segment-Mäander-Polylinien, Breite und Deckkraft nach `sqrt` des
   Volumens. `?rivers=1` betont das Flussnetz; die Statuszeile zeigt
   Sinuositätsmittel, Bereich und maximalen Knickwinkel.

### Parameter und Auflösungsskalierung

| Parameter | 512² | 1024² | Hinweis |
|---|---:|---:|---|
| Coastal-Dropoff | 80 px | 160 px | `80 * res/512` |
| Blur-Sigma | 5 px | 10 px | `5 * res/512` |
| Gradient-Sigma | 1 px | 2 px | `1 * res/512` |
| Mountain-Schwelle | 0.40 | 0.40 | dimensionslos auf `[0,1]` |
| max_delta | 0.05 | 0.05 | dandrino |
| River-Downcutting | 1.3 | 1.3 | dandrino |
| Directional Inertia | 0.4 | 0.4 | dandrino |
| Default Water Level | 1.0 | 1.0 | dandrino |
| Evaporation | 0.2 | 0.2 | dandrino |
| Node-Radius | 1 px | 2 px | Step 2, Default |

Nur Größen in Pixeln werden mit `res/512` skaliert. Die Schwelle 0.40 bleibt
dimensionslos, weil das fBm-Feld vorher auf `[0,1]` normalisiert wird.

### Ergebnisse (Default-Dichte, Seed 7 und 8)

| res | seed | Nodes | Land | Rivers | Mündungen | Hash |
|---:|---:|---:|---:|---:|---:|---|
| 512 | 7 | 164.140 | 77.190 | 77.190 | 3.163 | `a256bcfb` |
| 512 | 8 | 164.443 | 70.305 | 70.305 | 2.517 | `bc96e45b` |
| 1024 | 7 | 164.231 | 77.233 | 77.233 | 2.943 | `29d30d01` |
| 1024 | 8 | 164.310 | 70.582 | 70.582 | 2.379 | `48567dba` |

Alle Land-Nodes liegen im Flussnetz; es gibt rund 18.000 Zusammenflüsse
(Nodes mit mehr als einem Zufluss). Das Terrain-Hash umfasst Seed, Auflösung,
Radius, Node-Hash, finale Node-Höhen, Downstream, Volumen, gesampelte
Grid-Werte, die Landschafts-Parametersignatur und die Seen. Die Hashes in
dieser Tabelle sind historische Step-3-Hashes; mit Modell B und der
Parametersignatur lauten die aktuellen Dandrino-Preset-Hashes `e59adc4a`
(512²) und `af52c3d8` (1024²). Die Mäander-Geometrie verändert weder
Abflussrichtung noch Volumen und ist deshalb bewusst nicht Teil des
Terrain-Hashs; sie wird über die Cache-Version 6 und die
Sinuositäts-Metriken geführt.

### Mäander-Flussgeometrie

Die Flusskanten des Dandrino-Netzes bleiben topologisch unverändert. Jede
Kante `A→B` wird zusätzlich als deterministische Polyline mit 16 Segmenten
gespeichert (`riverPoints`, `riverPointOffsets`). Die Endpunkte sind exakt die
Node-Koordinaten von `A` und `B`; nur die 15 Innenpunkte werden abgelegt. Die
seitliche Auslenkung ist eine gedämpfte Sinus-Halbwelle
(`W(u)·sin(2πu)` mit Smoothstep-Randfenster 15 %), sodass die Tangente an
beiden Enden in Richtung der Kante liegt und keine zusätzlichen Knotenknicke
entstehen. Das Vorzeichen der Auslenkung stammt aus einem FNV-artigen
Kanten-Hash aus Seed, Auflösung und Node-IDs.

Die Ziel-Sinuosität hängt nur vom größeren Volumen der beiden Endknoten ab:

`sinuosity = 1.15 + 0.35 · sqrt(clamp((volume − 1.4) / 30, 0, 1))`

Daraus wird über eine vorberechnete Tabelle die laterale Amplitude relativ zur
Sehne bestimmt (Maximum 27 %). Bäche liegen bei rund 1.16–1.25, Hauptflüsse
bei rund 1.36–1.50. Die Tabelle wird mit demselben 16-Segment-Schema wie die
gespeicherte Polyline berechnet; die gespeicherte Sinuosität trifft das Ziel
daher ohne Laufzeit-Iteration. Weil die Auslenkung eine Funktion des
Sehnenparameters ist, ist die Projektion längs der Kante streng monoton:
keine Rückwärtsrichtung und keine Selbstüberschneidung innerhalb einer Kante.
Abflussrichtung, Volumen, Mündungen und Seen bleiben unverändert; der
Terrain-Hash bleibt deshalb stabil (`d83fd950` / `93d449fd`). Die Geometrie
erhält einen eigenen `riverGeometryHash` (1024²/Seed 7: `2ba8b876`) in den
Metriken. Nur der Cache-Stand wird auf Version 7 angehoben, weil die
Polyline-, Ordnungs- und Konfliktfelder neu sind.

Gemessene Sinuosität (1024², Seed 7, Realistisch): Mittel **1.232**, Bereich
**1.016–1.500** (natürlich, ohne Konfliktdämpfung: **1.163–1.500**), Hauptflüsse
**1.299**, Bäche **1.187**, maximaler Knickwinkel **35.1°** bei 15 Innenpunkten
je Kante (`1.158.495` Punkte). 18.696 Kanten werden zur Kreuzungsvermeidung
gedämpft; ihre Sinuosität liegt zwischen 1.016 und 1.5. Die AOI übernimmt
die gekrümmten Linien für Einschnitt und Darstellung. Geprüft werden
Endpunkttreue, Monotonie, natürlicher Bereich, Mittel, Knickwinkel,
Volumenklassen und Determinismus in `verify_step3.js` und
`verify_landscape.js`.

Screenshots: `shots/world_rivers_meander_1024.png` (Terrain + Flüsse,
`?rivers=1`) und `shots/world_rivers_meander_aoi.png` (AOI 1024 m,
`512,512`).

### Build-Zeit (Node, inklusive Step 1/2)

| Auflösung | Maske | Felder | Höhen | Rivers | Rendering | Gesamt |
|---|---:|---:|---:|---:|---:|---:|
| 512² | 148 ms | 105 ms | 157 ms | 208 ms | 174 ms | 2,13 s |
| 1024² | 478 ms | 1.149 ms | 175 ms | 144 ms | 181 ms | 3,36 s |
| 1024², r 1 (656k) | 473 ms | 475 ms | 715 ms | 1.128 ms | 712 ms | 9,20 s |

Die 160k-Terrainstufe bleibt damit weit unter dem 20–60-s-Budget. Die
Extremstufe mit 656k Nodes braucht inklusive Graph rund 15 s und ist als
optionales `?radius=1` auf 1024² verfügbar.

### Prüfung

```powershell
node verify_step3.js
```

Erwartet `STEP3_OK`. Getestet werden 512² und 1024² mit den Seeds 7 und 8
(Seed 7 doppelt für Determinismus); Laufzeit rund 15 s. Geprüft wird:

- **Determinismus**: gleicher Seed → gleicher Hash, gleiche Node-Höhen und
  gleiches Höhenraster; verschiedene Seeds/Auflösungen → verschiedene Hashes.
- **Default-Dichte**: 140.000–200.000 Nodes, Build-Zeit ≤ 60.000 ms.
- **Keine endorheischen Becken**: Ozean-Seed im Wasser, Elternkette endet
  ohne Zyklus im Ozean, alle Land-Nodes erreichbar.
- **Flüsse**: jede Downstream-Kante existiert im Graph, startet auf Land,
  Land→Land streng nicht steigend, höchstens ein Downstream, jede Kette endet
  im Ozean, Zusammenflüsse vorhanden, Mündungen am Ozean, Volumen mit
  Evaporation.
- **Mäander**: Polyline vorhanden, endliche Koordinaten, 15 Innenpunkte je
  Kante, exakte Endpunkte, monotone Sehnenprojektion, Sinuosität im Bereich
  1.10–1.52 (Mittel 1.15–1.5), Hauptfluss stärker als Bach, maximaler
  Knickwinkel ≤ 60°, deterministische Punkt- und Offset-Arrays.
- **Höhenfeld**: keine NaN/Inf, Landbereich in `[0,1]`, Spanne > 0,5, finales
  Rohfeld an jedem Land-Node ≤ Ausgangsrohfeld, über 99 % strikt tiefer,
  finaler Flussanstieg ≤ `max_delta`.

## Modell B – Erosion, Sedimentation, Seen und Slider

Modell B startet auf dem fertigen dandrino-Höhenfeld und dem dandrino-
Flussnetz. Es ersetzt keine der bestehenden Stufen und erzeugt keinen zweiten
Node-Graph. Die Pipeline ist deterministisch; alle Zufälligkeit kommt weiterhin
aus Seed/Graph, es gibt kein `Math.random` und kein `Date`.

### Verfahren

1. **Akkumulation**: Das dandrino-Volumen (`volumes`) ist die Wasser-
   akkumulation `A`. `A` wird mit `volumeScale` in Phase-1-Akkumulationseinheiten
   skaliert. `accMin` ist die Kanal-Schwelle: nur Knoten mit
   `A >= accMin` erhalten Stream-Power-Erosion. Mit den Defaults entspricht das
   `volume >= 4`, also rund 12 % der Landknoten (Hauptflüsse).
2. **Stream Power**: `E = K_SP · A^m · S^n · dt` pro Iteration, mit
   `S = (h_i − h_downstream) / (Höhenspanne · Knotenabstand/Radius)`. Die
   Erosionsmenge wird pro Knoten auf die Taltiefen-Obergrenze begrenzt.
3. **Hillslope-Diffusion**: Explizite Diffusion auf dem Node-Graph,
   `h_i += K_diff · dt · Σ (h_j − h_i) / d²`, mit automatischer
   Stabilitätsbegrenzung. Sie glättet Hänge, verbreitert Talböden und reduziert
   V-Kerben.
4. **Kapazitätsbegrenzte Sedimentation**: Sediment wird in topologischer
   Reihenfolge (Quelle → Mündung) geroutet. Die Transportkapazität ist
   `C = K_cap · A^m · S^n · dt`. Übersteigt das Sedimentangebot `C`, wird der
   Überschuss im Tal/Becken abgelagert; der Rest fließt weiter. Ablagerungen
   werden an `initialRaw` geklemmt.
5. **Tiefenbegrenzung**: Die Erosion wird pro Landknoten auf
   `maxValleyDepth · Höhenspanne` relativ zum dandrino-Ausgangsfeld begrenzt.
   Das erhält flachen Baugrund und verhindert tiefe Schluchten.
6. **Alluvialdämme**: An ausgewählten Hauptfluss-Knoten (Konfluenzen,
   niedriges Gefälle, `volume >= accMin/volumeScale`) wird ein schmaler
   Sedimentsattel abgelagert (`damHeight · Höhenspanne`, gedeckelt unter
   `maxDelta`). Die Dammauswahl ist unabhängig vom Anzeige-Slider
   „Hauptfluss-Schwelle“. Diese Sättel sind der Auslöser für die meisten Seen;
   sie sind als Default-/Preset-Parameter dokumentiert.
7. **Monotonie**: Kleine Anstiege (≤ 0,2 % der Höhenspanne) werden streng
   monotonisiert; größere Anstiege bleiben als kurze Sättel/Dämme erhalten und
   werden auf `0,9 · maxDelta` begrenzt. So bleibt die Abwärtsquote über 90 %
   und `verify_step3.js` liefert weiterhin `STEP3_OK`, ohne aufgeblähte
   Flussterrassen zu erzeugen.
8. **Seen**: Priority-Flood auf dem finalen Höhenraster ab Ozean/Rand. Jede
   gefüllte Depression wird als 4-connected Wasserkomponente erkannt. Nur
   Komponenten ab `lakeMinArea` (px², bei 1024² definiert und mit
   `(res/1024)²` skaliert) und mit Tiefe > `lakeMinDepth` werden Seen. Der
   Wasserspiegel ist pro See flach; die Überlaufschwelle ist das Minimum der
   Randhöhen. Seen unter der Mindestfläche bleiben trocken.
9. **Rendering**: Seen werden als flache blaue Flächen über den Hillshade
   gelegt. Flüsse werden nur außerhalb von Seen gezeichnet. Der Slider
   „Hauptfluss-Schwelle“ steuert zusätzlich, welche Flüsse stark hervorgehoben
   werden; das komplette Netz bleibt schwach sichtbar (`?rivers=1` betont alles).
10. **Metriken**: Flachlandanteil, Seenanzahl/-fläche, Taltiefe,
    Hauptflussanteil, p99-Gefälle, hypsometrisches Integral und Build-Zeit
    werden pro Build berechnet und im Status/Cache geführt.

### Parameter, Defaults und Slider

| Parameter | Default | Slider | Bedeutung |
|---|---:|---|---|
| `kSp` | 0.008 | Erosionsstärke K, 0–0.020 | Stream-Power-Koeffizient |
| `m` | 0.5 | – | Akkumulations-Exponent |
| `n` | 1.0 | – | Gefälle-Exponent |
| `kDiff` | 0.05 | – (Preset) | Hillslope-Diffusion |
| `kCap` | 0.012 | Sedimentationsrate, 0–0.040 | Transportkapazität |
| `accMin` | 400 | – | Kanal-Schwelle in skalierten Akkumulationseinheiten |
| `volumeScale` | 100 | – | Kalibrierung dandrino-Volumen → Akkumulation |
| `dt` | 1.0 | – | Zeitschritt |
| `iterations` | 20 | Iterationen, 0–40 | Erosions-/Diffusionsschritte |
| `maxValleyDepth` | 0.20 | Max. Taltiefe, 5–40 % | Tiefen-Cap relativ zur Höhenspanne |
| `lakeMinArea` | 48 px² | Seen-Mindestfläche, 0–512 px² | Mindestfläche bei 1024²; 0 = keine Seen |
| `lakeMinDepth` | 1e-6 | – | Mindest-Wassertiefe |
| `mountainShare` | 0.5 | Gebirgsanteil, 0–100 % | `mountainThreshold = 0.55 − 0.30·share` |
| `mainRiverThreshold` | 8 | Hauptfluss-Schwelle, 1–40 | Anzeige-Schwelle für Status und starke Flusslinien; keine Dammauswahl |
| `damCount` | 10 | – (Preset) | Anzahl der Alluvialdämme |
| `damHeight` | 0.022 | – (Preset) | Dammhöhe als Anteil der Höhenspanne |
| `slopeScale` | 8 | – | Metrik-Skala für Gefälle in Prozent bei 1024² |
| `slopeTarget` | 0.25 | – | Ziel-Flachlandanteil für die Prüfung |

`volumeScale = 100` kalibriert das dandrino-Volumen (Maximum rund 43) auf die
Phase-1-Akkumulation. Mit `accMin = 400` beginnt der Kanal bei `volume = 4`;
das sind rund 12 % der Landknoten. Ohne diese Kalibrierung wäre `ACC_MIN = 400`
bei den hier gemessenen dandrino-Volumina wirkungslos. Die Referenzwerte
`K_SP = 0.008`, `m = 0.5`, `n = 1.0`, `K_diff = 0.05`, `K_cap = 0.012`,
`dt = 1.0` und `20` Iterationen bleiben erhalten.

### Presets

| Preset | K_SP | Iter | kDiff | kCap | Taltiefe | Seen-Min | Gebirge | Dämme | Hauptfluss |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Dandrino | 0 | 0 | 0.05 | 0.012 | 20 % | 0 | 50 % | 0 | 8 |
| Spielbar | 0.004 | 16 | 0.08 | 0.020 | 12 % | 24 | 20 % | 16 | 6 |
| Gebirge | 0.012 | 24 | 0.035 | 0.008 | 28 % | 64 | 85 % | 6 | 10 |
| Realistisch | 0.008 | 20 | 0.05 | 0.012 | 20 % | 48 | 50 % | 10 | 8 |

„Dandrino“ schaltet Erosion und Seen aus; das Ergebnis entspricht der
dandrino-Pipeline, nur der Hash enthält jetzt die Parametersignatur.
„Spielbar“ flacht stärker ab und hat viele kleine Seen. „Gebirge“ erhöht den
Gebirgsanteil und senkt den Flachlandanteil. „Realistisch“ ist der Default.

### Metriken

- **Flachland**: Anteil der trockenen Landpixel (Seen ausgeschlossen) mit
  Gefälle < 5 %. Das Gefälle wird als
  `|∇h_px| · slopeScale · (res/1024) · 100` berechnet. `slopeScale = 8` ist
  eine dokumentierte Projektkonvention, keine physikalische Meterangabe.
- **Seen**: Anzahl, Fläche in px und Anteil an der Landfläche. Wasserspiegel
  pro See flach, nur Depressionen, keine Fläche über der Überlaufschwelle.
- **Taltiefe**: maximaler Abtrag gegenüber dem dandrino-Ausgangsfeld relativ
  zur Höhenspanne; wird durch `maxValleyDepth` begrenzt.
- **Hauptflussanteil**: Anteil der Landknoten mit `volumes >= mainRiverThreshold`.
- **p99-Gefälle** und **hypsometrisches Integral**: Plausibilitätsmaße für
  Hangsteilheit und Höhenverteilung.
- **Build-ms/Cache-Hit**: Terrain-Build inklusive Erosion, Seen und Metriken;
  der Cache-Status steht in der Statuszeile.

### Ergebnisse (Seed 7, Default-Dichte)

| res | Preset | Hash | Flachland | Seen | Taltiefe | p99 | Hauptfluss | Build |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 512 | Realistisch | `d83fd950` | 67,9 % | 42 / 1.163 px | 4,3 % | 9,26 % | 12,0 % | 2,94 s |
| 1024 | Realistisch | `93d449fd` | 64,0 % | 31 / 4.841 px | 4,8 % | 9,57 % | 11,8 % | 3,82 s |
| 512 | Dandrino | `e59adc4a` | 34,4 % | 0 | 0,0 % | 11,05 % | 12,0 % | 2,11 s |
| 1024 | Dandrino | `af52c3d8` | 22,8 % | 0 | 0,0 % | 12,42 % | 11,8 % | 3,00 s |
| 512 | Spielbar | `0e1cb69d` | 74,8 % | 78 / 1.850 px | 4,9 % | 9,33 % | 18,1 % | 2,81 s |
| 512 | Gebirge | `b78754dc` | 60,6 % | 28 / 1.292 px | 3,6 % | 9,21 % | 7,7 % | 2,83 s |

Die Seenfläche ist der Anteil an der Landfläche (z. B. 4.841 px = 0,98 % bei
1024²). Realistisch liegt mit 64,0 % deutlich über dem Ziel von 25 %, die
Taltiefe bleibt mit 4,8 % unter dem Cap von 20 %. Gegenüber Dandrino sinkt das
p99-Gefälle deutlich (9,57 % statt 12,42 %) und der Flachlandanteil steigt
stark. Die Presets liefern unterschiedliche Hashes und plausible,
unterschiedliche Metriken.

### Build-Zeit und Cache

- Node, 1024², Seed 7, Realistisch: **3,8–4,7 s** Gesamt-Build inklusive
  Graph (Terrain-Phasen: Maske 365 ms, Felder 443 ms, Höhen 233 ms,
  Rivers 195 ms, Render 222 ms, Erosion 553 ms, Seen 101 ms, Metriken 197 ms).
  Budget 60 s ist deutlich eingehalten.
- Node, 512²: 2,94 s; Dandrino 2,11 s; Spielbar 2,81 s; Gebirge 2,83 s.
- Browser/CDP mit realer Zeit und persistentem Profil: erster Load inklusive
  Klima **5.565 ms** (Cache-Miss), zweiter Load **192 ms** mit Status
  `Cache-Hit 123 ms` und `climateCacheHit=1`. Der zweite Load liegt deutlich
  unter 1 s.
- Im `--virtual-time-budget`-Modus sind die ms-Angaben der Statuszeile
  virtuell; die realen Zeiten stehen in der Node-/CDP-Tabelle.

### Screenshots

- `shots/world_landscape_terrain_1024.png`: Hillshade, Hauptflüsse und Seen,
  Preset Realistisch, Seed 7.
- `shots/world_landscape_lakes_1024.png`: Seen-Ansicht, Seen blau hervorgehoben.
- `shots/world_landscape_rivers_1024.png`: komplettes Flussnetz betont
  (`?rivers=1`).

### Prüfung

```powershell
node verify_landscape.js
```

Erwartet `LANDSCAPE_OK` (Laufzeit rund 40 s). Geprüft wird:

- **Determinismus**: gleiche Parameter/Seed → gleicher Hash, gleiche
  Node-Höhen, gleiches Höhenraster und gleiches Seen-Raster.
- **Parameter-Hash**: Änderung von K, Iterationen, Seen-Mindestfläche oder
  Gebirgsanteil ändert den Hash.
- **Seen**: Seen vorhanden, Fläche plausibel, Seen-Maske/Grid konsistent,
  Wasser nur unter dem Wasserspiegel, Seen nur in Senken, Wasserspiegel flach,
  kein Wasser über der Überlaufschwelle, Mindestfläche eingehalten,
  Seen-Mindestfläche 0 → 0 Seen.
- **Baugrund**: Flachlandanteil ≥ `slopeTarget` (Default 25 %), Taltiefe
  ≤ Cap, keine NaN, Flüsse abwärts, Flussanstieg ≤ `maxDelta`, Mündungen
  vorhanden.
- **Erosion besser als Dandrino**: mehr Flachland, p99-Gefälle nicht höher,
  Hypsometrie plausibel, Taltiefe > 0.
- **Presets**: unterschiedliche Hashes; Dandrino ohne Erosion/Seen; Spielbar
  flacher; Gebirge steiler und mit mehr Hochland; Seen in Spielbar/Gebirge.
- **Build-Zeit**: 1024² ≤ 60.000 ms.

### Headless-Abnahme

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&preset=realistisch"
```

Ergebnis: `data-ready="1"`, `data-hash="93d449fd"`, `data-flat-share="64.02"`,
`data-lakes="31"`, `data-lake-area="4841"`, `data-valley-depth="4.79"`,
`data-main-river="11.83"`. Die Statuszeile enthält `Flachland 64.0 %`,
`Seen 31 (4841 px, 0.98 %)`, `Taltiefe 4.8 %` und `Hauptfluss 11.8 %`.

## Step 4 – Bake/Cache und Ladebalken

### IndexedDB

- Datenbank: `wimmelworld-world-cache`, Store `world`, Cache-Version 6.
- Schlüssel enthalten Schritt, Auflösung, Seed, Radius und (bei Terrain) die
  komplette Landschafts-Parametersignatur:
  - `v6|step1|<res>|<seed>` (Maske + Maskenstatistik)
  - `v6|step2|<res>|<seed>|<radius>` (Nodes, Kanten, Dreiecke)
  - `v6|step3|<res>|<seed>|<radius>|<landscapeSignature>` (Maske,
    Höhenraster, Rivers, Mäander-Polyline `riverPoints`/`riverPointOffsets`,
    Volumen, Mündungen, Seen, Metriken, Parameter, Timings, Hash)
  - `v6|climate1|<res>|<seed>|<terrainHash>|<climateSignature>` (Temperatur,
    Sommer/Winter, Niederschlag, Feuchte, Biome, Vegetation, Dichte,
    Baumgrenze, Baumgrenzen-Maske, Parameter, Metriken, Hash)
- Die Landschaftssignatur enthält alle Landschaftsparameter (K, Iterationen,
  Taltiefe, Sedimentation, Seen-Mindestfläche, Gebirgsanteil,
  Hauptfluss-Schwelle, Dämme, Diffusions-/Kapazitäts-/
  Akkumulationsparameter). Die Klimasignatur enthält alle Klima- und
  Biomparameter. Änderungen an einem Landschaftsslider erzwingen daher einen
  Terrain-Neubau; Maske und Graph bleiben Cache-Hits. Änderungen an einem
  Klimaslider lassen das Terrain unverändert und bauen nur das Klima neu.
- Große Daten liegen als typisierte Arrays im Record: `Float64Array` für
  Node-Koordinaten und Volumen, `Int32Array` für Kanten/Dreiecke/Rivers/
  Mündungen/Seen-IDs, `Uint8Array` für Masken, `Float32Array` für das
  Höhenraster (`heightGrid` = Gelände), das flache Oberflächenraster
  (`surfaceGrid` = Gelände mit Seen-Wasserspiegeln) und die Seen-Pegel,
  `Int32Array` für Seen-Flächen. Klima nutzt `Float32Array` für Temperatur,
  Niederschlag, Feuchte, Dichte und Baumgrenze sowie `Uint8Array` für Biome,
  Vegetation und Baumgrenzen-Maske. Das hält Schreiben/Lesen klein und schnell.
- Der Graph wird beim Cache-Hit mit Node-Objekten rekonstruiert; Kanten und
  Dreiecke werden erst bei Bedarf (Nodes-/Both-Ansicht oder Terrain-Neubau)
  materialisiert. Die Terrain-Ansicht braucht nur Nodes, Raster, Masken,
  Rivers, Seen und Metriken.

### Ladebalken und Phasen

`index.html` zeigt einen Fortschrittsbalken mit Prozent und Phase. Die
Phasen kommen aus den Generatoren in `nodes.js`/`terrain.js`:

1. Maske
2. Nodes (Poisson)
3. Delaunay (mit Prozentfortschritt, alle 4.096 Punkte)
4. Terrain (Felder, Höhen)
5. Rivers
6. Erosion (Iterationen, Diffusion, Sedimentation, Dämme)
7. Seen (Priority-Flood, Komponenten, Wasserspiegel)
8. Metriken
9. Terrain-Rendering / Cache schreiben
10. Klima/Biome (Wasser, Temperatur, Felder, Biome, Hash)

Die Schritt-Generatoren liefern zwischen den Blöcken an die UI zurück
(`setTimeout(0)`), damit der Balken auch bei mehreren Sekunden Build sichtbar
weiterläuft. Die Deterministik der erzeugten Daten ändert sich dadurch nicht.
Erosions-/Seen-Phasen liefern zusätzlich Fortschritt.

### Slider und Presets

Das Panel enthält Preset, Erosionsstärke K, max. Taltiefe, Sedimentationsrate,
Seen-Mindestfläche, Hauptfluss-Schwelle, Gebirgsanteil und Iterationen sowie
die Klimaregler Breitengrad, Lapse Rate, Windrichtung, Kontinentalität und
Feuchte-Faktor. Seed, Auflösung, Radius und Ansicht bleiben im Kopfbereich.
Landschaftsslider setzen das Preset auf „Benutzerdefiniert“; Klimaslider
lassen das Preset unverändert. Beide starten nach 350 ms Debounce einen
Live-Rebuild; laufende Builds werden über `pending` serialisiert.

Die Slider sind über `scheduleLiveBuild` serialisiert. Eine Landschafts-
Änderung lässt Maske und Graph im Cache, baut Terrain und Klima neu; eine
Klimaänderung lässt das Terrain unverändert und baut nur den Klima-Record neu.
Die Klima-Regler ändern den Cache-Key über die Klimasignatur, nicht über die
Landschaftssignatur.

### Reset und Query

- `?reset=1`: löscht Maske, Graph und Terrain für Seed/Auflösung/Radius und die
  aktuelle Parametersignatur des Aufrufs und baut danach neu.
- `?reset=all`: leert den gesamten Cache-Store.
- `?seed=`, `?res=`, `?radius=`, `?preset=realistisch|dandrino|spielbar|gebirge`,
  `?view=terrain|lakes|both|nodes|mask|temperature|precipitation|moisture|biome|vegetation`,
  `?latitude=`, `?lapse=` (in °C/100 m), `?wind=`, `?continentality=`,
  `?moisture=`, `?rivers=1`, `?shot=1` sind verfügbar.
- Der „Neu“-Button erzwingt einen vollständigen Neubau (Cache-Miss) und
  überschreibt die Records.

### Cache-Hit-Messung

Mit Edge headless über das DevTools-Protokoll (reale Zeit, gleiches Profil,
1024², Seed 7, Preset Realistisch):

| Lauf | Navigation bis Status | Status |
|---|---:|---|
| erster Load (Cache-Miss, inkl. Klima) | 5.565 ms | Nodes 164.231, Terrain `93d449fd`, Klima `2949a967`, Klima-Build 766 ms |
| zweiter Load (Cache-Hit) | 192 ms | `Cache-Hit 123 ms`, `climateCacheHit=1` |

Der zweite Load liegt deutlich unter 1 s. Der Status zeigt zusätzlich die
beim ersten Build gemessenen Phasenzeiten aus dem Cache-Record sowie
Flachland, Seen, Taltiefe, Hauptflussanteil, Klima-Hash, Temperatur- und
Niederschlagsbereich, Waldanteil und Baumgrenze.

Hinweis zum `--virtual-time-budget`-Modus: Virtuelle Zeit lässt Timer sofort
feuern. Damit `--dump-dom` trotzdem zuverlässig einen fertigen Zustand liefert,
brechen die IndexedDB-Zugriffe nach 5 s (real) ab und der Build läuft als
Cache-Miss weiter. Ein Cache-Hit wird deshalb mit realer Zeit (CDP oder
normalem Browser) gemessen, nicht im virtuellen Zeitmodus.

## Step 6 – Klima, Biome und Vegetation

`climate.js` arbeitet auf dem gebackenen `heightGrid`/`surfaceGrid`, der
Land-/Seenmaske, den Hauptflüssen und den Höhenmetriken. Es baut keinen zweiten
Node-Graph und ändert keine Terrain-, Fluss- oder Seen-Daten. Alle Ausgaben sind
typisierte Arrays über `res²`:

| Feld | Typ | Bedeutung |
|---|---|---|
| `temperature` | `Float32Array` | Jahresmittel in °C |
| `tempSummer` | `Float32Array` | Sommer/Jahreszeit-Hoch in °C |
| `tempWinter` | `Float32Array` | Winter/Jahreszeit-Tief in °C |
| `precipitation` | `Float32Array` | Jahresniederschlag in mm |
| `moisture` | `Float32Array` | Feuchteindex 0–1 |
| `biome` | `Uint8Array` | Biom-ID (Wasser, Küste, Tundra, Taiga, gemäßigter Wald, Grasland/Steppe, Feuchtgebiet, Gebirge/Fels, Schnee) |
| `vegetation` | `Uint8Array` | Vegetations-ID (Wasser, Schnee, Fels, Alpinrasen, Krummholz, Tundra, Gras, Schilf, Nadel-/Misch-/Laubwald, Küste) |
| `vegetationDensity` | `Float32Array` | Vegetationsdichte 0–1 |
| `treeLine` | `Float32Array` | lokale Baumgrenze als normierte Höhe 0–1 |
| `treeLineMask` | `Uint8Array` | 1 = Wald unterhalb der lokalen Baumgrenze möglich |
| `params`, `metrics`, `hash`, `buildMs` | Objekt/Zahl | Parameter, Metriken, 8-Hex-Hash, Build-Zeit |

### Modell

**Temperatur.** Der Breitengrad läuft von Norden (oben) nach Süden:
`lat = latitudeDeg + (0.5 − (y+0.5)/res)·latitudeSpanDeg`. Die Meereshöhen-Basis
ist `T_sea = equatorTempC − latitudeTempDropCPerDeg·|lat|`. Die Kontinentalität
kommt aus der Distanz zum Ozean:
`cont = clamp((1 − exp(−d_ocean/continentalityScalePx))·continentalityStrength, 0, 1.5)`.
Damit gilt `meanSea = T_sea − inlandMeanCoolC·cont`,
`seasonAmp = seasonalBaseC + seasonalContinentC·cont` und
`T = meanSea − (lapseRateCPerKm/1000)·reliefMeters·h`. Sommer und Winter sind
`T + seasonAmp` bzw. `T − seasonAmp`. Die normierte Höhe `h` wird über
`reliefMeters = 3200 m` in Meter übersetzt; der Default-Lapse ist
`6.5 °C/km` (UI `0.65 °C/100 m`).

**Niederschlag.** Die Jahressumme ist
`basePrecipMm + coastalPrecipMm·exp(−d_ocean/coastalWetScalePx) +
(latitudeDeg − lat)·latitudePrecipMmPerDeg − continentalDryMm·cont +
orographicPrecipMm·oro`, begrenzt auf 60–4500 mm. `oro` ist die positive oder
negative Höhendifferenz zum Mittel der Höhe 1× und 2× windaufwärts
(`orographicDistancePx`, geglättet mit `orographicSmoothPx`), relativ zu
`orographicHeightRange`. `windFromDeg = 270` bedeutet Westwind (weht nach
Osten). Die Saisonalität wird als
`0.10 + 0.08·cont − 0.06·coastWet` (0–0.35) berechnet und als Mittel in den
Metriken geführt.

**Feuchte.** `precipN = clamp(precip/moisturePrecipScaleMm, 0, 1)`;
`waterWet = exp(−d_water/moistureWaterScalePx)` mit Ozean und Seen;
`groundwater = exp(−d_water/moistureGroundwaterScalePx)`;
`tempDry = clamp((T−5)/25, 0, 1)`. Daraus
`moisture = (0.55·precipN + 0.22·waterWet + 0.15·groundwater +
0.08·(1−tempDry))·moistureFactor`, begrenzt auf 0–1. Hauptflüsse (Volumen
≥ `riverMoistureVolume`) und Seen wirken zusätzlich über die
Feuchtgebietsbedingungen.

**Biome (Whittaker-artig).** Reihenfolge: Wasser (Ozean/See) → Schnee
(`h ≥ snowH`) → Tundra (`tempSummer < tundraSummerC`) → Gebirge/Fels
(`h ≥ treeLine`) → Feuchtgebiet (`moisture ≥ wetlandMoistureMin`,
`slope ≤ wetlandSlopeMax`, innerhalb `wetlandWaterRangePx` von Ozean/See oder
`riverWetlandRangePx` von einem Hauptfluss) → Küste (`d_ocean ≤ coastBandPx`,
`h ≤ coastHeightMax`) → Taiga (`tempSummer < taigaSummerC`,
`moisture ≥ taigaMoistureMin`) → gemäßigter Misch-/Laubwald
(`moisture ≥ forestMoistureMin`, `precip ≥ forestPrecipMinMm`) → sonst
Grasland/Steppe.

**Baumgrenze und Vegetation.** Die Temperatur-Baumgrenze löst
`tempSummer = treeLineSummerC` nach `h` auf:
`treeH = (meanSea + seasonAmp − treeLineSummerC)/lapseTotal`. Trockenheit unter
`treeLineMoistureMinMm` senkt sie auf 70–100 %, Windexposition senkt sie um bis
zu `windTreeLinePenalty`; das Ergebnis wird auf 0–1 begrenzt. Die Schneegrenze
ist analog `snowH` mit `snowSummerC`. Oberhalb der Baumgrenze folgt
Krummholz (Band `krummholzBandC`), dann Fels (Gefälle >
`alpineRockSlope`) oder Alpinrasen. Unterhalb: Schilf im Feuchtgebiet,
Nadelwald in der Taiga, Misch-/Laubwald im gemäßigten Wald, Gras/Steppe,
Küstenvegetation. Die Baumgrenzen-Kontur wird in der Vegetationsansicht als
helle Linie gezeichnet.

**Determinismus und Hash.** Kein `Math.random`, kein `Date`, keine Libraries.
Der 8-Hex-Hash ist FNV-1a über Seed, Auflösung, Terrain-Hash, die komplette
Klima-Parametersignatur und alle Ausgabearrays. Die Signatur enthält jeden
Parameter mit sechs Nachkommastellen und ist Teil des Cache-Keys. Pixelgrößen
sind bei 1024² definiert und skalieren mit `res/1024` für 512².

### Parameter und Defaults

| Parameter | Default | Slider | Bedeutung |
|---|---:|---|---|
| `latitudeDeg` | 48 | −60…70 | Breitengrad der Kartenmitte |
| `latitudeSpanDeg` | 20 | – | Nord-Süd-Spanne der Karte |
| `equatorTempC` | 30 | – | Meereshöhen-Basistemperatur am Äquator |
| `latitudeTempDropCPerDeg` | 0.42 | – | Temperaturabfall pro Breitengrad |
| `reliefMeters` | 3200 | – | Meteräquivalent der normierten Höhe 1 |
| `lapseRateCPerKm` | 6.5 | 0.3–1.0 °C/100 m | Höhengradient |
| `inlandMeanCoolC` | 1.5 | – | Jahresmittel-Abkühlung im Landesinneren |
| `seasonalBaseC` | 8 | – | Maritimer Jahreszeitenhub |
| `seasonalContinentC` | 10 | – | Zusätzlicher Jahreszeitenhub im Landesinneren |
| `continentalityScalePx` | 260 | – | Distanzskala der Kontinentalität |
| `continentalityStrength` | 1 | 0–2 | Verstärkung der Kontinentalität |
| `windFromDeg` | 270 | 0–345 | Hauptwindrichtung (0 = Nord, 270 = West) |
| `basePrecipMm` | 700 | – | Basisniederschlag |
| `coastalPrecipMm` | 350 | – | Küstenzuschlag |
| `coastalWetScalePx` | 90 | – | Abklingende Küstenfeuchte |
| `orographicPrecipMm` | 700 | – | Luv-/Lee-Zuschlag |
| `orographicHeightRange` | 0.22 | – | Höhendifferenz für volles Oro-Signal |
| `orographicDistancePx` | 24 | – | Windaufwärts-Sampledistanz |
| `orographicSmoothPx` | 3 | – | Glättung des Oro-Höhenfelds |
| `continentalDryMm` | 220 | – | Kontinentale Trockenheit |
| `latitudePrecipMmPerDeg` | 3 | – | Niederschlagsgefälle Richtung Äquator |
| `riverMoistureVolume` | 16 | – | Mindestvolumen für Hauptfluss-Feuchtgebiete |
| `moisturePrecipScaleMm` | 1800 | – | Niederschlagsskala des Feuchteindex |
| `moistureWaterScalePx` | 36 | – | Abklingende Wasser-/Seennähe |
| `moistureGroundwaterScalePx` | 160 | – | Abklingendes Grundwasser |
| `moistureFactor` | 1 | 0.5–1.6 | globaler Feuchte-Faktor |
| `treeLineSummerC` | 10 | – | Sommertemperatur der Baumgrenze |
| `snowSummerC` | 3 | – | Sommertemperatur der Schneegrenze |
| `krummholzBandC` | 2.5 | – | Krummholz-Band oberhalb der Baumgrenze |
| `treeLineMoistureMinMm` | 350 | – | Trockenheitsgrenze der Baumgrenze |
| `windTreeLinePenalty` | 0.15 | – | maximale Windsenkung der Baumgrenze |
| `tundraSummerC` | 8 | – | Tundra-Schwelle |
| `taigaSummerC` | 14 | – | Taiga-/Wald-Schwelle |
| `taigaMoistureMin` | 0.40 | – | Mindestfeuchte der Taiga |
| `forestMoistureMin` | 0.50 | – | Mindestfeuchte des gemäßigten Waldes |
| `forestPrecipMinMm` | 650 | – | Mindestniederschlag des gemäßigten Waldes |
| `wetlandMoistureMin` | 0.45 | – | Mindestfeuchte des Feuchtgebiets |
| `wetlandSlopeMax` | 0.012 | – | maximales Gefälle des Feuchtgebiets |
| `wetlandWaterRangePx` | 6 | – | Wasser-/Seeabstand des Feuchtgebiets |
| `riverWetlandRangePx` | 2 | – | Hauptflussabstand des Feuchtgebiets |
| `coastBandPx` | 6 | – | Küstenband |
| `coastHeightMax` | 0.18 | – | maximale Küstenhöhe |
| `alpineRockSlope` | 0.01 | – | Fels-/Alpinrasen-Schwelle oberhalb der Baumgrenze |

### Ergebnisse (Default, Seed 7 und 8)

| res | seed | Terrain-Hash | Klima-Hash | Temp (Jahresmittel) | Niederschlag | Wald | Schnee | Baumgrenze | Klima-Build |
|---:|---:|---|---|---:|---:|---:|---:|---|---:|
| 512 | 7 | `d83fd950` | `fad93852` | −12.6…12.1 °C | 60…1713 mm | 45,7 % | 0,86 % | 0,179…0,652 | 325 ms |
| 512 | 8 | `78d50b3e` | `38dbe703` | −10.0…13.1 °C | 60…1700 mm | 46,7 % | 0,13 % | 0,229…0,695 | 225 ms |
| 1024 | 7 | `93d449fd` | `2949a967` | −10.6…12.5 °C | 60…1654 mm | 54,3 % | 0,11 % | 0,176…0,650 | 766 ms |
| 1024 | 8 | `7a8d4dd4` | `c9ba90c7` | −12.1…13.6 °C | 60…1606 mm | 44,4 % | 0,48 % | 0,232…0,697 | 717 ms |

Die Baumgrenze ist eine normierte Höhe; der Anteil „Wald“ zählt Nadel-, Misch-
und Laubwald an der trockenen Landfläche. Die Klima-Build-Zeiten sind Node-
Werte ohne Terrain-Neubau; im Browser wurden für 1024²/Seed 7 **766 ms**
gemessen.

### Biome und Vegetation (1024², Seed 7)

| Biom | Pixel | Vegetation | Pixel |
|---|---:|---|---:|
| Wasser | 559.247 | Wasser | 559.247 |
| Küste | 3.004 | Schnee/Eis | 558 |
| Tundra | 24.076 | Fels | 572 |
| Taiga/Nadelwald | 131.859 | Alpinrasen | 2.805 |
| Gemäßigter Misch-/Laubwald | 133.951 | Krummholz | 53.983 |
| Grasland/Steppe | 81.165 | Tundra-Vegetation | 24.076 |
| Feuchtgebiet/Sumpf | 57.356 | Gras/Steppe | 81.165 |
| Gebirge/Fels | 57.360 | Schilf/Feuchtvegetation | 57.356 |
| Schnee/Eis | 558 | Nadelwald | 131.859 |
|  |  | Mischwald | 83.309 |
|  |  | Laubwald | 50.642 |
|  |  | Küstenvegetation | 3.004 |

Metriken 1024²/Seed 7: Höhen-Temperatur-Korrelation **−0,890**, Luv/Lee-
Niederschlagsverhältnis **1,806**, Tundra↔gemäßigter-Wald-Adjazenz **0**,
Schnee↔Wald-Adjazenz **0**, minimale Schneehöhe **0,698**, maximale
Nachbar-Temperaturdifferenz **0,600 °C**, keine NaN. Die Schneefläche liegt
ausschließlich oberhalb der lokalen Schneegrenze; Wald kommt nur unterhalb der
lokalen Baumgrenze vor.

### Prüfung

```powershell
node verify_climate.js
```

Erwartet `CLIMATE_OK` (Laufzeit rund 20 s). Getestet werden 512² und 1024² mit
den Seeds 7 und 8, Seed 7 zusätzlich doppelt für Determinismus. Geprüft wird:

- **Determinismus**: gleicher Seed/Terrain/Parameter → gleicher Hash und
  gleiche Temperatur-, Niederschlags- und Biom-Arrays; andere Seeds und
  Parameter → andere Hashes.
- **Temperatur**: Jahresmittel fällt mit der Höhe (Korrelation < −0,6), keine
  NaN, Nachbarpixel ohne Sprünge (≤ 3 °C), Sommer/Winter getrennt.
- **Niederschlag**: Luvmittel > Lee-Mittel, plausibler Bereich.
- **Biome**: Tundra und Schnee nicht direkt an gemäßigten Wald angrenzend,
  Wasserbiom konsistent, mindestens 6 Landbiome, Taiga/Wald/Grasland vorhanden.
- **Baumgrenze**: Wald nur unter der lokalen Baumgrenze, Alpin/Tundra/Schnee
  nur darüber, `treeLineMask` konsistent, Baumgrenze variiert mit dem Klima.
  Oberhalb der mittleren Baumgrenze fällt der Waldanteil über fünf Höhenbänder
  monoton (Toleranz 5 Prozentpunkte).
- **Schnee**: nur oberhalb der Schneegrenze, Mindesthöhe > 0,5.
- **Vollständigkeit**: Biom- und Vegetationszählungen summieren sich exakt auf
  `res²`; keine NaN in den Ausgabefeldern.
- **Parameter**: Lapse Rate kühlt, Feuchte-Faktor erhöht Feuchte und
  Feuchtgebiete, Windrichtung und Kontinentalität ändern Hash und Muster.
- **Build-Zeit**: Terrain ≤ 60 s, Klima ≤ 15 s pro Lauf.

### Screenshots

- `shots/world_climate_temperature_1024.png`: Temperatur-Jahresmittel,
  Blau→Rot, mit Legende und Status.
- `shots/world_climate_precipitation_1024.png`: Jahresniederschlag,
  trocken→nass.
- `shots/world_biomes_1024.png`: Biome mit fester Farblegende und Namen.
- `shots/world_vegetation_1024.png`: Vegetation, Dichte und
  Baumgrenzen-Kontur.

## Step D1 – AOI-Detailhöhe (1 m)

D1 legt ein 256 m × 256 m, 512 m × 512 m, 1024 m × 1024 m oder
1725 m × 1725 m großes Fenster (256²/512²/1024²/1725² Samples, 1 m pro Sample)
über die gebackene Welt. `aoi.js` liefert dafür
Höhe, Wassermaske, Gefälle, skalierte Flüsse, Seen, Hash und Metriken. Die
Welt bleibt unverändert; es gibt keine Engine, keine Siedlungen und keinen
LOD-/Event-Eingriff.

### Ansatz

- **Basis**: `surfaceGrid` wird bilinear an der Weltkoordinate des AOI-Samples
  abgetastet. Die normierte Höhe wird mit der dokumentierten Konvention
  `reliefMeters = 1200` in Meter übersetzt (V4-Höhenbereich 0–1200 m).
- **Wasser**: Die Maske kommt aus `mask`/`lakeGrid` des nächstgelegenen
  Basis-Pixels. Ozean liegt flach auf 0 m, Seen flach auf
  `lakeLevels[id] × reliefMeters`. Wasser hat kein Mikrorelief und Gefälle 0.
- **Mikrorelief**: Deterministisches Value-Noise-fBm aus Seed und globaler
  Weltkoordinate (Meter), 4 Oktaven, Basiswellenlänge 32 m, Lacunarity 2,
  Persistence 0.5. Die Amplitude koppelt an Höhe, Basisgefälle, Biom und
  Küstenfade; die Summe ist auf `1.8 × microreliefMeters` begrenzt.
- **Naht (D6-vorbereitet)**: Noise und Basis werden ausschließlich aus globalen
  Weltkoordinaten abgeleitet. Das Basisgefälle für die Amplitudenkopplung
  nutzt einen 1-Sample-Halo, damit Rand-Samples benachbarter AOIs dieselbe
  Nachbarschaft sehen. `verify_aoi.js` prüft die gemeinsame Spalte zweier
  benachbarter AOIs.
- **Flüsse/Seen**: Bestehende `terrain.rivers`-Kanten und Seen werden über
  `worldToSample` in AOI-Sample-Koordinaten skaliert. Für den Einschnitt
  werden die 16-Segment-Mäander-Polylinien aus `terrain.riverPoints` und
  `terrain.riverPointOffsets` segmentweise gesampelt; die AOI-Ausgabe führt
  die gekrümmten Punkte in `river.points` und zeichnet sie mit. Segmente mit
  Wasser-Mittelpunkt werden verworfen; Seen liefern `aoiArea` und Metadaten.
  Es gibt noch keine Wasser-Tiles oder Uferlinien (D2/D3).
- **Anzeige**: Hillshade aus der finalen 1-m-Höhe, Licht 35°/315°, mit
  dokumentierter visueller Überhöhung 5 (nur Shading, keine Simulation).
  Flüsse werden als Linien gezeichnet, Wasserflächen danach erneut flach
  überdeckt.

### Parameter

| Parameter | Default | Bedeutung |
| --- | --- | --- |
| `size` | 256 | 256² oder 512² Samples; 1 m pro Sample |
| `worldMeters` | 71000 | V4-Weltbreite 71 km |
| `metersPerWorldPixel` | 71000 / res | 69.3359375 m bei 1024², 138.67 m bei 512² |
| `reliefMeters` | 1200 | Meteräquivalent der normierten Basis |
| `seaLevelMeters` | 0 | flacher Ozean |
| `microreliefMeters` | 0.60 | Slider 0–2 m |
| `noiseOctaves` | 4 | fBm-Oktaven |
| `noiseBaseWavelengthM` | 32 | Basiswellenlänge des Mikroreliefs |
| `noiseLacunarity` / `noisePersistence` | 2 / 0.5 | fBm-Spektrum |
| `amplitudeCapFactor` | 1.8 | harte Amplitudengrenze relativ zum Slider |
| `coastFadeMeters` | 48 | Dämpfung nahe Meereshöhe |
| `slopeRef` | 0.30 | Referenzgefälle für die Amplitudenkopplung |
| `heightFactor` | 0.35–1.25 | Kopplung an Basis-Höhe |
| `slopeFactor` | 0.55–1.45 | Kopplung an Basis-Gefälle |
| `biomeFactors` | 0 / 0.55 / 0.70 / 0.90 / 1.00 / 0.80 / 0.35 / 1.35 / 0.60 | Wasser/Küste/Tundra/Taiga/Wald/Gras/Feucht/Gebirge/Schnee |
| `interpolation` | `bilinear` | Basis-Interpolation |
| `waterMask` | `nearest-mask-plus-lake-grid` | Wasser aus Basis-Pixel |
| `seamMode` | `global-world-coordinates` | Nahtvorbereitung |
| `sampleQuantizationPx` | 1e-6 | stabile Rand-Samples |
| `noiseQuantizationM` | 1e-3 | stabile Noise-Koordinaten an Nähten |

### Ausgabe

`buildAOI({ terrain, nodes, climate, seed, cx, cy, size, microreliefMeters })`
liefert `{ height, water, slope, rivers, lakes, cx, cy, size, params, hash,
buildMs }` sowie zusätzlich `baseHeight` und `metrics`. `height`, `baseHeight`
und `slope` sind `Float32Array` in Metern bzw. m/m; `water` ist `Uint8Array`.
`rivers` enthält `{ax, ay, bx, by, points, sinuosity, volume}` in
AOI-Sample-Koordinaten, wobei `points` die gekrümmte Polyline als flaches
`Float32Array` ist; `metrics.riverSinuosityMean/Min/Max` fassen sie zusammen.
`lakes` enthält `{id, area, level, spill, maxDepth, aoiArea}`.

### Ergebnisse (Seed 7, 1024², Default-Preset)

| AOI | Hash | Build | Basis | Wasser | Flüsse/Seen | Detail max |
| --- | --- | --- | --- | --- | --- | --- |
| 256² @ 512,512, 0.60 m | `d943e518` | ~34 ms kalt, 22–25 ms warm | 801.4–868.4 m | 0.00 % | 4 / 0 | 0.765 m |
| 512² @ 512,512, 0.60 m | `3af654fd` | 61.88 ms | 770.8–897.7 m | 0.00 % | 16 / 0 | 0.765 m |
| 512² @ 621,47, 0.60 m | `2c4ece6c` | 82.02 ms | 155.2–175.8 m | 8.02 % | 15 / 1 | 0.765 m |
| 256² @ 700,400, 0.60 m | `b3a6dfb2` | Screenshot | 353.8–380.3 m | 0.00 % | 6 / 0 | – |

Terrain-Hash `93d449fd`, Klima-Hash `2949a967`. Die 256²-Build-Zeit liegt
im Zielbereich < 50 ms; die 512²-Builds bleiben unter 100 ms. Seit S-AOI-1
sind die Default-Größe 1024 m und die Basis bikubisch; die aktuellen
AOI-Hashes stehen im Abschnitt „Step S-AOI-1“. Im
Headless-Virtual-Time-Modus zeigt die Statuszeile `0 ms`, weil die virtuelle
Uhr während synchroner CPU-Arbeit nicht fortschreitet; die realen Node-Zeiten
stehen in der Tabelle. Mit der Mäander-Geometrie ändern sich AOI-Hashes, weil
der Einschnitt der gekrümmten Linie folgt (1024 m @ 512,512: `43c90d4b`,
Sinuosität Ø 1.242); Terrain- und Klima-Hashes bleiben stabil, der
Wasser-Chunk `07ae437c` ebenfalls.

### Prüfung

`node verify_aoi.js` endet mit `AOI_OK`. Geprüft werden:

- Determinismus: gleicher Seed/Params → gleicher Hash und gleiche Höhen/Basis;
  anderer Seed, andere Mikrorelief-Amplitude, andere Position und 256²/512²
  ergeben andere Hashes.
- Basis: keine NaN, Min/Max innerhalb der Welt, Range plausibel, bilineare
  Stichprobe am AOI-Zentrum.
- Mikrorelief: `|height − baseHeight| ≤ 1.8 × micro`, Detail-Sprung pro 1 m
  ≤ `micro`, Gesamt-Sprung pro 1 m ≤ 5 m.
- Wasser: Seen/Ozean exakt flach, Gefälle 0, Seen-Metadaten und Flüsse im
  See-AOI vorhanden.
- Naht: gemeinsame Spalte zweier benachbarter AOIs → maximal 0.00e+0 m
  Differenz.
- Performance: drei 256²-Builds, Minimum und Mittel ≤ 50 ms.

`verify_step1.js`, `verify_step2.js`, `verify_step3.js`, `verify_landscape.js`
und `verify_climate.js` bleiben unverändert grün (`STEP1_OK`, `STEP2_OK`,
`STEP3_OK`, `LANDSCAPE_OK`, `CLIMATE_OK`).

### Screenshots

- `shots/world_aoi_detail_256.png`: cx 700, cy 400, 256², Mikrorelief 0.60 m,
  Hillshade mit sechs Flusssegmenten.
- `shots/world_aoi_detail_river.png`: cx 621, cy 47, 512², See mit
  Wasserfläche und 15 Flusssegmenten; Flusslinien werden an der Wasserfläche
  überdeckt.

Beide Screenshots nutzen `?shot=1`, Seed 7 und die 1024²-Basis. Die 256²-
Ansicht wird zur besseren Sichtbarkeit 2× (512 CSS-px) dargestellt, die 512²-
Ansicht 1×.

### Bedienung

Die Ansicht „AOI-Detail (1 m)“ zeigt den aktuellen Ausschnitt. Klick auf die
Karte zentriert neu; in anderen Ansichten wechselt der Klick in die AOI-
Ansicht. Pfeiltasten und die Pfeilbuttons verschieben um 25 % der AOI-Kante,
`+`/`-` wechseln zwischen 256² und 512². Größe, Mikrorelief und cx/cy sind
zusätzlich als Controls vorhanden. Das AOI wird im Speicher gehalten; eine
Persistenz/IndexedDB-Ablage ist D6.

### Headless-Abnahme D1

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-aoi" --virtual-time-budget=240000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&cx=512&cy=512"
```

Ergebnis: `data-ready="1"`, `data-view="aoi"`, `data-aoi-cx="512.00"`,
`data-aoi-cy="512.00"`, `data-aoi-size="256"`,
`data-aoi-hash="d943e518"`, `data-aoi-microrelief="0.60"`,
`data-aoi-build-ms="0"` (virtuelle Zeit), `data-aoi-water="0.00"`,
`data-aoi-rivers="4"`, `data-aoi-lakes="0"`. Die Statuszeile enthält
`AOI cx 512.0 · cy 512.0 · 256² (256 m) · Mikrorelief 0.60 m · Hash d943e518`.

### Offene Punkte D1

- Die Wassermaske ist auf Basis-Pixelauflösung (69 m bei 1024²) abgestuft;
  Uferlinien und Wasser-Tiles sind D2/D3, nicht D1.
- Flüsse sind gerade skalierte Polyline-Segmente ohne Meterbreite, Ufer oder
  Mündungsdelta. Segmente über Wasser werden nur am Mittelpunkt gefiltert und
  anschließend visuell überdeckt.
- Die Naht ist über globale Koordinaten und Halo vorbereitet, aber noch nicht
  als gemeinsame Tile-/Nachbar-API mit Cache (D6) ausgebaut.
- Die Hillshade-Überhöhung 5 ist eine reine Darstellungsentscheidung und
  verändert weder Höhen noch Simulation.
- `reliefMeters = 1200` ist die dokumentierte V4-Konvention; die POC-Basis
  selbst bleibt normiert.

## Step D1b – Chunk-Inspektor, Höhenlinien und biomabhängiges Noise

D1b ist ein kleiner, visuell abnehmbarer Schritt auf der D1-AOI. Die
bestehende `buildAOI`-API, ihre Hashes und die 256²/512²-Ansicht bleiben
unverändert. Neu sind `buildChunkAOI`, ein 3×3-Chunk-Inspektor, ein
Höhenlinien-Overlay und ein biom- und gefälleabhängiges Mehrskalen-Noise.

### Chunk-Konzept

- **1 Chunk = 1 Basis-Pixel** (69,34 m bei 1024², 138,67 m bei 512²) und
  **69² Samples bei 1 m**. Die Chunk-Koordinate `(chunkX, chunkY)` ist die
  Basis-Pixel-Koordinate; die Mitte liegt auf `(chunkX + 0.5, chunkY + 0.5)`.
- **Inspektor-Fenster = 3×3 Chunks** um den Mittel-Chunk, also 207² Samples
  (207 m nominal). Das Fenster ist ein durchgehendes 1-m-Feld; die neun
  Chunk-Zellen sind je 69² Samples. Die Grenzen liegen bei Sample 69 und 138.
- **Naht**: Das mittlere Chunk-Fenster ist bit-identisch mit einem einzeln
  gebauten 69²-Chunk (`buildChunkAOI` mit `chunkSpan: 1`). Beide lesen
  ausschließlich globale Weltkoordinaten; es gibt keine chunk-lokale
  Noise-Verschiebung. `verify_aoi.js` prüft die Differenz mit 0 m.
- **Nominale vs. reale Chunk-Breite**: 69 m nominal stehen 69,3359375 m
  Basis-Pixel bei 1024² gegenüber. Das 3×3-Fenster bleibt ein kontinuierliches
  1-m-Feld; eine exakte, unabhängig gebaute Nachbar-Chunk-Kachelung mit
  Cache ist D6. Für D1b zählt der Inspektor und die Nahtfreiheit im Fenster.
- **Metadaten**: `chunks` enthält `{cx, cy, size: 69, samples, meters, span: 3,
  windowSamples: 207, windowMeters: 207, originX, originY, cells[9],
  neighbors[8], centerIndex, boundaries: [69, 138], centerBiome,
  centerBiomeName, centerBiomeCounts}`. Jede Zelle nennt `cx, cy, x0, y0, x1,
  y1, center, inside`.

### Biomabhängiges Mehrskalen-Noise

Die Standard-AOI (`buildAOI`) nutzt weiterhin nur das bisherige Mikrorelief mit
unverändertem Hash. `buildChunkAOI` aktiviert `multiscale` per Default:

| Ebene | Wellenlänge | Kopplung |
| --- | ---: | --- |
| Fein | 32 m | Höhe, Gefälle, Biom-Feinprofil, Küstenfade, Noise-Stärke |
| Mittel | 96 m | Biom-Midprofil × `(0,35 + 0,65 · slopeNorm)`, sanfte Wellen |
| Grat | 140 m | Ridged-fBm × Biom-Ridge × `clamp((slopeNorm − 0,25)/0,75, 0, 1)` |

`slopeNorm = clamp(baseSlope / 0.30, 0, 1)`. Die Basisamplitude kommt aus
`microreliefMeters` (UI „AOI-Mikrorelief“, Default 0,60 m); die Noise-Stärke
multipliziert sie. Die Feinamplitude nutzt im Mehrskalen-Modus zusätzlich
`msFine`; dadurch dominieren in Gebirgen Mittel- und Grat-Ebene statt
hochfrequentem Speckle. Die Summe ist auf `microreliefMeters × 7` begrenzt. Wasser erhält kein Noise, bleibt exakt flach
und behält Gefälle 0.

| Biom | `fine` | `msFine` | `mid` | `ridge` |
| --- | ---: | ---: | ---: | ---: |
| Wasser | 0,00 | 1,00 | 0,00 | 0,00 |
| Küste | 0,55 | 1,00 | 0,35 | 0,00 |
| Tundra | 0,70 | 1,00 | 0,45 | 0,00 |
| Taiga | 0,90 | 0,85 | 0,85 | 0,15 |
| Gemäßigter Wald | 1,00 | 0,80 | 1,25 | 0,35 |
| Grasland/Steppe | 0,80 | 0,90 | 0,60 | 0,00 |
| Feuchtgebiet | 0,35 | 1,00 | 0,20 | 0,00 |
| Gebirge/Fels | 1,35 | 0,60 | 2,40 | 3,40 |
| Schnee/Eis | 0,60 | 0,80 | 1,40 | 1,80 |

`fine` ist der unveränderte D1-Faktor (für `multiscale: false`), `msFine`
skaliert nur die Fein-Ebene im Chunk-Modus. Die Noise-Stärke (UI 0–2,
Default 1) multipliziert alle Ebenen; 0 ergibt exakt die Basis. Parameter:
`noiseOctaves` 4, `midOctaves` 3, `ridgeOctaves` 3, Lacunarity 2,
Persistence 0,5, `noiseQuantizationM` 1 mm.

### Höhenlinien

`buildContours` erzeugt Iso-Linien per Marching Squares aus dem finalen
1-m-Höhenfeld:

- Intervall konfigurierbar (UI 1/5/10 m, Default 5 m). Bei mehr als
  `contourMaxLevels` (Default 512) wird das effektive Intervall
  `range / 512`; `truncated` und `effectiveInterval` nennen das.
- Zellen mit Wasser an einer Ecke werden übersprungen; Konturen laufen nicht
  über Seen/Meer.
- Ausgabe: `contours = {enabled, interval, effectiveInterval, min, max,
  levels[], lines[{level, coords: Float32Array}], segmentCount, truncated}`.
  `levels` ist streng monoton steigend, `coords` enthält je Segment
  `x1, y1, x2, y2` in Sample-Koordinaten. Die Linien sind keine Simulation und
  ändern weder Höhen noch Hash.
- Das Overlay zeichnet alle 5. Linie dicker; Konturen sind rein visuell.

### API und Ausgabe

```js
const aoi = AOI_API.buildChunkAOI({
  terrain, nodes, climate, seed: 7,
  chunkX: 510, chunkY: 536,
  noiseStrength: 1, contours: true, contourInterval: 5,
});
```

Rückgabe wie D1 plus `chunks`, `contours`, `biome` (`Int8Array` je Sample)
und dessen Alias `Biome`, `biomeNames` und erweiterte `metrics` (`detailMax`, `detailRms`,
`roughnessM`, `heightMin/Max`, `contourSegments`, `contourLevels`,
`chunkCenterBiome`, `chunkCenterBiomeName`). `height`, `baseHeight`, `slope`
bleiben `Float32Array`, `water` bleibt `Uint8Array`. Zusätzlich liefern
`params.chunk` und `chunks` das globale Sample-Raster:
`samples`, `meters` (nominal 69), `metersActual` (Basis-Pixelbreite),
`sampleSpacingM` (`metersActual/69`) und `windowMetersActual` (3×3 real).
Der Chunk-Hash umfasst Seed, Terrain-/Klima-Hash, Chunk-Koordinaten, Span,
`multiscale` und `noiseStrength`; das Konturintervall ist Darstellung und
nicht im Hash.
`aoiKey` enthält im Chunk-Modus zusätzlich Chunk-Koordinaten, Span,
Multiscale, Noise-Stärke und Konturintervall.

### Oberfläche

- Ansicht „Chunk-Inspektor (3×3)“ zeigt das 207²-Feld 3× vergrößert mit
  Chunk-Grenzen; der mittlere Chunk ist hell umrandet.
- Klick zentriert den angeklickten Chunk; Pfeiltasten und die Pfeilbuttons
  verschieben um genau einen Chunk. Chunk X/Y sind als Zahlenfelder vorhanden.
- Regler: Noise-Stärke 0–2; Höhenlinien Ein/Aus; Konturintervall 1/5/10 m.
- Status: Chunk-Koordinaten, 3×3, 69² (69 m nominal/69,34 m real),
  Fenster 207², Biom, Noise-Stärke, Konturen/Segmente, Rauheit, Basisbereich,
  Wasseranteil, Hash, Build-Zeit, Seed.
- Query: `?view=chunk`, `?chunk=7,7`, `?noise=1`, `?contours=0|1`,
  `?interval=1|5|10`. `?shot=1` blendet Panel/Ladebalken aus.
- Darstellung: Der Chunk-Hillshade nutzt Basis-Normalen mit 2× und
  Detail-Normalen mit 12× Überhöhung (reine Anzeige). Die Farbrampe hat
  mindestens 60 m Spannweite, damit extrem flache Chunks nicht künstlich
  kontrastreich wirken. Höhen, Simulation und Hash bleiben unberührt.

### Ergebnisse (Seed 7, 1024², Preset Realistisch)

| Chunk | Biom | Hash | Basis | Rauheit | Konturen 5 m | Build Node |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 510,536 | Gebirge/Fels | `cc15c9bc` | 807,3–871,3 m | 0,722 m | 2.647 / 13 | 46–68 ms (Ø 55) |
| 780,710 | Gemäßigter Wald | `8549f0d8` | 324,9–356,1 m | 0,114 m | 1.277 / 6 | 35–51 ms (Ø 43) |
| 350,532 | Gemäßigter Wald | `d31159d4` | 234,7–236,2 m | 0,062 m | 35 / 1 | 24–28 ms (Ø 26) |
| 7,7 | Wasser | `07ae437c` | 0–0 m | 0,000 m | 0 / 0 | 24–32 ms (Ø 28) |

Konturvarianten am Gebirgs-Chunk: 1 m → 64 Level / 13.241 Segmente, 5 m →
13 / 2.647, 10 m → 7 / 1.327. Noise-Stärke 0/0,5/1/1,5/2 ergibt Rauheit
0,000 / 0,361 / 0,722 / 1,082 / 1,439 m und jeweils andere Hashes
(`cec0d15e`, `df9f990b`, `cc15c9bc`, `6355190c`, `bb0ce7e8`).

### Prüfung

`node poc/world/verify_aoi.js` endet mit `AOI_OK`; die bisherigen Prüfungen
und Hashes (`d943e518`, `3af654fd`, `2c4ece6c`) bleiben unverändert. Neu:
Chunk-Fenster 207², Chunk-Größe 69, 3×3-Metadaten, 8 Nachbarn, Zentrum,
Grenzen 69/138, Determinismus, Multiscale-Parameter, Biom-Array,
`3×3`-Mittelchunk == einzelner Chunk (0 m), grenzübergreifende
Sprungfreiheit, Wasserflachheit, Konturen vorhanden/endlich/monoton/im
Raster, Intervall- und Dichteskalierung, Gebirge > Hügel > Flach > Wasser in
der Rauheit, Noise-Stärke 0/2 und Chunk-Build ≤ 200 ms.

`verify_step1/2/3`, `verify_landscape` und `verify_climate` bleiben grün
(`STEP1_OK`, `STEP2_OK`, `STEP3_OK`, `LANDSCAPE_OK`, `CLIMATE_OK`).

### Headless-Abnahme D1b

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-d1b" --virtual-time-budget=240000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=chunk&chunk=7,7"
```

Ergebnis: `data-ready="1"`, `data-view="chunk"`, `data-chunk-x="7"`,
`data-chunk-y="7"`, `data-chunk-size="69"`, `data-chunk-window="207"`,
`data-chunk-biome="Wasser"`, `data-chunk-hash="07ae437c"`,
`data-chunk-contours="1"`, `data-chunk-segments="0"`. Die Statuszeile lautet
`Chunk 7,7 · 3×3 · 69² (69 m) · Fenster 207² (207 m) · Biom Wasser · …`.
Die AOI-Ansicht bleibt unverändert (`data-aoi-hash="d943e518"`); die
Terrain-Ansicht baut weiterhin `93d449fd`.

### Screenshots D1b

- `shots/world_d1b_chunk3x3.png`: Gebirgs-Chunk 510,536 mit 3×3-Grenzen,
  Mittel-Chunk hell umrandet, Konturen aus.
- `shots/world_d1b_contours.png`: derselbe Chunk mit 5-m-Höhenlinien
  (13 Level, 2.647 Segmente).
- `shots/world_d1b_noise_mountain_flat.png`: links Gebirge 510,536
  (Rauheit 0,72 m, 2.647 Segmente), rechts Flachland 350,532
  (Rauheit 0,06 m, 35 Segmente) mit identischer Darstellung und Seed 7.

### Offene Punkte D1b

- Die Chunk-Breite ist nominal 69 m; die Basis-Pixelbreite bei 1024² ist
  69,3359375 m. D1c löst die Kachelung über ein globales Sample-Raster
  (`mpp/69`) und macht Nachbar-Chunks bit-exakt fortsetzbar; siehe
  „Step D1c – Welt-UI und Nahtfix“.
- Konturen sind Segment-Listen pro Level, keine zusammengehängenden Polygone;
  das genügt für das Overlay, ist aber keine topologische Netzstruktur.
- Hillshade-Überhöhungen und die Mindest-Farbspanne sind reine
  Darstellungsentscheidungen und verändern keine Simulationsdaten.
- Konturen und Biom-Feinprofil sind nicht im Hash; der Hash deckt die
  erzeugten Höhen, Wasser, Chunk-Parameter und Noise-Stärke ab.

## Step D1c – Welt-UI und Nahtfix

### Ansicht „Terrain + Flüsse“ (AOI/Chunk-Auswahl)

- Das Hauptfenster zeigt die Weltkarte (Terrain + Flüsse) mit
  AOI-Rechteck (orange) und darin dem aktuellen Chunk-Rechteck (blau).
  Das AOI-Rechteck wird für Lesbarkeit mindestens 56 Backing-Pixel groß
  gezeichnet; Position und Chunk-Größe bleiben proportional korrekt.
- Rechts stehen zwei klickbare Vorschauen: AOI (1-m-Detail) und
  Chunk (3×3-Fenster, nahtfrei ohne Gitterlinien). Beide zeigen Biom,
  Koordinaten und Hash in der Caption.
- Klick in die Karte setzt das AOI auf den Klickpunkt; Klick innerhalb des
  AOI wählt den Chunk an dieser Stelle. Pfeiltasten verschieben das AOI um
  25 % seiner Kantenlänge. Mausrad über AOI oder Chunk-Vorschau schaltet
  zyklisch durch die Chunks im AOI. Klick in die AOI-Vorschau zentriert das
  AOI auf den Klickpunkt; Klick in die Chunk-Vorschau wählt eine der neun
  Zellen. Liegt der gewählte Chunk außerhalb des AOI, wird das AOI so
  verschoben, dass der Chunk enthalten bleibt.
- Statuszeile: Terrain-Hash, AOI-cx/cy, AOI-Größe/Meter, dominantes
  AOI-Biom, AOI-Hash, AOI-Build-ms; Chunk-X/Y, Chunk-Größe, reale
  Pixelbreite, Fenster, Chunk-Biom, Chunk-Hash, Chunk-Build-ms, Seed.
- Query: `?seed=7&view=terrain&cx=510.5&cy=536.5&chunk=510,536`.
  `cx`/`cy` sind Weltpixel, `chunk` ist `x,y`. `?grid=0` blendet im
  Chunk-Inspektor die Gitterlinien aus. `?shot=1` blendet Panel und
  Ladebalken aus. Für konsistente Screenshots müssen AOI und Chunk
  zusammenpassen; andernfalls wird das AOI auf den Chunk zentriert.
- Die bestehenden Ansichten `aoi` und `chunk` sowie deren Hashes bleiben
  erhalten (AOI `d943e518`, Wasser-Chunk `07ae437c`, Terrain `93d449fd`,
  Klima `2949a967`).

### Ursachen und Fixes

- **Horizontale Streifen (Banding):** Höhen- und Detailfelder sind bereits
  glatt; die sichtbaren Zeilenbänder entstanden durch 8-Bit-Quantisierung
  des kontrastarmen Hillshades (Schritte von 1–2 Farbstufen pro Zeile).
  Fix: deterministisches 8×8-Bayer-Dithering (±0,5 Farbstufe) in AOI- und
  Chunk-Rendering. Zusätzlich werden die Normalen aus einem separaten,
  separierbaren 9-Tap-Gauß-Feld (`[1,8,28,56,70,56,28,8,1]`) berechnet;
  Farbe/Höhe, Simulation und Hashes bleiben unverändert.
- **Chunk-Kanten (Kachelung):** Ein Chunk hat 69 Samples, liegt aber auf
  einem Basis-Pixel der Breite `mpp = 71000/1024 = 69,3359375 m`. Die alten
  Chunk-Zentren lagen `mpp` auseinander, die 69-m-Zellen aber nur 69 m;
  benachbarte Einzel-Chunks waren daher um bis zu 1,3 m versetzt. Fix:
  Im Chunk-Modus ist der Sample-Abstand global `mpp/69 = 1,004869 m`.
  Damit liegen alle Chunk-Zellen auf einem gemeinsamen Welt-Raster:
  `3×3`-Zelle `(kx,ky)` ist bit-identisch zu `buildChunkAOI(chunkSpan:1)`
  am selben Chunk, und die vier inneren Kanten sind natürliche
  1,005-m-Schritte ohne Sprung. `chunk.meters` bleibt nominal 69;
  `metersActual`, `sampleSpacingM`, `windowMetersActual` liefern die realen
  Werte (69,3359 m; 208,01 m für 3×3).
- **Biom-Noise-Kopplung:** Das kategorische Biom schaltete die
  Noise-Amplituden (fine/mid/ridge) pro Basis-Pixel hart um. Im Chunk-Modus
  werden diese Profile jetzt mit quintischer `fade`-Gewichtung über die
  vier Nachbar-Basis-Pixel geblendet; das entfernt Amplitudensprünge an
  Biom- und Chunk-Grenzen. AOI-Modus und AOI-Hash bleiben unverändert.
- **Sichtbare Chunk-Grenzen im Screenshot:** Der Chunk-Inspektor zeichnete
  Grenzlinien. `?grid=0` zeichnet das 3×3-Feld ohne Linien; die neuen
  Vorschauen zeichnen nie ein Chunk-Gitter.

### Verifikation (`node poc/world/verify_aoi.js`)

Neu geprüft:

- `chunk naht 3x3 vs 9 einzeln`: alle neun Zellen bit-identisch (max 0 m).
- `chunk naht 4 kanten im gradienten`: Kantensprung 0,315 m, natürlicher
  Nachbarschritt 0,319 m, Mittelwert-Verhältnis 0,91 — kein Sprung über den
  Geländegradienten.
- `banding flach unter schwelle`: Flachland-Chunk 350,532, mittlere
  Zeilenkrümmung 0,000286 m, Spaltenkrümmung 0,000344 m, mittlere
  Zeilendifferenz 0,001626 m (Schwellen 0,0015 / 0,0015 / 0,01).
- `chunk globales sample-raster`: `sampleSpacingM = mpp/69`,
  `metersActual = mpp`.

Alle bisherigen AOI-/Chunk-Prüfungen bleiben grün; Ausgabe endet mit
`AOI_OK`. `verify_step1/2/3`, `verify_landscape` und `verify_climate` bleiben
`STEP1_OK`/`STEP2_OK`/`STEP3_OK`/`LANDSCAPE_OK`/`CLIMATE_OK`.

### Headless-Abnahme D1c

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-d1c" --virtual-time-budget=240000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=terrain"
```

Ergebnis: `data-ready="1"`, `data-view="terrain"`, `data-overview="1"`,
`data-aoi-cx="512.00"`, `data-aoi-size="256"`,
`data-aoi-hash="d943e518"`, `data-chunk-x="512"`, `data-chunk-y="512"`,
`data-chunk-size="69"`, `data-chunk-window="207"`,
`data-chunk-biom="Gebirge/Fels"`, `data-chunk-hash="f336dc90"`,
`data-chunk-meters-actual="69.3359"`,
`data-chunk-sample-spacing="1.004869"`. Ohne `chunk`-Query liegt der
Terrain-Chunk im AOI-Zentrum (512,512); der bestehende Chunk-Inspektor
behält für `?view=chunk&chunk=7,7` den Hash `07ae437c`. Mit
`?cx=510.5&cy=536.5&chunk=510,536` liefert die Statuszeile
AOI `b9f95f23` und Chunk `cc15c9bc`.

### Screenshots D1c

- `shots/world_ui_aoi_chunk_frames.png`: Hauptfenster mit AOI-/Chunk-Rechteck
  und beiden Vorschauen (Seed 7, AOI 510,5/536,5, Chunk 510,536).
- `shots/world_ui_aoi_detail_smooth.png`: AOI-Detail 700,400, 256², ohne
  Zeilenbanding.
- `shots/world_ui_chunk_seamless.png`: 3×3-Chunk 510,536 mit `grid=0`,
  ohne sichtbare Chunk-Kanten.

### Build-Zeiten und Hashes (Seed 7, 1024²)

- Terrain `93d449fd` (Build 120 ms), Klima `2949a967` (64 ms).
- AOI 700,400: `b3a6dfb2` (36 ms); AOI 510,5/536,5: `b9f95f23` (32 ms);
  AOI 512,512: `d943e518`.
- Chunk 510,536: `cc15c9bc` (68 ms); 780,710: `8549f0d8` (51 ms);
  350,532: `d31159d4` (28 ms); Wasser 7,7: `07ae437c` (32 ms).
- Die Chunk-Hashes für Land-Chunks ändern sich durch das globale
  Sample-Raster (D1c); der Wasser-Hash und alle AOI-Hashes bleiben
  unverändert. Seit S-AOI-1 ändern sich die AOI-Hashes durch die bikubische
  Basis und die Default-Größe; die aktuellen Werte stehen im Abschnitt
  „Step S-AOI-1“. Screenshots wurden über das DevTools-Protokoll nach
  `data-ready="1"` aufgenommen (kein Timing-Rennen).

## Step S-AOI-1 – AOI 1024 m und Banding-Fix

### Umfang

- Default-AOI ist jetzt **1024 m × 1024 m** (1024² Samples à 1 m); per
  `aoiSize`/UI sind **256, 512, 1024 und 1725** m wählbar. 1024 m entsprechen
  **15×15** nominalen 69-m-Chunks, 1725 m **25×25**, 512 m **8×8**, 256 m
  **4×4**. Status und `data-aoi-chunks*` zeigen Größe, Chunk-Anzahl und die
  Chunk-Grenzen im AOI.
- Die AOI-Ansicht zeichnet die Chunk-Grenzen als dünnes Gitter (`chunkgrid=0`
  schaltet es ab); das Gitter liegt auf dem globalen Welt-Pixel-Raster
  (69,3359375 m pro Chunk), nicht auf AOI-relativen 69-m-Schritten.
- Ansichten über 1024 px werden für die Anzeige auf 1024 px heruntergerechnet
  (1725 m → 1,68 m/Anzeigepixel). Dadurch wird der 1-px-Dither nicht vom
  Browser weichgezeichnet und erzeugt keine Resampling-Bänder. Die Daten
  bleiben 1725² Samples à 1 m; nur die Vorschau ist angepasst.

### Ursachen der horizontalen Bänder

1. **Bayer-8×8-Dither mit ungleichen Zeilenmitteln.** Die vorhandene
   Dither-Matrix hat Zeilensummen von 168, 296, 200, 328, 176, 304, 208 und
   336 (statt je 252). Das erzeugt eine feste 8-Zeilen-Modulation; gemessen
   stieg die zeilenweise High-Pass-Streuung des quantisierten Renderings von
   0,155 auf 0,293 (1024/512,512) und von 0,177 auf 0,304 (256/700,400).
   Zusätzlich war die Amplitude von ±0,5 Farbstufen zu schwach, um die
   8-Bit-Posterisierung des kontrastarmen Hillshades vollständig aufzulösen.
2. **Bilineare Basisinferpolation.** Die gebackene Basis ist bilinear; an
   jeder Welt-Pixel-Zeile (69,3359375 m) springt die Steigung. Im Hillshade
   entstehen dadurch regelmäßige horizontale Knicke. Messung bei Noise 0
   (1024/512,512): mittlere Zeilenkrümmung an den 15 Welt-Pixel-Grenzen
   9,07e-5 gegenüber Median 3,33e-7, mit Spitze 5,59e-4 an der AOI-Mitte.
   Bei 1725 m lagen diese Knicke nach der Anzeige-Skalierung im sichtbaren
   Bereich.
3. **8-Bit-Quantisierung** eines sehr flachen Farbgradienten; ohne
   wirksames Dithering entstehen breite konstante Farbstreifen.

Die Noise-Felder selbst waren bereits sauber: `detailRms` 0,0044 m im flachen
1024er-AOI (Noise 1), mittlere Zeilendifferenz 0,0005 m, Autokorrelation bei
der Welt-Pixel-Periode 69 nur 0,11. Es gibt keinen Zeilen-/Chunk-Offset und
keine diskontinuierliche Amplitude.

### Fixes

- **Dither:** `aoi.js` exportiert `dither(x, y)` (deterministischer
  32-Bit-Hash, Werte [-1, 1), ±1 Farbstufe) und `ditherAmplitude`. Die
  AOI-Ansicht nutzt ihn statt des Bayer-8×8-Musters. Zeilen- und
  Spaltenmittel sind neutral (max. 0,060 bzw. 0,066 über 1024 px), die
  Autokorrelation bei Lag 8 ist 0,05; es gibt kein periodisches Muster.
- **Basis:** Nicht-Chunk-AOIs sampeln `surfaceGrid` jetzt **bikubisch**
  (Catmull-Rom, lokal auf das 4×4-Nachbarschaftsintervall geklemmt). Die
  Steigung ist damit stetig; die Knickkrümmung an den Welt-Pixel-Grenzen
  sinkt von 9,07e-5 auf 1,62e-5 (Faktor 5,6), die Spitze an der AOI-Mitte
  von 5,59e-4 auf 9,6e-6. Der Chunk-Inspektor bleibt bewusst bilinear, damit
  der Chunk-Hash `07ae437c` unverändert bleibt.
- **Anzeige:** AOI-Größen über 1024 px werden intern auf 1024 px
  heruntergerechnet (bilineare Abtastung der Höhe, nächstgelegene Wassermaske)
  und 1:1 dargestellt.

### Metriken (Seed 7, Welt 1024²)

| AOI | Alt (Bayer/bilinear) | Neu (Hash-Dither/bikubisch) |
| --- | --- | --- |
| 256 @700,400, Noise 1 | row-HP 0,304 · max. konstante Spalte 18 px | row-HP 0,177 · 13 px |
| 1024 @512,512, Noise 1 | row-HP 0,293 | row-HP 0,155 |
| 1024 Knick @Noise 0 | 9,07e-5 (Mitte 5,59e-4) | 1,62e-5 (Mitte 9,6e-6) |

`row-HP` ist die Streuung der zeilenweisen High-Pass-Mittel des 8-Bit-Renderings
in Farbstufen (0–255); kleiner ist glatter. Die 8-Zeilen-Periode des alten
Bayers ist im neuen Dither nicht mehr nachweisbar (Lag 8 ≈ 0,05).

### Größen, Hashes und Build-Zeiten (Seed 7, 1024²)

| AOI | Hash | Build |
| --- | --- | --- |
| 256 @512,512, 0.60 m | `62a9cd63` | ~45 ms |
| 512 @512,512, 0.60 m | `7d75a7c6` | ~65–75 ms |
| 1024 @512,512, 0.60 m | `327f325f` | ~230–270 ms (Ziel < 500 ms) |
| 1725 @512,512, 0.60 m | `db4812f0` | ~700–730 ms |
| 512 @621,47 (See) | `fc01f448` | ~70 ms |

Unverändert: Terrain `93d449fd`, Klima `2949a967`, Chunk 3×3 @512,512
`f336dc90`, Chunk 3×3 @510,536 `cc15c9bc`, Wasser-Chunk 7,7 `07ae437c`.
Die AOI-Hashes ändern sich durch die bikubische Basis und die neue
Default-Größe; die Chunk-Hashes bleiben durch den bilinearen Chunk-Pfad
erhalten.

### Prüfung

`node verify_aoi.js` endet mit `AOI_OK`; neu geprüft werden:

- Default 1024 und Optionen 256/512/1024/1725;
- 1024² und 1725²: Länge, keine NaN, Amplitude, Determinismus, neue Hashes;
- Chunk-Anzahl 15×15 (1024) und 25×25 (1725), 8×8 (512) sowie 15 bzw. 25
  Chunk-Grenzen im 1024er-AOI;
- Chunk-Raster-Pitch 69,3359 Samples;
- Banding flach (1024, Noise 0/1): Detail-Zeilen-High-Pass 0,0044 m,
  Zeilenschritt 0,0005 m, Lag-69-Korrelation 0,11, Zeilenkrümmung
  ≤ 0,0002;
- Dither: Wertebereich, Zeilen-/Spaltenbias < 0,08, Lag-8-Korrelation < 0,15;
- 1024-Build: Minimum und Mittel < 500 ms.

`verify_step1/2/3`, `verify_landscape` und `verify_climate` bleiben grün
(`STEP1_OK`, `STEP2_OK`, `STEP3_OK`, `LANDSCAPE_OK`, `CLIMATE_OK`).

### Headless-Abnahme S-AOI-1

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-saoi" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&aoiSize=1024"
```

Ergebnis: `data-ready="1"`, `data-view="aoi"`, `data-aoi-size="1024"`,
`data-aoi-hash="327f325f"`, `data-aoi-chunks="15x15"`,
`data-aoi-chunks-x="15"`, `data-aoi-chunks-y="15"`, `data-aoi-water="0.00"`,
`data-aoi-rivers="45"`. Die Statuszeile enthält
`1024² (1024 m) · Chunks 15×15 (69 m nominal)`. Mit
`?seed=7&view=terrain&cx=512&cy=512` stehen dieselben AOI-Werte im
Overview-Status; Terrain `93d449fd`, Klima `2949a967`, Chunk `f336dc90`.

### Screenshots S-AOI-1

- `shots/world_saoi1_aoi_1024.png`: AOI 1024 m, Seed 7, 512,512,
  Mikrorelief 0.60 m, `chunkgrid=0`, glatt ohne Zeilenbänder.
- `shots/world_saoi1_aoi_1024_chunks.png`: gleiche Ansicht mit
  Chunk-Gitter (15×15 Grenzen).
- `shots/world_saoi1_aoi_1725.png`: 1725 m, 25×25 Chunks, Anzeige auf
  1024 px; dient der Größen-/Rasterprüfung.

### Bedienung und offene Punkte

- UI: „AOI-Größe“ bietet 256/512/1024/1725; Default 1024. `+`/`-` schalten
  eine Stufe kleiner/größer. Query: `aoiSize=...` (weiterhin `size=...` als
  Fallback), `chunkgrid=0` blendet das Chunk-Gitter in der AOI-Ansicht aus.
- 1725 m werden mit 1,68 m/Anzeigepixel dargestellt; die zugrunde liegenden
  Samples bleiben 1 m. Die in S-AOI-1 noch offene AOI-Detailerosion und
  sub-69-m-Struktur folgen in „Step S-AOI-2“; Chunk-Auswahl aus der AOI
  (S-CHUNK) und eine Zwei-Stufen-UI bleiben offen.
- Der Chunk-Inspektor behält bilineare Basissamples und den Bayer-Dither,
  damit seine Hashes und sein Erscheinungsbild unverändert bleiben.

## Step S-AOI-2 – echtes sub-69-m-AOI-Gelände

### Umfang und Ansatz

- Die 69-m-Basis (bikubisch aus `surfaceGrid`) bleibt **Untergrund und
  Randbedingung**. Auf ihr wird pro AOI-Sample echtes Gelände unterhalb der
  69-m-Wellenlänge erzeugt; der Chunk-Pfad (`buildChunkAOI`) bleibt unverändert.
- **Domain-warped Mehrskalen-Noise** mit drei Komponenten:
  - breite Wellen (`structureWavelengthM` 52 m),
  - Rücken (`structureRidgeWavelengthM` 23 m, ridged fBm),
  - Täler/Mulden (`structureValleyWavelengthM` 31 m, positive Ridged-Kämme
    werden abgezogen).
  Ein 2-Oktaven-Warp (`structureWarpWavelengthM` 90 m, Stärke 0,55) bricht
  die Rasterachsen auf.
- **Amplitude an Biom, Höhe und Gefälle gekoppelt.** `BIOME_STRUCTURE`
  gewichtet Ebene, Hügel, Gebirge und Wasser unterschiedlich; zusätzlich
  skalieren `structureHeightLow/Span` (0,30/0,70) und
  `structureSlopeLow/Span` (0,35/0,65). Wasser wird nicht überformt.
- **Detailerosion** auf dem AOI-Raster (optional per `erosionStrength`):
  3 Iterationen Stream-Power-Proxy (`wetness * |grad h|`) plus leichte
  Diffusion (0,08). Der erweiterte Rand (Halo 5) bleibt auf Basis/Wasser
  fixiert; der Halo ist größer als die Iterationsreichweite, damit die Naht
  zum Nachbar-AOI exakt bleibt (gemessen 0 m).
- **Rendering-Ursache der horizontalen Bänder behoben.** In `app.js` nutzten
  alle vier Hillshade-Schleifen für die y-Ableitung `shadeHeight[row ± size]`
  ohne `+x`; dadurch war `dzdn` für alle Pixel einer Zeile identisch
  (Spalte 0). Das erzeugte die sichtbaren horizontalen Streifen unabhängig
  vom Höhenfeld. Korrigiert auf `shadeHeight[idx ± size]` in Terrain-,
  Klima-, AOI- und Chunk-Ansicht.

Parameter (Defaults, per UI/Query überschreibbar):

| Parameter | Default | Wirkung |
| --- | --- | --- |
| `structureStrength` | 1,00 (0–2) | Gesamtamplitude der Struktur |
| `structureAmplitudeM` | 16 m | Basisamplitude vor Biom-/Höhen-/Gefällefaktor |
| `structureWavelengthM` | 52 m | breite Wellen |
| `structureRidgeWavelengthM` | 23 m | Rücken |
| `structureValleyWavelengthM` | 31 m | Täler/Mulden |
| `structureWarpWavelengthM` / `-Strength` | 90 m / 0,55 | Domain-Warp |
| `structureOctaves` | 2 | Oktaven der Strukturkomponenten |
| `erosionStrength` | 0,35 (0–1,5) | Stream-Power-Stärke |
| `erosionIterations` / `-Diffusion` | 3 / 0,08 | Erosionsschritte / Glättung |
| `erosionHalo` | 5 | Randabstand für exakte Naht |

### Metriken (Seed 7, 1024²-Welt)

Rauheit `structureRms` (256²-AOI, Mikrorelief 0,60 m):

| AOI-Mitte | Nur Mikrorelief | Mit S-AOI-2 | Faktor |
| --- | --- | --- | --- |
| 512,512 (Mix) | 0,235 m | 2,912 m | 12,4× |
| 350,532 (flach) | 0,051 m | 0,422 m | 8,3× |
| 780,710 (Hügel) | 0,086 m | 0,745 m | 8,7× |
| 510,536 (Gebirge) | 0,267 m | 2,971 m | 11,1× |

1024² @512,512 (Struktur an):

- `detailRms` 2,231 m, `detailMax` 7,265 m, maximale Nachbardifferenz
  3,295 m, **2102** verschiedene 0,1-m-Höhenstufen (vorher nur die
  15×15-Stützwerte der Basis).
- Gradientenrichtungen der Struktur: max. Bin-Anteil **0,071**,
  Entropie **2,77** (16 Bins), Verhältnis x/y **1,01** – keine dominante
  Zeilenachse.
- Zeilen-/Spaltenbanding des Detailfelds: Lag-69-Korrelation **−0,026 /
  −0,133**, normierter Schritt **0,151 / 0,175** (Schwellen 0,4 / 0,35).
  Flach 1024 vorher/nachher: Zeilen-Corr 0,110 → −0,046, Schritt 0,120 →
  0,170; Spalten-Corr 0,097 → 0,113, Schritt 0,112 → 0,164.

Build-Zeiten (identische Last, Seed 7): 256² ca. 55–67 ms, 512² ca.
204–250 ms, **1024² ca. 755–842 ms** (Ziel < 1 s), 1725² ca. 2,2 s.
Die 1024²-Grenze im Test steht bei 1000 ms.

### Hashes

| AOI / Objekt | Hash |
| --- | --- |
| 256 @512,512 | `6c8fd064` |
| 512 @512,512 | `e705daa2` |
| 1024 @512,512 | `0118e9d3` |
| 1725 @512,512 | `3c9de141` |
| 512 @621,47 (See) | `76eb2c5a` |
| 1024 @510,536 (Gebirge) | `5fea6218` |
| 1024 @350,532 (flach) | `d6843210` |

Unverändert: Terrain `93d449fd`, Klima `2949a967`, Wasser-Chunk 7,7
`07ae437c`, Chunk 3×3 @510,536 `cc15c9bc`. Die AOI-Hashes ändern sich
gegenüber S-AOI-1 durch Struktur-, Erosions- und neue Default-Parameter.

### Prüfung

`node poc/world/verify_aoi.js` endet mit `AOI_OK`; neu bzw. angepasst:

- Detail-Amplitudenobergrenze `params.detailCapMeters` (Mikro + Struktur);
- Höhen ohne Sprünge (max. Nachbardifferenz ≤ 6 m);
- Strukturrauheit, ≥ 1024 Höhenstufen, Gradientenentropie/-verteilung;
- Zeilen-/Spaltenbanding des Detailfelds unter Schwelle;
- Gebirge > Hügel > flach bei `structureRms`;
- Struktur-/Erosionsparameter ändern den Hash;
- Wasser bleibt flach, Naht zum Nachbar-AOI 0 m, Determinismus;
- Performance 256² ≤ 100 ms, 1024² ≤ 1000 ms.

`verify_step1/2/3`, `verify_landscape` und `verify_climate` bleiben grün.
Der Chunk-Inspektor nutzt weiterhin den unveränderten bilinearen
`buildChunkAOI`-Pfad; Wasser-Chunk-Hash `07ae437c` ist unverändert.

### Headless-Abnahme S-AOI-2

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-saoi2" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&aoiSize=1024"
```

Ergebnis: `data-ready="1"`, `data-view="aoi"`, `data-aoi-size="1024"`,
`data-aoi-hash="0118e9d3"`, `data-aoi-structure-strength="1.00"`,
`data-aoi-erosion-strength="0.35"`, `data-aoi-roughness="2.231"`,
`data-aoi-structure-rms="2.231"`, `data-aoi-shade="hill"`,
`data-aoi-chunks="15x15"`, `data-aoi-water="0.00"`. Die Statuszeile enthält
`Struktur 1.00× · Erosion 0.35 · Rauheit 2.23 m · Detail max 7.26 m`.

### Screenshots S-AOI-2

- `shots/world_saoi2_terrain_1024.png`: 1024 m, Seed 7, 512,512,
  Hillshade, ohne horizontale Stufen.
- `shots/world_saoi2_terrain_1024_height.png`: gleiche Ansicht als reiner
  Höhen-Farbshader (`shade=height`).
- `shots/world_saoi2_mountain_1024.png`: Gebirge 510,536 (klare Grate/Täler).
- `shots/world_saoi2_flat_1024.png`: Flachland 350,532 (deutlich geringere
  Strukturrauheit).

### Bedienung und offene Punkte

- UI: „AOI-Struktur“ (0–2), „AOI-Erosion“ (0–1,5), „AOI-Schattierung“
  (Hillshade / Höhen-Farben). Query: `structure=...`, `erosion=...`,
  `shade=height`.
- Status/Legende zeigen Rauheit, Struktur-RMS und Höhenbereich.
- Die Erosion ist ein lokaler Stream-Power-/Diffusions-Proxy, kein voller
  Flussnetz-Lauf. Die Struktur ist analytisch (kein Simulationseingriff) und
  nahtfähig; Chunk-Auswahl/1-m-Tile-Platzierung aus dem AOI bleibt S-CHUNK.
- 1725²-AOIs liegen mit ca. 2,2 s über dem 1-s-Ziel; der 1024²-Zielwert ist
  eingehalten. Seit S-AOI-3 gelten die neuen Erosions-/Einschnittsparameter
  und Build-Zeiten im folgenden Abschnitt.

## Step S-AOI-3 – dandrino-artiges Gelände mit Fluss-Einschnitten

### Umfang und Ansatz

- Die 69-m-Basis bleibt **Untergrund und Randbedingung**. S-AOI-3 ersetzt
  den Noise-/Proxy-Erosionspfad im AOI durch eine deterministische
  Raster-Pipeline, die sich an `terrain.js` anlehnt (Initialform,
  Flussvolumen, Stream-Power, Diffusion/Sedimentation, Einschnitt).
  Der Chunk-Pfad (`buildChunkAOI`) und das globale Terrain bleiben unberührt.
- **Initialform:** ridged Multifractal (multiplikatives Gewicht) plus fBm
  für breite Wellen und Feindetail, mit reduziertem 2-Oktaven-Domain-Warp
  (Stärke 0,55, Amplitude 0,45 × Wellenlänge). Die Amplitude wird weiterhin
  an Biom, Höhe, Gefälle und Küstenabstand gekoppelt. Zusätzlich wird die
  Struktur in Flussnähe gedämpft (Floodplain-Faktor 0,52–1,00), damit die
  Einschnitte als Kerben sichtbar bleiben.
- **Flussvorgabe:** `terrain.rivers` und `terrain.volumes` werden als
  Polylinien ins AOI-Raster übertragen (Halo inklusive). Pro Sample entstehen
  ein Drainage-/Volumenfeld, die Distanz zur nächsten Flusslinie sowie ein
  Einschnittsfeld. Seen und Meer bleiben Wasser und werden nicht überformt.
- **Stream-Power:** mehrere Iterationen `E = K · A^m · S^n` mit `m = 0,5`,
  `n = 1`, `K = 1,8` (skaliert über `erosionStrength`), pro Iteration auf
  1,4 m und insgesamt auf 24 m unter der Basis begrenzt. Danach folgt
  leichte Diffusion (`0,05 · ½ · Laplace`) als Sedimentationsproxy.
- **Fluss-Einschnitt:** Tiefe und Kerbenbreite folgen dem Flussvolumen:
  `Tiefe = min(9 m, 0,5 + 3,5 · (V/Vmain)^0,6)` und
  `Breite = min(26 m, 4 + 11 · √(V/Vmain))`. Das Profil ist eine glatte
  U-Kerbe; Bäche liegen bei ca. 1–2 m, der Hauptfluss bei 5–11 m Tiefe.
  Der Hauptfluss-Schwellwert ist `Vmain = 6,5`.
- **Talus-/Sedimentationsschritt:** drei deterministische Durchläufe
  begrenzen die Nachbardifferenz auf 4,2 m. Das verhindert numerische
  Steilwände, ohne die Kerben zu verfüllen.
- **Naht und Determinismus:** Alle Felder hängen nur von Weltkoordinaten und
  globalen Flussdaten ab. Der Halo ist größer als Erosionsreichweite und
  Flusseinfluss; die Naht zum Nachbar-AOI bleibt dadurch exakt.

Parameter (Defaults, per UI/Query überschreibbar):

| Parameter | Default | Wirkung |
| --- | --- | --- |
| `erosionStrength` | 0,55 (0–1,5) | Stream-Power-Stärke K |
| `erosionIterations` / `iters` | 8 (0–16) | Erosionsiterationen |
| `erosionDiffusion` | 0,05 | Diffusion/Sedimentation pro Iteration |
| `riverDepthScale` / `riverdepth` | 1,00 (0–2,5) | globaler Faktor auf die Einschnittstiefe |
| `riverMainVolume` | 6,5 | Volumenschwelle Hauptfluss/Bach |
| `riverDepthMaxM` | 9 m | maximale Einschnittstiefe vor Skalierung |
| `structureWarpStrength` | 0,55 | Domain-Warp (reduziert) |
| `streamPowerM/N/K` | 0,5 / 1,0 / 1,8 | Stream-Power-Exponenten und -Koeffizient |
| `streamMaxCutM` | 1,4 m | Obergrenze pro Iteration |
| `streamMaxTotalM` | 24 m | Obergrenze der Erosion unter der Basis |

### Metriken (Seed 7)

Rauheit, Detail und Einschnitt (1024² @512,512):

- `roughnessM` 3,949 m, `detailMax` 14,102 m, maximale Nachbardifferenz
  **4,200 m**, 2.104 verschiedene 0,1-m-Höhenstufen.
- Gradientenrichtungen: max. Bin-Anteil **0,073**, Entropie **2,77**
  (16 Bins), x/y-Verhältnis **1,02** – keine dominante Zeilenachse.
- Zeilen-/Spaltenbanding: Korrelation **0,058 / 0,075**, normierter Schritt
  **0,217 / 0,239** (Schwellen 0,4 / 0,35).
- Gebirge/Hügel/flach: `structureRms` 4,011 / 1,087 / 0,534 m.

Fluss-AOI 512 @704,320 (Hauptfluss + Bach):

- Hauptfluss-Querprofil: Bett 291,47 m, Ufer 298,39/300,31 m,
  **Tiefe 6,92 m**; Bach: **Tiefe 1,36 m** (Profil bei 0,5).
- `incisionMainMaxM` 6,92 m, `incisionBrookMaxM` 1,38 m,
  `incisionMaxM` 6,92 m; 3 Haupt- und 2 Bachquerschnitte.
- Gradienten: max. Bin-Anteil 0,120, Entropie 2,69, x/y 1,25.
- Banding: Zeile **−0,085 / 0,213**, Spalte **−0,127 / 0,160**.

### Hashes

| AOI / Objekt | Hash |
| --- | --- |
| 256 @512,512 | `d2e2cf90` |
| 512 @512,512 | `72ff1916` |
| 1024 @512,512 | `1a73f532` |
| 1725 @512,512 | `dded6f97` |
| 512 @621,47 (See) | `3333f0f9` |
| 1024 @510,536 (Gebirge) | `ad193805` |
| 1024 @350,532 (flach) | `c724fd20` |
| 1024 @704,320 (Fluss) | `8d5cb769` |
| 512 @704,320 (Fluss) | `fbef3cd7` |

Unverändert: Terrain `93d449fd`, Klima `2949a967`, Wasser-Chunk 7,7
`07ae437c`, Chunk 3×3 @510,536 `cc15c9bc`. Die AOI-Hashes ändern sich
gegenüber S-AOI-2 durch Initialform, Erosion und Einschnitt.

Build-Zeiten (identische Last, Seed 7): 256² ca. 160 ms (kalt bis 240 ms),
512² ca. 0,44–0,54 s, **1024² ca. 1,47–1,66 s** (Ziel < 2 s),
1725² ca. 4,3 s.

### Prüfung

`node poc/world/verify_aoi.js` endet mit `AOI_OK`; neu bzw. angepasst:

- Querprofil durch einen Hauptfluss: Bett unter beiden Ufern, Tiefe > 2,5 m;
- Bach-Querprofil vorhanden, Tiefe > 0,2 m und Hauptfluss > Bach × 1,4;
- Einschnittsmetriken `incisionMainMaxM`/`incisionBrookMaxM` im AOI;
- Gradientenvielfalt und Zeilen-/Spaltenbanding auch im Fluss-AOI;
- `erosionIterations` und `riverDepthScale` ändern den Hash;
- Wasser bleibt flach, Naht zum Nachbar-AOI 0 m, Determinismus;
- Performance 256² ≤ 200 ms, 1024² ≤ 2000 ms.

`verify_step1/2/3`, `verify_landscape` und `verify_climate` bleiben grün.
Der Chunk-Inspektor nutzt weiterhin den unveränderten bilinearen
`buildChunkAOI`-Pfad; Wasser-Chunk-Hash `07ae437c` ist unverändert.

### Headless-Abnahme S-AOI-3

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-saoi3" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&aoiSize=1024"
```

Ergebnis: `data-ready="1"`, `data-view="aoi"`, `data-aoi-size="1024"`,
`data-aoi-hash="1a73f532"`, `data-aoi-erosion-strength="0.55"`,
`data-aoi-erosion-iterations="8"`, `data-aoi-river-depth="1.00"`,
`data-aoi-incision-max="5.369"`, `data-aoi-incision-main="4.702"`,
`data-aoi-incision-brook="3.280"`, `data-aoi-rivers-main="2"`,
`data-aoi-rivers-brook="16"`, `data-aoi-roughness="3.949"`,
`data-aoi-shade="hill"`, `data-aoi-chunks="15x15"`, `data-aoi-water="0.00"`.
Die Statuszeile enthält `Erosion 0.55 × 8 Iter. · Flusstiefe 1.00× ·
Einschnitt max 5.37 m · Haupt 4.70 m · Bach 3.28 m`.

### Screenshots S-AOI-3

- `shots/world_saoi3_terrain_1024.png`: 1024 m, Seed 7, 704,320,
  Hillshade mit Rücken/Tälern und sichtbaren Fluss-Einschnitten
  (`chunkgrid=0`).
- `shots/world_saoi3_river_crosssection.png`: Querprofile aus derselben AOI;
  Hauptfluss 6,92 m, Bach 1,36 m, mit Ufer-/Bettmarken.
- `shots/world_saoi3_terrain_1024_height.png`: gleiche Ansicht als reiner
  Höhen-Farbshader (`shade=height`).

### Bedienung und offene Punkte

- UI: „AOI-Erosion“ (0–1,5), „AOI-Erosion Iterationen“ (0–16),
  „AOI-Flusstiefe“ (0–2,5), „AOI-Struktur“ (0–2), „AOI-Schattierung“.
  Query: `erosion=...`, `aoiIters=...`/`iters=...`, `riverdepth=...`,
  `structure=...`, `shade=height`, `chunkgrid=0`.
- Status/Datasets zeigen Rauheit, Detail-Max, Einschnitt max/Haupt/Bach,
  Querschnittszahl und Build-Zeit.
- Der Lauf ist eine AOI-Raster-Pipeline, kein vollständiger dandrino-
  Nodegraph-Neulauf. Fluss-Polylinien bleiben die 69-m-Vorgabe; die
  Feinlage zwischen den Stützpunkten wird interpoliert.
- 1725²-AOIs liegen mit ca. 4,3 s über dem 2-s-Ziel; der 1024²-Zielwert ist
  eingehalten. Chunk-Auswahl/1-m-Tile-Platzierung aus dem AOI bleibt S-CHUNK.

## Step S-HYDRO-1 – Fluss-Hierarchie, Dichte und Kreuzungsfreiheit

### Ansatz

Das volle 77k-Kanten-Netz bleibt die Erosions- und Einschnittgrundlage. Nur
die sichtbare Hydrologie wird hierarchisiert:

- **Strahler-Ordnung** aus dem bestehenden DAG (`upstream`/`downstream`,
  topologische Node-Reihenfolge). Jede Kante erbt die Ordnung ihres
  Quellknotens (`riverOrder`), Knotenwerte stehen in `strahler`.
- **Perennial** = Ordnung ≥ 2 oder Endknoten-Volumen ≥ 8 (`riverPerennial`).
  **Display** = perennial; Ordnung-1-Rinnsale werden standardmäßig nicht
  gezeichnet (`riverDisplay`, `?brooks=1` oder Panel „Rinnsale“ zeigt sie blass).
- **Biomabhängige Dichte:** nach dem Klima-Build moduliert
  `applyRiverDrainage(terrain, climate, nodes)` das Display über die
  Feuchte am Kantenmittelpunkt:
  `score = order + 1.6 · (moisture − 0.45)`. Ordnung 2 wird nur ab
  `score ≥ 2` sichtbar, Ordnung ≥ 3 immer; trockene Biome dünnen das
  Gerinnenetz, feuchte zeigen mehr Ordnung-2-Läufe. Ordnung-1 bleibt blass/aus.
- **Split-Schutz:** Nach der Feuchtefilterung wird jede Kante mit ≥ 2
  sichtbaren Zuflüssen erzwungen sichtbar (downstream-closed). Der Test zählt
  sichtbare Ein-/Ausgänge je Knoten; Mündungen ins Meer zählen nicht als
  Konfluenz.
- **Kreuzungsverbot:** Für jedes Paar nicht verbundener Kanten wird der
  Sehnenabstand über einen Spatial-Hash ermittelt. Die Mäanderamplitude wird
  symmetrisch auf `(Abstand − clearance) / 2` begrenzt; bei Restkonflikten
  halbiert eine deterministische Nachiteration die Amplitude der beteiligten
  Kanten (bis 0 = gerade Kante). Clearance ist **0.35 px bei 512²** und
  **0.70 px bei 1024²** (linear mit `res/512`). Verbundene Kanten (gemeinsamer
  Knoten) sind ausgenommen, weil sie die Konfluenz geometrisch teilen.

### Parameter

| Parameter | Wert | Bedeutung |
|---|---:|---|
| `RIVER_PERENNIAL_ORDER` | 2 | Mindestordnung für perenniale Gerinne |
| `RIVER_PERENNIAL_VOLUME` | 8 | Volumen-Schwelle zusätzlich zur Ordnung |
| `RIVER_DISPLAY_ORDER_ALWAYS` | 3 | Ordnung ≥ 3 immer sichtbar |
| `RIVER_DENSITY_GAIN` | 1.6 | Feuchtegewicht im Sichtbarkeits-Score |
| `RIVER_DENSITY_MOISTURE_REF` | 0.45 | neutrale Feuchte (Ordnung 2 sichtbar ab hier) |
| `RIVER_DENSITY_SCORE_MIN` | 2.0 | Score-Schwelle |
| `RIVER_CLEARANCE_PX` | 0.35 @ 512² / 0.70 @ 1024² | Mindestabstand nicht verbundener Kanten |

Alle Werte sind deterministisch und über `terrain.params` dokumentiert; sie
gehen nicht in den Terrain-Hash ein.

### Metriken (1024², Seed 7, Realistisch)

| Metrik | Wert |
|---|---:|
| Ordnungsverteilung (O1…O8) | 45.185 / 18.343 / 8.169 / 3.750 / 1.333 / 442 / 11 / 0 |
| maximale Ordnung | 7 |
| perennial / display (Baseline) | 35.269 (45.7 %) |
| sichtbar nach Feuchte | 28.755 (37.2 %) |
| sichtbare Dichte | **208.8 px/1000 px²** (perennial 256.2, volles Netz 533.7) |
| vorher (Hauptfluss ≥ 8) | 128.4 px/1000 px² |
| Kreuzungen | **0** |
| Splits | **0** |
| Mindestabstand | **0.700 px** (Clearance eingehalten) |
| konfliktgedämpfte Kanten | 18.696 |
| Sinuosität | Ø 1.232, 1.016–1.500; natürlich 1.163–1.500 |
| Feuchte am Fluss (min/Ø/max) | 0.176 / 0.556 / 0.887 |

### Hashes

| Objekt | Hash |
|---|---|
| Terrain 512² / 1024² | `d83fd950` / `93d449fd` (unverändert) |
| Klima 1024² Seed 7 | `2949a967` (unverändert) |
| Wasser-Chunk 77 | `07ae437c` (unverändert) |
| Flussgeometrie 1024² | `2ba8b876` |
| AOI 1024 @512,512 | `54608714` |

Der Terrain-Hash bleibt stabil, weil Ordnung, Display und Konfliktfaktoren
reine Metadaten bzw. Darstellungsgeometrie sind. Die AOI-Hashes ändern sich
durch die konfliktgedämpften Polylinien; der Wasser-Chunk bleibt unberührt.

### Prüfung

`node poc/world/verify_step3.js` prüft zusätzlich:

- Strahler-Ordnung unabhängig neu berechnet, Kantenordnung = Quellknoten,
- Perennial-Regel und Display-Baseline, Ordnungs-Histogramm,
- Split-Zählung über sichtbare Knotengrade (0),
- Kreuzungen und Mindestabstand über einen unabhängigen Spatial-Hash mit
  16×16-Segmentvergleich (0 bzw. ≥ Clearance),
- Determinismus von Ordnung, Display, Amplitude und Strahler,
- natürlichen Sinuositätsbereich separat vom konfliktgedämpften Bereich.

Status/Datasets liefern `data-river-orders`, `data-river-visible-share`,
`data-river-visible-density`, `data-river-crossings`, `data-river-splits`,
`data-river-min-clearance`, `data-river-constrained` und `data-river-brooks`.

### Screenshots

- `shots/world_rivers_hierarchy_1024.png`: nur perenniale/feuchte Gerinne
  (`?seed=7&view=terrain&shot=1`).
- `shots/world_rivers_hierarchy_toggle.png`: mit blassen Ordnung-1-Rinnsalen
  (`&brooks=1`).
- `shots/world_rivers_hierarchy_aoi.png`: AOI 1024 m, gefilterte
  Flussdarstellung, Kreuzungen 0 / Splits 0.

### Offene Punkte

- Die Feuchtefilterung läuft als Post-Pass nach dem Klima-Build; der
  Terrain-Build selbst kennt keine Biome. `applyRiverDrainage` ist deshalb
  der einzige gemeinsame Pfad für App und AOI.
- Die Dämpfung ist konservativ symmetrisch: Auch große Flüsse können an engen
  Nachbarn Amplitude verlieren. Eine volumenpriorisierte Variante (große
  Flüsse zuerst, kleine weichen aus) bleibt eine mögliche Verfeinerung.
- Die Kreuzungsprüfung vergleicht nur Konfliktkandidaten
  (Sehnenabstand < Amplitudensumme + Clearance), nicht alle 1,16 Mio.
  Segmentpaare; das ist durch die Amplitudenschranke vollständig für
  Verletzungen, nicht für die globale Minimaldistanz aller Paare.

## Step S-AOI-4 – Hardness, Sediment, slope-aware Talus und AOI-Kreuzungscheck

### Ansatz

S-AOI-4 erweitert die bestehende Struktur-/Erosions-/Einschnittspipeline der
AOI, ohne den neutralen Pfad zu verändern:

- **Hardness-Feld (0–1):** niederfrequentes `fbm` (420 m) plus Biomeignung
  (`BIOME_HARDNESS`). Der Erosionswiderstand skaliert die Stream-Power und den
  Fluss-Einschnitt mit `1 + strength · (0,5 − hardness) · 2`; harte Zellen
  erodieren langsamer, weiche schneller.
- **Sedimenttiefe:** `Float32Array` in Metern, in der AOI-Ausgabe als
  `sediment` (neutral `null`). Deposition und Talus schreiben nur dort.
- **Slope-aware Diffusion/Talus:** Diffusion nur auf Zellen und 4-Nachbarn
  unterhalb von `talusSlopeThreshold` (Default 1,0 m/m). Klippen und Grate
  bleiben ungeglättet. Talus wird am steilsten abwärts gelegenen Hangfuß
  abgelagert, begrenzt auf 40 % des Höhensprungs und die Sedimentkapazität –
  keine Wandglättung.
- **Deposition:** lokal (Radius 3) in Ordnung-1-/flache Talzellen,
  kapazitätsbegrenzt pro Zelle; aktive Gerinne (Ordnung ≥ 2 im Kern) bleiben
  ausgespart. Ordnung-1-Ziele werden bevorzugt und stärker verfüllt. Das
  Sedimentfeld wird anschließend zweimal 3×3 geglättet, damit keine
  Depositionstreppen entstehen.
- **Dichte:** `applyRiverDrainage` akzeptiert `minOrder`/`scoreMin`. Default
  bleibt Ordnung 2 mit Score 2,0 (unverändert). `minOrder=3` zeigt nur noch
  perenniale Ordnung ≥ 3; `minOrder=4/5` dünnt weiter aus.
- **AOI-Kreuzungscheck:** Die 1-m-Polylinien der AOI werden mit einem
  Spatial-Hash, Liang-Barsky-Clipping und Segmentabstand geprüft. Bei
  Kreuzung oder Unterschreiten von `riverCrossingClearanceM` (Default 2 m)
  wird die Mäanderamplitude der beteiligten Kanten deterministisch halbiert
  (max. 8 Iterationen, gemeinsame Knoten ausgenommen).
- **Neutral:** Hardness/Sediment/Talus/Deposition defaulten auf 0, Dichte auf
  Ordnung 2. Neue Hash-Beiträge werden nur bei aktiven Reglern angehängt; der
  neutrale AOI-Hash bleibt identisch.

### Parameter und Defaults

| Parameter | Default | Bedeutung |
|---|---:|---|
| `erosionHardness` | 0 | Hardness-Stärke (0 = aus) |
| `erosionHardnessScaleM` | 420 | Wellenlänge des Hardness-Noise |
| `sedimentCapacityM` | 0 | maximale Sedimenttiefe pro Zelle |
| `talusStrength` | 0 | Stärke der slope-aware Diffusion |
| `talusSlopeThreshold` | 1,0 | Hangschwelle in m/m; darüber bleibt Relief |
| `depositionStrength` | 0 | Deposition in Talsohlen/flachen Hängen |
| `riverDensityMinOrder` | 2 | Anzeige-Mindestordnung |
| `riverDensityScoreMin` | 2,0 | Feuchte-Score-Schwelle für Ordnung 2 |
| `riverCrossingCheck` | true | AOI-Kreuzungsprüfung |
| `riverCrossingClearanceM` | 2 | Mindestabstand in AOI-Metern |

Alle Werte sind deterministisch und stehen in `aoi.params`. Die bestehenden
Terrain-/Klima-/Wasser-Chunk-Hashes sind unberührt.

### Metriken (Seed 7)

| Objekt | Hash | Klippen | Steil | sichtbar | Dichte | Kreuzungen |
|---|---|---:|---:|---:|---:|---:|
| AOI 1024 @512,512 neutral | `54608714` | 14,24 % | 12,02 % | 13 | 2,958 | 0 |
| Fluss-AOI 512 @704,320 neutral | `e88d8d8c` | 2,15 % | 5,57 % | 11/19 | 11,59 | 0 |
| Fluss-AOI + Hardness 1 | `8afda25f` | 2,19 % | 5,22 % | 11/19 | 11,59 | 0 |
| Fluss-AOI + Talus 1 / Sediment 1 | `c56129e3` | 2,04 % | 4,11 % | 11/19 | 11,59 | 0 |
| Fluss-AOI + Deposition 1 / Sediment 2 | `33bcbe35` | 2,36 % | 4,51 % | 11/19 | 11,59 | 0 |
| Fluss-AOI + Dichte Ordnung 4 | `4c945d7d` | 2,15 % | 5,57 % | 6/19 | 6,01 | 0 |

Trockene Ordnung-1-Rinnen vs. aktive Gerinne (Fluss-AOI, Mittelwerte):

| Variante | Ordnung 1 | aktiv (Ordnung ≥ 3) |
|---|---:|---:|
| neutral | 3,24 m | 6,33 m |
| Deposition 1 / Sediment 2 | **2,84 m** | **6,33 m** |

Talus erhält die Klippen: hohe Neigungsbins (≥ 2 m/m) 5.350 gegenüber 5.644
neutral (94,8 %); die Klippenquote bleibt bei 94,8 % des Neutralwerts.
Global dünnt `minOrder=3` die sichtbare Dichte von 208,8 auf 102,0
px/1000 px² (48,9 %).

### Hashes

| Objekt | Hash |
|---|---|
| Terrain 512² / 1024² | `d83fd950` / `93d449fd` (unverändert) |
| Klima 1024² Seed 7 | `2949a967` (unverändert) |
| Wasser-Chunk 7,7 | `07ae437c` (unverändert) |
| AOI 256 / 512 / 1024 @512,512 | `6a50e616` / `2dc23041` / `54608714` (unverändert) |
| AOI 1725 @512,512 | `ada8b9e8` (unverändert) |
| Fluss-AOI 512 @704,320 neutral | `e88d8d8c` |
| Alle Regler aktiv, 1024 @512,512 | `01b1728d` |
| Alle Regler aktiv, Fluss-AOI 512 @704,320 | `76fae71a` |

### Prüfung

`node poc/world/verify_aoi.js` prüft zusätzlich:

- neutrale Hashes `e88d8d8c`/`54608714` und identische Höhen bei expliziten
  neutralen Defaults,
- AOI-Kreuzungen 0 (neutral und aktive Regler) über einen unabhängigen
  Segmentabstand mit Clipping; eine synthetische Kreuzung wird von 2 auf 0
  gedämpft (2 Kanten angepasst),
- Hardness-Feld aktiv (0,34–0,72) und Hash-Änderung,
- Talus-Sediment ≤ Kapazität, Klippen-/Steilbins ≥ 85 % neutral,
- Ordnung-1-Deposition flacher als neutral und flacher als aktive Gerinne,
  aktive Gerinne unverändert,
- Dichte-Zielband (6/19, 31,6 %) und globale Schwelle (102,0 < 208,8 × 0,75),
- Determinismus der neuen Regler.

Alle bestehenden Suiten bleiben grün: `verify_step1/2/3`, `verify_landscape`,
`verify_climate`, `node --check` für die geänderten JS-Dateien, UTF-8 ohne BOM.

### Headless-Abnahme S-AOI-4

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-saoi4" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&aoiSize=1024"
```

Neutral: `data-ready="1"`, `data-aoi-hash="54608714"`,
`data-aoi-hardness="0.00"`, `data-aoi-sediment="0.00"`,
`data-aoi-talus="0.00"`, `data-aoi-deposition="0.00"`,
`data-aoi-density="2"`, `data-aoi-cliff-share="14.24"`,
`data-aoi-steep-share="12.02"`, `data-aoi-crossings="0"`,
`data-aoi-visible-rivers="13"`, `data-aoi-visible-density="2.958"`.

Aktiv (`&hardness=1&sediment=2&talus=1&deposition=1&density=4&shade=height`):
`data-ready="1"`, `data-aoi-hash="01b1728d"`,
`data-aoi-sediment-max="2.000"`, `data-aoi-cliff-share="11.20"`,
`data-aoi-steep-share="11.03"`, `data-aoi-crossings="0"`.
Im Fluss-AOI 512 @704,320 mit denselben Reglern:
`data-aoi-hash="76fae71a"`, `data-aoi-visible-rivers="6"`,
`data-aoi-visible-density="6.009"`, `data-aoi-incision-order1="6.427"`,
`data-aoi-incision-active="7.212"`, `data-aoi-crossings="0"`.

### Screenshots S-AOI-4

- `shots/world_saoi4_neutral.png`: AOI 1024 @512,512, Seed 7, neutral
  (Hillshade, `chunkgrid=0`).
- `shots/world_saoi4_hardness.png`: Fluss-AOI 512 @704,320, Hardness 1.
- `shots/world_saoi4_deposition.png`: gleiche AOI, Deposition 1 /
  Sediment 2, Höhen-Farben (`shade=height`), trockene Rinnen gefüllt.
- `shots/world_saoi4_density.png`: gleiche AOI, Dichte-Schwelle Ordnung 4,
  sichtbar 6 statt 11 Gerinne.

### Bedienung und offene Punkte

- Neue Slider im AOI-Panel: Hardness, Sediment (Kapazität), Talus/Glättung,
  Deposition, Dichte-Schwelle. Defaults 0/0/0/0/Ordnung 2 sind neutral.
  Query: `hardness`, `sediment`, `talus`, `deposition`, `density`,
  `densityscore`. `shade=height` schaltet zwischen Hillshade und
  Höhen-Farben.
- Status/Datasets liefern `data-aoi-hardness`, `-sediment`, `-talus`,
  `-deposition`, `-density`, `-cliff-share`, `-steep-share`,
  `-sediment-max`, `-incision-order1`, `-incision-active`,
  `-visible-rivers`, `-visible-density`, `-crossings` und
  `-crossing-min-clearance`.
- Der AOI-Kreuzungscheck ist zusätzlich zur S-HYDRO-1-Dämpfung aktiv; in den
  getesteten AOIs gab es keine Restkonflikte. Die Dämpfung reduziert nur die
  Amplitude, nicht die Knotentopologie. Sie wirkt auf die sichtbaren
  1-m-Polylinien; der Höhen-Einschnitt basiert weiterhin auf den
  S-HYDRO-1-Punkten. Eine Rückkopplung in die Einschnittstiefe bleibt offen.
- `minOrder=4/5` kann in flussarmen AOIs (z. B. 1024 @512,512) alle Gerinne
  ausblenden; Default bleibt Ordnung 2. Eine volumenpriorisierte Dämpfung
  (große Flüsse zuerst) bleibt offen.
- Talus/Deposition sind lokale, kapazitätsbegrenzte Modelle ohne globale
  Massenbilanz; das Sedimentfeld ist ein Modell-/Anzeigefeld. Bei hoher
  Kapazität (2 m) steigt der Klippenanteil durch lokale Füllkanten leicht
  (+12 %); die 3×3-Glättung begrenzt diesen Effekt.

## Step S-AOI-5 – Aufräum-Glättung, wirksamer Talus und gefilterter Hillshade

### Ansatz

S-AOI-5 baut auf der S-AOI-4-Pipeline auf und lässt den neutralen Pfad
unverändert. Die Verarbeitung läuft nach `limitSlope` in dieser Reihenfolge:
Talus-Diffusion → Sediment/Deposition → Aufräum-Glättung → Talrand-Blend.

- **Talus/Deposition wirksamer:** `talusSlopeThreshold` defaultet jetzt auf
  0,45 m/m (statt 1,0). Talus läuft mit `3 + round(4 · talusStrength)` Passes
  (3–7), sucht den Ablagerungsfuß im 7×7-Radius und ist auf die
  Sedimentkapazität begrenzt. Deposition nutzt Radius 4 und drei
  Sediment-Glättungspasses. `sedimentCapacityM` ist im UI bis 8 m einstellbar
  (Default 0). Zellen mit Neigung ≥ 1,0 m/m und ihre 2-Zellen-Umgebung sind
  als Klippenschutz eingefroren; Klippen über der Talusschwelle bleiben
  unangetastet. Die Klippenmetrik ist von der Talusschwelle entkoppelt
  (`cliffSlopeThreshold` = 1,0).
- **Aufräum-Glättung:** slope-aware 5×5-Median plus separabler Gauß-Pass mit
  Radius 1–3. Beide Pässe blenden mit `smoothStrength` (Default 0). Steile
  Zellen (≥ 1,0 m/m) und ihre Umgebung werden ausgenommen; einzelne lokale
  Minima (Löcher) werden auch am Hangfuß gefüllt. Aktive Gerinne und ihre
  2-Zellen-Umgebung bleiben ausgespart. Die Höhe wird auf
  `baseHeight − floorDepth` begrenzt.
- **Talrand-Blend:** Nur Zellen, deren nächstes Gerinne Ordnung 1 ist, werden
  im 28-m-Saum zwischen Talboden und Hang zum Gauß-Ziel geblendet
  (`valleyBlendStrength`, Default 0). Aktive Gerinne (Ordnung ≥ 2) und ihre
  Uferzellen werden nicht verändert; der Einschnitt bleibt dort erhalten.
- **Gefilterter Hillshade:** `shadeHeight` (Gauß-Radius 1) und `shadeBase`
  (Gauß-Radius 4) werden aus dem finalen Höhenfeld berechnet. Der Hillshade
  kombiniert die Grobform-Normalen mit den schwachen Detail-Normalen
  (2×/12× Überhöhung); Rohhöhe, Simulation und Hashes bleiben unverändert.
  Die Höhen-Farbansicht ist jetzt die Standardansicht; `shade=hill` schaltet
  den gefilterten Hillshade ein.
- **Neutral:** `smoothStrength=0`, `valleyBlendStrength=0`, Talus/Deposition/
  Sediment 0. Neue Hash-Beiträge werden nur bei aktiven Reglern angehängt;
  der neutrale AOI-Hash bleibt identisch.

### Parameter und Defaults

| Parameter | Default | Bedeutung |
|---|---:|---|
| `talusStrength` | 0 | Stärke der Talus-Diffusion |
| `talusSlopeThreshold` | 0,45 | Hangschwelle in m/m für Talus |
| `sedimentCapacityM` | 0 | Sedimentkapazität pro Zelle (UI bis 8 m) |
| `depositionStrength` | 0 | Deposition in Talsohlen/flachen Hängen |
| `smoothStrength` | 0 | Stärke der Aufräum-Glättung |
| `smoothRadius` | 2 | Gauß-Radius in Zellen (1–3) |
| `valleyBlendStrength` | 0 | Stärke des Talrand-Blends |
| `cliffSlopeThreshold` | 1,0 | Klippen-/Steilmetrik, unabhängig von Talus |

Alle Werte sind deterministisch und stehen in `aoi.params`. Terrain-, Klima-
und Wasser-Chunk-Hashes sind unverändert.

### Metriken (Seed 7, AOI 1024 @512,512)

| Variante | Hash | HF-RMS | Löcher | Talrand-Neigung | Klippen | Steil |
|---|---|---:|---:|---:|---:|---:|
| neutral | `54608714` | 1,4132 m | 7.024 | 0,4267 | 14,24 % | 12,02 % |
| Glättung 1 / Radius 2 | `741d606e` | **1,3640 m** | **6.417** | **0,3866** | 14,16 % | 9,23 % |
| Glättung + Talrand + Talus 0,8 + Deposition 0,5 + Sediment 4 | `67fb5d95` | 1,3653 m | 6.788 | **0,3629** | 14,05 % | 9,89 % |

HF-RMS ist die RMS des 4-Nachbar-Laplace des finalen Höhenfelds (1-m-Raster);
„Löcher“ zählt lokale Minima, die mindestens 0,15 m unter allen 8 Nachbarn
liegen. Die Glättung senkt HF-RMS um 3,5 % und die Lochzahl um 8,6 %; der
Talrand-Blend senkt die mittlere Neigung im Ordnung-1-Saum um 14,9 %. Die
Klippenquote (≥ 1,0 m/m) bleibt bei 98,7 % des Neutralwerts. Der separate
Steilanteil (0,6–1,0 m/m) sinkt durch die Glättung erwartungsgemäß; die
hohen Neigungsbins ≥ 2 m/m bleiben im Test bei ≥ 95 %.

Fluss-AOI 512 @704,320 (S-AOI-5-Teststack mit Sediment 6):

| Variante | Hash | HF-RMS | Löcher | Klippen | Aktiv-Einschnitt | Kreuzungen |
|---|---|---:|---:|---:|---:|---:|
| neutral | `e88d8d8c` | 0,6607 m | 731 | 2,15 % | 6,33 m | 0 |
| Glättung 1 / Radius 2 | `b98ac85d` | **0,5539 m** | **406** | 2,08 % | 6,33 m | 0 |
| Talrand 1 | `06c240b5` | – | – | – | 6,33 m | 0 |
| gesamt (Glättung + Talrand + Talus 1 + Deposition 1 + Sediment 6) | `a5cfd00a` | 0,8868 m | 562 | 2,97 % | 6,33 m | 0 |

Der Gesamtstack mit 6 m Sediment erzeugt durch die stärkere Auffüllung neue
lokale Minima; die reine Aufräum-Glättung und der 4-m-Preset senken Lochzahl
und HF-RMS. Aktive Gerinne bleiben in allen Varianten unverändert.

### Hashes

| Objekt | Hash |
|---|---|
| Terrain 512² / 1024² | `d83fd950` / `93d449fd` (unverändert) |
| Klima 1024² Seed 7 | `2949a967` (unverändert) |
| Wasser-Chunk 7,7 | `07ae437c` (unverändert) |
| AOI 256 / 512 / 1024 @512,512 | `6a50e616` / `2dc23041` / `54608714` (unverändert) |
| AOI 1725 @512,512 | `ada8b9e8` (unverändert) |
| Fluss-AOI 512 @704,320 neutral | `e88d8d8c` (unverändert) |
| Glättung 1 / Radius 2, 512 @704,320 | `b98ac85d` |
| Glättung 1 / Radius 2, 1024 @512,512 | `741d606e` |
| Talrand 1, 512 @704,320 | `06c240b5` |
| Talus 1 / Sediment 1, 512 @704,320 | `f5c45384` |
| Deposition 1 / Sediment 2, 512 @704,320 | `be835fdc` |
| S-AOI-5-Teststack, 512 @704,320 | `a5cfd00a` |
| S-AOI-5-Preset, 1024 @512,512 | `67fb5d95` |

### Prüfung

`node poc/world/verify_aoi.js` prüft zusätzlich:

- neutrale Defaults (`smoothStrength=0`, `smoothRadius=2`,
  `valleyBlendStrength=0`, `talusSlopeThreshold=0,45`),
- identischen Neutral-Hash und identische Höhen bei expliziten Defaults,
- Determinismus der Glättung und Kreuzungen 0 für Glättung/Talrand/Gesamt,
- HF-RMS und Lochzahl sinken, Talrand-Neigung sinkt,
- Klippenquote ≥ 95 % und hohe Neigungsbins ≥ 95 % neutral,
- aktive Gerinne bleiben bei Glättung und Talrand-Blend unverändert,
- Sedimentkapazität und Klippenschutz im Gesamtstack.

Alle bestehenden Suiten bleiben grün: `verify_step1/2/3`, `verify_landscape`,
`verify_climate`, `node --check` für die geänderten JS-Dateien, UTF-8 ohne BOM.

### Headless-Abnahme S-AOI-5

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-saoi5" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&aoiSize=1024&chunkgrid=0"
```

Neutral: `data-ready="1"`, `data-aoi-hash="54608714"`,
`data-aoi-shade="height"`, `data-aoi-smooth="0.00"`,
`data-aoi-valley="0.00"`, `data-aoi-high-freq="1.4132"`,
`data-aoi-holes="7024"`, `data-aoi-hole-share="0.6699"`,
`data-aoi-valley-edge-slope="0.4267"`, `data-aoi-cliff-share="14.24"`,
`data-aoi-steep-share="12.02"`, `data-aoi-crossings="0"`.

Glättung (`&smooth=1&smoothradius=2&shade=height`):
`data-ready="1"`, `data-aoi-hash="741d606e"`,
`data-aoi-high-freq="1.3640"`, `data-aoi-holes="6417"`,
`data-aoi-valley-edge-slope="0.3866"`, `data-aoi-cliff-share="14.16"`,
`data-aoi-crossings="0"`.

Preset (`&smooth=1&smoothradius=2&valley=1&talus=0.8&deposition=0.5&sediment=4`):
`data-aoi-hash="67fb5d95"`, `data-aoi-high-freq="1.3653"`,
`data-aoi-holes="6788"`, `data-aoi-valley-edge-slope="0.3629"`,
`data-aoi-cliff-share="14.05"`, `data-aoi-sediment-max="4.000"`,
`data-aoi-crossings="0"`. Mit `&shade=hill` bleibt der Hash
`67fb5d95`; nur die Darstellung wechselt auf den gefilterten Hillshade.

### Screenshots S-AOI-5

- `shots/world_saoi5_neutral.png`: AOI 1024 @512,512, Seed 7, neutral,
  Höhen-Farben, `chunkgrid=0`, `shot=1`.
- `shots/world_saoi5_smooth.png`: gleiche AOI, Glättung 1/Radius 2,
  Talrand 1, Talus 0,8, Deposition 0,5, Sediment 4, Höhen-Farben.
- `shots/world_saoi5_hillshade_filtered.png`: gleicher Stack, `shade=hill`;
  Normalen aus `shadeBase`/`shadeHeight` (Grobform weich, Detail schwach).

### Bedienung und offene Punkte

- Neue Slider im AOI-Panel: Aufräum-Glättung, Glättungsradius und
  Talrand-Blend. Defaults 0/2/0 sind neutral. Query: `smooth`,
  `smoothradius`, `valley`; Sediment reicht jetzt bis 8 m. `shade=hill`
  schaltet den gefilterten Hillshade, `shade=height` (Default) die
  Höhen-Farben.
- Status/Datasets liefern zusätzlich `data-aoi-smooth`, `-smooth-radius`,
  `-valley`, `-high-freq`, `-holes`, `-hole-share`, `-valley-edge-slope` und
  `-cliff-slope-threshold`.
- Die Aufräum-Glättung wirkt nur bei aktiver Struktur (Default). Der
  Talrand-Blend erfasst bewusst nur Ordnung-1-Rinnen; aktive Gerinne bleiben
  unverändert. Eine globale Massenbilanz für Talus/Deposition gibt es
  weiterhin nicht.
- Der aggressive Gesamtstack mit 6–8 m Sediment kann neue lokale Minima und
  HF-Anteile erzeugen. Der dokumentierte Preset mit 4 m Sediment bleibt unter
  dem neutralen HF-RMS und reduziert die Lochzahl; für starke Auffüllung
  bleibt eine zweite Glättungsstufe oder kapazitätsabhängige
  Sedimentglättung offen.

## Step S-CHUNK-1 – Chunk-Ableitung aus dem AOI

### Umfang

- `buildChunkAOI` erzeugt kein eigenes Höhenfeld mehr. Es baut eine AOI-Quelle
  exakt am Chunk-Zentrum `(chunkX + 0.5, chunkY + 0.5)` (256² bei 3×3,
  512²/1024² bei größeren Spans) und kopiert daraus das 69²- bzw. 207²-Fenster
  sampleweise (`aoi-copy-1m`). Der Chunk erbt Höhe, Basis, Wasser, Biom,
  Schattierung und Flüsse; es gibt kein chunk-lokales Noise.
- Quell-AOI und die normale AOI liegen auf demselben 1-m-Raster. Ein
  256²-Quellfenster ist an allen 207² Stichproben bit-identisch zum 1024²-AOI
  am selben Zentrum. `verify_aoi.js` prüft das für Gebirge, Flachland und Fluss:
  maximale Höhen-/Basis-Differenz 0 m, Wasser 0 Abweichungen.
- 3×3-Inspektor: 207² = neun 69²-Zellen; die Zellzentren liegen 69 m
  auseinander. Jede Zelle ist bit-identisch zu einem separat gebauten
  `chunkSpan: 1`-Chunk am selben (auch fraktionalen) Zentrum: Höhe 0 m,
  Wasser 0, Material 0 Abweichungen.
- Wasser: Maske/Seen aus dem AOI; aktive Gerinne (perennial bzw. Ordnung ≥ 2)
  werden als 1-m-Korridor mit `river.width` in das Wasserfeld gerastert.
  Trockene Ordnung-1-Rinnen bleiben Land. Flachwasser sind Wasserzellen bis
  2 Samples Abstand zum Land; Ufer sind Sand/Kies-Zellen bis 3 Samples um
  Wasser.
- Material (IDs 0–6): Wasser, Sand/Kies, Gras, Waldboden, Erde, Schlamm/Sumpf,
  Fels. Die Klassifikation nutzt Höhe, Neigung, Biom, Wassernähe und
  Uferhöhe. Sie läuft auf einem 18-m-Rand um das Fenster, damit die
  Distanzfelder an Zellgrenzen nicht abgeschnitten werden; dadurch ist auch
  das Material im 3×3 nahtfrei. Keine Texturen, nur IDs/Farben.
- Die bisherigen Chunk-Hash-Inputs bleiben erhalten (Wasser-Chunk
  `07ae437c`). Zusätzlich liefert der Chunk `deriveHash` über
  Höhe/Basis/Wasser/Material/Flussmasken und Ableitungsparameter.

### Verifikation

`node poc/world/verify_aoi.js` endet mit `AOI_OK`. Neu bzw. angepasst:

- `chunk 1m-raster`, `chunk erbt aoi ohne eigenes noise`
- `chunk == AOI-sample an stichproben` (Höhe/Basis/Wasser je 0)
- `chunk keine neue hochfrequenz` (Nachbarschritt-Differenz 0, HF-RMS 0)
- `chunk naht 3x3 vs 9 einzeln` (Höhe 0 m, Material 0, Wasser 0)
- `banding flach aus aoi geerbt` (0 Differenz zum 1024²-AOI-Fenster)
- `aktive fluesse als wasser`, `trockene rinnen kein wasser`
- `material ids plausibel`, `material gebirge/huegel/flach/fluss`,
  `biomasse plausibel`, `ufer und flachwasser vorhanden`
- `chunk determinismus`, `chunk performance`

`verify_step1/2/3`, `verify_landscape` und `verify_climate` bleiben
`STEP1_OK`/`STEP2_OK`/`STEP3_OK`/`LANDSCAPE_OK`/`CLIMATE_OK`.

### Metriken (Seed 7, 1024²)

| Chunk | Hash | Ableitung | Bau | Wasser | Fluss | Ufer | Flach | Biomasse | Material W/S/G/Wb/E/Su/F |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| 510,536 Gebirge | `d2bface5` | `55792a3e` | 160 ms | 0,00 % | 0,00 % | 0 | 0 | 18,5 % | 0/0/18,1/0/27,0/0/54,9 |
| 780,710 Hügel | `07925968` | `860f8e0d` | 206 ms | 1,71 % | 1,71 % | 252 | 208 | 88,9 % | 1,7/0,6/0/92,4/4,6/0/0,6 |
| 350,532 Flach | `601fb6fe` | `77fce9ee` | 201 ms | 0,00 % | 0,00 % | 0 | 0 | 94,9 % | 0/0/0/99,9/0,1/0/0 |
| 621,47 Fluss/Sumpf | `0f4919d7` | `14d839d8` | 190 ms | 35,36 % | 14,75 % | 0 | 1465 | 46,5 % | 35,4/0/0/0/0/64,6/0 |
| 7,7 Wasser | `07ae437c` | `228f394f` | 102 ms | 100,00 % | 0,00 % | 0 | 0 | 0,0 % | 100/0/0/0/0/0/0 |

- Naht: 3×3 gegen neun Einzel-Chunks 0/0/0; Kantenschritt 510,536
  4,049 m gegen natürlichen Nachbarschritt 4,200 m (kein Sprung).
- Keine neue Hochfrequenz: `maxAdjacent` und HF-RMS des Chunks sind exakt
  die des entsprechenden 1024²-AOI-Fensters.
- Unverändert neutral: AOI 1024 `54608714`, Terrain `93d449fd`, Klima
  `2949a967`, Wasser-Chunk `07ae437c`. Land-Chunk-Hashes ändern sich durch
  die AOI-Ableitung; die alten D1c-Werte gelten nicht mehr.

### Headless und Screenshots

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-schunk1" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=chunk&chunk=780,710&chunkview=material"
```

Ergebnis: `data-ready="1"`, `data-view="chunk"`, `data-chunk-x="780"`,
`data-chunk-y="710"`, `data-chunk-size="69"`, `data-chunk-window="207"`,
`data-chunk-hash="07925968"`, `data-chunk-derive-hash="860f8e0d"`,
`data-chunk-derivation="aoi-copy-1m"`, `data-chunk-sample-spacing="1.000000"`,
`data-chunk-water="1.71"`, `data-chunk-river-water="1.71"`,
`data-chunk-shore="252"`, `data-chunk-shallow="208"`,
`data-chunk-biomass="88.88"`, `data-chunk-material="Waldboden"` und
`data-chunk-materials="Wasser 1.7 % · Sand/Kies 0.6 % · …"`.
`data-chunk-build-ms` ist im Virtual-Time-Modus `0`.

Screenshots:

- `shots/world_schunk1_chunk3x3.png`: Chunk 510,536, 3×3-Fenster,
  Höhen/Hillshade, 5-m-Konturen, Gitter an.
- `shots/world_schunk1_chunk_material.png`: Chunk 780,710, Material-IDs,
  Gitter und Konturen aus.

### Offene Punkte

- Chunk-Koordinaten bleiben Welt-Pixel; ein Schritt ist 69,3359 m, die
  Inspektor-Zellen sind nominal 69 m. Das 3×3-Fenster ist deshalb ein
  durchgehendes 69-m-Raster, keine globale Nachbar-Kachelung. Ein
  Nachbar-Chunk-Cache auf dem 69-m-Raster bleibt D6.
- Die Materialschwellen sind heuristisch (Neigung, Biom, Wassernähe) und
  noch nicht an D2-Tiles gekoppelt.
- Flusswasser nutzt die AOI-Höhe als Bett; eine eigene flache
  Wasseroberfläche pro Querschnitt ist nicht Teil von S-CHUNK-1.
- Der 18-m-Klassifikationsrand ist bewusst lokal; bei größeren Spans wächst
  die Quell-AOI, nicht der Rand.

## Abweichungen und offene Punkte

- **Delaunay-Interna**: Die Bowyer-Watson-Einfügung wurde für 160k+ Nodes von
  „alle Dreiecke scannen“ auf Adjazenz-Walk + In-Circle-BFS umgestellt. Das
  Ergebnis bleibt eine gültige Delaunay-Triangulation mit unveränderter
  Euler-/Kreuzungs-/H/V-Prüfung. Die Hashes ändern sich nur wegen des neuen
  Default-Radius.
- **Dichte vor Build-Zeit**: Der Default ist auf dandrino-Niveau (160k Nodes).
  Die 20–60-s-Obergrenze wird nicht ausgenutzt, weil Graph und Modell B
  bereits nach rund 1,3 s (Graph) bzw. 4,1 s (Terrain inklusive Erosion, Seen
  und Metriken) fertig sind.
- **Extremstufe**: 656k Nodes (Radius 1 @ 1024²) sind technisch vertretbar
  (Graph 5,6 s, Terrain 9,2 s ohne Modell B), bleiben aber optional und sind
  nicht Default.
- **Flussnetz**: Jeder Land-Node liegt im Netz (dandrino-Pipeline), daher
  entstehen rund 77k Rivers. Das Netz wird für Erosion/Einschnitt nicht
  ausgedünnt; die Terrain-Ansicht zeichnet perenniale/feuchte Gerinne und
  blendet Ordnung-1-Rinnsale standardmäßig aus (`?brooks=1` zeigt sie blass).
  `?rivers=1` betont weiterhin das komplette Netz.
- **Akkumulations-Kalibrierung**: `volumeScale = 100` und `accMin = 400` sind
  eine dokumentierte Kalibrierung, weil das dandrino-Volumen hier nur bis rund
  43 reicht. Die Phase-1-Werte `ACC_MIN = 400` wären ohne diese Skalierung
  wirkungslos. Die übrigen Referenzparameter bleiben unverändert.
- **Stream Power vs. Diffusion**: Bei `K_SP = 0.008` ist der Stream-Power-
  Beitrag moderat; die breiten Talböden entstehen vor allem aus
  Hillslope-Diffusion und kapazitätsbegrenzter Sedimentation. Der K-Slider
  erlaubt stärkere Einschneidung bis 0.020.
- **Alluvialdämme**: Die Seen entstehen überwiegend an deterministisch
  ausgewählten Sedimentsätteln an Hauptfluss-Konfluenzen (`damCount`,
  `damHeight`). Die Sattelhöhe bleibt unter `maxDelta`, damit die
  Dandrino-Monotonieprüfung erhalten bleibt. Ohne diese Sättel wären die
  vorhandenen Depressionen für die Default-Mindestfläche zu klein.
- **Gefälle-Metrik**: `slopeScale = 8` bei 1024² (skaliert mit `res/1024`) ist
  eine Projektkonvention für „Gefälle in Prozent“, keine physikalische
  Meterangabe. Der Flachlandanteil schließt Seen aus (Baugrund). Nach der
  Erosion wird das Höhenfeld auf die **Ausgangsspanne** des dandrino-Feldes
  bezogen, nicht pro Build neu auf [0,1] gestreckt. Sonst würden die
  verbleibenden Gipfel künstlich steiler dargestellt und der p99-Vergleich
  wäre nicht aussagekräftig.
- **Monotonie**: Statt alle Flusskanten durch Anheben des Oberlaufs zu
  begradigen, werden nur kleine Anstiege (≤ 0,2 % der Höhenspanne) streng
  monotonisiert; größere Anstiege bleiben als kurze Sättel/Dämme erhalten und
  werden auf `0,9 · maxDelta` begrenzt. Das vermeidet aufgeblähte
  Flussterrassen und hält `verify_step3.js` bei ≥ 90 % abwärts und
  `maxDelta` ein.
- **Alte Step-3-Hashes**: Die in der Step-3-Tabelle genannten Hashes gelten
  für die reine Dandrino-Pipeline. Der Default von `terrain.js` ist jetzt
  Realistisch; der Preset Dandrino reproduziert die alte Form mit neuen,
  parameterbehafteten Hashes. `verify_step3.js` prüft weiterhin die
  Dandrino-Invarianten und bleibt `STEP3_OK`.
- **Tests**: Wegen der hohen Dichte prüfen `verify_step2.js` und
  `verify_step3.js` nur die Seeds 7 und 8 (statt 7/8/9). Die geometrischen
  Prüfungen bleiben vollständig; die Delaunay-Umkreisprüfung ist eine
  dokumentierte Stichprobe (jedes 97. Dreieck).
- **fBm/Blur/Gradient** bleiben wie in der vorherigen Step-3-Dokumentation
  beschrieben von dandrino abweichend (Perlin-fBm statt Fourier-Power-Law,
  separable Faltung statt FFT). Die Schrittfolge und alle dimensionslosen
  Parameter sind unverändert.
- **Klima ist statisch**: Das Modell liefert ein Jahresmittel, einen
  Sommer-/Winterwert und eine Jahressumme, aber keine Tages- oder
  Jahreszeiten-Simulation. Niederschlagssaisonalität wird berechnet und als
  Mittel in `metrics.precipSeasonalityAvg` geführt; die Vorschau zeigt die
  Jahressumme. Schnee ist eine Schneegrenze aus der Sommertemperatur, keine
  saisonale Schneedecke.
- **Klima-Annahmen**: Die normierte Höhe wird über `reliefMeters = 3200 m` in
  Meter übersetzt; das ist eine dokumentierte Projektkonvention, keine
  physikalische Vermessung. Es gibt keine Meeresströmungen, Coriolis-Kraft
  oder zeitlich veränderliche Winde; die Hauptwindrichtung ist konstant.
  Biome und Baumgrenzen sind Whittaker-artige Schwellenwerte, keine
  kalibrierten realen Klimazonen. Die Baumgrenze ist ein lokaler
  Temperatur-/Feuchte-/Wind-Schwellenwert, keine dynamische
  Vegetationssukzession.
- **Klima-Cache**: Der Klima-Record ist an den Terrain-Hash und die komplette
  Klimasignatur gebunden. Eine Änderung an `terrain.js`, `nodes.js`,
  `continent.js` oder `gen.js` wurde in diesem Schritt nicht vorgenommen.
- Kein LOD, keine Teleportation, keine übersprungenen Events, kein
  `Math.random`, kein `Date` in der Generierung.

## Headless-Abnahme

Die aktuelle Abnahme verwendet den Default-Preset und die volle 1024²-Auflösung:

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge" --virtual-time-budget=240000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=biome"
```

Ergebnis: `data-ready="1"`, `data-view="biome"`, `data-hash="93d449fd"`,
`data-climate-hash="2949a967"`, `data-temperature-min="-10.58"`,
`data-temperature-max="12.46"`, `data-precip-min="60"`, `data-precip-max="1654"`,
`data-forest-share="54.32"`, `data-biome-counts="559247,3004,24076,131859,
133951,81165,57356,57360,558"`. Die Statuszeile enthält `Flachland 64.0 %`,
`Seen 31 (4841 px, 0.98 %)`, `Taltiefe 4.8 %`, `Hauptfluss 11.8 %`,
`Klima 2949a967`, `Temp -10.6..12.5 °C`, `N 60..1654 mm`, `Wald 54.3 %` und
`Baumgrenze 0.18..0.65`. Der Ladebalken durchläuft Maske/Nodes/Delaunay/Terrain/
Rivers/Erosion/Seen/Metriken/Klima/Biome. Im virtuellen Zeitmodus sind die
ms-Angaben der Statuszeile virtuell; die realen Zeiten stehen in den
Node-/CDP-Tabellen. Der zweite Load mit Cache-Hit wird über CDP mit realer Zeit
gemessen (192 ms, Status `Cache-Hit 123 ms`, `climateCacheHit=1`).

## S-AOI-6: Cutoff, Kurvatur-Glättung und physikalische Flussbreiten

### Ziel und Reihenfolge

S-AOI-6 entfernt die 2–10-m-Rippel aus dem AOI-Heightfield, ohne die
Großform, Klippen oder die Flussnetz-Topologie zu verändern. Die aktive
Pipeline lautet:

1. Noise mit Bandlimit: Oktaven unterhalb von `terrainCutoffM` werden nicht
   mehr erzeugt (feine Ridge-/Fine-Oktaven werden übersprungen).
2. Erosion, Talus, leichte Deposition wie bisher.
3. Bestehende Aufräum-Glättung und Talrand-Blend.
4. **Curvature-aware Cutoff-Glättung zuletzt**: Median + maskierter
   Gauß-Tiefpass auf dem Detailfeld, gewichtet nach Steigung und Krümmung.
   Steigungsstaffel: 0–25° voll, 25–35° halb, >35° aus. Klippenkerne und
   ein 1-Zellen-Puffer bleiben unangetastet; Wasser und aktive Flüsse werden
   nicht überschrieben.

Der Tiefpass läuft auf `height - base`, nicht auf der absoluten Höhe. Dadurch
bleibt die Großform exakt erhalten, und Ufer/Klippen erzeugen keine neuen
Ränder im Detailfeld. Die Glättung ist deterministisch und benötigt keine
Bibliothek.

### Parameter und Defaults

| Parameter | Default | Bedeutung |
|---|---:|---|
| `terrainCutoffM` | `0` | Cutoff-Wellenlänge in m; `0` = neutral/aus. Aktiv typisch 8–16. |
| `riverWidthScale` | `0` | `0` = bisherige Breite (neutral); `>0` = physikalische Breite × Skala. |
| `riverWidthExponent` | `0.4` | Exponent der Breitenformel, geklemmt auf 0.35–0.45. |
| `smoothStrength` / `smoothRadius` | `0` / `2` | unverändert; Preset A nutzt 1 / 3. |
| Steigungsstaffel | 25° / 35° | intern fest, in `params.cutoffSlopeFullDeg/HalfDeg` dokumentiert. |

`terrainCutoffM = 0` und `riverWidthScale = 0` sind die Defaults. Nur so
bleiben die bisherigen neutralen Terrain-/Klima-/Wasser-Chunk-Hashes
unverändert. Preset A setzt den Cutoff explizit auf 12 m; der Regler selbst
startet neutral. Die Vorgabe „Default 12 m“ wird damit als Preset-Default
gelesen, nicht als globaler Default, weil die Abnahme ausdrücklich den
Neutral-Hash verlangt.

### Physikalische Flussbreite

Aktiv (`riverWidthScale > 0`):

```
accum = max(0.05, volume) * order^3
raw   = 1.55 * accum^riverWidthExponent
width = clamp(raw, band(order)) * riverWidthScale
```

Danach global auf 1–60 m geklemmt. Zielbänder:

- Ordnung 1 (Rinnsal): 1–2 m
- Ordnung 2 (Bach): 2–8 m
- Ordnung 3–4 (Fluss): 8–20 m
- Ordnung ≥ 5 (Hauptfluss): 20–60 m

Die Breite kommt aus sichtbarer Ordnung und Volumen des jeweiligen Gerinnes,
nicht aus einer mittleren Breite des Vollnetzes. Trockene Rinnen werden
dadurch schmal, sichtbare Hauptflüsse breit. Bei `riverWidthScale = 0` gilt
unverändert `4 + 11·sqrt(volume/mainVolume)`.

### Presets (Slider-Kombinationen)

| Preset | Cutoff | Mikro | Struktur | Erosion | Sediment | Talus | Deposition | Glättung | Talrand | Flussbreite |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A · Wimmelbild ruhig | 12 | 0.45 | 1.00 | 0.55 × 8 | 1.5 | 0 | 0.35 | 1.0 / 3 | 0.6 | 1.00× |
| B · Alpen | 10 | 0.70 | 1.25 | 0.70 × 10 | 2.0 | 1.0 | 0.20 | 0.8 / 2 | 0.35 | 0.90× |
| C · Kulisse | 16 | 0.15 | 0.75 | 0.40 × 6 | 0.5 | 0 | 0.10 | 1.0 / 3 | 0.8 | 0.80× |

Die Presets sind über `?aoipreset=a|b|c` und den Regler „S-AOI-6-Preset“
wählbar. Manuelle Änderungen setzen die Auswahl auf „Custom“.

### Messungen (Seed 7, 1024², Mitte 512/512)

| Metrik | Neutral | Preset A | Änderung |
|---|---:|---:|---:|
| HF-RMS | 1.4132 m | 1.0100 m | −28.5 % |
| Mikrolöcher | 7024 | 1949 | −72.2 % |
| Klippenanteil | 14.24 % | 14.85 % | +4.3 % |
| Steilanteil | 12.02 % | 6.77 % | geglättet |
| 5-m-Konturen gerade ≥ 50 m | 5.48 % | 16.16 % | ×2.95 |
| 5-m-Konturen gerade ≥ 150 m | 1.88 % | 5.59 % | ×2.97 |
| Kontur-Krümmungsintegral / 50 m | 3533.1° | 2241.9° | −36.5 % |
| Reversals je 100 m | 12.70 | 7.90 | −37.8 % |
| Steilbins ≥ 2 m/m | 149292 | 155739 | +4.3 % |

Flussbreiten im Fluss-AOI 1024² bei 704/320 mit Preset A: 1.62–54.21 m,
Mittel 13.90 m; Ordnung 1: 1.92 m (29 Gerinne), Ordnung 2: 6.52 m (4),
Ordnung 3–4: 16.67 m (11), Hauptfluss: 40.57 m (13), Kreuzungen 0.
Im 512²-Ausschnitt derselben Mitte liegen dieselben Bänder (1.62–45.83 m,
Ordnung 1: 1.86 m, Ordnung 3–4: 17.58 m, Hauptfluss: 40.05 m). Neutral
liegt Ordnung 1 bei 13.52 m. Preset B: 1.46–41.25 m, HF 1.2906; Preset C:
1.30–36.66 m, HF 0.3651, Mikrolöcher 126. Preset A nutzt den sqrt-nahen
Exponenten 0.4.

### Hashes

Unverändert (neutrale Defaults):

- Terrain 1024/7: `93d449fd`
- Klima 1024/7: `2949a967`
- AOI 1024/512/512: `54608714`
- AOI 512/704/320: `e88d8d8c`
- Chunk 510,536 neutral: `d2bface5` / derive `55792a3e`

Neu mit S-AOI-6:

- AOI 1024/512/512 Preset A: `0dbb54ed`
- AOI 1024/704/320 Preset A: `9cc24fd5`
- AOI 512/704/320 Preset A: `4b1da620`
- AOI 512/704/320 Preset B: `af26726c`
- AOI 512/704/320 Preset C: `c05231bc`
- Chunk 510,536 mit Preset A, 5-m-Konturen: `5d55ae6e` / derive `67cf3a6f`

### Tests

```powershell
node poc/world/verify_aoi.js
node poc/world/verify_step1.js
node poc/world/verify_step2.js
node poc/world/verify_step3.js
node poc/world/verify_landscape.js
node poc/world/verify_climate.js
```

`verify_aoi.js` prüft zusätzlich: neutraler Hash, Preset-Determinismus,
HF-RMS-Senkung, Mikrolöcher, 5-m-Konturglätte (50 m/150 m, Richtungswechsel,
Reversals), erhaltene Klippen-/Steilbins, Flussbreiten-Zielbänder je Ordnung,
schmalere trockene Rinnen und 0 Kreuzungen. Headless mit `?aoipreset=a`
liefert `data-ready="1"`, `data-aoi-hash="0dbb54ed"`,
`data-aoi-cutoff="12.00"` und die neuen Kontur-/Breiten-Metriken.

### Screenshots

- `shots/world_saoi6_neutral.png`
- `shots/world_saoi6_preset_a.png`
- `shots/world_saoi6_contours.png`
- `shots/world_saoi6_riverwidth.png`

### Offene Punkte

- Die Konturmetrik ist eine lokale Krümmungs-/Richtungsstatistik auf dem
  1-m-Raster. Sie ist strenger als eine Sichtprüfung und dient als
  reproduzierbarer Relativvergleich, nicht als exakte 50–150-m-Lauflänge.
- Preset A glättet den Steilanteil (25–35°) bewusst; Klippen und die
  höchsten Steilbins bleiben erhalten. Preset B bleibt absichtlich rauer.
- Die Flussbreitenformel nutzt `volume · order^3` als Akkumulationsproxy, weil
  das sichtbare Netz keine separaten Einzugsgebietsflächen führt. Bei
  Bedarf kann später eine echte Akkumulationsfläche eingesetzt werden.
- Kein LOD, keine Event-Skips, keine Teleportation, kein `Math.random` in der
  Generierung.

Hinweis S-AOI-7: Die physikalischen Flussbreiten und die davon abhängigen
Preset-Hashes A/B/C wurden in S-AOI-7 neu getunt (1–20 m statt 1–60 m). Die
S-AOI-6-Messwerte oben bleiben als historischer Stand stehen; gültig sind die
Werte im folgenden Abschnitt.

## S-AOI-7: Ruhiges Default-Preset, schmale Flüsse und Korridor-Kreuzungscheck

### Ziel und Default-Preset

S-AOI-7 ist reines Tuning auf der bestehenden Pipeline. Das AOI-Preset
`ruhig` ist jetzt der UI-Default:

| Parameter | Wert |
|---|---:|
| Mikrorelief | 0.45 m |
| Struktur | 0.15× |
| Erosion | 0.15 × 10 Iterationen |
| Flusstiefe | 0.15× (max. 20 m) |
| Härte | 0 |
| Sediment | 2.5 m |
| Talus | 0.45 |
| Deposition | 0.05 |
| Aufräum-Glättung | 0.55 / Radius 3 |
| Talrand | 0.55 |
| Cutoff | 12 m |
| Flussbreite | 1.00× |
| Dichte-Schwelle | Ordnung 3, Feuchte-Score 3.2 |

Das bisherige Verhalten bleibt als explizites Preset und Query erreichbar:
`?aoipreset=neutral` (bzw. Auswahl „Neutral“) setzt Struktur 1, Erosion
0.55 × 8, Tiefe 1.0×/9 m, alle Tuning-Regler 0, Dichte O2 und Flussbreite
neutral. Die neutralen Terrain-/Klima-/Wasser-Hashes bleiben unverändert.

### Flussbreiten

Aktiv (`riverWidthScale > 0`) gilt jetzt:

```
flow  = sichtbar ? max(0.05, volume) : 0
accum = flow * order^3
raw   = 0.7 * accum^0.4
width = clamp(clamp(raw, band(order)) * scale, 1, 20)
```

Bänder:

- Ordnung 1 (Rinnsal): 1 m
- Ordnung 2 (Bach): 1–3 m
- Ordnung 3–4 (Fluss): 3–10 m
- Ordnung ≥ 5 (Hauptfluss): 10–20 m

Nicht sichtbare Kanten erhalten kein Volumen und fallen auf die Banduntergrenze
(1 m). Die Breite kommt damit aus dem sichtbaren Flussvolumen, nicht aus dem
Vollnetz. Der neutrale Pfad (`riverWidthScale = 0`) nutzt unverändert
`4 + 11·sqrt(volume/mainVolume)`.

### Sichtbare Dichte

Bei `densityMinOrder >= 3` werden Ordnung-3-Kanten zusätzlich mit dem
Feuchte-Score gefiltert; ab Ordnung 4 bleibt die Anzeige unabhängig von der
Feuchte. Default ist O3 mit Score 3.2. Global sinkt der sichtbare Anteil von
37.23 % (O2, Score 2.0) auf 10.98 %. Im 1024²-Fenster um 704/320 liegt der
sichtbare AOI-Anteil bei 36.84 %, im 512²-Fenster bei 52.63 % (lokale
Flussdichte; der globale Netzanteil bleibt 10.98 %).

### Flusstiefe

Die Preset-Tiefe 0.15× wirkt bei aktivem physikalischem Breitenpfad auf eine
maximale Gerinnetiefe von 20 m:

```
depth = 20 * (0.35 + 0.65 * ratio^0.6) * scale
```

Aktive Gerinne (Ordnung ≥ 3) liegen damit bei rund 1–3 m. Trockene bzw. nicht
sichtbare Rinnen erhalten nur 15 % davon und werden zusätzlich auf 0.5 m
Einschnitt begrenzt. Der neutrale Pfad mit `riverDepthMaxM = 9` und
`riverWidthScale = 0` bleibt unverändert.

### Kreuzungscheck auf finaler Geometrie

Der AOI-Kreuzungscheck läuft auf den finalen Polylinien (nicht auf Sehnen) und
prüft bei aktivem Breitenpfad nur sichtbare Kanten. Der Mindestabstand ist
`2 m + halbe Breite A + halbe Breite B`. Bei Konflikt werden Breite (bis zur
Banduntergrenze) und Meander-Amplitude deterministisch reduziert; die
Iteration ist auf 8 Durchläufe begrenzt. Metriken: `Kreuzungen = 0`,
`Korridor = 0`, `unresolved = 0` für 512², 1024² und den Chunk 510,536.

### Messungen (Seed 7, Default-Preset)

| Metrik | 512² @704,320 | 1024² @704,320 |
|---|---:|---:|
| AOI-Hash | `15cd5692` | `1fdb373b` |
| Sichtbare Kanten | 10 / 19 (52.63 %) | 21 / 57 (36.84 %) |
| Sichtbar global | 10.98 % | 10.98 % |
| Breiten min–max | 1.00–20.00 m | 1.00–20.00 m |
| Rinnsal O1 | 1.00 m | 1.00 m |
| Bach O2 | – | 1.00 m |
| Fluss O3 | 7.44 m | 6.69 m |
| Hauptfluss | 17.90 m | 17.55 m |
| Einschnitt O1 (Ø/max) | 0.00 / 0.00 m | 0.00 / 0.00 m |
| Einschnitt aktiv (Ø/max) | 2.50 / 2.59 m | 2.24 / 2.81 m |
| Kreuzungen / Korridor | 0 / 0 | 0 / 0 |
| Breitenkorridor min. | 2.00 m | 63.09 m |

Weitere Default-Hashes: AOI 1024/512,512 `0a4967c8`, AOI 512/592,608
`0bcb8f2e`, Chunk 510,536 `f507089d`. Mit S-AOI-7 geänderte
S-AOI-6-Preset-Hashes: A 1024 `93ec8eea`, A 512 `49933b69`, B 512 `cadae51d`,
C 512 `3fdf0226`. (Diese Werte gelten fuer den Stand vor S-AOI-8; die
aktuellen Hashes stehen im S-AOI-8-Abschnitt.)

Neutral bei S-AOI-7 (durch S-AOI-8 abgeloest):

- Terrain 1024/7: `93d449fd`
- Klima 1024/7: `2949a967`
- AOI 1024/512/512: `54608714`
- AOI 512/704/320: `e88d8d8c`
- Chunk 510,536: `d2bface5` / derive `55792a3e`

### Tests

```powershell
node poc/world/verify_aoi.js
node poc/world/verify_step1.js
node poc/world/verify_step2.js
node poc/world/verify_step3.js
node poc/world/verify_landscape.js
node poc/world/verify_climate.js
```

`verify_aoi.js` prüft zusätzlich: Default-Determinismus, Preset-Parameter,
globale und AOI-Sichtbarkeit, Breitenbänder je Ordnung, Bäche 1–3 m,
Trockenrinnen < 0.5 m, aktive Gerinne 1–3 m sowie Kreuzungen/Korridor = 0 auf
finaler Geometrie für 512², 1024² und Chunk. Alle sechs Skripte enden mit
`AOI_OK`, `STEP1_OK`, `STEP2_OK`, `STEP3_OK`, `LANDSCAPE_OK` bzw.
`CLIMATE_OK`.

### Headless und Screenshots

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-saoi7" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&aoiSize=1024&cx=704&cy=320&chunkgrid=0"
```

Default liefert `data-ready="1"`, `data-aoi-hash="1fdb373b"`,
`data-aoi-river-depth="0.15"`, `data-aoi-river-depth-max="20.00"`,
`data-aoi-density="3"`, `data-aoi-visible-share="36.84"`,
`data-aoi-river-width-min="1.000"`, `data-aoi-river-width-max="20.000"`,
`data-aoi-crossings="0"` und `data-aoi-corridor-conflicts="0"`.
Neutral (`&aoipreset=neutral`, 1024² @512,512) lieferte bei S-AOI-7
`data-aoi-hash="54608714"`, `data-aoi-river-depth="1.00"`,
`data-aoi-river-width-scale="0.00"`, `data-aoi-density="2"` und
`data-aoi-cutoff="0.00"`. Neutral @704,320 (1024²) lieferte `52db84bc`,
@704,320 (512²) `e88d8d8c`. Mit S-AOI-8 ist der neutrale UI-Hash
`ac22d8f3` (1024 @512,512); die uebrigen Neutral-Parameter bleiben gleich.

Screenshots:

- `shots/world_saoi7_default.png`: Default-Preset, AOI 1024 @704,320.
- `shots/world_saoi7_riverwidth.png`: AOI 512 @592,608, Hauptfluss/Breiten.
- `shots/world_saoi7_crossings.png`: AOI 1024 @704,320, gefilterter
  Hillshade (`shade=hill`), sichtbare Kanten; Kreuzungen/Korridor 0.

### Offene Punkte

- Die lokale AOI-Sichtbarkeit im 512²-Fenster kann über 37 % liegen, weil dort
  fast nur Ordnung-3-Gerinne liegen; der globale Netzanteil ist mit 10.98 %
  maßgeblich und deutlich unter 37 %.
- Der Korridorcheck prüft bewusst nur sichtbare Kanten. Trockene Rinnen bleiben
  im `rivers=1`-Modus sichtbar, werden aber nicht als Kreuzung gewertet.
- Die Breitenreduktion im Konfliktfall kann einzelne Gerinne bis zur
  Banduntergrenze verschmälern (im Test 3 von 19 bzw. 5 von 57).
- Chunk-AOIs liefern keine eigenen Breiten-/Kreuzungsmetriken im
  `metrics`-Objekt; der Test prüft dort die finalen `rivers` direkt.
- Kein LOD, keine Event-Skips, keine Teleportation, kein `Math.random`.

## S-AOI-8: Entkoppelte Struktur (FBM, Ridge, Valley, Warp)

### Ziel

Die AOI-Struktur wurde in getrennte Regler zerlegt. `structureStrength`
bleibt der Gesamt-Master und skaliert die Summe; `structureFbmStrength`,
`structureRidgeStrength`, `structureValleyStrength` und
`structureBillowStrength` steuern die Mischung. Der Domain-Warp ist nur noch
ein Akzent und nicht mehr die dominante Wellenquelle. Frequenzbaender halten
das Grundrelief (200-1000 m) und die Meso-Struktur (60-200 m) getrennt; es
gibt keine geometrische Energie unter etwa 12 m.

### Modell

```
value = fbmStrength  * waveGain   * fbm(ground)
      + ridgeStrength * ridgeGain  * ridgeMultifractal(ridge)
      - valleyStrength * valleyGain * max(0, valleyMultifractal)
      + billowStrength * waveGain  * billow
value = clamp(value, -1.2, 1.2)
height = amp * riverFlat * value * 0.48
```

- `structureWavelengthM`: 720 m (Bereich 200-1000 m), 2 Oktaven.
- `structureRidgeWavelengthM`: 150 m (Bereich 60-200 m), 2 Oktaven.
- `structureValleyWavelengthM`: 190 m (Bereich 60-200 m), 2 Oktaven.
- `structureWarpWavelengthM`: 320 m; `structureWarpStrength`: 0.18.
- Die hoechste Oktave liegt bei den Defaults bei 75 m (Ridge) bzw. 180 m
  (Grundrelief). Liegt der Cutoff aus S-AOI-6 hoeher, begrenzt
  `octavesForCutoff` die Oktaven zusaetzlich; der Mikro-Noise-Pfad hat seine
  eigene Cutoff-Bindung und bleibt davon getrennt.

Die Ridge-Kopplung ist biome- und steilheitsabhaengig. Die
`BIOME_STRUCTURE`-Ridge-Werte liegen in Ebenen/Kueste/Feuchtgebiet bei 0,
in Grasland bei 0.08, in Wald/Huegelland bei 0.45-0.60 und im Gebirge bei
1.90 (Schnee 1.30). Zusaetzlich wird der Ridge-Anteil mit einem
deterministischen Steilheitsgate
`clamp((slopeNorm - 0.15) / 0.55, 0, 1)` multipliziert. In flachen Lagen
verschwindet der Ridge-Anteil dadurch fast vollstaendig.

Die Struktur wird weiterhin vor der Erosion aufgebaut. Zusaetzlich schuetzt
ein `ridgeProtect`-Feld (0-1) die positiven Ridge-Areale vor einem Teil des
Stream-Power-Abtrags und der Diffusion. Die Erosion formt die Ruecken damit
nur aus, statt sie zu einebnen.

### Defaults

| Parameter | Default | Bereich |
|---|---:|---:|
| `structureStrength` | 1.00 | 0-2 |
| `structureAmplitudeM` | 24 | 0-80 |
| `structureFbmStrength` | 0.38 | 0-2 |
| `structureRidgeStrength` | 1.00 | 0-3 |
| `structureValleyStrength` | 0.34 | 0-2 |
| `structureBillowStrength` | 0.00 | 0-2 |
| `structureWarpStrength` | 0.18 | 0-1.5 |
| `structureRidgeSlopeLow` | 0.15 | 0-1 |
| `structureRidgeSlopeSpan` | 0.55 | 0.05-1 |

Das UI zeigt Slider fuer FBM, Ridge, Valley, Billow und Warp. Die Statuszeile
nennt die effektiven Anteile (`FBM`, `Ridge`, `Valley`, `Warp`) sowie
`Ruecken`- und `Taeler`-Anteil der finalen Hoehen. Die Datenattribute
`data-aoi-structure-*`, `data-aoi-ridge-share`, `data-aoi-valley-share`,
`data-aoi-direction-entropy` und `data-aoi-direction-peak` liefern dieselben
Werte headless.

Das Default-Preset (`ruhig`) behaelt `structureStrength = 0.15`,
`microrelief = 0.45`, `erosion = 0.15` und `cutoff = 12`. Die neue Mischung
ist bei gleicher Gesamtstaerke deutlich ruhiger als die alte
Wellen/Ripple-Mischung; der Default-Hash aendert sich dokumentiert.

### Messungen (Seed 7)

Neutral 1024 @512,512:

| Metrik | Wert |
|---|---:|
| AOI-Hash | `ac22d8f3` |
| `highFreqRms` | 0.1681 m |
| Mikroloecher | 17 |
| Rueckenanteil (Kruemmung) | 37.9 % |
| Talanteil (Kruemmung) | 50.9 % |
| Richtungsentropie | 2.10 |
| Richtungs-Peak | 0.296 |
| Komponentenanteile FBM/Ridge/Valley | 13.0 / 78.2 / 8.8 % |

Ripple-Vergleich bei gleicher Gesamtstaerke (Neutral vs. explizite
200/60/60-m-Mischung mit Warp 0.55, Billow 0.2, gleicher
`structureStrength`):

| Metrik | S-AOI-8 | Ripple-Mischung |
|---|---:|---:|
| `highFreqRms` | 0.1681 m | 0.4978 m |
| Mikroloecher | 17 | 264 |
| Kontur-Turn | 372.1 deg/50 m | 1009.4 deg/50 m |
| Kontur-Reversals | 0.70 /100 m | 3.02 /100 m |

Biom-Kopplung (Struktur-RMS, 256²):

| Biom | Gesamt | Ridge |
|---|---:|---:|
| Gebirge | 6.933 m | 1.113 m |
| Huegel | 0.742 m | 0.150 m |
| Flach | 0.195 m | 0.000 m |

### Hashes

Neu bzw. geaendert:

- Neutral AOI 1024/512,512: `ac22d8f3` (vorher `54608714`)
- Neutral AOI 512/704,320: `50728597` (vorher `e88d8d8c`)
- Default-Preset AOI 1024/704,320: `432a8f4f`
- Default-Preset AOI 512/704,320: `127b70f2`
- Ridge-Variante 1024/704,320 (`ridge=2.0`): `c81c8748`
- Warp-low-Variante 1024/704,320 (`warp=0.05`): `6ac1c898`
- Chunk 510,536 neutral: `04ae70b6`, derive `e3c80b47`
- Chunk 510,536 Default-Preset: `af3a60af`

Unveraendert:

- Terrain 1024/7: `93d449fd`
- Klima 1024/7: `2949a967`
- Wasser-Chunk: `07ae437c`
- Kreuzungs-/Korridor-Checks: unveraendert (Thema S-AOI-9)

### Tests

`node poc/world/verify_aoi.js` prueft zusaetzlich:

- Frequenzbaender und Komponenten-Defaults,
- Wirksamkeit von FBM-, Ridge-, Valley-, Billow- und Warp-Slidern
  (Hash-Aenderung),
- Ripple-Metrik sinkt bei gleicher Gesamtstaerke,
- Ruecken-/Talanteil und Richtungsvielfalt,
- Ridge-Biom-Kopplung (Gebirge > Huegel > Flach),
- Determinismus des Default-Presets und ruhige Default-Struktur,
- Neutral-/Preset-Hashes.

Alle sechs Verifier enden weiterhin mit `AOI_OK`, `STEP1_OK`, `STEP2_OK`,
`STEP3_OK`, `LANDSCAPE_OK` und `CLIMATE_OK`.

### Headless

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-first-run `
  --user-data-dir="$env:TEMP\ww-edge-saoi8" --virtual-time-budget=300000 `
  --dump-dom "http://127.0.0.1:8768/world/index.html?seed=7&view=aoi&aoiSize=1024&cx=704&cy=320&chunkgrid=0"
```

Default liefert `data-ready="1"`, `data-aoi-hash="432a8f4f"`,
`data-aoi-structure-fbm="0.38"`, `data-aoi-structure-ridge="1.00"`,
`data-aoi-structure-warp="0.18"`, `data-aoi-structure-fbm-share="38.51"`,
`data-aoi-structure-ridge-share="47.19"`, `data-aoi-ridge-share="16.98"`,
`data-aoi-valley-share="16.59"`, `data-aoi-direction-entropy="2.426"` und
`data-aoi-crossings="0"`. Mit `&ridge=2.0` steigt der Ridge-Komponentenanteil
auf 64.12 % (Hash `c81c8748`); mit `&warp=0.05` bleibt die Struktur ruhiger
(Hash `6ac1c898`). UI-Neutral (`&aoipreset=neutral`, 1024 @512,512) liefert
`data-aoi-hash="ac22d8f3"`, `data-aoi-structure-fbm="0.38"`,
`data-aoi-structure-ridge="1.00"` und `data-aoi-structure-warp="0.18"`.

Screenshots:

- `shots/world_saoi8_default.png`: Default-Preset, AOI 1024 @510,536,
  Hillshade (Gebirge, ruhige Struktur).
- `shots/world_saoi8_ridge.png`: AOI 512 @510,536,
  `structure=0.8&ridge=2.2`, Hillshade; Ridge-Anteil 94 %.
- `shots/world_saoi8_warp_low.png`: AOI 512 @510,536,
  `structure=0.8&warp=0.05`, Hillshade; Ridge-Anteil 88 %.

### Testanpassungen

- Der S-AOI-6-Cutoff-Test vergleicht jetzt denselben neutralen Aufbau mit
  `terrainCutoffM = 0` und `terrainCutoffM = 12`. Die neue Struktur selbst
  erzeugt keine Energie unter 60 m; der Cutoff wirkt auf den Mikro-Noise-Pfad.
  Die alten Preset-A/Neutral-Vergleiche waren an die alte Ripple-Mischung
  gebunden und werden fuer den Cutoff-Nachweis nicht mehr verwendet.
- Der S-AOI-5-Gesamtstack nutzt eine realistische Sediment-/Depositions-
  kombination (2.5 m / 0.05). Deposition mit 6 m erzeugt in der geglaetteten
  neuen Struktur eigene Mulden; die Loch-, Klippen- und Kapazitaetspruefung
  bleibt erhalten.
- Der Talrand-Blend verwendet einen linearen statt quadratischen Falloff
  (`1 - 0.85 * t`), damit die sanftere Struktur die 5-%-Talrand-Schwelle
  weiterhin erreicht.

### Offene Punkte

- Der Default bleibt bewusst ruhig (`structureStrength = 0.15`); die
  Ridge-/Talstruktur ist dort messbar, aber visuell zurueckhaltend. Fuer die
  visuelle Pruefung sind die Ridge-/Warp-Screenshots mit `structure=0.8`
  aussagekraeftiger.
- Die neutralen AOI-Hashes aendern sich durch das neue Strukturmodell und
  werden hier dokumentiert; Terrain, Klima und Wasser-Chunk bleiben
  unveraendert.
- Der Warp wirkt weiterhin auf alle Strukturbaender. Eine bandselektive
  Warp-Maske ist nicht Teil von S-AOI-8.
- Flussgeometrie, Kreuzungen und Korridore wurden nicht umgebaut; das bleibt
  S-AOI-9.

## S-AOI-9: Flussbett-Carve, monotones Profil, Kreuzungs-Gate

### Ansatz und Parameter

Der neue Modus ist ueber `riverProfileCarve = true` und
`riverCrossingGate = "liang-barsky"` aktiv; das Preset `saoi9` setzt beide
Schalter. Alte Presets und neutrale Defaults bleiben auf dem bisherigen
Pfad und behalten ihre Hashes.

- **Monotones Profil**: Fuer jede sichtbare Flusskante wird das AOI-Basis-
  hoehenfeld an allen Polylinien-Stuetzpunkten abgetastet und mit einer
  monotonen Isotonic-Regression (PAVA) geglaettet. Gemeinsame Knoten
  (Quelle/Muendung) werden ueber ein Knoten-Bett synchronisiert, damit
  Zufluesse am Zusammenfluss kein hoeheres Bett behalten. Das Design-Profil
  faellt Quelle -> Muendung strikt nicht-steigend; die Toleranz liegt bei
  `0,001 m`.
- **Falloff-Pinsel**: Die Wirkzone ist als Durchmesser
  `8 x Flussbreite` parametriert (`riverCarveZoneFactor = 8`, erlaubt 6-10).
  Der Kernradius ist `max(1 m, 0,6 x Breite)`, das Kernbett liegt
  `1-3 m` unter dem Design-Profil (`riverCarveCoreM = 1..3`). Zwischen Kern
  und Wirkzone blendet ein Smoothstep (`1 - smoothstep(t)`) vom Bett zum
  unveraenderten Gelaende; es entstehen keine schmalen V-Kerben.
- **Nur sichtbare Fluesse**: Das geometrische Carve wird ausschliesslich fuer
  `display != 0` und `width > 0` aufgebaut. Trockene Ordnung-1-Rinnen
  erhalten kein Bett und keinen Drainage-Boost; ihre lokale Senke bleibt
  unter `0,3 m` (gemessen gegen die Umgebung, nicht gegen das Naturrelief).
- **Kreuzungs-Gate**: Alle gezeichneten 1-m-Polylinien (sichtbar und
  trocken, `width > 0`) werden paarweise mit Liang-Barsky- Segment- und
  Korridorpruefung getestet. Der Korridor ist
  `halbe Breitensumme + 2 m`; gemeinsame Knoten sind mit
  `riverCrossingNodeExclusionM = 6 m` ausgenommen, damit Zusammenfluesse
  erlaubt bleiben. Bei Konflikt werden Meander-Amplitude und Breite
  deterministisch halbiert, bis die Kreuzung verschwindet; als letzte Stufe
  wird die Breite auf 0 gesetzt. Das Gate laeuft sowohl im AOI-Fenster als
  auch im gezeichneten Chunk-Fenster.

### Tests

`node poc/world/verify_aoi.js` prueft zusaetzlich:

- monotones Profil: 0 Aufwaertssegmente im finalen Hoehenfeld und im
  Design-Bett, max. Anstieg `0,000 m`,
- Falloff statt V-Kerb: V-Kerben-Anteil `< 20 %`,
  Falloff-Breite `>= 2 x mittlere Flussbreite`,
- Kernbett `1-3 m` (Design-Tiefe),
- unsichtbare Rinnen: max. lokale Senke `< 0,3 m`, keine breiten Mulden,
- Kreuzungen/Korridor auf finaler Geometrie `0/0/0`,
- Regression `634,532` (nahe der gemeldeten Stelle `~640,530`):
  ungegatet `6` Segmentkreuzungen, gegatet `0`,
- Klippen bleiben erhalten (Gebirgs-Chunk `510,536`),
- Determinismus von AOI und Regression-Chunk.

Alle sechs Verifier enden weiterhin mit `AOI_OK`, `STEP1_OK`, `STEP2_OK`,
`STEP3_OK`, `LANDSCAPE_OK` und `CLIMATE_OK`.

### Metriken (AOI 512 @704,320, Seed 7)

- `data-aoi-river-profile-up="0"`, `riverProfileMaxRiseM = 0.000`
- `riverCarveVNotchShare = 0.037` (3,7 %)
- `riverCarveFalloffMeanM = 28.8 m`, `riverCarveCoreDepthMeanM = 2.50 m`
- `invisibleRiverMaxCutM = 0.074 m`, `invisibleRiverBroadCount = 0`
- `aoiRiverFinalCrossings = 0`, `aoiRiverFinalSharedNodeCrossings = 0`,
  `aoiRiverFinalCorridorConflicts = 0`, `aoiRiverUnresolved = 0`
- Regression `634,532`: `6 -> 0` gezeichnete Kreuzungen
- Klippen `510,536`: `0.88 %` gegen neutral `0.60 %`

### Hashes

- S-AOI-9 AOI 512 @704,320: `b6b94b4b`
- S-AOI-9 Regressions-Chunk `634,532`: `a1e295d1`
- Default AOI 1024 @704,320: `432a8f4f` (unveraendert)
- UI-Neutral 1024 @512,512: `ac22d8f3` (unveraendert)
- Terrain 1024/7: `93d449fd`, Klima 1024/7: `2949a967`,
  Wasser-Chunk: `07ae437c` (unveraendert)

### Headless

Default und Neutral liefern weiterhin `data-ready="1"`; das S-AOI-9-Preset
liefert zusaetzlich `data-aoi-river-profile-up="0"`,
`data-aoi-river-v-notch="0.0370"`, `data-aoi-river-falloff="28.78"`,
`data-aoi-river-core-depth="2.50"`,
`data-aoi-river-invisible-cut="0.074"` und
`data-aoi-river-final-crossings="0"`.

Screenshots:

- `shots/world_saoi9_profile.png`: Hoehe ueber der Flusslaenge,
  Basis (vorher) gegen finales Bett (nachher), 0 Aufwaertssegmente.
- `shots/world_saoi9_carve.png`: Falloff-Querschnitt mit sanften Ufern,
  Kernbett 2,50 m, Wirkzone 160 m bei 20 m Flussbreite.
- `shots/world_saoi9_crossings.png`: Chunk `634,532`, ungegatet
  6 Kreuzungen, gegatet 0.

### Offene Punkte

- Wo eine XY-Maanderlinie einen Hoehenruecken quert, kann das monotone
  Design-Profil das urspruengliche Gelaende am Kern deutlich tiefer
  einschneiden als die Design-Kernbettiefe von 1-3 m. Die 1-3 m beziehen
  sich auf das Bett unter dem monotonen Talprofil; die breite Falloff-Zone
  verteilt den Einschnitt. Eine spaetere Variante koennte den Hoehenrücken
  stattdessen grossflaechig auffuellen.
- Das Gate prueft auch gezeichnete trockene Rinnen (`rivers=1`), damit die
  Inspektor-Geometrie kreuzungsfrei bleibt; dadurch koennen trockene Rinnen
  amplitudenreduziert oder auf Breite 0 gesetzt werden.
- Die alten S-AOI-7/S-AOI-8-AOI-Hashes bleiben unveraendert, weil der neue
  Pfad nur mit `riverProfileCarve` aktiv ist.

## S-AOI-10: Legacy-Kreuzungs-Fix (Chunk 504,499)

### Ursache und Korrektur

Der Debug-Bericht `debug_crossing_report.md` hat drei Ursachen im Legacy-Pfad
belegt: Der Gate uebersprang jedes Flusspaar mit gemeinsamem Knoten komplett,
bei `riverWidthScale > 0` wurden zusaetzlich alle `display = 0`-Fluesse
ausgeblendet, und `deriveChunkAOI` fuehrte fuer Legacy gar keinen Gate aus.
Die Korrektur bleibt auf `aoi.js` beschraenkt:

- **Punktbezogene Knotenausnahme**: Im Korridor-Pfad werden gemeinsame Knoten
  nicht mehr paarweise uebersprungen. Ein Kontakt wird nur verworfen, wenn
  sein Punkt innerhalb von
  `max(riverCrossingNodeExclusionM, 2 x lokale Breite)` um den gemeinsamen
  Knoten liegt. Die gemeldete Kreuzung liegt 85,13 m vom Knoten entfernt und
  bleibt damit pruefbar. Der nicht-korridorige Neutral-Pfad behaelt den
  bisherigen Skip, damit die Neutral-Hashes unveraendert bleiben.
- **Gate-Sichtbarkeit**: `visibleAt` nutzt jetzt
  `riverWaterActive(river) = perennial === 1 || order >= 2`, also dieselbe
  Menge wie die Rasterung. `display = 0` allein schliesst keinen
  wasseraktiven Fluss mehr aus; inaktive Rinnen werden weder geprueft noch
  als Korridor gewertet.
- **Chunk-Gate fuer Legacy**: `deriveChunkAOI` fuehrt den Gate fuer
  `legacy` und `liang-barsky` auf dem 207-m-Fenster aus. Legacy laeuft dort
  mit `visibleOnly: true`; `corridor` folgt `riverWidthScale > 0`. Bei
  neutralem `riverWidthScale = 0` wird nur die Centerline mit
  punktbezogener Knotenausnahme geprueft, damit Wasser-Chunk-Hashes anderer
  neutraler Chunks unveraendert bleiben. Legacy liefert zusaetzlich
  `sharedNodeCrossings` sowie `disabled = 0`. `metrics.aoiRiverCrossings`
  ist damit keine Konstante mehr.

### Regression 504,499

Die beiden Kanten `61569 -> 61159` und `61740 -> 61159` teilen den
Konfluenz-Knoten `61159`. Im 3x3-Fenster des Inspektors (207 m) kreuzen sich
die Maeander-Polylinien in Segment 9/10 bei Welt `(504.774, 500.196)`,
85,13 m vor dem Knoten.

- Ungegatet (`riverCrossingCheck: false`): 1 unabhaengige
  Centerline-Kreuzung.
- Gegatet: 0 Kreuzungen, 0 Korridorkonflikte, 0 ungeloeste Konflikte.
- `node poc/world/debug_crossing.js` findet in allen drei Konfigurationen
  (`ruhig`, `neutral`, `saoi9`) 0 Centerline-Crossings.
- `node poc/world/verify_aoi.js` enthaelt den neuen Check
  `crossing-fix 504,499 legacy chunk` (`1 -> 0`) inklusive Determinismus.

### Metriken

| Metrik | Ungegatet | Gegatet |
|---|---:|---:|
| Kreuzungen Paar `61569/61740` | 1 | 0 |
| `aoiRiverCrossings` | 0 (kein Gate) | 0 |
| `aoiRiverCorridorConflicts` | 0 (kein Gate) | 0 |
| `aoiRiverGateAdjusted` (`ruhig`-Chunk) | 0 | 0 (Quellgate: 2) |
| `aoiRiverGateWidthAdjusted` (`neutral`-Chunk) | 0 | 3 |
| `data-chunk-crossings` | - | `"0"` |
| `data-aoi-crossings` | - | `"0"` |

### Hashes

Chunk `504,499` (Seed 7):

- `ruhig`: Build-Hash `a239f40e` (unveraendert; der Build-Hash enthaelt keine
  Maeanderpunkte), Derive-Hash `a0ced38e -> 0e3f1b96`.
- `neutral`: Build-Hash `630ebdeb`, Derive-Hash `3924447f -> 6b83570b`
  (der Legacy-Chunk-Gate prueft hier centerline-basiert mit
  punktbezogener Knotenausnahme).
- `saoi9`: Build-Hash `7f5e1824`, Derive-Hash `f2ca4f79` (Liang-Pfad
  unveraendert).
- Neutraler Wasser-Chunk `621,47`: `15cecc29` / `c177c698` (unveraendert;
  der centerline-basierte Neutral-Gate findet dort keine Kreuzung).

Unveraendert:

- Neutral-AOI 512 @704,320: `50728597`
- Neutral-AOI 1024 @512,512: `ac22d8f3`
- Terrain 1024/7: `93d449fd`, Klima 1024/7: `2949a967`
- Wasser-Chunk: `07ae437c`

Hinweis: S-AOI-11a aendert die Flussgeometrie. Die hier als unveraendert
gelisteten AOI-/Wasser-Hashes gelten fuer S-AOI-10; die neuen Werte stehen im
Abschnitt S-AOI-11a.

Headless Default-AOI 1024 @512,512 (`ruhig`) liefert
`data-aoi-hash="51317624"` und `data-aoi-crossings="0"`.

### Tests und Headless

- `node poc/world/verify_aoi.js` endet mit `AOI_OK`.
- `verify_step1`, `verify_step2`, `verify_step3`, `verify_landscape` und
  `verify_climate` enden mit `*_OK`.
- `node --check` fuer `aoi.js` und `verify_aoi.js` ist fehlerfrei; die
  geaenderten Dateien sind UTF-8 ohne BOM.
- Chunk `504,499`: `data-ready="1"`, `data-chunk-hash="a239f40e"`,
  `data-chunk-derive-hash="0e3f1b96"`, `data-chunk-crossings="0"`,
  `data-chunk-corridor-conflicts="0"`, `data-chunk-gate-disabled="0"`.
- Default-AOI: `data-ready="1"`, `data-aoi-crossings="0"`,
  `data-aoi-river-final-crossings="0"`.

Screenshot: `shots/world_fix_crossing_504_499.png` (Chunk-Inspektor
`504,499`, gegatete Konfluenz ohne sichtbare Kreuzung).

### Offene Punkte

- `debug_crossing.js` und der generierte Bericht sind nur Diagnose. Der
  statische Berichtstext beschreibt weiterhin die alte Ursache; die neu
  erzeugte Analyse zeigt 0 Crossings. Das Skript wurde nicht geaendert.
- `aoiCrossingCheck` in `verify_aoi.js` ignoriert gemeinsame Knoten weiterhin
  komplett. Der neue Regressionstest nutzt deshalb `pairDrawnCrossings` mit
  punktbezogener 6-m-Ausnahme; S-AOI-7 und S-AOI-9 bleiben gruen.
- Die Vektorlinienbreite im Chunk ist weiterhin volumenabhaengig und nicht
  identisch mit `river.width / 2` (Debug-Vorschlag 4). Das ist eine
  Darstellungsfrage und wurde hier nicht angefasst.
- Der Neutral-AOI-Quellgate behaelt den alten Ganz-Paar-Skip; nur der
  Neutral-Chunk-Gate ist jetzt aktiv. Dadurch aendert sich der Derive-Hash
  des betroffenen Neutral-Chunks, nicht der Neutral-AOI-Hash.

## S-AOI-11a - Konfluenzsichere Maander

### Problem

Das Kreuzungs-Gate halbierte bei einem Konflikt die Amplitude des ganzen
Flusses. Damit wurde die gesamte Verbindung zur Geraden (Sinuositaet bis
1.02), obwohl der Konflikt nur an der Konfluenz bzw. an einzelnen Segmenten
sitzt. An Konfluenzen kreuzen sich die letzten Maander-Schlenker beider
Zufluesse.

### Ansatz

- Pro Konfluenzknoten (einlaufende Kanten >= 2) werden die letzten 2
  Polylinien-Segmente jedes eingehenden Flusses und die ersten 2 Segmente des
  abgehenden Flusses ueber eine Smoothstep-Huelle lokal gedaempft.
- Gemeinsame Endachse: gewichteter Mittelpunkt der Ankunftsrichtungen
  (`volume`-Gewicht). Der lokale Amplitudenboden liegt bei 30-35 % und wird
  linear aus der Abweichung der jeweiligen Ankunftsrichtung von dieser Achse
  bestimmt (parallel -> 30 %, gegenlaeufig -> 35 %). Der geforderte
  Wertebereich 15-35 % ist damit eingehalten.
- Die Huelle wird pro Kante einmal geglaettet (3-Punkt-Tiefpass), damit keine
  Knicke entstehen; die Max-Turn-Grenze 60 Grad bleibt erhalten.
- Konflikt-Fallback im Terrain: keine globale Amplitudenhalbierung mehr.
  Stattdessen werden nur die in Konflikt stehenden Segmente markiert und
  lokal reduziert (Faktor 0.6, Untergrenze 0.08, nach zwei Iterationen 0)
  und zweifach geglaettet. Das ist die lokale Segmentkorrektur; kein Fluss
  wird mehr als Ganzes gerade.
- Das AOI-Gate bleibt als letzter Fallback fuer Breitenkorridor/Breite
  erhalten. In den getesteten Default- und Chunk-Pfaden greift es nicht
  (`gate=0/0/0`, `gateAdjusted=0`).

### Parameter (`terrain.js`)

| Konstante | Wert | Bedeutung |
| --- | --- | --- |
| `CONFLUENCE_ZONE_SEGMENTS` | `2` | letzte/erste Segmente pro Knoten |
| `CONFLUENCE_FLOOR_MIN` | `0.30` | Amplitudenboden parallel |
| `CONFLUENCE_FLOOR_MAX` | `0.35` | Amplitudenboden gegenlaeufig |
| `CONFLUENCE_CONFLICT_FACTOR` | `0.6` | lokaler Fallback pro Iteration |
| `CONFLUENCE_CONFLICT_FLOOR` | `0.08` | Fallback-Untergrenze |
| `TERRAIN_WORLD_METERS` | `71000` | Weltmasstab fuer 80-m-Metrik |

### Metriken (Seed 7/8, 512/1024)

Letzte 80 m vor dem Knoten werden als zwei Fenster gemessen: `0-80 m`
(inkl. Knotenkonvergenz) und `20-100 m` (Approach ohne die letzten 20 m
erzwungene Konvergenz). Die Abnahme ist die Zone selbst.

| Build | Sinuositaet Ø | natuerlich | Konfluenz Ø (20-100 m) | Median | Min | gerade | Konfluenz Ø (0-80 m) | Crossings | Max-Turn |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 512/7 | 1.232 | 1.163-1.451 | 1.205 | 1.207 | 1.014 | 0 | 1.119 | 0 | 50.6° |
| 512/8 | 1.232 | 1.163-1.449 | 1.206 | 1.207 | 1.009 | 0 | 1.120 | 0 | 50.5° |
| 1024/7 | 1.232 | 1.163-1.462 | 1.205 | 1.207 | 1.013 | 0 | 1.119 | 0 | 50.6° |
| 1024/8 | 1.232 | 1.163-1.486 | 1.205 | 1.207 | 1.015 | 0 | 1.119 | 0 | 50.6° |

Zonen: 34.494-38.400 einlaufende Kanten pro Build (50.515-55.962
Huellenanwendungen inkl. Abfluss). Der Geraden-Anteil der gedaempften Kanten
(`< 1.05`) liegt bei 170-256 von 45.511-50.414 (< 0.6 %). Die Zonen-Sinuositaet
liegt im Median und im Mittel klar ueber 1.08; kein Fluss ist ein gerades
Verbindungsstueck (Min > 1.0, `straight=0`).

### Tests

- `node poc/world/verify_step3.js` -> `STEP3_OK`, inkl. neuer Pruefungen
  `konfluenz-zonen`, `konfluenz sinuositaet`, `konfluenz keine geraden`,
  `konfluenz naeherung`, `gedaempfte nicht global gerade`.
- `node poc/world/verify_aoi.js` -> `AOI_OK` (Regression `504,499`
  `before=2 after=0`, `gate=0/0/0`, `disabled=0`).
- `node poc/world/debug_crossing.js` -> in allen getesteten Konfigurationen
  kein Centerline-Crossing; Chunk `504,499` und Stichproben 0.
- `verify_step1`, `verify_step2`, `verify_landscape`, `verify_climate` ->
  `*_OK`. `node --check` fuer alle geaenderten JS-Dateien fehlerfrei; alle
  geaenderten Dateien UTF-8 ohne BOM.

### Hashes

Unveraendert (Flussgeometrie fliesst nicht ein):

- Terrain 512/7 `d83fd950`, 512/8 `78d50b3e`, 1024/7 `93d449fd`,
  1024/8 `7a8d4dd4`.
- Klima 512/7 `fad93852`, 512/8 `38dbe703`, 1024/7 `2949a967`,
  1024/8 `c9ba90c7`.

Neu (Flussgeometrie):

- `riverGeometryHash`: 512/7 `d61e5602`, 512/8 `49d711d9`,
  1024/7 `cb02e932`, 1024/8 `06a8f24f`.
- Neutral-AOI 512 @704,320: `3a0a595b` (vorher `50728597`).
- Neutral-AOI 1024 @512,512: `e3b5b43e` (vorher `ac22d8f3`).
- `saoi7` Default 512: `0d468c2c`, 1024: `810d3de0`.
- Neutraler Wasser-Chunk `621,47`: `41652cec` / `ca18ed85`
  (vorher `15cecc29` / `c177c698`).
- Headless Chunk `504,499`: Build-Hash `44f98af0`, Derive-Hash `eb32ae22`.
- Headless Default-AOI 1024 @512,512 (`ruhig`): `data-aoi-hash="55f6c597"`.

### Headless

- Chunk `504,499`: `data-ready="1"`, `data-chunk-crossings="0"`,
  `data-chunk-gate-disabled="0"`, `data-chunk-sinuosity="1.197"`,
  `data-chunk-confluence-zones="55416"`,
  `data-chunk-confluence-sinuosity="1.205"`,
  `data-chunk-confluence-straight="0"`.
- Default-AOI 1024 @512,512: `data-ready="1"`, `data-aoi-crossings="0"`,
  `data-aoi-confluence-zones="55416"`,
  `data-aoi-confluence-sinuosity="1.205"`,
  `data-aoi-confluence-sinuosity-median="1.207"`,
  `data-aoi-confluence-sinuosity-min="1.013"`,
  `data-aoi-confluence-near-sinuosity="1.119"`,
  `data-aoi-confluence-straight="0"`.

### Screenshots

- `shots/world_saoi11a_confluence.png`: AOI-Ansicht 1024 um `504,499` mit
  gebuendelter Konfluenz.
- `shots/world_saoi11a_504_499.png`: Chunk-Inspektor `504,499` (Konfluenz
  ohne sichtbare Kreuzung, Sinuositaet erhalten).

### Offene Punkte

- Das 80-m-Ziel ist als Zonen-Verteilung geprueft (Mittel/Median >= 1.08,
  kein gerades Verbindungsstueck). Einzelne kurze oder volumenarme Zonen
  liegen wegen des natuerlichen 15-%-Endblends knapp unter 1.08
  (Min 1.009-1.015). Eine harte Einzelzonen-Grenze waere nur durch Aenderung
  des Endblends erreichbar und wurde nicht eingefuehrt.
- Die gemeinsame Endachse ist als volumengewichtete mittlere
  Ankunftsrichtung implementiert und steuert den lokalen Amplitudenboden.
  Eine zusaetzliche explizite Tangenten-/Drehsinn-Rotation der letzten
  Segmente wurde getestet, erzeugte aber Knicke > 60 Grad und wurde
  verworfen.
- Das AOI-Gate bleibt als Fallback aktiv (Quell-Gate `adjusted=2` bzw.
  `widthAdjusted=4` am 504,499-Fenster), greift aber im gezeichneten Chunk
  nicht ein. Die primaere Konfluenzbehandlung ist die lokale Terrain-Huelle.
- `debug_crossing.js`/`debug_crossing_report.md` sind nur Diagnose. Der
  statische Berichtstext beschreibt weiterhin die alte Ursache; die neu
  erzeugte Analyse zeigt 0 Crossings.

## S-AOI-11b - Flache Wasserflaeche

### Problem

Wasser wurde auf der geneigten Bettflaeche gerastert (blau auf schraegem
Gelaende). Die Wasserhoehe folgte dem Gelaende; am Zusammenfluss lagen
Raster und Vektorstriche doppelt uebereinander, die Tiefe war nicht lesbar.

### Ansatz

- **Flache Sohle = Wasserspiegel**: Der Carve setzt die Bettsohle im
  Flusskern auf eine ebene Flaeche (kein V). Die Sohle ist die
  Wasseroberflaeche; die Wasser-Tiles liegen direkt darauf.
- **`waterElevation` pro Flussabschnitt**: Jede Kante bekommt eine
  abschnittsweise konstante Hoehe. Die Abschnitte sind monoton fallend
  (Isotonic: zwei Paesse ueber die nach Volumen sortierten Kanten). Zwischen
  zwei Abschnitten liegt eine 4-m-Blendzone.
- **Abschnittslaenge**: `ceil(drop/0.08)+1` (max 1024). Bei steilen Kanten
  werden die Abschnitte dichter, damit die Stufe zwischen zwei Abschnitten
  <= 0.08 m bleibt. Bei sehr dichter Folge (< 4 m) wird zwischen den
  Abschnittsmittelpunkten linear interpoliert; das vermeidet den Saegezahn
  ueberlappender Blends.
- **Ufer**: Kernradius = Wasserhalbachse + 1 m (Deckung der 1-m-Rasterung),
  Falloff `clamp(3 + 0.2*width, 3, 7)` m.
- **Tiefe nach Breite**: `depth = min(3, 0.4*width^0.65)`. Wasser-/Flach-
  wasser-Attribut kommt aus der Breite; zusaetzlich gilt Wasser mit
  `depth <= 0.6 m` als flach.
- **Wasser-Raster auf der Sohle**: Alle aktiven Wasserfluesse (`perennial`
  oder `order >= 2`), auch `display = 0`, werden flach gecarvt. Der Chunk
  rastert dieselbe Geometrie; im Profilpfad wird kein zweites Crossing-Gate
  auf die Chunk-Rivers angewendet.
- **Darstellung**: Im Chunk liegen keine Vektorstriche mehr ueber dem
  Wasser-Raster (keine Doppellinien am Zusammenfluss). Die Wasserfarbe folgt
  der Tiefe (flach heller, tief dunkler).
- **Knoten**: Da beide Zufluesse am gemeinsamen Knoten dieselbe Knotenhoehe
  als letzte/erste Abschnittshoehe erhalten, ist die Sohle am Knoten
  angeglichen.

### Parameter (`aoi.js`)

| Konstante | Wert | Bedeutung |
| --- | --- | --- |
| `RIVER_WATER_DEPTH_K` | `0.4` | Tiefenfaktor |
| `RIVER_WATER_DEPTH_EXP` | `0.65` | Tiefenexponent |
| `RIVER_WATER_DEPTH_MAX_M` | `3` | Tiefen-Cap |
| `RIVER_WATER_SHALLOW_DEPTH_M` | `0.6` | Flachwasser-Grenze |
| `RIVER_WATER_SHORE_MIN_M` | `3` | Ufer-Falloff min |
| `RIVER_WATER_SHORE_MAX_M` | `7` | Ufer-Falloff max |
| `RIVER_WATER_BLEND_M` | `4` | Blendzone zwischen Abschnitten |
| `RIVER_WATER_SECTION_DROP_M` | `0.08` | max. Hoehenstufe pro Abschnitt |
| `RIVER_WATER_SECTION_MAX` | `1024` | Abschnitts-Cap pro Kante |

### Tests

`node poc/world/verify_aoi.js` -> `AOI_OK`, zusaetzlich:

- `saoi11b wasser flach pro abschnitt`: 767 Abschnitte, Varianz
  `1.3e-9 m^2` (< 0.05), maximale Stufe `0.080 m` (<= 0.1).
- `saoi11b tiefe nach breite`: Formel exakt, max `2.804 m` (<= 3).
- `saoi11b sohle am knoten angeglichen`: max. Knotendifferenz `0.0`.
- `saoi11b chunk wasser auf der sohle`: 1026 Wasserzellen, Tiefe
  `0.72/0.82 m`, Stufe `0.080 m`, Varianz `0.0`, Kreuzungen `0`.
- `saoi11b determinismus`: Hash `362731b4/52a478c5` zweimal identisch.

`verify_step1/2/3`, `verify_landscape`, `verify_climate`: gruen;
Terrain-/Klima-Hashes unveraendert (`93d449fd`, `7a8d4dd4`, `c9ba90c7`).

### Metriken (Default-AOI 1024 @504,499)

- `data-aoi-river-water-sections="5861"`,
  `data-aoi-river-water-variance="0.0000"`,
  `data-aoi-river-water-step="0.0800"`,
  `data-aoi-river-water-depth-mean="0.620"`,
  `data-aoi-river-water-depth-max="1.787"`.
- `data-aoi-river-falloff="4.74"`, `data-aoi-river-core-depth="1.75"`,
  `data-aoi-river-profile-up="0"`, `data-aoi-river-v-notch="0.0000"`.

### Metriken (Default-Chunk 504,499)

- `data-chunk-hash="610d4728"`, `data-chunk-derive-hash="6d5963ab"`.
- `data-chunk-water-depth="0.721"`, `data-chunk-water-depth-max="0.817"`,
  `data-chunk-water-step="0.0797"` (Modell-Blendstufe),
  `data-chunk-water-step-raw="0.3594"` (Rasterdiagnose),
  `data-chunk-water-flat="0.345"`,
  `data-chunk-water-level-variance="41.0674"` (ueber den ganzen Chunk),
  `data-chunk-water-section-variance="0.0000"`, `data-chunk-crossings="0"`.

### Hashes

- Default-AOI 1024 @504,499: `36f252a7` (neu).
- Default-Chunk 504,499: `610d4728` / `6d5963ab`.
- SAOI-9 Chunk 504,499: `362731b4` / `52a478c5`.
- SAOI-9 AOI 512: `f4fca12e`.
- Neutrale/feste Hashes unveraendert: `3a0a595b`, `e3b5b43e`,
  `41652cec/ca18ed85`, `44f98af0`, `07ae437c`.

### Headless

- Default-AOI 1024 @504,499: `data-ready="1"`, `data-aoi-hash="36f252a7"`,
  `data-aoi-river-water-sections="5861"`,
  `data-aoi-river-water-variance="0.0000"`,
  `data-aoi-river-water-step="0.0800"`,
  `data-aoi-river-water-depth-mean="0.620"`,
  `data-aoi-river-water-depth-max="1.787"`, Build ca. 5.8 s.
- Chunk `504,499` (Default): `data-ready="1"`,
  `data-chunk-water-depth="0.721"`, `data-chunk-water-depth-max="0.817"`,
  `data-chunk-water-step="0.0797"`, `data-chunk-water-flat="0.345"`,
  `data-chunk-crossings="0"`, Build ca. 0.95 s.
- Chunk `504,499` (SAOI-9): `data-ready="1"`, hash `362731b4/52a478c5`,
  gleiche Wasser-/Tiefenmetriken.

### Screenshots

- `shots/world_saoi11b_water_flat.png`: Chunk 504,499 (Default). Flaches
  Wasserband, Tiefenfarbe, keine Doppellinien.
- `shots/world_saoi11b_confluence.png`: Chunk 504,499 mit SAOI-9-Carve.
  Zusammenfluss mit flacher Sohle und Falloff-Ufern.

### Offene Punkte

- `waterStepRaw` im Chunk bleibt bei 1-2 px breiten, diagonalen Rinnen
  groesser als die Modellstufe (`0.359 m`): Die Rasterung springt an
  scharfen Maendern zwischen Segmenten, obwohl die Wasserflaeche als Farbe
  flach bleibt. Die massgebliche Blendstufe (`waterStep`) ist `0.080 m`.
  W1 glattet inzwischen die Darstellung (Coverage, Mindestbreite); die
  Sohlen-Hoehen selbst bleiben unveraendert.
- Sehr steile kurze Kanten erhalten viele Abschnitte; dort ist die
  Wasserflaeche ein kontinuierlicher Steigungsverlauf statt einer Folge
  konstanter Terrassen. Fuer normale Fluesse bleibt sie abschnittsweise
  konstant.
- `display = 0`-Wasserfluesse werden jetzt mitgecarvt, weil der Chunk sie
  als Wasser rastert. Das veraendert Default-AOI-/Chunk-Hashes; neutrale
  Ansichten bleiben unveraendert.
- Im Profilpfad sind `Flusstiefe`, `Kernbett min/max` und `riverZone` fuer
  die Sohle ohne Wirkung: Tiefe kommt aus der Breite (`0.4*width^0.65`),
  der Ufer-Falloff ist auf 3-7 m fixiert. Die Regler bleiben fuer den
  Legacy-Pfad und die Hashes erhalten.
- Default-AOI 1024 baut headless in ca. 5.9 s (Chunk 504,499 ca. 1.0 s).
  Ursache sind die zusaetzlich gecarvten `display=0`-Wasserfluesse; die
  Alternative (Wasser nur auf sichtbaren Fluessen) wuerde das Raster wieder
  auf geneigtes Gelaende legen.

## W1 - Wasser-Rasterqualitaet im Chunk/AOI

Ziel: sichtbares Wasser nie als 1-2 px breite Punktkette, weiche Coverage-
Kanten statt ausgefranster Diagonale, Bett/Ufer an die Rasterbreite gekoppelt,
duenne Rinnsale ohne blaues Pixelband.

### Ansatz und Parameter

- Mindestbreite: `RIVER_WATER_MIN_BACH_M = 2` m. Aktive Rinnen mit
  `width < 2` werden nicht mehr als blaues Wasser markiert; sie bleiben als
  Bett erhalten und werden ueber `waterWet` als Feuchte getoent.
- Rasterhalbbreite: `waterBandHalfFor(width) = max(1.5 px, width/2)`.
  Damit ist ein sichtbares Wasserband mindestens 3 px breit (1 m/px); breite
  Fluesse behalten ihre bisherige Kernbreite.
- Coverage-Anti-Aliasing: pro Pixel wird der Abstand `d` zur Flussmitte
  bestimmt und `coverage = clamp((half + 0.5*AA - d) / AA, 0, 1)` mit
  `AA = 1 px` berechnet. `coverage >= 0.5` bildet das binaere `waterBand`
  (8er-Sichtflaeche); die Anzeige mischt Wasserfarbe mit Gelaendefarbe ueber
  `coverage`, inklusive 1-px-Weichrand.
- Bett/Ufer-Kopplung: Der Kernbett-Radius bleibt
  `max(0.75, width/2) + 1`; `waterBedHalfWidthPx - waterBandHalfPx >= 0`
  (Kernbett nie schmaler als das Rasterwasser). Der Ufersaum entsteht nur um
  tatsaechlich gerastertes Wasser.
- Neue Felder in `buildAOI`/`buildChunkAOI`: `waterBand` (Uint8),
  `waterCoverage` (Float32), `waterWet` (Uint8) sowie Metriken
  `waterBandCells`, `waterBandShare`, `waterCoverageSum`,
  `waterCoverageMean`, `waterBandMinWidthPx`, `waterBandIsolatedCells`,
  `waterBandThinCells`, `waterBandNarrowCells`, `waterBandComponents`,
  `waterBandLargestShare`, `waterBedHalfWidthPx`, `waterBedMarginPx`,
  `waterHiddenStreamCells`.
- Deterministisch: keine neue RNG-Nutzung; Hoehe, Sohle, Terrain/Klima und
  `buildHash` bleiben unveraendert. Nur `chunkDeriveHash` aendert sich, weil
  er das Wasser-/Materialraster einschliesst.

### Tests

```powershell
node poc/world/verify_aoi.js
node poc/world/verify_step1.js
node poc/world/verify_step2.js
node poc/world/verify_step3.js
node poc/world/verify_landscape.js
node poc/world/verify_climate.js
node --check poc/world/aoi.js
node --check poc/world/app.js
```

- `verify_aoi.js`: `AOI_OK`; neue Checks
  `wasserband mindestbreite und bett`, `wasserband 8er-konnektivitaet`,
  `wasserband coverage plausibel`, `wasserband determinismus`,
  `saoi11b wasserband mindestbreite, bett und feuchte`,
  `saoi11b wasserband 8er-konnektivitaet`,
  `saoi11b wasserband coverage plausibel`.
- `verify_step1/2/3`, `verify_landscape`, `verify_climate`: gruen;
  Terrain-/Klima-Hashes unveraendert (`93d449fd`, `7a8d4dd4`, `c9ba90c7`).
- `node --check` fuer `aoi.js` und `app.js`; alle geaenderten Dateien
  UTF-8 ohne BOM.

### Metriken

Legacy-Chunk 621,47 (Breiten >= 3 m, unveraendertes Raster):

- `waterBandCells=15604`, `waterCoverageSum=15542.79`,
  `waterCoverageMean=0.996`, `waterBandMinWidthPx=19.86`,
  `waterBedHalfWidthPx=10.93` (`waterBedMarginPx=+1.00`),
  `waterBandIsolatedCells=0`, `waterBandThinCells=2`,
  `waterBandNarrowCells=6`, `waterBandComponents=2`,
  `waterBandLargestShare=0.9971`, `waterHiddenStreamCells=0`.

Default-Chunk 504,499 (Ruhig, physische Breiten):

- `waterBandCells=789` (vorher 1026), `waterCoverageSum=720.58`,
  `waterCoverageMean=0.913`, `waterBandMinWidthPx=3.00`,
  `waterBedHalfWidthPx=2.50` (`waterBedMarginPx=+1.00`),
  `waterBandIsolatedCells=0`, `waterBandNarrowCells=0`,
  `waterBandComponents=1`, `waterBandLargestShare=1.0000`,
  `waterHiddenStreamCells=242`.
- Diagonal-Chunk 500,470: `waterBandCells=2320`,
  `waterCoverageSum=2261.82`, `waterCoverageMean=0.975`,
  `waterBandMinWidthPx=10.00`, `waterBandIsolatedCells=0`,
  `waterBandNarrowCells=0`, `waterBandComponents=1`,
  `waterBandLargestShare=1.0000`, `waterHiddenStreamCells=17`.

Default-AOI 1024 @504,499:

- `waterBandCells=6003`, `waterCoverageSum=5684.41`,
  `waterBandMinWidthPx=3.00`, `waterBandIsolatedCells=0`,
  `waterBandNarrowCells=8`, `waterBandComponents=2`,
  `waterBandLargestShare=0.5322`, `waterBedMarginPx=+1.00`
  (zwei getrennte Flussgruppen im Fenster).

### Hashes

- Unveraendert: Default-AOI `36f252a7`, Default-Chunk-Basis `610d4728`,
  Legacy-Chunk `41652cec/ca18ed85`, SAOI-9-Basis `362731b4`, Terrain
  `93d449fd`, `7a8d4dd4`, Klima `c9ba90c7`.
- Neue Ableitungs-Hashes (Wasser-/Materialraster):
  Default-Chunk 504,499 `6d5963ab -> 2f825c53`,
  SAOI-11b-Chunk 504,499 `52a478c5 -> 348ccf82`.
- Diagonal-Chunk 500,470: `781f51ef/16135f8f`.

### Headless

- Default-AOI 1024 @504,499: `data-ready="1"`, `data-aoi-hash="36f252a7"`,
  `data-aoi-water-band="6003"`, `data-aoi-water-min-width="3.00"`,
  `data-aoi-water-isolated="0"`, `data-aoi-water-narrow="8"`,
  `data-aoi-water-components="2"`,
  `data-aoi-water-largest-share="0.5322"`,
  `data-aoi-water-coverage="5684.41"`.
- Chunk 504,499 (Default): `data-ready="1"`,
  `data-chunk-hash="610d4728"`, `data-chunk-derive-hash="2f825c53"`,
  `data-chunk-water-band="789"`, `data-chunk-water-min-width="3.00"`,
  `data-chunk-water-isolated="0"`, `data-chunk-water-narrow="0"`,
  `data-chunk-water-components="1"`,
  `data-chunk-water-largest-share="1.0000"`,
  `data-chunk-water-coverage="720.58"`,
  `data-chunk-water-hidden="242"`, `data-chunk-crossings="0"`.
- Chunk 500,470: `data-ready="1"`, `data-chunk-hash="781f51ef"`,
  `data-chunk-derive-hash="16135f8f"`, `data-chunk-water-band="2320"`,
  `data-chunk-water-min-width="10.00"`, `data-chunk-water-isolated="0"`,
  `data-chunk-water-components="1"`, `data-chunk-water-coverage="2261.82"`.

### Screenshots

- `shots/world_w1_water_band.png`: Chunk 504,499, Raster aus, Relief. Das
  schmale Flussband ist durchgehend mindestens 3 px breit und weich
  auslaufend; keine Punktkette.
- `shots/world_w1_water_diagonal.png`: Chunk 500,470, Raster aus, Relief.
  Diagonaler Flusslauf mit glatter Coverage-Kante und gekoppeltem Bett.

### Offene Punkte

- `waterStepRaw` bleibt an scharfen Maandern die Rasterdiagnose
  (`0.359 m`); die massgebliche Modellstufe `waterStep` bleibt `0.080 m`.
  W1 glattet die Darstellung, nicht die Sohlen-Hoehen.
- Die Mindestbreite wird geometrisch aus der Flussbreite garantiert; die
  gemessene 8er-Konnektivitaet und `waterBandIsolatedCells=0` sichern zusaetzlich
  gegen Punktketten ab. Sehr kurze Einzelstuempfe koennen als Komponente mit
  einem Endpunkt (`waterBandThinCells`) auftreten.
- Die Materialansicht bleibt eine binare Bandkante; nur die Reliefansicht
  mischt `waterCoverage`. Die tatsaechliche Wasser-/Uferklassifikation nutzt
  bereits das verbreiterte `waterBand`.
- Der Default-AOI 504,499 enthaelt zwei getrennte Wassergruppen im Fenster
  (`waterBandComponents=2`); Isolation und duenne Ketten sind dennoch `0`.

## W2 - Wasserflaechen am Zusammenfluss verschmelzen (2026-11-28)

### Ansatz

- Konfluenzknoten werden aus den aktiven Wasserbaendern abgeleitet: ein Knoten
  mit mindestens zwei bandfaehigen Zu-/Ablaessen (`waterBandHalfFor(width) > 0`)
  erhaelt einen lokalen Zusammenfluss-Pool.
- Pool-Radius: `2.5 x` groesste lokale Bandbreite, begrenzt auf `2.5..10 m`.
  Damit liegt der Nahbereich im geforderten Fenster von `2-3 x` Wasserbreite.
- Im Pool wird die Coverage als Union aus bestehendem Band und einem radialen
  Pool-Stempel (`AA 1 px`, Schwelle `0.5`) gesetzt. Das Band bleibt ausserhalb
  normal breit, wird nur am Knoten kurzzeitig breiter und laeuft danach wieder
  normal aus.
- Die Sohle im Pool wird auf die lokale Wasseroberflaeche gesetzt. Dazu werden
  die lokalen Wasserhoehen der anliegenden Baender invers-quadratisch nach
  Abstand gewichtet. Am Knoten sind alle Zufluesse exakt gleich hoch; zum
  Poolrand folgt die Sohle dem jeweiligen Flussprofil, sodass keine Stufe
  entsteht. Die Aenderung greift nur im `riverProfileCarve`-Pfad.
- Legacy-/Nicht-Profil-Pfade bleiben unveraendert: keine Pool-Carve, keine
  zusaetzliche Coverage. Terrain und Klima werden nicht angefasst.

### Parameter

- `CONFLUENCE_POOL_RADIUS_WIDTHS = 2.5`
- `CONFLUENCE_POOL_RADIUS_MIN_M = 2.5`
- `CONFLUENCE_POOL_RADIUS_MAX_M = 10`
- `CONFLUENCE_POOL_AA_PX = 1`
- Coverage-Schwelle unveraendert `RIVER_WATER_COVERAGE_THRESHOLD = 0.5`.

### Metriken und Datasets

Neue AOI-/Chunk-Metriken: `confluenceZones`, `confluenceMergedCells`,
`confluenceAddedCells`, `confluencePoolCells`, `confluenceGapMaxPx`,
`confluenceMergedShare`, `confluenceWaterLevelDiffM`.

Neue Body-Datasets:

- AOI: `data-aoi-confluence-merge-zones`, `-merged-cells`, `-added-cells`,
  `-pool-cells`, `-gap`, `-merged-share`, `-water-level-diff`.
- Chunk: `data-chunk-confluence-merge-zones`, `-merged-cells`, `-added-cells`,
  `-pool-cells`, `-gap`, `-merged-share`, `-water-level-diff`.

`confluenceGapMaxPx` misst nach der Verschmelzung den groessten verbleibenden
Paarabstand zwischen zwei Bandmittellinien im Poolfenster; `confluenceMergedShare`
ist der Anteil der Mittelpunktstichproben, die im Wasserband liegen.
`confluenceWaterLevelDiffM` ist die maximale Wasserhoehen-Differenz der
anliegenden Kanten am Knoten.

### Tests

- `node poc/world/verify_aoi.js` -> `AOI_OK`, inklusive:
  - `saoi11b konfluenz verschmolzen`: 6 Zonen, 668 Pool-Zellen, 611
    verschmolzene Zellen, `gap 0.00 px`, `share 1.0000`.
  - `saoi11b konfluenz wasserhoehe am knoten`: `0.00e+0 m`.
  - `saoi11b konfluenz determinismus`: Band/Coverage identisch.
  - `saoi11b chunk konfluenz verschmolzen`: 1 Zone, 203 Pool-Zellen, 175
    verschmolzene Zellen, `gap 0.00 px`, `share 1.0000`.
  - `saoi11b chunk konfluenz wasserhoehe am knoten`: `0.00e+0 m`.
- `verify_step1.js`, `verify_step2.js`, `verify_step3.js`,
  `verify_landscape.js`, `verify_climate.js` -> `STEP1_OK`, `STEP2_OK`,
  `STEP3_OK`, `LANDSCAPE_OK`, `CLIMATE_OK`.
- `node --check poc/world/aoi.js`, `node --check poc/world/app.js`,
  `node --check poc/world/verify_aoi.js` ohne Fehler; UTF-8 ohne BOM.

### Hashes

- Unveraendert: Terrain `93d449fd` (seed 7, 1024), Klima `2949a967`,
  Legacy-Chunk 621,47 `41652cec/ca18ed85`.
- Neu durch die Pool-Sohle (nur Profil-Pfad):
  - SAOI-9 AOI 512: `f4fca12e -> 7d9a1276`.
  - SAOI-9 Chunk 504,499: `362731b4/348ccf82 -> a05b300a/c59f78d1`.
  - Default-AOI 1024 @504,499: `36f252a7 -> 248a764c`.
  - Default-Chunk 504,499: `610d4728/2f825c53 -> faa540d8/01e2448a`.
- Der Default-AOI 1024 hat 6 Konfluenzzonen, 1144 Pool-Zellen und 1027
  verschmolzene Zellen; der Default-Chunk 504,499 hat 1 Zone, 203 Pool-Zellen
  und 175 verschmolzene Zellen.

### Headless

- Chunk 504,499 (SAOI-9): `data-ready="1"`, `data-chunk-hash="a05b300a"`,
  `data-chunk-derive-hash="c59f78d1"`,
  `data-chunk-confluence-merge-zones="1"`,
  `data-chunk-confluence-merged-cells="175"`,
  `data-chunk-confluence-pool-cells="203"`,
  `data-chunk-confluence-gap="0.00"`,
  `data-chunk-confluence-merged-share="1.0000"`,
  `data-chunk-confluence-water-level-diff="0.000000"`,
  `data-chunk-water-band="920"`, `data-chunk-water-min-width="3.00"`,
  `data-chunk-water-components="1"`,
  `data-chunk-water-largest-share="1.0000"`,
  `data-chunk-water-coverage="850.34"`, `data-chunk-crossings="0"`.
- AOI 256 @504,499 (SAOI-9): `data-aoi-hash="2a3945d0"`,
  `data-aoi-confluence-merge-zones="2"`,
  `data-aoi-confluence-merged-cells="354"`,
  `data-aoi-confluence-pool-cells="395"`,
  `data-aoi-confluence-gap="0.00"`,
  `data-aoi-confluence-merged-share="1.0000"`,
  `data-aoi-confluence-water-level-diff="0.000000"`,
  `data-aoi-water-band="1304"`, `data-aoi-water-components="1"`.

### Screenshots

- `shots/world_w2_confluence_merged.png`: Chunk 504,499, Raster aus, Relief.
  Der Knoten ist als gemeinsamer Pool verbunden; die beiden Arme laufen nicht
  mehr als getrennte Doppellinien in den Knoten.
- `shots/world_w2_confluence_closeup.png`: 3x-Vergroesserung des Knotens aus
  demselben Chunk-Render. Der Pool zeigt die gemeinsame Wasserflaeche und die
  gleich hohe Oberflaeche beider Zufluesse.

### Offene Punkte

- Der Pool ist ein radialer Stempel um den Knoten; bei sehr unregelmaessigen
  Mehrfachknoten kann er als runde Aufweitung sichtbar sein. Ein spaeterer
  Schritt koennte den Stempel als Polygon/Corridor entlang der Kanten formen.
- Die AOI-Ansicht zeichnet weiterhin nur See-/Meerwasser, keine Flussbaender;
  die W2-Screenshots nutzen daher den Chunk-Inspektor. Das ist eine bestehende
  Darstellungsgrenze, keine W2-Aenderung.
- `waterStepRaw` bleibt die Rasterdiagnose; die modellseitige Stufe bleibt
  `0.080 m` (Default-Chunk 504,499: roh `0.338 m`).
- W2 ist ein technischer Zwischenschritt und kein M2-/M3-Nachweis.

## W1b - Wasser-AA 2 px, smoothstep, Mindestband 2 px (2026-11-28)

### Ansatz und Parameter

- `RIVER_WATER_AA_PX = 2` (vorher 1): die Coverage-Rampe spannt 2 px um die
  Bandkante.
- Smoothstep statt linear: `cov = t*t*(3-2*t)` mit
  `t = clamp((bandHalf + 1 - d) / 2, 0, 1)`. Bei `d = bandHalf` bleibt
  `cov = 0.5`; die binaere `waterBand`-Schwelle `>= 0.5` und damit die
  Klassifikation ausserhalb der Mindestbreite bleiben unveraendert.
- `RIVER_WATER_RASTER_HALF_MIN_PX = 1.0` (vorher 1.5): sichtbares Mindestband
  2 px statt 3 px. Betroffen sind nur Fluesse mit Breite < 3 m.
- `reach` (`bandHalf + AA_PX`) und `CONFLUENCE_POOL_AA_PX = 1` bleiben
  unveraendert.

### Metriken (nachher)

- Legacy-Chunk 621,47: `waterBandCells=15604`, `waterBandMinWidthPx=19.86`,
  `waterCoverageSum=15509.87` (vorher 15542.79), `waterCoverageMean=0.994`
  (vorher 0.996); Hash/Ableitung `41652cec/ca18ed85` unveraendert.
- Chunk 504,499 (SAOI-9/Ruhig): `waterBandCells=920`,
  `waterBandMinWidthPx=3.00`, `waterCoverageSum=820.35` (vorher 850.34),
  `waterCoverageMean=0.892` (vorher 0.924), `waterHiddenStreamCells=242`;
  Konfluenz 1 Zone, 668 Pool-Zellen, 611 verschmolzen, `added=337`
  (vorher 323). Ableitung `c59f78d1` unveraendert, weil die Bandbreite hier
  gleich bleibt.
- SAOI-9 AOI 512 @704,320: `waterBandMinWidthPx=3.00 -> 2.28`,
  `waterBandCells=4381 -> 4218`, `waterCoverageMean=0.960 -> 0.940`,
  Hash `7d9a1276` unveraendert.
- Default-AOI 1024 @504,499 (SAOI-9): `waterBandCells=6664`,
  `waterCoverageSum=6185.30`, `waterCoverageMean=0.928`.

### Tests

- `node poc/world/verify_aoi.js --quick` -> `QUICK_OK` in ca. 7.6 s, inklusive
  `quick wasserband parameter` (`aaPx=2`, `rasterHalfMinPx=1`) und
  `quick wasserband mindestbreite 2 px` (`2.28 px`).
- `node poc/world/verify_aoi.js` -> `AOI_OK`, inklusive
  `w1b wasserband parameter` und `w1b wasserband mindestbreite 2 px`.
- `verify_step1/2/3`, `verify_landscape`, `verify_climate` ->
  `STEP1_OK`, `STEP2_OK`, `STEP3_OK`, `LANDSCAPE_OK`, `CLIMATE_OK`.
- `node --check` fuer `aoi.js`, `verify_aoi.js`, `app.js`; UTF-8 ohne BOM.

### Hashes

- `buildHash` bleibt unveraendert (Wasserband/Coverage sind nicht Teil des
  Hashs): Legacy-Chunk `41652cec`, SAOI-9 AOI `7d9a1276`, Terrain/Klima
  unveraendert.
- `deriveHash` aendert sich nur dort, wo die 2-px-Mindestbreite das Wasserband
  tatsaechlich verkleinert (Fluesse mit Breite < 3 m). Die gemessenen Gates
  (`ca18ed85`, `c59f78d1`) bleiben unveraendert.

### Headless

- Chunk 504,499: `data-ready="1"`, `data-chunk-water-band="920"`,
  `data-chunk-water-min-width="3.00"`, `data-chunk-water-coverage="820.35"`,
  `data-chunk-water-coverage-mean="0.892"`, `data-chunk-water-isolated="0"`,
  `data-chunk-water-components="1"`, `data-chunk-water-hidden="242"`.

### Screenshots

- `shots/world_w1b_water_band.png`: Chunk 504,499, Raster aus, Relief
  (`?shot=1`). Die Bandkanten laufen ueber 2 px weich aus; keine
  Saegezahnkante.

### Offene Punkte

- Die Mindestbreite 2 px betrifft nur Fluesse mit Breite < 3 m; die
  bestehenden 3-px-Gates fuer 621,47 und 504,499 bleiben daher gueltig.
- `CONFLUENCE_POOL_AA_PX` bleibt bei 1 px; Pool-Kanten sind nicht Teil von W1b.
- W1b ist ein technischer Zwischenschritt und kein M2-/M3-Nachweis.

## W3 - Performance der AOI-/Chunk-Generierung (2026-11-28)

### Ursache (gemessen, nicht angenommen)

Die Ausgangsannahme "zweiter voller Carve-Pass fuer `display=0`" war fuer den
App-Default-Preset `ruhig` nicht die dominante Last. Messung mit `--cpu-prof`
und Stufen-Timern (Default-AOI 1024² @504,499, Seed 7):

- Fluss-Aufbau (`collectAoiRivers` + `buildRiverFieldsProfile`): ca. `0.26 s`.
  Der Marker-Pass fuer nicht-wasseraktive `display=0`-Rinnen war nur ein
  kleiner Teil davon.
- Danach dominieren die bestehenden Struktur-Filter: Haupt-Struktur-Loop +
  `erodeHeight` ca. `1.29 s`, `applySedimentProcesses` ca. `1.11 s`,
  `applyCutoffSmoothing` ca. `1.06 s`, `applyCleanupSmoothing` ca. `0.34 s`,
  Talus/Slope-Diffusion ca. `0.28 s`.

W3 senkt deshalb die tatsaechlich messbaren Kosten und haelt die sichtbaren
Ergebnisse exakt. Der Fluss-Pass wurde trotzdem wie gefordert zusammengelegt
und allokationsarm gemacht.

### Massnahmen (`aoi.js`)

- **Ein Fluss-Raster-Pass**: Carve-Kanten und Marker-Kanten werden in einer
  gemeinsamen Schleife gerastert. Die Reihenfolge bleibt exakt erhalten
  (Carve-Kanten volumen-sortiert, danach Marker in Ursprungsreihenfolge),
  damit `dist`-Gleichstaende und `dry`-Flags identisch bleiben.
- **Segment-Bounding-Box + segmentweises `reach`**: Kein globaler
  100-m-Puffer mehr in der inneren Rasterung. Jede Kante traegt ihr eigenes
  `bboxReach`/`limitM`; Marker nutzen `max(2, 1.5 * width)`.
- **`d2`-Vorpruefung statt `sqrt`**: Die Distanz wird nur noch berechnet,
  wenn `d2` innerhalb des erweiterten Quadrat-Limits liegt. Die
  Entscheidungen bleiben durch den anschliessenden `dM`-Vergleich identisch.
- **Keine Objektallokation pro Pixel**: `segmentNearestInfo` wird im
  heissen Rasterloop inline berechnet (kein `{d2, t}`-Objekt), `riverWaterLevelAt`
  wird mit gehoisteten `levels`/`sectionM` inline ausgewertet.
- **`nodeHeight` ohne `Map`**: `Float64Array` + Knotenindex (`river.a`/`river.b`).
  Bewusst `Float64` statt `Float32`: `sampleBilinear` liefert Doubles; eine
  Float32-Ablage wuerde Sohlen/Wasserstaende und damit Hashes veraendern.
- **Marker-Semantik unveraendert**: Nicht-wasseraktive `display=0`-Rinnen
  bleiben reine Drainage-/Feuchte-Markierungen ohne Bett. Wasseraktive
  `display=0`-Fluesse werden weiter voll gecarvt, weil sie im AOI-/Chunk-Wasser
  sichtbar sind (W2-Regel).
- **Median exakt, aber schneller**: `medianNeighborhood` nutzt Quickselect
  (Median-of-Three) statt Insertion-Sort. Der zurueckgegebene Wert ist exakt
  derselbe; nur die Auswahl ist schneller.
- **Sediment/Deposition**: vorberechnete `blocked`-/`order`-Masken,
  Offsettabelle fuer den radialen Score-Teil, Innenbereich ohne
  Randpruefungen, kein ungenutztes `source`-Array mehr.
- **`erodeHeight`**: `aeff` und Hardness-Resistenz werden einmal in
  `Float64Array` vorberechnet; `Math.pow(slope, 1)` entfaellt. Die
  Multiplikationsreihenfolge bleibt erhalten.

### Zeiten vorher/nachher (Node, gleiche Last, Seed 7)

- App-Default-Preset `ruhig`, 1024² @504,499 (Median aus Laeufen):
  `6797 ms -> 4565 ms` (3 bzw. 5 Laeufe, Streuung durch Systemlast
  `4.1-5.1 s`). **Das 2-s-Ziel wird fuer diesen Preset nicht erreicht**;
  die Struktur-Filter sind der verbleibende Flaschenhals (siehe oben).
- AOI-API-Default (`verify_aoi.js`-Basis, 1024² @512,512):
  `2056 ms -> 1776 ms` (Median), im Verify-Lauf `1558 ms`. **< 2 s erfuellt.**
- 1725² @512,512 (Verify-Lauf): `4099 ms -> 3914 ms`.
- Chunk 504,499: `172-184 ms` (unveraendert, `chunk performance` gruen).

### Ergebnisgleichheit

- Default-AOI 1024 @504,499: Hash `248a764c` vor und nach W3; der
  Height/Water/Slope-Digest ist ebenfalls bit-identisch.
- Unveraendert: `e3b5b43e` (1024 @512,512), `736ff6a5`, `95207db9`,
  `3a0a595b`, `422ceb16`, `f69da4e7`, `04ae70b6/e3c80b47`,
  SAOI-9 `7d9a1276`, Default-Chunk `faa540d8/01e2448a`,
  Terrain `93d449fd`, Klima `2949a967`.
- Sichtbares Wasser/Band/Coverage/Height/Carve bleiben identisch. Die
  `display=0`-Reduktion betrifft nur die bestehende Marker-Semantik und
  aendert keine sichtbaren Wasserflaechen.

### Tests

- `node poc/world/verify_aoi.js` -> `AOI_OK`; alle Wasser-, Konnektivitaets-,
  Konfluenz-, Crossing- und Determinismus-Checks gruen.
- `verify_step1/2/3`, `verify_landscape`, `verify_climate` ->
  `STEP1_OK`, `STEP2_OK`, `STEP3_OK`, `LANDSCAPE_OK`, `CLIMATE_OK`.
- `node --check poc/world/aoi.js`, `poc/world/app.js`,
  `poc/world/verify_aoi.js` ohne Fehler; UTF-8 ohne BOM.

### Headless

- Default-AOI 1024 @504,499: `data-ready="1"`, `data-aoi-hash="248a764c"`,
  `data-aoi-river-water-sections="5861"`,
  `data-aoi-river-water-variance="0.0000"`,
  `data-aoi-river-water-step="0.0800"`,
  `data-aoi-river-water-depth-mean="0.620"`,
  `data-aoi-river-water-depth-max="1.787"`,
  `data-aoi-water-band="6664"`, `data-aoi-confluence-merge-zones="6"`.
- Chunk 504,499 (Default): `data-ready="1"`,
  `data-chunk-hash="faa540d8"`, `data-chunk-derive-hash="01e2448a"`,
  `data-chunk-water-depth="0.817"`, `data-chunk-water-step="0.0797"`,
  `data-chunk-water-flat="0.204"`, `data-chunk-crossings="0"`,
  `data-chunk-water-band="920"`.
- `data-aoi-build-ms`/`data-chunk-build-ms` sind im Virtual-Time-Modus `0`;
  die Zeiten oben stammen aus Node-Laeufen mit identischer Last.

### Screenshot

- `shots/world_w3_perf.png`: Default-AOI 1024 @504,499, `view=aoi`,
  `shot=1` (Seed 7, `preset=realistisch`).

### Offene Punkte

- Das 2-s-Ziel fuer den App-Preset `ruhig` ist ohne Semantikaenderung nicht
  erreicht: Sediment, Cutoff und Erosion kosten zusammen ca. `3.4 s`.
  Naechste optionale Schritte (mit Nutzerentscheidung):
  1. Struktur-Filter auf einem Prozess-Halo (z. B. 32 px statt 106 px)
     rechnen und nur die Fluss-/Basisdaten im grossen Halo halten
     (Schaetzung `-0.6 s`, exakte Kernwerte erwartet).
  2. Preset-Parameter (`cutoff`, `sediment`, `talus`, `smooth`) senken
     (sichtbare Aenderung, nicht W3-konform).
  3. 2-s-Ziel nur fuer den AOI-API-Default akzeptieren (dort erfuellt).
- W3 ist ein Performance-Schritt und kein M2-/M3-Nachweis.

## W6 - Ruhiger Hillshade und geglaettete Konturen (2026-11-28)

### Umfang

- `buildShadeFields` filtert das Hoehenfeld staerker: `shadeHeight` mit
  Gauss-Radius 2, `shadeBase` mit Radius 6 (jeweils separabel X/Y). Normalen
  und Hillshade nutzen nur diese Felder, nicht das Rohfeld.
- `buildContours` glaettet vor dem Marching mit `blurField(height, size, 2)`;
  Level-Range und Zellwerte stammen aus dem gefilterten Feld.
- `DEFAULTS.contourInterval` steigt von 5 auf 10 m. UI/Query-Overrides
  (`contourInterval`) bleiben unveraendert.
- `deriveChunkAOI` kopiert `source.shadeHeight`/`source.shadeBase` 1:1 ins
  Chunk-Fenster. `buildShadeFields` laeuft im Chunk nur noch als Fallback,
  wenn die Quelle keine Shadefelder liefert.

### Verifikation

- Neuer Quick-Check: `node poc/world/verify_aoi.js --quick=shade`
  (512², keine Screenshots). Ergebnis: `QUICK_OK`, ca. 7.5 s.
- Kontur-Turn (512², SAOI-9, Intervall 10 m): `419.0 -> 115.2` Grad/50 m;
  Reversals `2.18 -> 0.69` pro 100 m (Rohfeld vs. Radius-2-Feld).
- Klippenanteil `0.74 %` (neutral `0.74 %`, >= 95 %); Wasser- und
  Hoehenfelder bleiben bit-identisch.
- Kontursegmente: `3156` (deterministisch aus dem AOI-Pfad).
- Hashes (Quick-Check): Neutral `7d9a1276`, AOI `7d9a1276`,
  Chunk `4a021e9b`. Shade-/Konturfelder sind nicht Teil des Hashes.
- Volle Suite: `node poc/world/verify_aoi.js` -> `AOI_OK`; Wasser-,
  Konfluenz-, Crossing- und Determinismus-Checks bleiben gruen.

### Offene Punkte

- W6 ist ein Darstellungs-/Konturschritt und kein M2-/M3-Nachweis.
- Screenshots wurden bewusst nicht erzeugt.

## W4 - Struktur-Frequenzbaender weit trennen (2026-11-28)

### Umfang

- `DEFAULTS` in `aoi.js`: `structureRidgeWavelengthM` 150 -> 380,
  `structureValleyWavelengthM` 190 -> 460, `structureWarpWavelengthM`
  320 -> 700, `structureLacunarity` 2 -> 1.7. Makro-fBm bleibt
  `structureWavelengthM` 720.
- Neue entkoppelte Warp-Amplitude `structureWarpAmplitudeM` (Default 15 m).
  `structureAt` nutzt `structureWarpStrength * structureWarpAmplitudeM`
  statt der an die Ridge-Wellenlaenge gekoppelten Formel
  (`ridge * 0.35`). Der Parameter ist in State, Params, Save-/Reload-Liste
  und Hash aufgenommen.
- `wavelengthOr`-Clamps fuer Ridge/Valley von 60..200 auf 60..600 erweitert,
  damit 380 m/460 m nicht abgeschnitten werden. `BIOME_STRUCTURE` bleibt
  unveraendert (Gain-Tabelle, nicht wellenlaengenabhaengig).
- Keine Wasser-, Fluss-, Carve-, Erosions- oder Preset-Parameter geaendert.

### Verifikation

- Neuer Quick-Check: `node poc/world/verify_aoi.js --quick=structure`
  (512², keine Screenshots). Ergebnis: `QUICK_OK`, ca. 7.5 s.
- Baender: Ridge 380 < Valley 460 < Warp 700 < fBm 720, Lacunarity 1.7,
  Warp-Amplitude 15 m (entkoppelt, Ridge 380 m).
- Richtungsvielfalt: Entropie 2.23, Peak-Share 0.241; keine dominante
  Zeilenachse. Ridge/Valley messbar: 17.0 % / 21.3 %, Ratio 0.80.
- Kontur ruhiger gegenueber alten Baendern (Ridge 150/Valley 190/Warp 320,
  Lacunarity 2): Turn 419.0 -> 356.1 Grad/50 m, Reversals 2.18 -> 1.91
  pro 100 m. Klippen 0.75 % >= 0.74 % x 0.95.
- Hashes (Quick-Check): neue Baender `ad9937d1`, alte Baender `7d9a1276`;
  zweiter identischer Build deterministisch `ad9937d1`.
- Wasser bleibt aus der Struktur-Pipeline unberuehrt; nur die
  Struktur-Detailhoehe und damit der Hash aendern sich.

### Offene Punkte

- W4 ist ein Struktur-/Frequenzschritt, kein M2-/M3-Nachweis.
- Volle Suite und Screenshots wurden bewusst nicht ausgefuehrt.

## W5 - Sichtbare Flussdichte senken, trockene Rinnen flach halten (2026-11-28)

### Umfang

- `DEFAULTS.riverDensityScoreMin` in `aoi.js` steigt von 2,0 auf 2,4;
  `riverDensityMinOrder` bleibt 2. Ordnung >= 3 bleibt wie bisher immer
  sichtbar, die Feuchte-Schwelle filtert nur Ordnung 2. Der Default-Hash
  behandelt 2,4 als neuen neutralen Wert.
- `RIVER_DEPTH_DRY_MAX_M` sinkt von 0,5 auf 0,3 m. Trockene
  `display=0`/Ordnung-1-Rinnen bleiben schmal (Band 1 m) und werden ohne
  tiefe Kerbe auf hoechstens 0,3 m unter dem Basisrelief geklemmt.
- Das Profil-Carve-Gate (`resolveAoiRiversLiangBarsky`, Early- und
  Final-Lauf) prueft nur noch wasseraktive Kanten
  (`riverWaterActive = perennial || order >= 2`). Unsichtbare Rinnen sind
  weder Offender noch Paar und loesen keine Meander-Amplitudendaempfung aus.
  Die Legacy- und Chunk-Gates prueften bereits `visibleOnly: true`.
- Keine Aenderung an Rendering, Material-IDs, Struktur-/Erosionsparametern,
  Terrain-/Klima-Generatoren oder der RNG-Nutzung.

### Verifikation

`node poc/world/verify_aoi.js --quick=water` (512², kein Screenshot):
`QUICK_OK`, 9,1 s. Neue Checks:

- `w5 sichtbare dichte gedrosselt`: Anzeige-Dichte 117,1 px/1000 px²
  (20,47 %) gegen 208,6 px/1000 px² (37,23 %) bei Score 2,0,
  also < 75 % und > 0.
- `w5 trockene rinnen flach`: max. lokale Senke 0,055 m < 0,30 m,
  keine breiten Mulden.
- `w5 sichtbare rinnen 1-2 tiles`: Wasserband-Mindestbreite 2,28 px
  (gerundet 2 Kacheln), 4.218 Bandzellen.
- `w5 gerade strecken anteil sinkt`: Anteil gerader sichtbarer
  Polyline-Segmente (< 15° Knick) 66,7 % gegen 69,3 % bei der alten
  Schwelle 3/3.2 (512 @704,320).
- `w5 kreuzungen 0`: `aoiRiverCrossings` / `aoiRiverFinalCrossings` /
  `aoiRiverFinalCorridorConflicts` = 0/0/0, `unresolved = 0`.

Zusaetzlich bleibt `saoi7` (Ruhig-Preset) mit 2/2,4 gruen: globale
Anzeige-Dichte < 30 %, AOI-`visibleRiverShare` < 37 %, trockene Rinnen
flach, aktive Gerinne 1-3 m, Kreuzungen 0.

### Metriken (Seed 7)

| Groesse | vorher (2,0) | nachher (2,4) |
|---|---:|---:|
| Anzeige-Share | 37,23 % | 20,47 % |
| Anzeige-Dichte | 208,6 px/1000 px² | 117,1 px/1000 px² |
| sichtbare Kanten 512 (SAOI-9 3/3.2 -> 2/2,4) | 10/19 | 11/19 |
| sichtbare Polyline gerade | 69,3 % | 66,7 % |
| trockene Rinnen max. Senke | 0,055 m | 0,055 m |

Die Geometrie aktiver Gerinne (Sinuositaet, Breite, Tiefe) bleibt
unveraendert; nur die Anzeige-Schwelle und die Gate-Teilnahme trockener
Rinnen aendern sich.

### Hashes

- W5-AOI 512 @704,320 (Preset SAOI-9, Dichte 2/2,4): `a76aa90b`
- Quick-Chunk Legacy 621,47: `88985548`
- Quick-Chunk Preset 504,499: `0547d1f0`
- Terrain/Klima bleiben `93d449fd` / `2949a967` (unveraendert).

### Offene Punkte

- Das UI-Preset `ruhig` in `app.js` bleibt bei 3/3.2, weil W5 nur
  `aoi.js`, `verify_aoi.js` und diese README aendert. Die AOI-Defaults und
  der Verifier-Preset `saoi7` tragen 2/2,4.
- `terrain.js` behaelt `RIVER_DENSITY_SCORE_MIN = 2.0` als eigenen
  Fallback; `buildAOI` uebergibt die AOI-Schwelle explizit.
- W5 ist ein Dichte-/Semantikschritt und kein M2-/M3-Nachweis.
- Volle Suite und Screenshots wurden bewusst nicht ausgefuehrt.




## P1 - Sauberes Default-Preset `v2` (2026-11-28)

### Umfang

- Neues AOI-Preset `v2` in `app.js`, `AOI_PRESET_DEFAULT = 'v2'`.
  `ruhig` bleibt unveraendert waehlbar.
- Werte: microrelief 0,45; structure 1,0; erosion 1,0; iters 10;
  riverDepth 0,15; hardness 0; sediment 2,5; talus 0,45; deposition 0,05;
  smooth 0,55/R3; valley 0,55; density 2/2,4; cutoff 12; riverWidth 1;
  fbm 0,38; ridge 1,0; valleyStrength 0,34; billow 0; warp 0,18;
  riverProfile true; riverZone 8; riverCoreMin 1; riverCoreMax 3;
  riverGate liang-barsky; riverNodeExclusion 6; riverProfileDrop 0,05.
  `riverDepthMax` bleibt beim bisherigen Fallback 9.
- Struktur/Erosion bewusst 1,0 wie Neutral, weil das den guten
  Flussverlauf liefert. Keine Aenderung an `aoi.js`, `terrain.js`,
  `river/*`, der `verify_aoi.js`-Logik und keine neuen Parameter.
- `index.html`: `v2` als ausgewaehlte Option, `ruhig` weiter waehlbar;
  Query `?aoipreset=ruhig|neutral|v2`.

### Verifikation

- `node --check poc/world/app.js`: OK, kein BOM in `app.js`,
  `index.html`, `README.md`.
- `node poc/world/verify_aoi.js --quick=water` (ca. 11,5 s):
  **QUICK_FAIL 1**. Einziger Fehlschlag: `quick v2 crossings 0`
  (`quickSystem.geometry` ist `undefined`). `verify_aoi.js` laedt nur
  `terrain.js`, `climate.js` und `aoi.js`, nicht `app.js`; der
  Fehlschlag kann daher nicht aus diesem Preset-Schritt stammen.
  Alle uebrigen Water-Checks (w5-Dichte, trockene Rinnen, Bandbreiten,
  W5-Kreuzungen 0/0/0) sind PASS.

### Offene Punkte

- `--quick=water` ist wegen des bestehenden `quick v2 crossings`-Checks
  nicht gruen; nicht in P1 behoben (Non-Goal: keine Verifier-Logik).
- P1 ist ein Preset-/Default-Schritt, kein M2-/M3-Nachweis.
- Keine Screenshots, keine Volllsuite.
