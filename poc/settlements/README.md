# V4 Settlements S1a/S1b/S2 — Site-/Tier-Modell, Pläne und Tier-Configs

Neuer POC unter `poc/settlements/`. S1a liest die Welt aus `poc/world`
(90 Sites, 3 Nationen, Höhe, Fluss, Küste) und baut daraus ein eigenes
Siedlungsmodell mit 6 Tiers, Einwohnerzahlen, Primär-Identität,
garantiertem Hauptmarkt und POI-Anzahlen. S1a koppelt zusätzlich die
Site-Fläche an die Einwohnerzahl (45 m²/EW, mindestens 1,6 ha) und führt
Haushalte mit 6 EW pro Haus. S1b ergänzt lokale Top-down-Pläne für
Weiler, Dorf und Kirchdorf sowie Kleinstadt und Stadt mit prozeduralem
Wegenetz, Mauer, Markt, Höfen, Plätzen, Werkstätten, Feldern, Zäunen und
Tieren. Die Pläne wachsen mit der Site-Fläche, füllen Häuser bis zur
EW-Kapazität, erreichen 40–50 % Bebauungsdichte und legen Felder, Höfe
und Speicher ab Kleinstadt zwingend nach außen. Großstadt und Metropole
kommen in S2 als Engine-Tier-Configs hinzu; der S1b-Planer endet bei
Stadt.
`poc/world`, `poc/cityplan` und `poc/chunks` werden nur gelesen,
nicht verändert.

S2 ergänzt `tier_configs.js` als einzige Quelle für sieben Generator-Tiers
(inkl. Metropole). `generateSite` löst nur noch diese Config auf; die
S1a-Site-Liste bleibt beim 6-Tier-Modell.

## S3a UI auf Engine

`plan.html` rendert den Plan jetzt aus
`SETTLEMENT_ENGINE.generateSite({ tierKey }, site, seed)` statt aus dem
Legacy-Planer `WORLD_PLANS.buildPlan`. `plan_main.js` enthält nur einen
Adapter der Engine-Ausgabe auf das Format von `plan_render.js`: Tiles,
POIs, Tore, Mauer, Häuser/Plots, Straßen, Anschlüsse, Zentrum und
Engine-Metriken werden übernommen; der Hash ist `contentHash`. Es gibt
weiterhin genau einen Planer; `plan.js` bleibt unverändert und liefert
der UI nur noch die `TILE`-Konstanten.

- Tier-Auswahl: alle sieben Engine-Keys (`weiler` bis `metropole`).
- Site-Liste: S1a-Sites mit gleichem Site-Tier; Metropole hat keinen
  eigenen Site und nutzt den größten S1a-Site (Großstadt). Panel und
  Meta-Zeile kennzeichnen das als „Metropole-Config auf größtem Site“.
- Panel zeigt Site-Tier (S1a) und Engine-Tier getrennt, dazu
  Engine-Metriken für Häuser, Plots, Werkstätten, Tore und POIs.
- Selbsttest: S1a-Test bleibt; statt `WORLD_PLANS.selfTest` prüft die UI
  alle sieben Tiers (Häuser > 0, Mauer/Markt/Kathedrale passend zur
  Config, zweiter Build mit identischem `contentHash`) plus Canvas.
- Noch nicht in der Engine und damit in der UI leer: Höfe, Felder,
  Höhen-/Fluss-Overlay und die zugehörigen S1b-Statistiken. Sie folgen
  in S4; der Plan bleibt bis dahin ein ehrlicher Engine-Plan.
- `engine.ports` sind Chunk-Übergänge, keine S1b-Site-Anschlüsse. Die UI
  zeigt ihre Anzahl als „Chunk-Anschlüsse“ und zeichnet sie nicht als
  Stadttore; echte Site-Ports bleiben offen.

## Start

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

```
http://127.0.0.1:8768/settlements/index.html?seed=7&view=sites
http://127.0.0.1:8768/settlements/plan.html?seed=7&tier=dorf
http://127.0.0.1:8768/settlements/plan.html?seed=7&tier=kleinstadt
```

Direkt per Datei funktioniert ebenfalls. S1a-Ansichten:
`view=height`, `view=river`, `view=sites`, `view=tiers`.
S1b-Plan: `tier=weiler|dorf|kirchdorf|kleinstadt|mittelstadt`,
`site=<id>`, `overlay=1`.
`shot=1` blendet Sidebar und Liste für Screenshots aus.

## S1 Engine-Fassade (S1b)

`engine.js` enthält die aus dem Chunk-POC extrahierten Siedlungsfunktionen.
Die Fassade `generateSite(config, site, seed)` ruft nur diese vorhandenen
Funktionen auf und fügt **keine neue Straßen-, Mauer-, POI- oder
Hauslogik** hinzu. Export: `window.SETTLEMENT_ENGINE` und
`module.exports` (Browser/Node).

