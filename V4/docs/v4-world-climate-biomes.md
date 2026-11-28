# V4 Welt: Klima, Biome, Vegetation — Plan

Status: Entwurf 2026-11-27, keine Implementierung. Welt-Schritt vor dem
Siedlungs-Track.

## 1. Ziel

Die Heightmap/Fluss-Welt um Klimazonen, Biome, Vegetation und Baumgrenzen
erweitern, damit Siedlungs-Bauplätze (Fruchtbarkeit, Holz, Weide, Wasser)
einen realistischen Score bekommen.

## 2. Eingangsdaten

- Höhe (Terrain), Flüsse/Seen, Küste (aus Step 1c/2/3).
- Breitengrad (Kontinent spannt wenige Breitengrade; Troposphäre-Skala).
- Kontinentalität (Distanz zum Meer).
- Orographie (Luv/Lee, Höhengradient).

## 3. Temperatur

- Breitengrad-Basis + Höhengradient (Lapse Rate ~0,65 °C/100 m) +
  Kontinentalitätsmodifikation (kältere Winter, wärmere Sommer im Inneren).
- Optional: kalte Hanglagen/Tälchen (Kaltluft), küstennahe Milderung.
- Ausgabe: Temperatur pro Kachel (Jahresmittel + Sommer/Winter).

## 4. Niederschlag

- Orographischer Regen (Luv feucht, Lee trocken), Küstenfeuchte,
  kontinentale Trockenheit.
- Optional: Regenschatten hinter Gebirgen.
- Ausgabe: Niederschlag pro Kachel (Jahressumme + Saisonalität).

## 5. Biome

- Whittaker-artig aus Temperatur × Niederschlag: Tundra, Taiga/Nadelwald,
  gemäßigter Misch-/Laubwald, Grasland/Steppe, Feuchtgebiete, Gebirgs-/Fels-
  biome, Küsten.
- Höhenstufen: Wald → Krummholz → alpine Wiese/Fels → Schnee.
- Seen/Flüsse als eigene Feuchtbiotope.

## 6. Vegetation und Baumgrenze

- Baumgrenze aus Temperatur (Höhe/Breitengrad) + Feuchte + Wind.
- Walddichte/Artenmischung aus Biom + Störungen (Fluss, Sumpf, Fels).
- Gras-/Strauchvegetation oberhalb der Baumgrenze, Schnee auf höchsten Lagen.
- Ausgabe: Vegetationstyp + Dichte pro Kachel (für Rendering und Farm-Score).

## 7. Ableitungen für Siedlungen

- **Farm-Score:** Bodenfruchtbarkeit aus Biom/Vegetation/Feuchte.
- **Holz-Score:** Waldnähe/-dichte.
- **Weide:** Grasland/Flachheit.
- **Baugrund:** Gefälle + Biom (kein Sumpf/Fels).
- **Wasser:** Fluss/See/Grundwasser.
- **Klima-Stress:** sehr kalt/trocken senkt Attraktivität.

## 8. Datenmodell

- Pro Kachel: Höhe, Temperatur (Mittel/Sommer/Winter), Niederschlag,
  Biom-ID, Vegetations-ID, Dichte, Baumgrenzen-Flag.
- Globale Karten: Klimazonen, Biomkarte, Vegetationskarte; später auch
  saisonale Varianten (nur Daten, kein Realtime-Zwang).

## 9. Tests/Validierung

- Temperatur fällt mit Höhe und Polwärts; keine Sprünge.
- Luv/Lee-Niederschlag plausibel; kein Regen ohne Quelle.
- Biome konsistent (kein Regenwald neben Tundra ohne Grenze).
- Baumgrenze monoton mit Höhe; Schnee nur oben.
- Determinismus: gleicher Seed → gleiche Karten; Hash pro Karte.
- Performance: Klima/Biom-Bake im 60-s-Budget (einmalig, Cache).

## 10. Offene Entscheidungen

1. Maßstab der Klimamodellierung: einfache Zonen vs. kontinuierliche Felder.
2. Saisonalität nur als Daten oder auch im Rendering (Schnee/Winter).
3. Biomanzahl (grob 6–8 vs. feiner).
4. Ob Klima statisch bleibt oder in der späteren Simulation langsam driftet.
5. Reihenfolge: Klima vor oder parallel zu Vegetation (Vegetation braucht
   Klima, kann aber mit Platzhaltern starten).
