# V4 Pin: V3-Simulationskern

Status: gesetzt am 2026-11-25. Grundlage für die V4-Migration (O4-001 = A).

## Identität

| Feld | Wert |
|---|---|
| Tag | `v3-pin-v4` (lokal) |
| Commit | `0d97fc0c9e2b1e9b5b15c4d7aa695068771835df` |
| Commit-Message | `pre house-kit` |
| Datum | 2026-11-25 13:38 +0100 |
| Branch | `main` |
| Arbeitsbaum | clean (`git status --short` leer) |
| Remote | `https://github.com/Herakleios630/WimmelWorldV3` |

Der Tag ist **nur lokal**; nicht gepusht. Ein Push wäre ein separater,
ausdrücklicher Schritt (`git push origin v3-pin-v4`).

## Integritätsprüfung

```
git -C V3 rev-parse v3-pin-v4
git -C V3 status --short
```

Erwartet: der Commit-Hash oben und eine leere Statusausgabe.

## Zu kopierender Kern (104 Dateien, 12.912 Zeilen)

| Wurzel | Dateien | Zeilen | Tree-Hash (`git rev-parse v3-pin-v4:<Pfad>`) |
|---|---:|---:|---|
| `src/kernel` | 18 | 611 | `5a8ec7de61057ad88b080547e32dccdd154a2462` |
| `src/agents` | 18 | 2.413 | `4ad633a666e41284a25b22512659a8016ffaacab` |
| `src/decisions` | 12 | 1.764 | `15a08d5cb0e1ccac044aaa2ba8f8126a66a5a197` |
| `src/economy` | 12 | 1.044 | `73825ab91819390eba0670b4f3b9bdd6ca7d0943` |
| `src/politics` | 6 | 314 | `05dc02f5da4f8b73ca1e7d9f2df8a77a84ee2ee9` |
| `src/chronicle` | 14 | 1.499 | `25dd4e1c416563b77997db034243c842cb94bb21` |
| `src/persistence` | 6 | 1.085 | `6769792cec6418ea562bf003df64112734c54c2e` |
| `src/world` | 4 | 863 | `f711709cd931de2c1c7778e1d9ad763d48b30b95` |
| `src/navigation` | 4 | 732 | `9eb59c31ae1b9e639f713046dcd4767588b13f00` |
| `src/data` | 4 | 720 | `6fe5d67e3ff18566abc3a7c82af2c0af464afe91` |
| `src/worldgen/macro` | 6 | 1.867 | `1bf9f77baa229320d8f9550745f40fdde12634b8` |

Nicht Teil des Pins (V4 baut neu): `src/worldgen/local`,
`src/worldgen/render`, `src/view`, `assets`, `tools`, `tests` (V3-Suite bleibt
nur Referenz), Siedlungs-/Art-Dokumente.

## Kopierregel

1. Kern aus dem Pin materialisieren, z. B.
   `git -C V3 archive --format=zip -o v3-core.zip v3-pin-v4 -- src/kernel src/agents src/decisions src/economy src/politics src/chronicle src/persistence src/world src/navigation src/data src/worldgen/macro`
2. Inhalt **unverändert** nach `V4/src/` übernehmen; keine „kleinen
   Verbesserungen" beim Kopieren.
3. Parity-Test: gleicher Seed → gleiche Makro-Welt, gleiche Event-Hashes,
   gleiches Save/Load-Ergebnis wie V3.
4. Erst danach beginnt der neue Weltgen-/Render-Code.

## Warum dieser Pin

- V3 war zum Zeitpunkt der Analyse nicht rücksetzbar (90 modifizierte Dateien,
  wg3g untracked). Der Commit `pre house-kit` hat diesen Stand gesichert.
- Der Pin enthält genau den Simulationskern, der in V4 unverändert weiterläuft:
  12.912 Zeilen gegenüber 45.859 Zeilen Weltgen in V3.
- Siedlungsgeneratoren, Renderer und Art bleiben bewusst draußen; sie werden
  durch Grid-City, Kit und 2,5D-Rendering ersetzt (D4-001…D4-013).