### Interface

```js
const plan = SETTLEMENT_ENGINE.generateSite(config, site, seed);
```

`site` wird als Metadatenobjekt übernommen:
`{ x, y, w, h, population }`. Das Ergebnis enthält `W`, `H`, `tiles`,
`roadClass`, `mask`, `dist`, `roads` (u. a. `axes`, `routeLinks`,
`mergeCount`), `blocks`, `plots`, `houses`, `workshops`, `gates`,
`connections`, `pois`, `ports`, `metrics`, `contentHash`, `buildMs`,
`config` und `site`.

### Config

| Feld | Default | Bedeutung |
|---|---:|---|
| `seed` | `7` | Seed; Argument `seed` hat Vorrang |
| `tierKey` | `'stadt'` | Löst die Tier-Config auf; unbekannt = Default-Config |
| `wall` | Tier-Config | Mauer-Filter; Default-Config `true` |
| `gateCount` | Tier-Config | Torzahl; Default-Config `4` |
| `market` | Tier-Config | Markt-POI, sonst `green`; Default `true` |
| `bsp.min` / `bsp.max` | Tier-Config | BSP-Split; Default-Config `20` / `60` |
| `bsp.skip` | Tier-Config | BSP-Skip; Default-Config `0.2` |
| `houseTarget` | EW/Haushalt | Ziel für normale Häuser; explizit überschreibt |
| `household` | Tier-Config | EW je Haushalt, 5–7; Default `6` |
| `density` | Tier-Config | Dichte `0.25..2`, steuert `gapProb`; Default `1` |
| `pois` / `farms` / `fields` / `workshops` | Tier-Config | Anzahlen; explizit als Teilobjekt/Array überschreibbar |
| `lane` / `heights` | Tier-Config | Breiten bzw. Höhenband; explizit überschreibbar |

Die Fassade normalisiert und reicht die Config durch; explizite Felder
überschreiben die Tier-Config. Mauer-/Tor- und BSP-Interna bleiben
unverändert.

### Tier-Configs (S2)

`tier_configs.js` ist die einzige Quelle für die sieben Generator-Tiers.
`generateSite({ tierKey })` löst die Config auf. Unbekannte Keys nutzen
`DEFAULT_TIER` (`stadt`: Mauer/Markt an, Tore 4, keine Kathedrale).

| Tier | EW | Site-Kante (m) | Mauer | Markt | Tore | Kapelle | Kirche | Kathedrale | Burg | Rathaus | Gilde | Markthalle | Spital | Kloster | Höfe | Felder | Werkst. | Haushalt | Dichte |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|
| Weiler | 60–320 | 127 | nein | nein | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1–2 | 2–4 | 0–1 | 5 | 0,6 |
| Dorf | 330–900 | 127–202 | nein | nein | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2–4 | 4–8 | 1–2 | 6 | 0,7 |
| Kirchdorf | 950–2.500 | 207–336 | nein | nein | 0 | 0 | 2 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 3–5 | 4–8 | 2–3 | 6 | 0,8 |
| Kleinstadt | 2.600–7.300 | 343–574 | ja | ja | 4 | 0 | 1 | 0 | 1 | 1 | 1 | 1 | 0 | 0 | 4–8 | 6–10 | 4–6 | 6 | 0,9 |
| Mittelstadt | 7.500–15.500 | 582–835 | ja | ja | 4 | 0 | 2 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 6–10 | 6–10 | 8–12 | 6 | 1,0 |
| Grossstadt | 16.000–31.000 | 849–1.182 | ja | ja | 4 | 0 | 2 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 8–12 | 8–14 | 14–20 | 6 | 1,1 |
| Metropole | 32.000–64.000 | 1.201–1.697 | ja | ja | 4 | 0 | 3 | 1 | 1 | 1 | 3 | 3 | 3 | 3 | 10–16 | 10–18 | 20–30 | 6 | 1,2 |

| Feld | Bedeutung |
|---|---|
| `ew` | Einwohnerband des Tiers |
| `household` | EW je Haushalt, 5–7; `houseTarget = ceil(EW / household)` |
| `site` / `siteMin` | Site-Breite/-Höhe/-Kante aus S1a: `max(1,6 ha, EW × 45 m²)`, Verhältnis 1,08 |
| `wall` / `market` / `gateCount` | Tier-Regeln; Mauer/Markt sind Config-Filter der Engine |
| `pois` | Anzahlen für Kapelle, Kirche, Kathedrale, Burg, Rathaus, Gilde, Markthalle, Spital, Kloster |
| `farms` / `fields` / `workshops` | Zielbereiche für Höfe, Felder und Werkstätten; `workshops[1]` begrenzt den Werkstatt-Pass |
| `bsp` | `min` / `max` / `skip` für BSP-Häuser |
| `lane` | Haupt-/Gassenbreite in Metern |
| `density` | Bebauungsdichte `0.25..2` |
| `heights` | lokales Höhenband in Metern |

Die Engine baut weiterhin nur ihre vorhandene Chunk-Geometrie. Ein
Worship-Footprint wird als höchster konfigurierter Typ exportiert
(Kathedrale vor Kirche vor Kapelle); Höfe und Felder bleiben
Tier-Metadaten für S3.

### Test

```powershell
node poc/settlements/engine_test.js
```

Alternativ `engine_test.html` über den lokalen Server öffnen. Der Test
prüft Export, Determinismus (gleicher Seed = gleicher Hash), Häuser > 0,
Blockmaße 20–60, keine doppelten/parallelen Hauptstraßen, Türen an
Straße/Platz, Front-Priority am Platz und den unveränderten Chunk-POC
mit `50/50 CHUNK_CITY_OK`. S2 baut zusätzlich alle sieben Tiers, prüft
Weiler ohne Mauer/Markt, Kleinstadt+ mit Markt, Grossstadt/Metropole mit
Mauer/Kathedrale, Hauskapazität ≥ EW/7 und die Default-Config für
unbekannte TierKeys. Erfolgsmarker: `ENGINE_TEST_OK`.

## Quelle: Weltdaten

- 1024×1024 Zellen, 71 km, 69,3 m/Zelle, Höhe 0–1200 m.
- 90 Sites, exakt 30 je Nation, Nationen Aurelmark, Kronwald, Seehain.
- Pro Site werden aus der Welt gelesen: `x`, `y`, `i`, `h`, `dSea`,
  `slope`, `acc`; die Site-Positionen und Nationen bleiben unverändert.
- Die Welt-Tiernamen (Großstadt bis Einzelhof) werden in S1a nicht
  übernommen. S1a weist die 6 Ziel-Tiers neu nach Siedlungspotenzial aus
  Höhe, Fluss, Küste und Nation zu.

## Sechs Tiers

| Tier | Einwohner | Quote je Nation | Gesamt | Primär-Identitäten |
|---|---|---:|---:|---|
| Großstadt | 16.000–31.000 | 1 | 3 | Markt, Kathedrale, Burg, Hafen |
| Mittelstadt | 7.500–15.500 | 1 | 3 | Markt, Burg, Kathedrale |
| Kleinstadt | 2.600–7.300 | 2 | 6 | Markt, Burg, Kloster |
| Kirchdorf | 950–2.500 | 4 | 12 | Pfarrkirche, Dorfplatz, Mühle |
| Dorf | 330–900 | 4 | 12 | Pfarrkirche, Dorfplatz, Mühle |
| Weiler | 60–320 | 18 | 54 | Kapelle, Dorfplatz |

Die Einwohnerbänder sind disjunkt. Ein Nationenfaktor
(Aurelmark 1,00, Kronwald 0,98, Seehain 1,02) skaliert die Werte;
dadurch liegt die größte Großstadt bei 31.620 Einwohnern.

## Site-Fläche und Haushalte

- **Fläche:** `max(1,6 ha, EW × 45 m²)`; daraus folgt ein leicht
  längliches Rechteck (Verhältnis 1,08) mit ganzzahligen Metern.
- **Kante:** `sqrt(Fläche)`, gerundet; die Tabelle zeigt Fläche in ha und
  Kante in Metern.
- **Haushalte:** `ceil(EW / 6)`; jedes Wohnhaus zählt sechs Einwohner.
  Die Pläne füllen Häuser bis zu diesem Ziel, nicht bis zu einer festen
  BSP-Zahl. Die Kapazität muss mindestens `EW / 7` betragen.
- **Beispiele Seed 7:** Weiler #7 1,6 ha / 132×122 m / 47 Häuser;
  Dorf #19 4,2 ha / 212×196 m / 153 Häuser; Kleinstadt #5 33,6 ha /
  602×558 m / 1.241 Häuser; Stadt #4 68,5 ha / 860×796 m / 2.532 Häuser.
- **Dichte:** 40–50 % der Kernfläche (Dorfkern bzw. Fläche innerhalb der
  Mauer) aus Häusern, Gärten, Straßen, Gassen, Plätzen, Höfen und
  Speichern. Die Pläne werden über ein Straßenraster und die Platzfronten
  bis zum EW-Ziel gefüllt.

## Tier-Zuweisung

Jede Site erhält fünf Merkmale:

- `river` = maximales `acc` im 7×7-Umfeld / 16.000, geklemmt auf 0–1
- `coast` = 1 − `dSea` / 20, geklemmt auf 0–1
- `flat` = 1 − `slope` / 0,22, geklemmt auf 0–1
- `low` = 1 − `h` / 480, geklemmt auf 0–1
- `jitter` = deterministischer Koordinaten-Hash aus Seed, x, y

Daraus entsteht das Einwohnerpotenzial als Score 0–1:

```
score = 0,40·river + 0,22·coast + 0,18·flat + 0,17·low + 0,03·jitter
```

Der Score ist das Potenzial vor der Tierquotierung; die konkrete
Einwohnerzahl wird anschließend im Tierband gesetzt. Innerhalb jeder
Nation werden die 30 Sites absteigend nach `score` sortiert und nach der
festen Quote belegt: Rang 0 Großstadt, Rang 1
Mittelstadt, Ränge 2–3 Kleinstadt, Ränge 4–7 Kirchdorf, Ränge 8–11 Dorf,
Ränge 12–29 Weiler. Die Einwohnerzahl liegt im Band des Tiers; innerhalb
des Tiers erhält der höhere Score die höhere Zahl. Dadurch sind
Tier-Zuweisung und Einwohnerzahl monoton und deterministisch.

## Nationen

| Nation | Einwohnerfaktor | Primär-Bias |
|---|---:|---|
| Aurelmark | 1,00 | Burg, Markt |
| Kronwald | 0,98 | Kloster, Pfarrkirche |
| Seehain | 1,02 | Hafen, Markt, Wassermühle |

Der Nationenfaktor wirkt auf die Einwohnerzahl; der Bias wirkt auf die
gewichtete Primär-Wahl. Die Quoten bleiben je Nation gleich, damit alle
drei Nationen dieselbe Tier-Struktur besitzen.

## Primär-Identität und Markt

Jede Site hat genau eine Primär-Identität aus der Tier-Liste. Die Wahl
ist gewichtet (Markt 1,15; Burg 1,00; Kathedrale/Kloster 0,85;
Pfarrkirche/Kapelle/Dorfplatz 0,85–0,90; Hafen 0,75; Mühlen 0,45–0,55)
und deterministisch aus Seed, Site-ID und Nation.

Bedingungen:

- `Hafen` nur bei Fluss- oder Küstennähe (`river ≥ 0,45` oder
  `coast ≥ 0,45`).
- `Wassermühle` nur bei `river ≥ 0,35`.
- `Markt`, `Burg`, `Kloster`, `Kathedrale` nur ab dem jeweiligen Tier.
- Ein Hauptmarkt ist ab Kleinstadt **immer** vorhanden. Ist der Markt
  nicht Primär-POI, wird er zusätzlich gezählt.
- Nebenmärkte sind ab Dorf optional; unter Kleinstadt gibt es keinen
  Hauptmarkt.
- Die Großstadt erhält bei Wasserlage einen Hafen; Mittelstadt und
  größer erhalten eine Kathedrale.

## POI-Anzahlen je Tier

| Tier | Hauptmarkt | Nebenmärkte | Kult | Klöster | Burg | Kathedrale | Hafen |
|---|---:|---:|---:|---:|---:|---:|---:|
| Weiler | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| Dorf | 0 | 0–1 | 1 | 0 | 0 | 0 | 0 |
| Kirchdorf | 0 | 0–1 | 1–2 | 0 | 0 | 0 | 0 |
| Kleinstadt | 1 | 0–1 | 2–3 | 0–1 | 0–1 | 0 | 0 |
| Mittelstadt | 1 | 1–2 | 3–5 | 1–2 | 0–1 | 1 | 0 |
| Großstadt | 1 | 2–4 | 5–8 | 1–3 | 0–1 | 1 | 0–1 |

`Kult` umfasst Pfarrkirche, Kapelle und Schrein.
Dorfplatz und Mühle werden als Primär-POI geführt und separat als
`green`/`mill` im Modell gehalten, nicht in der Kult-Spalte. Die
Tabelle folgt der Roadmap-Struktur aus `poc/cityplan`.

## Karte und Site-Liste

- **Höhe** — Höhenfarben, Sites als Tier-Punkte.
- **Fluss** — Seen, Flüsse, Mündungen, Sites als Tier-Punkte.
- **Sites** — Nationsfarben, Territorien, Flüsse, Punktgröße = Tier.
- **Tiers** — gedämpftes Relief, Punktfarbe/-größe = Tier, Labels für
  Groß- und Mittelstädte.

Unter der Karte steht die vollständige Liste aller 90 Sites mit ID,
Nation, Tier, Einwohnern, Fläche, Kantenlänge, Hausziel, Score, Höhe,
Fluss-/Küstenanteil, Primär-POI und POI-Anzahlen. Die Site-Positionen
bleiben die Weltpositionen; neu skaliert werden Fläche und Plan.

## S1b Dorf-Plan mit Höfen und Feldern

`plan.html` plant Weiler, Dorf, Kirchdorf, Kleinstadt und Stadt. Eine
Kachel entspricht 1 m; die Planmaße kommen aus der Site-Fläche und
wachsen mit der Einwohnerzahl (siehe oben). Städte haben zusätzlich
Mauer, Tore und Markt. Großstadt/Kathedrale bleiben einem eigenen
Schritt vorbehalten.

### Bebauung und Tier-Regeln

| Tier | Höfe | Häuser | Werkstätten | Felder |
|---|---:|---:|---:|---:|
| Weiler | 1–2 | `ceil(EW/6)` | 0–1 | 2–4 |
| Dorf | 2–4 | `ceil(EW/6)` | 1–2 | 4–8 |
| Kirchdorf | 3–5 | `ceil(EW/6)` | 2–3 | 4–8 |

Die Häuserzahlen sind Beispiele; Seed 7 liefert 47 Weiler-, 153 Dorf-
und 409 Kirchdorfhäuser bei 324/918/2.454 EW Kapazität.

- **Höfe außen.** Farm_L 9×9: Haus 4×6, Scheune 4×6, Hof.
  Farm_U 10×10: Haus 4×6, Scheune 10×5, Stall 2×6, Hof. Höfe liegen
  an der Dorfstraße und am Ortsrand, mit Zaun, Tor und Hofprops.
- **Häuser dicht an Plätzen und Straßen:** 2-geschossige S 3×5–6,
  optional M 4×6–8; das Straßenraster wird bis zum EW-Ziel gefüllt,
  zuerst Platzfronten, dann Straßen, dann Gassen. So entstehen 40–50 %
  Bebauungsdichte statt langer leerer Blöcke.
- **Kirchenplatz** 14×12 als echter Platz/Close, Pfarrkirche 8×10
  **mittig** darauf; Häuserfronten ringsum. **Dorfplatz** 10×10 mit
  Fronthäusern und zwei Brunnen. Weiler: Kapelle 3×6 am Grün.
- **Werkstätten:** 6×6-Shell mit 6×2-Hof und Props; Schmiede, Bäckerei,
  Weberei oder Brauerei. Die Mühle steht als Müller am Fluss.
- **Speicher:** 6×6 am Feldrand; Höfe, Felder und Speicher bilden die
  Nähe-Kette. In Städten liegt der Speicher außerhalb der Mauer. Keine
  Mauer, kein Markt in Dörfern, Hauptstraßen zu 2–4 Anschlüssen.
- **Höhe/Fluss:** lokales 10-m-Höhenfeld 0–4; 6 m Wasserband aus der
  Site-Lage; Overlay per Checkbox.

### Prozedurales Dorfnetz

- **Zentraler Anker:** Dorfplatz (Weiler mit Kapelle) bzw. Dorfplatz +
  Kirchenplatz mit Pfarrkirche. Der Platz ist die Wurzel des Netzes.
- **2–4 Anschlusspunkte** an der Site-Grenze bzw. am Wasser werden aus
  Seed, Site-Fluss, Höhe, Nation und Tier abgeleitet: Weltstraßen,
  Nachbarrichtungen, Fluss-/Mühlenanschluss; jeder Anschluss hat einen
  Dock-Pad.
- **Hauptstraßen** laufen orthogonal vom Zentrum zu jedem Anschluss
  (1–2 Knicke, Docking/Merge). **Gassen** zweigen vom Netz ab und füllen
  die Blöcke. Es gibt keine festen `streetY`-/`FARM_SLOTS`-/`FIELD_X`-
  Werte und keine Template-Auswahl.
- **Plots** entstehen am Netz: frühe Stadthäuser an Platzfronten, weitere
  an Straßen; Höfe an den Außenkanten; Felder in freien Außenblöcken;
  Werkstatt, Mühle und Speicher an Wegen. Jeder Eingang liegt am Weg.
- **Seed** bestimmt Zentrum, Anschlüsse, Pfadknicke, Gassen und Plots;
  Site-Lage und Tier bestimmen Dichte und Anschlusszahl. UI zeigt
  Netzname, Anschlüsse, Gassen, Zentrum und Seed.

### Wegenetz

- **Hauptstraßen 3 m** vom Zentrum zu 2–4 Anschlüssen; **Gassen 2 m**
  füllen Blöcke und erschließen Felder; der Mühlenweg ist ein **Steg**.
- Jeder Platz, Hof, jede Werkstatt, der Speicher, die Mühle und jedes
  Feld hat einen Eingang/Tor direkt am Weg. Der Weg zur Mühle ist als
  brauner Holzsteg markiert.
- Das Netz ist als Graph zusammenhängend: alle begehbaren Kacheln
  (Straße, Wege, Dorfplatz, Kirchenplatz) sind von der Hauptstraße
  erreichbar; keine Inseln. Wege laufen nicht durch Häuser, Scheunen,
  Ställe, Werkstätten, Speicher oder Felder.

### Feldparzellen

- **4–8 Felder** je Dorf/Kirchdorf, **2–4** je Weiler; 7–11 × 5–7 m,
  in freien Außenblöcken am Netz, außerhalb der Hauszeilen.
- **Kulturen:** Weizen, Gerste, Roggen, Gemüse, Wiese, Obstgarten.
  Reifegrad 0–1 steuert die Farbe von Grün nach Gold; jede Parzelle hat
  Feldrain/Zaun mit Tor. Wiese/Weide liegt am Rand und trägt Tiere.
- **Nähe-Regel:** jedes Feld wird dem nächsten Hof zugeordnet
  (Distanz ≤ 65 m); der Speicher wird am Feldrand bzw. außerhalb der
  Stadtmauer angelegt. Felder meiden Wasser, Stein, Straße und fremde
  Footprints.
- **Feldflächen-Anteil** (78 Village-Sites × 8 Seeds): Weiler 0,4–1,7 %,
  Dorf 0,7–1,5 %, Kirchdorf 0,3–1,0 %; geprüft wird `> 0` sowie die
  Feldanzahl je Tier.

### Türen und Hofwege

- Jede Haustür (S/M/L/XL/W, Stadthaus, Reihe, Ecke) liegt auf der
  Straßen-/Platzfront (ROAD, PLAZA, GREEN oder PATH), nicht am Garten.
  Der Türpunkt kommt aus der Frontseite; Gärten liegen dahinter.
- Höfe: Wohntür, Scheunentor und Stallöffnung liegen am **Hofweg**
  (PATH); der Hofweg ist über das Hoftor mit der Straße verbunden.
  Kein Tor zeigt in Feld oder Garten.
- Werkstatt, Speicher und Mühle haben ihren Eingang am Weg; Markt- und
  Kirchenplatz-Fronthäuser öffnen zum Platz. Der Hofweg ist als eigener
  Pfad (`PATH`) im Plan und in der Legende sichtbar.

### S1b Dorf-Tests

- Weiler/Dorf/Kirchdorf ohne Mauer und ohne Markt
- Dorfplatz, Kirchenplatz mit Fronthäusern, Kirche/Kapelle, Brunnen
- Höfe außen; Häuser an Plätzen/Straßen; Tier-Anzahlen für Höfe,
  Crafts und Felder
- Hauskapazität ≥ EW/7, Hausziel `ceil(EW/6)` und Dichte 40–50 %
- Farm-, Craft-, Stadthaus- und Speicher-Footprints exakt
- Türen auf Front/Hof (ROAD/PLAZA/GREEN/PATH), keine Gartentür;
  Hofweg verbunden, Hoftor an der Straße; Mühle nur am Fluss
- Feldanzahl, Kultur/Reifegrad, Feldrain, Weide mit Tieren
- Felder nicht auf Wasser/Stein/Straße, keine Overlaps
- Hof→Feld-Nähe, Speicher am Feld, Obstgärten vorhanden
- Zentrum als Wurzel, 2–4 angeschlossene Anschlüsse, Gassen vorhanden
- Weggraph zusammenhängend; alle Eingänge am Weg; keine Inseln
- Wegebreiten 2–4 m; keine Wege durch Häuser/Felder; Steg zur Mühle
- Netz-Vielfalt: Seeds 1/7/42/999 liefern vier verschiedene
  Straßengraphen (Knoten/Kanten/Hash), keine identischen Netze
- Höhe/Fluss aus der Site; Determinismus; Plan-Canvas sichtbar

`SETTLEMENTS_OK` umfasst S1a und S1b; Seed 7 liefert 78/78 PASS
(18 S1a, 59 S1b, 1 Canvas). `window.TIER_SETTLEMENTS_OK` enthält das
Ergebnis der Plan-Tests. Alle 78 Village-Sites und alle Stadt-Sites
wurden über die Seeds 1, 2, 3, 7, 42, 123, 777, 999 geprüft
(Kapazität, Ziel, Dichte, Felder/Höfe/Speicher).

## S1b Stadt-Plan

`plan.html` generiert Kleinstadt und Stadt mit derselben prozeduralen
Engine wie die Dörfer. Die Maße folgen der EW-Fläche (Seed 7:
Kleinstadt #5 602×558 m, Stadt #4 860×796 m). Großstadt und Kathedrale
sind nicht Teil dieses Schritts.

| Tier | Größe | Markt | Mauer | Tore | BSP/Häuser |
|---|---|---:|---|---:|---:|
| Kleinstadt | 590×546–602×558 m | 20–30 m | Polygon, 2–3 m | 4 | 1.193–1.241 |
| Stadt | 859×796–860×796 m | 20–30 m | Polygon, 2–3 m | 4 | 2.532–2.584 |

- **Zentrum:** Markt 20–30 m als Wurzel mit Häuserfronten ringsum;
  Markthalle/Rathaus/Gildenhaus direkt am Platz. Eigener Kirchenplatz
  als Close, Pfarrkirche **mittig** darauf, Häuserfronten ringsum;
  Gasthaus, Burg optional (Stadt häufiger); keine Kathedrale.
- **Mauer/Anschlüsse:** Seed-/Site-Polygon mit 4 Toren auf den
  Hauptachsen; 4 externe Straßen, Fluss-/Küstenbrücke; Tore liegen nie
  im Wasser.
- **Netz:** 4 Hauptstraßen (7 m) vom Markt zu den Toren, 4-m-Ringgassen
  und Blockgassen, POI-Docking (Option 1 + Merge), keine parallelen
  Mains; jeder POI, Platz und Plot hängt am Netz.
- **Plots:** Priorität Platzfront (Markt/Kirche), dann Straße, dann
  Gasse; echte Kits S/M/L/XL/W, L/XL/W als Einzelparzelle, W 6×6;
  Fronten/Türen am Weg, Gärten/freie Lots, Häuser bis zum EW-Ziel;
  Höfe nur außerhalb der Mauer.
- **Außenflächen:** Felder und Höfe liegen ab Kleinstadt zwingend
  außerhalb der Mauer; der Speicher ebenfalls. Die Dichte innerhalb der
  Mauer wird auf 40–50 % gefüllt.
- **Seed 7:** Kleinstadt #5 mit 1.241 Häusern und 44,4 % Dichte, Stadt
  #4 mit 2.532 Häusern und 44,7 % Dichte; die Dörfer-Screens bleiben
  zusätzlich erhalten.

### S1b Stadt-Tests

- Mauer-Polygon + exakt 4 Tore, Toröffnungen auf Straßen, kein Wasser
- Markt 20–30 m, eigener Kirchenplatz mit mittiger Kirche
- Rathaus/Gildenhaus/Markthalle/Gasthaus direkt am Markt
- Platzfront ≥95 %, keine leeren Platzränder, Häuser dicht
- Burg optional, keine Kathedrale; 4 Hauptstraßen 7 m, Gassen 4 m
- Keine parallelen Mains; POIs docken; Stadt-Weggraph zusammenhängend
- Hauskapazität ≥ EW/7, Hausziel aus EW, Dichte 40–50 %
- Plots S/M/L/XL/W, Einzelparzellen, Frontage/Türen
- Gärten, Höfe und Felder außerhalb der Mauer, Speicher außen,
  Brücke bei Fluss
- Stadt-Türen am Weg/Platz; keine Tür am Garten oder Feld
- Stadt-Netz-Vielfalt 1/7/42; Determinismus; Dorf bleibt ohne Mauer

## Selbsttest S1a

Der Test läuft beim Laden und nach jedem neuen Seed:

- 90 Siedlungen, 3 Nationen, exakt 30/30/30
- Tier-Verteilung 3/3/6/12/12/54 und Tierquote je Nation
- Tier-Zuweisung aus Score-Rang, Score monoton je Nation
- Einwohner im Tierband, disjunkte Bänder
- Site-Fläche aus EW (≥ 1,6 ha bzw. 45 m²/EW), Haushalte aus EW
- Hauptmarkt ab Kleinstadt, kein Hauptmarkt darunter
- POI-Anzahlen im Tierrahmen, Kathedrale ab Mittelstadt
- Primär-Identität gültig und als POI vorhanden
- Hafen nur mit Fluss/Küste, Wassermühle nur am Fluss
- Höhe/Fluss/Küste rekonstruierbar aus den Weltdaten
- mindestens 3 Fluss- und 3 Küstensites, Höhenspanne unter 50 m und über 150 m
- vollständige Site-Liste, eindeutige IDs, gültige Kartenpositionen
- Determinismus: zweiter Build liefert denselben Hash
- Canvas 2D sichtbar und nicht einfarbig

Ergebnis: `window.SETTLEMENTS_OK`, `window.SETTLEMENTS_SELFTEST`, Badge
`SETTLEMENTS_OK`. Getestet mit den Seeds 1, 2, 3, 7, 42, 123, 777, 999.
Der Modellhash für den aktuellen Seed steht im Seitenpanel; ein zweiter
Build muss denselben Hash liefern. S1a liest `poc/world/gen.js` zur
Laufzeit. Ändert der Weltgen-Lauf die Site-Positionen, ändern sich auch
der S1a-Hash und die Screenshots.

## Screenshots

- `shots/settlements_map.png` — Sites-Ansicht: Nationen, Territorien,
  Flüsse, 90 Siedlungen nach Tier-Größe.
- `shots/settlements_tiers.png` — Tiers-Ansicht: Tier-Farben,
  Einwohner-Labels für Groß- und Mittelstädte.
- `shots/settlement_dorf.png` — Seed 7, Dorf #3: 123 Häuser,
  45,3 % Dichte, Kirchenplatz mit mittiger Kirche, Dorfplatz, 4 Höfe,
  6 Felder.
- `shots/settlement_dorf_seed1.png` — Dorf #15: 150 Häuser, 42,1 %
  Dichte, 7 Felder, prozedurales Netz.
- `shots/settlement_dorf_seed7.png` — Dorf #3, gleicher Plan wie
  `settlement_dorf.png` mit anderem Seed-Kontext.
- `shots/settlement_dorf_seed42.png` — Dorf #12: 123 Häuser, 45,4 %
  Dichte, 6 Felder, anderer Straßengraph.
- `shots/settlement_kleinstadt.png` — Seed 7, Kleinstadt #12: Mauer,
  4 Tore, Markt mit Fronten, 528 Häuser, 49,0 % Dichte, 4 Felder,
  3 Höfe.
- `shots/settlement_stadt.png` — Seed 7, Stadt #36: größere Mauer,
  Markt mit Fronten, 2.584 Häuser, 44,2 % Dichte, 6 Höfe, 4 Felder,
  Speicher außen.

## Dateien

- `index.html` — S1a-Karte, Legende, Statistik, Site-Liste, kombinierter Test
- `settlements.js` — Tiers, Score, Quoten, Einwohner, Primär-POI,
  POI-Anzahlen, deterministischer Hash, Selbsttest
- `render.js` — Höhen-, Fluss-, Sites- und Tiers-Karte
- `main.js` — Seed/Ansicht/URL, Tabelle, Canvas-Prüfung, SETTLEMENTS_OK
- `engine.js` — Chunk-Interna plus Fassade `generateSite(config, site, seed)`
- `tier_configs.js` — S2-Tier-Configs (7 Tiers + Default) als Single Source
- `engine_test.js` / `engine_test.html` — S1b/S2-Fassadentest inkl. Chunk-POC
- `plan.html` — S1b Weiler-bis-Stadt-Planer mit Site-, Tier- und
  Overlay-Wahl
- `plan.js` — prozedurales Netz (Zentrum, Anschlüsse, Hauptstraßen,
  Gassen, Docking), Mauer/Tore/Markt, Höfe, Plätze, Werkstätten, Felder,
  Stadt-Plots, Steg, Footprints, Determinismus und Tests
- `plan_render.js` — Top-down-Plan, Mauer/Tore/Markt, Kits, Feldreife,
  Zäune, Höhen-/Fluss-Overlay
- `plan_main.js` — Plan-UI, Site-Auswahl, Stadt-/Feldstatistik,
  Canvas-Prüfung
- `render_shots.py` — Chrome-Headless-Screenshots
- `shots/settlements_map.png`, `shots/settlements_tiers.png`,
  `shots/settlement_dorf.png`, `shots/settlement_dorf_seed1.png`,
  `shots/settlement_dorf_seed7.png`, `shots/settlement_dorf_seed42.png`,
  `shots/settlement_kleinstadt.png`, `shots/settlement_stadt.png`

## Grenzen und nächste Stufe

- S1a ist ein Makro-Datenmodell; S1b ist ein lokaler Siedlungsplan.
- S1b umfasst Weiler, Dorf, Kirchdorf, Kleinstadt und Stadt. Dörfer
  bleiben ohne Mauer/Markt; Städte haben Mauer, 4 Tore und Markt.
- S2 ergänzt Grossstadt/Metropole als Engine-Tier-Configs inkl.
  Kathedrale; der S1b-Planer bleibt bei Stadt.
- Die lokalen Höhen sind ein deterministisches 10-m-Raster, kein
  hydrologisches Geländemodell; der Fluss ist ein Band aus der Site-Lage.
- Höfe, Felder und Stadt-Plots sind Footprint-Parzellen, keine
  3D-Modelle; die Feldreife ist ein Datenwert, keine Simulation.
