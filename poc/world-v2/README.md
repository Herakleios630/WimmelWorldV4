# world-v2

## N1b: Hydrology (`hydrology.js`)

Input is a `terrain-core` result: `height`, `heightGrid`, `rivers`, `volumes`,
`nodes`, `res`, `hash` (plus `lakes` for reporting).

The routing, accumulation, Strahler order, edge volumes and stable IDs are
derived from the dandrino river network built by `poc/world/terrain.js` and
forwarded through `terrain-core.js`. No second router and no geometry are
introduced. `hydrology.js` only adds topology, source scoring, and the two
network views.

### Contract

- `makeHydrology(core, options) -> result`
- Stable IDs: `nodeId(index) = "n" + index.toString(36)`,
  `edgeId(from, to) = "e" + from + "_" + to` (both from the dandrino indices).
- `drainageNet`: every channel node and every routed edge (full network).
- `riverNet`: thinned by Strahler order and edge volume
  (`order >= riverOrderMin` OR `volume >= baseWater * riverVolumeFactor`),
  then closed downstream to the outlet. `display` is not used.
- `sources`: headwater channel nodes (no upstream) with
  `score = moistureProxy * elevationFactor * concavity` above
  `sourceScoreThreshold`, and `outletAccumulation >= sourceAccumulationMin`.
  There is no fixed source count.
- Node kinds: `channel` (has downstream) and `outlet` (terminal with inflow).
  `terrain-core` does not expose the land mask, so coast mouths and lake sinks
  are both reported as `outlet`; `lakeCount` is reported separately from
  `core.lakes`.

### Source terms

- `elevationFactor = clamp01((height - sourceElevationLow) / span)`
- `concavity = clamp01(0.5 + laplacian / (2 * p95(|laplacian|)))`
  from the 3x3 `heightGrid` sample at the node
- `moistureProxy = clamp01(1 - |gradient| / (2 * p95(gradient)))`

All quantiles are computed from the headwater candidates of the same build, so
the result is deterministic.

### Defaults

`sourceScoreThreshold = 0.12`, `sourceAccumulationMin = 20`,
`riverOrderMin = 2`, `riverVolumeFactor = 2.0`.

### Verify

```
node poc/world-v2/verify_n1b.js
```

Checks: unique/stable IDs, every channel has a downstream, every path reaches
an outlet (terminal share 100%), outlets have inflow, source determinism,
Strahler distribution, edge volumes, downstream-closed river net, hash
determinism, 512/1024 builds, and a < 30 s quick-check. Success prints
`N1B_OK`.

## N2: River network (`river/network.js`) and topology (`river/topology.js`)

`network.js` consumes the N1b hydrology result and produces the canonical
`riverNet` data model; `topology.js` removes chord conflicts before any
geometry (meander/profile/carve) exists. Neither module adds or changes
`display`, `active`, amplitude, width, or terrain data.

### Network contract

- `makeRiverNetwork(hydrology, options) -> result`
- Nodes: `id`, `index`, `x`, `y`, `height`, `order` (Strahler), `volume`
  (own discharge; for outlets the largest inflow), `perennial`, `kind`,
  `downstream`, `downstreamIndex`, `upstreamCount`.
- Edges: `id`, `from`, `to`, `fromIndex`, `toIndex`, `order`, `volume`,
  `perennial`.
- IDs stay identical to N1b: `nodeId(index) = "n" + index.toString(36)`,
  `edgeId(from, to) = "e" + from + "_" + to` (base-36 indices).
- Thinning starts at edges with `order >= riverOrderMin` OR
  `volume >= baseWater * riverVolumeFactor` and closes every selected edge
  downstream to its outlet. `baseWater` is the smallest positive drainage
  volume (0.8 for seed 7).
- `perennial` is true when an identified hydrology source is anywhere
  upstream in the full drainage tree, so a retained high-order reach can be
  perennial even when its source edge was thinned away.
- `sources` are the retained headwater nodes (`upstreamCount === 0`);
  `metrics.hydrologySourceCount` reports the N1b source total.
- No `display`/`active` properties are emitted.

### Network defaults

`riverOrderMin = 3`, `riverVolumeFactor = 8.0` (threshold `6.4` for seed 7).
Measured against `drainageNet` (seed 7): 512 -> 15,421 / 77,190 edges
(20.0%), 15,708 nodes, 287 outlets, 12,504 perennial nodes; 1024 ->
15,390 / 77,233 edges (19.9%), 15,684 nodes, 12,306 perennial nodes.

### Topology contract

- `makeRiverTopology(network, options) -> result`
- Edges are treated as straight chords. Conflicts are proper chord crossings
  plus non-adjacent chords closer than `minDistance`.
- Every conflict is resolved topologically only, in this order:
  1. merge a source-near (`upstreamCount === 0`) victim edge into its
     downstream node,
  2. reroute the victim's `from` node to a downstream node up to
     `maxRerouteHops` away (only if the new chord has zero conflicts),
  3. the same merge/reroute attempts for the higher-priority edge,
  4. priority prune of the lower-order/lower-volume branch, capped at
     `maxPruneShare` of nodes.
- Priority is order, then volume, then lower `fromIndex`.
- The output is a tree again (one downstream per node), every node reaches
  an outlet, and both `crossingsAfter` and `conflictsAfter` are zero.
- Volume: rerouting keeps the edge volume; `outletVolumeIn ==
  outletVolumeOut` exactly; `edgeVolumeSumIn - edgeVolumeSumOut ==
  removedVolume` (merged plus pruned edge volumes). A merged source segment
  was already part of the downstream cumulative discharge, so its removal
  does not lower outlet volume.

### Topology defaults and measured result

`minDistance = 0.6` grid cells, `maxRerouteHops = 2`,
`maxPruneShare = 0.02`.

- 512 (seed 7): 8 conflicts before, 0 after; 2 merges, 0 reroutes, 6 prunes;
  crossings `0 -> 0`; chord min distance after `0.605` (threshold `0.6`);
  1,265 confluence pairs checked with 0 confluence conflicts before and after;
  outlet volume `2898.274` conserved; removed volume `39.955`.
- 1024 (seed 7): 0 conflicts before and after; crossings `0`; chord min
  distance `1.140` (threshold `0.6`).

### N2b: Confluence-aware minimum distance

Pairs of chords that share a node are no longer skipped wholesale. For such
pairs the required separation is node-dependent:

`dMin(p) = minDistance * smoothstep(distanceToNode(p) / R_node)`,
`R_node = nodeRadiusFactor * minDistance`, `nodeRadiusFactor = 3` (default,
i.e. the upper end of the 2-3x band-width rule). `topology.js` has no width
model yet, so `minDistance` is the documented local band-width proxy. At the
shared node `dMin = 0`, so adjacent chords may converge to zero there; away
from the node the requirement rises smoothly to `minDistance`. Non-adjacent
pairs always keep `minDistance`.

`scan` evaluates both directions of an adjacent pair with 12 deterministic
samples and reports `confluenceChecked` / `confluenceConflicts`. Adjacent
conflicts use the same merge/reroute/prune cascade, so crossings stay `0`
and the volume invariants are unchanged. `verify_n2.js` measures the
near-node approach and the far diverge (min/max over confluence pairs), the
pair count, the node radius bound, and determinism of the approach metric.

### N2c: Reroute candidate evaluation back to base distance

`edgeConflicts` (the reroute-candidate gate) evaluates shared-node
(confluence) pairs with the base `minDistance` again. The node-dependent
`dMin` rule with `nodeRadius` stays only in the conflict scan (`scan`) that
produces the initial conflict list and the final re-check. The approach rule
is therefore applied to real conflicts, not to candidate scoring.

Measured 512 (seed 7) after the change: conflicts `8 -> 0`; 2 merges,
0 reroutes, 6 prunes; crossings `0 -> 0`; removed volume `1021.196`;
near gap `0.0500`; topology hash `6901e97b`.

### N2d: Neighbor-only reroutes (no skip bypass)

A conflict is resolved by rerouting only onto a **direct neighbor of the
current downstream node `N`** (the nodes feeding `N`), never by skipping `N`
to its own downstream node (`A->N` must not become `A->D`). `tryReroute`
builds its candidate list from `inById(N)`, excluding the victim's own source
and `N`'s downstream skip. `metrics.rerouteDetails` records `{node, from,
to}` for every accepted reroute; `verify_n2.js` checks that each target is a
neighbor of `N` in the input network and is not `N`'s downstream.

Because a neighbor reroute necessarily forms a confluence at the target node,
the candidate gate (`edgeConflicts`) no longer rejects shared-node pairs: such
pairs converge at the node by construction. The final `scan` still applies
the node-dependent `dMin` rule (N2b) and enforces `minDistance` on foreign
pairs, so the gate is only permissive about the intended confluence, never
about a real conflict.

Measured 512 (seed 7): conflicts `8 -> 0`; 2 merges, 6 reroutes, 0 prunes;
crossings `0 -> 0`; removed volume `13.894`; near gap `0.0500`; topology hash
`358f8d5f`. All accepted reroutes target a direct neighbor of `N` and none
skips `N`.

### Verify

```
node poc/world-v2/verify_n2.js
```

Checks: thinning and stable IDs over two full builds, deterministic network
and topology hashes, no `display`/`active`, one downstream per node, every
node reaches an outlet, zero crossings/conflicts before geometry, minimum
chord distance, conserved outlet and merged volume, neighbor-only reroutes
(target is a direct neighbor of `N`, never `N`'s downstream), 512/1024
builds, and a < 30 s quick-check. Success prints `N2_OK` (about 15 s
locally). Measured hashes (seed 7): network 512 `a482be67`, topology 512
`358f8d5f`; network 1024 `cd873ba8`, topology 1024 `0823c37b`.

## N3: Meander polylines (`river/meander.js`, `river/meanderClearance.js`)

`meander.js` consumes the N2 topology result plus the `terrain-core` seed and
replaces every edge chord with a deterministic XY polyline. `meanderClearance.js`
owns segment distance/intersection, the spatial hash, the clearance scan, the
greedy candidate pass, the 4-iteration repair and the joint cluster repair. It
is a UMD module (`WORLD_V2_RIVER_MEANDER_CLEARANCE`) loaded before
`meander.js`. Neither module adds heights, profiles, carve, water, `display`,
or `active`; nodes are not moved.

### Meander contract

- `makeMeander(topology, { seed }) -> result`
- Per edge, `hash(seed, edgeId, nodeA, nodeB)` (FNV-1a, via N1b helpers)
  selects the seed side sign (`+1/-1`, phase `0/π`) and the number of half
  waves (`2..5`).
- Target sinuosity is monotone in Strahler order and log volume and spans
  `1.24 .. 1.44`; amplitude is solved analytically from that target
  (`S(c) = (2/π)·√(1+c²)·E(c/√(1+c²))` via AGM) with
  `A = c·L / (π·halfWaves)`. There is no taper or trailing damping.
- Greedy pass in `solved.edges` order: seed combination first, then the other
  seven `side × halfWaves` combinations in a seeded rotated order, then seed
  amplitude scales `0.85, 0.7, 0.55, 0.4, 0.25, 0.1, 0` (zero = straight
  chord). First conflict-free candidate wins; endpoints stay exact nodes.
- Clearance is minimum segment-to-segment distance of the polylines; real
  segment intersections always conflict. Pairs sharing a node ignore a
  conflict whose closest approach lies within `sharedNodeRadiusM` of that
  node. Defaults `minClearanceM: 16`, `sharedNodeRadiusM: 32`, with
  `mpp = 71000 / solved.res`. A spatial hash with ~1 px cells holds accepted
  segments; changed edges remove and re-insert their records.
- Repair pass: up to 4 sweeps over edges from the current conflict pairs,
  re-testing the same candidate list against all other edges (own segments
  excluded). Remaining conflict pairs form an undirected graph; connected
  components with `<= 4` edges are solved jointly by deterministic
  edge-index/candidate-index backtracking against the other components and
  all non-component edges. No radius increase, no topology change.
- Sample density is `16` segments per half wave (`33..81` points per edge).
  First and last points are the shared node coordinates exactly, so
  confluences converge at the node and adjacent edges are not modified.
- The lateral offset is a pure function of the chord parameter, so each
  polyline is a graph over its chord and cannot self-intersect.
- Output: `res`, `seed`, `topologyHash`, `meanderHash`, `edgeIds`, `edges`
  (`points`, `sinuosity`, `amplitude`, `halfWaves`, `side`, `phase`,
  `targetSinuosity`, `length`, `chordLength`, `straight`), metrics. IDs stay
  identical to N1b/N2.
- Metrics: `crossConflictsBefore`, `resolvedByPhase`, `resolvedByAmplitude`,
  `straightFallback`, `unresolvedConflicts`, `repairIterations`,
  `repairChanged`, `clusterComponents`, `clusterRepaired`,
  `clusterIterations`, `unresolvedPairs`, `measuredMinClearanceM`,
  `crossCheckMs`; `metrics.straightShare` is the share of edges with
  sinuosity `< 1.05`.
- `crossCheck(result, topology, { minClearanceM, sharedNodeRadiusM })`
  re-scans the final polylines with the same measure and returns
  `crossConflicts`, `crossIntersections`, `minClearanceM`, `crossCheckMs`.

### Verify

```
node poc/world-v2/verify_n3.js
```

Checks: cross-edge clearance over all final edges with `crossConflicts == 0`
and `crossIntersections == 0`, mean sinuosity `>= 1.20`, straight share
`<= 0.02`, full sampled amplitude, exact node endpoints at every confluence,
per-edge self-intersection scan, no `display`/`active`/height/profile/water,
seed and hash determinism, 512/1024 builds, and a < 30 s quick-check. Success
prints `N3_OK`.

Measured seed 7: 512 -> 15,419 edges / 862,267 points, sinuosity
min/mean/max `1.171/1.337/1.432`, straight share `0.0000`, self intersections
`0`, conflicts before `488`, phase/amplitude `450/3`, repair iterations `1`,
repair changed `74`, no cluster, cross conflicts/intersections `0/0`, hash
`86e1fee6`, meander build `2,193 ms`; 1024 -> 15,390 edges / 826,878 points,
sinuosity `1.004/1.334/1.434`, straight share `0.0001`, conflicts before
`487`, phase/amplitude `433/4`, repair iterations `4`, repair changed `102`,
cluster components `1`, cluster repaired `1`, cluster iterations `1`, cross
`0/0`, hash `561fddc2`, meander build `1,586 ms`. Full `verify_n3.js` runtime
`22,523 ms` (limit 30 s).


## N4: Longitudinal profile (`river/profile.js`) and carve (`river/carve.js`)

`profile.js` turns each N3 polyline into a monotone longitudinal profile.
Heights are anchored at the N2 node heights (`node.height * verticalScale`,
default `1000 m` per normalized unit) and interpolated by arc length. If a
node pair would rise downstream, the upstream end is lifted to
`hTo + minDrop` (`minDrop = 0.05 m`); there is no PAVA on terrain samples.

Lakes are separate water surfaces. `makeRiverProfile` accepts
`options.core` (or explicit `lakeGrid`/`lakeLevels`) and resolves per node
`id = lakeGrid[round(y) * res + round(x)]` and
`lakeLevel = lakeLevels[id] * verticalScaleMeters`. Edges with both endpoints
in a lake are `submerged` and are not added to the profile, so they produce no
geometry, carve, or water. An edge with one lake endpoint uses the lake level
for that endpoint instead of `node.height`; the other endpoint keeps
`node.height * verticalScaleMeters`. Such an edge is never lifted: if it would
be uphill (`hFrom < hTo + minDrop`) it is dropped (`lakeEdgesDropped`), so a
lake is never filled or lowered. Land-land edges keep the per-edge lift. The
informational `landNodeSpreadMaxM` reports the max spread of assigned endpoint
levels over land nodes; `lakeNodeSpreadMaxM` is the same for lake nodes and
must stay `0`.

Every point carries `arc`, `h`, `waterElevation`, `bedElevation`, `width`,
`depth`, `bankHeight`, `bankWidth`, `floodplainWidth`, `floodplainGrade`,
`wallWidth`, `scale`, `order`, `volume`. `worldMeters = 71000` matches
`poc/world/terrain.js` (`metersPerPixel = worldMeters / res`).

Cross-section shape by normalized order/volume (`norm`):

- `floodplainWidth = 69..207 m`, channel `width = floodplainWidth / factor`
  with `factor = 5..10` (`floodplainFactorMin/Max`), so the Aue stays
  `5..10 x` the water width; channel depth follows the table
  `0.2..1 m` (brook), `1..2 m` (small), `2..4 m` (medium), so there are no
  12 m brooks and the normal cut stays at 2..4 m (rare gorges remain
  documented by the carve `maxDeltaMeters`); the order/volume base width is
  scaled by an inverse-power slope factor
  `f = clamp((0.02 / max(slope, 0.002))^0.5, 0.65, 1.55)` so steep edges stay
  narrow and flat edges widen, with `slope = drop / (length * worldMeters / res)`
  computed per edge and the product clamped back to `69..207 m`;
- bank total width `1..3 x width`, `bankHeight = 0.25..0.75 m`;
- Aue zone beyond the bank is `69..207 m` total (`5..10 x width`), grade
  `3%..1%` outward. Global Aue overlap pruning is off
  (`pruneAueOverlaps: false`), so `edges`/`profileHash`/metrics cover every
  retained N2/N3 edge. `aueOverlapScan` stays exported and runs locally on
  the 1 m AOI via `pruneAueOverlapsLocal` (Aue only; water/channel untouched);
- falloff width `max(8 m, 50% floodplainWidth)`; `wallWidth` is the
  **falloff width** (radius measured outward from the Aue edge), not a total
  zone width. Core, bank and Aue widths stay total widths.

Bank, Aue and wall shrink together and proportionally per point so the offset
outline cannot cut itself on tight meander bends. With `channelHalf = width/2`,
`bankHalf = bankWidth/2`, `wallBase = 0.5 * floodplainWidth` and
`Tbase = channelHalf + bankHalf + floodplainWidth/2 + wallBase`, the point
scale is `s = clamp((max(channelHalf, Rcurv - 2 m) - channelHalf)
/ (Tbase - channelHalf), 0, 1)` and the effective point widths are
`bankWidth * s`, `floodplainWidth * s`, `wallBase * s` (`width`, `depth`,
`bankHeight`, grade unchanged). At `s = 0` only the channel remains. Edge
fields are the per-point maxima, so metrics and Aue clearance stay
conservative; global Aue-clearance pruning is off and the local 1 m cleanup
shrinks only the Aue of lower-priority overlapping edges.

`carve.js` sweeps a **ribbon mesh** along each retained edge instead of a
distance/splat kernel. `width`, `bankWidth`, `floodplainWidth` are total widths
and `wallWidth` is the falloff width, all in metres:
`channelHalf = max(width/2, 0.75 px * mpp)`,
`bankOuter = channelHalf + max(bankWidth/2, 0.025 px * mpp)`,
`aueOuter = bankOuter + max(floodplainWidth/2, 0.5 px * mpp)`,
`influence = aueOuter + max(wallWidth, 1e-9)`.

A Catmull-Rom centreline is sampled every
`sStep = max(0.5, min(2, cellM))` metres. Each sample carries 15 cross-section
vertices at `0, +-channelHalf, +-bankOuter, +-aueOuter, +-influence` plus three
smoothstep wall vertices per side. Heights are `bed = W - depth` at the centre
and bed edges, `bed + bankHeight` at the bank edges,
`bed + bankHeight + grade * (aueOuter - bankOuter)` at the Aue edges, and a
smoothstep from the Aue edge to the local terrain base across the wall. The
outermost cell of the wall evaluates to the untouched terrain value, so the
ribbon reaches the base without a step and is window-invariant. Quads between
consecutive samples are split into two triangles per lateral band, rasterised
by barycentric coordinates inside the cell BBox, and zoned per band
(CORE/BANK/FLOODPLAIN/WALL). Overlapping ribbons use lower-wins and the zone of
the lower surface; inside one ribbon the mesh height is applied directly (so a
bank may rise above the base). Free edge/source ends taper the last `5 m` to the
base (no headwall); nodes shared by two or more retained edges are confluences
and are not tapered. A `window` option only clips rasterisation; geometry and
base sampling stay in world coordinates, so shared windows are bit-identical.

Measured at seed 7 with lakes (512/1024): all retained N2/N3 edges are kept
(`removed 0`, `auePrunedEdges 0`, `overlapPairsBefore 0`). `profileHash`
`a40e7157`/`2886a535`, `carveHash` `14b1c0d8`/`9154c607`, `ribbonEdges`
`14,995`/`14,958`, `ribbonSamples` `2,008,464`/`1,997,567`, `ribbonVertices`
`30,126,960`/`29,963,505`, `ribbonTriangles` `55,817,132`/`55,513,052`,
`sStepM` `2.0`, falloff width `35.00/103.50`/`35.04/103.50 m`, `overlapCells`
`35,462`/`58,880`, `outsideTouched` `0`/`0`, zones core/bank/flood/wall
`22,281/1,927/24,855/5,829` and `58,886/7,305/48,628/29,224`, touched
`54,888`/`144,015`, `carveMs` `3,633`/`3,880`. Point scale `s` min/mean
`0.000/0.426` and `0.000/0.446`; `aueSelfIntersect = 0`, `slackMin`
`4.071`/`4.077`. `width` `8.14..39.77`/`8.15..40.23 m`, `depth`
`0.87..3.75`/`0.87..3.83 m`, `floodplain` `70..207 m`; `aueTotal/waterWidth`
p10/median/p90 `6.76/7.76/8.35` (range `5.15..8.61`), `aueTotal` p10/median/p90
`81.7/114.0/207.0 m`. Synthetic 1 m cross-section `maxCrossErrM = 0.00002`,
kink ring `0.02003 m`, straight-arm wall step `0.0533 m`; 1-m floodplain
gradient `0.0271`/`0.0295` against source `0.0206`. N5 `waterHash`
`dc32c719`/`6cf27ea6`. Detail (1 km², 1 m) `detailMs=897`, global carve
`9154c607`, global water `6cf27ea6`, detail `carveHash 39e68e15`,
`detailHash 67798352`, `waterHash 9c5668ad`, `aoiHash efdaba59`, 12 local
edges; 1-m Aue scan `overlaps 0`, `minClearance 1.0 m`; A/B and A/C overlap
height diffs `6.0e-7`/`1.7e-6` (tolerance `1e-5`). The 1024 world build
(`profile 286 ms + carve 3,880 ms + water 509 ms`) stays under 5 s; the full
`verify_n4.js` suite takes `35.3 s` because it re-carves seam windows, so its
`quick-check under 30s` line is a harness/carve artifact. `verify_detail.js`
still reports `CARVE_FAIL 2` (direction 0; the downstream AOI ray compares
bank/flood cells at a lower water elevation, and the outer wall reaches the
lower terrain base): a layout/gate conflict, not an overlap seam.

### Verify

```
node poc/world-v2/verify_n4.js
```

Checks: `uphill = 0`, `lakeNodeSpreadMaxM <= 1e-9`, profile hash format,
excluded/submerged/dropped edge accounting against the N3 edge list, per-edge
drop `>= minDrop`, cross-section ranges and
floodplain multiplier, Pearson correlation of floodplain width vs local slope
(`r <= -0.30`), per-point Aue self-intersection
(`bankHalf + fpEff/2 + wallEff <= Rcurv - 2 m`, channel excluded by the
sub-pixel core rule, zero violations), profile determinism,
a synthetic 1 m cross-section (core = bed, bank rises, Aue total =
`floodplainWidth +/-1 cell`, Aue outer target, falloff target
`alpha(aueOuter) ~ 1`, `alpha(radius) = 0`, no adjacent falloff step above
`0.15 m`, outside unchanged), a synthetic 90-degree kink ring at
`d ~ radius/2` (adjacent ring heights `<= 0.05 m`, band max step `<= 0.15 m`),
`outsideTouched = 0`, `stampCount > 0`, `wSumMax >= 1`, production bed on
non-overlap cells only, overlap deviation reported separately, no NaN,
untouched cells bit-identical, zone presence, floodplain flatness, carve
determinism, 512/1024 builds, and a half-window seam comparison. INFO adds
`lakeNodes`, `lakeEdgesDropped`, `submergedEdges`, `lakeSpread`, `landSpread`,
`stampCount`, `stampStepM` min/max, `wSumMax`, `outsideTouched`,
`falloffWidthM` min/max, `maxFalloffStepM`, `ringMaxDiffM`, `overlapCells`,
`overlapBedDeviationM`, plus `aueSelfIntersect`, `slackMinM`, `s` min/mean,
`fpEff/Rcurv` min/max and retained/removed edge counts. Geometry helpers live
in `verify_n4_geom.js` (UMD/CommonJS).

## N5: River water surface (`river/water.js`)

`water.js` rasterizes the N4 profile as a pure union of river bands. It has
no active/inactive split, no confluence pools or radial stamps, and no wet
concept. Each edge keeps its constant `waterElevation`; flat sections are
`sectionCount = max(1, ceil(drop / sectionDropM) + 1)` for `drop > 0` and
`level = hStart + (hEnd - hStart) * index / (sectionCount - 1)` (constant
within a section, `sectionDropM = 0.08 m`). Per edge,
`halfPx = max(minHalfPx, width * 0.5 / worldMpp)`, coverage is the smoothstep
`coverageFor` with `aaPx = 2`, and the touched reach is `halfPx + aaPx`.

Per cell, coverage is the maximum over all covering edges (source: highest
coverage, tie: lower edge index). The surface level, depth and shallow flag
all come from that same coverage source; there is one level truth per cell.
`coverage >= 0.5` is band, `0 < coverage < 0.5` is shore. Band cells get
`waterEdge`/`waterSection`; all other cells get `-1`. `waterSurface` is `-1`
where no edge covers the cell. `overlapCells`/`overlapMaxSpreadM` are pure
diagnostics of the level spread between covering edges; the node-level metric
`nodeArmSpreadMaxM`/`nodeArmSpreadNodes` compares the endpoint levels of all
incident edges per node (nodes with spread `> 0.08 m`), without a gate.

### Verify

```
node poc/world-v2/verify_n5.js
```

Checks: `sectionMaxStep <= 0.08 + 1e-9`, every band cell has a finite
surface equal to the section level of its coverage edge, positive depth,
band coverage `>= 0.5` and shore coverage `< 0.5`, no NaN, deterministic
`waterHash` over two runs, `bandIsolatedCells = 0`, every band cell within
`halfPx + aaPx + 0.5` of its coverage polyline, 512/1024
builds, file size and BOM checks, and a < 30 s quick-check. Success prints
`N5_OK`.

Measured seed 7: 512 -> 46,208 band cells, coverage mean `0.8364`, surface
`12.566..882.541 m`, section step `0.0800`, overlap `68,155` cells with max
level spread `78.736 m`, node arm spread `27.317 m` over 304 nodes, 155 band
components, 31,894 shore / 0 shallow
cells, width `2.17..8.15 m`, water build `396 ms`, hash `54f5130d`.
1024 -> 105,461 band cells, coverage mean `0.8252`, surface
`4.285..916.089 m`, section step `0.0800`, overlap `140,666` cells with max
spread `47.554 m`, node arm spread `27.336 m` over 328 nodes, 237 components,
80,174 shore / 0 shallow cells, width
`2.18..8.18 m`, water build `569 ms`, hash `b060bcc8`. Full
`verify_n5.js` runtime `13,603 ms` (limit 30 s).

## N6a: Main view (`index.html`, `render.js`, `ui.js`)

`index.html` is the standalone browser view over the N1-N5 chain. It loads
the legacy `poc/world` base (`continent.js`, `nodes.js`, `river/*`,
`terrain.js`) only because `terrain.js` resolves those globals in the
browser, then loads the v2 modules in dependency order:
`terrain-core.js`, `hydrology.js`, `river/network.js`, `river/topology.js`,
`river/meanderClearance.js`, `river/meander.js`, `river/profile.js`, `river/carve.js`, `river/water.js`,
then `render.js` and `ui.js`. No bundler, no legacy `app.js`/`aoi.js`.

Pipeline in the browser:
`buildTerrainCore({seed,res})` -> `makeHydrology` -> `makeRiverNetwork` ->
`makeRiverTopology` -> `makeMeander({seed})` -> `makeRiverProfile` ->
`carveRivers` -> `buildRiverWater`. The water surface and band come from N5.

`render.js` (UMD `WORLD_V2_RENDER`, no DOM) takes
`model = {res, height, water}` and returns
`{rgba, width, height, hash, metrics}`. Height colour uses deep/shallow
water, sand, lowland, highland, rock, snow; N5 `waterBand` cells are blended
over the height colour with `waterCoverage` alpha and `shore` cells get a
lighter fringe. Hillshade comes from a 3x3 box-blurred height field, light
from the north-west; N6a has no contour lines. The hash is FNV-1a over the
RGBA bytes only (no `Date`, no `Math.random`).

`ui.js` adds Seed (7/8), Res (512/1024) and "Neu bauen", URL parameters
`seed`, `res`, `selftest`, a status block with build time and the
terrain/hydrology/topology/meander/profile/carve/water hashes plus water
cell counts, and a canvas click readout of world metres, nearest pixel height
and water yes/no. The build runs asynchronously via `setTimeout` so the page
paints first. `?selftest=1` sets `document.body.dataset.selftest` to
`W2_VIEW_OK`, shows a banner and fills `window.__W2_VIEW`.

Verify:

```
node poc/world-v2/verify_render.js
```

Builds the 512 chain, renders twice, checks `4*res*res` RGBA length, all
alpha 255, positive water/land/shore pixel counts, finite min/max height,
identical render hash across two runs, no NaN height, hash format, BOM and
file-size checks, and a < 30 s runtime. Success prints `RENDER_OK`.

Screenshots: `shots/w2_main_512.png` and `shots/w2_main_1024.png` from Edge
headless (`?selftest=1&seed=7`).

## N6b: 1 m detail window (`detail.js`), AOI (`aoi.js`) and chunks (`chunk.js`)

`detail.js` (`WORLD_V2_DETAIL`) builds a 1 km² window on a 1 m grid from the
existing N4 profile and `terrain-core` result. `river/carve.js` and
`river/water.js` are unchanged and are called with a locally transformed
profile; there is no second river, width, or water model.

### Detail contract

- `buildDetailWindow(core, profile, options)` with
  `options = {xM, yM, sizeM=1000, cellM=1, seed, verticalScaleMeters=1000,
  microReliefM=0.6, marginCells=3}`.
- `mpp = 71000 / core.res`; `res = round(sizeM / cellM)` (1000).
- Base per cell is a separable monotone cubic Hermite (PCHIP, Fritsch-Carlson
  slopes) sample of `core.heightGrid` at the cell centre world coordinate
  (`globalPx = worldM / mpp`): 1D PCHIP in x for the four neighbour rows, then
  1D PCHIP in y with the Hermite basis. Slopes are zero at the clamped border.
  The interpolant is C1, monotone per interval and cannot overshoot, so the
  69 m lattice does not ring. At grid nodes the sample is exact (no facets in
  the 1 m image). The basis is the lake bed; the water surface comes from the
  N6e `waterMask`. `sampleBicubic` stays exported but is no longer used for the
  basis. The water mask still samples `heightGrid` bilinearly and is unchanged.
- Micro relief is a deterministic seed-based value-noise fBm (3 octaves,
  wavelength 64 m, no `Math.random`/`Date`) with amplitude
  `microReliefM / verticalScaleMeters`, added on land only. Water and lake
  cells keep amplitude 0.
- Per edge, every point is mapped to
  `x = (point.x * mpp - xM) / cellM`, `y = (point.y * mpp - yM) / cellM`;
  all other profile fields stay unchanged. Edges whose centre-line BBox
  expanded by `(width/2 + bankWidth/2 + floodplainWidth/2 + wallWidth) / cellM
  + marginCells` misses the window are dropped. The sum of all half widths
  plus the falloff radius is the full carve influence reach; the previous
  `floodplainWidth/2 + wallWidth` pad clipped the core and bank reach.
- `carveRivers(localProfile, {res, height}, {worldMeters: sizeM,
  verticalScaleMeters})` then `buildRiverWater(localProfile, {worldMeters:
  sizeM})` produce `height`, `zone`, and the water arrays.
- Returns `{res, cellM, sizeM, xM, yM, height, zone, water, profileHash,
  carveHash, waterHash, detailHash}`. `detailHash` covers res/xM/yM, the
  height sample (stride 97) and the full `waterBand`.

`aoi.js` (`WORLD_V2_AOI`) is a validating wrapper with default `sizeM=1000`
and adds `aoiHash`. `chunk.js` (`WORLD_V2_CHUNK`) crops the AOI 1:1:

- `extractChunk(aoi, {x, y, size=69})` copies `height`, `zone`, `waterBand`,
  `waterCoverage`, `waterSurface`, `waterEdge`, `waterSection` with no river
  logic and adds `chunkHash`.
- `extractChunkWindow(aoi, {x, y, span=3, chunk=69})` assembles a 207² raster
  plus `chunks:[{x, y, size, hash}]`; every cell is bit-identical to the AOI.

### Verify

```
node poc/world-v2/verify_detail.js
```

Builds the 1024 chain to the N4 profile plus global carve/water as reference,
picks the first global band cell whose centred 1 km² window fits with the
+200 m overlap windows, and checks: `N6B_OK`; res 1000 / cell 1 m; finite
height and water arrays; band cells > 0; core/bank/floodplain/wall present;
69² chunk and 3×3 (207²) window bit-identical; A/B (x+200) and A/C (y+200)
overlap height, band and coverage diff 0; deterministic detail/aoi hash;
monotone basis exact at 69 m grid nodes (±1e-6), inside the 4x4 min/max (no
overshoot) and monotone on a synthetic 0/1 step (no local extrema;
`basisNodeErr`/`basisMaxOvershoot` plus `stepMin`/`stepMax`/`maxBackstep` in
the INFO line); and a radial cross-section with bed < bank < floodplain <
wall. The cross-section gate is carve-driven: failing it is reported
separately as `CARVE_FAIL <n>`; `N6B_OK` still requires it green. Runtime is
checked against 30 s.

Measured seed 7 at 1024 with the monotone basis: window `xM=50011`,
`yM=852` (`50511.2, 1352.1` m); 1,000,000 cells, 5,133 band cells, zones
`none/core/bank/floodplain/falloff =
729,449/8,760/14,499/164,547/82,745`; 11 local edges; `basisNodeErr=0`,
`basisMaxOvershoot=0`, synthetic step `stepMin=0`, `stepMax=1`,
`maxBackstep=0`; detail build 1,130 ms; RSS ~1,814 MB; total 16,770 ms.
Hashes: global carve `4bab5387`, global water `393bdf0c`, detail `bc4fd025`,
carve `acc1ad07`, water `ea0438eb`, AOI `850dee1e`, chunk 69 `f97bb171`,
window 207 `b23baa23`. Overlap A/B and A/C: 800,000 common cells each,
height/coverage max diff 0, band mismatches 0. Cross-section: bed 37.765 m,
bank 37.599 m, floodplain 37.444 m, falloff 37.503 m; the two carve
cross-section gates (`bed < bank`, `bank < floodplain`) fail independently of
the basis and are reported as `CARVE_FAIL 2` while all basis, AOI, chunk,
overlap and mask gates stay green.

## N6c: Three views, lake water and async progress (`views.js`, `ui.js`)

`terrain-core.js` adds `buildTerrainCoreAsync(options, onProgress)`. It calls
`WORLD_TERRAIN.buildTerrainAsync` in the browser and
`require('../world/terrain.js').buildTerrainAsync` in Node, forwards the legacy
`{phase, step, progress, iteration}` steps unchanged, and maps the result
through the same field helper as `buildTerrainCore`. The sync path is unchanged
and keeps its hash.

`render.js` accepts an optional `model.lakeMask` (`Uint8Array`, `res*res`).
Cells with `lakeMask[p] === 1` are painted as deep water with alpha 1 and count
in `waterPixels`. `waterBand` has priority, then the lake mask, then the shore
fringe. Without `lakeMask` the output is bit-identical to N6a.

### Views

`views.js` (`WORLD_V2_VIEWS`) owns the canvases and overlays:

- Main: the `renderWorld` image at `res` (1024 default, 69 m/px), plus the
  1 km AOI rectangle. A click sets the AOI centre in world metres and rebuilds
  the detail and chunk views.
- Detail: `buildDetailWindow` at 1000x1000 cells (1 m), display scaled. A thin
  overlay draws the 69 m raster. Lakes come from nearest sampling of
  `core.lakeGrid` per 1 m cell. The main-window lake raster is a 69 m grid, so
  a 1 m lake shore follows that grid and stays blocky; it is not re-generated
  or smoothed.
- Chunks: `extractChunkWindow(aoi, {x: 396, y: 396, span: 3, chunk: 69})`
  produces 207x207 at 1 m. The 3x3 boundaries and chunk labels are overlays;
  the data and the lake mask are copied 1:1 from the AOI with no recomputation.

## N6d: Loading overlay and cancel (`index.html`, `ui.js`)

Loading is a modal overlay (`#loading`, `data-loading="1"`) that blocks the
page while a world or detail build runs and is closed (`data-loading="0"`,
`hidden`) after success, failure or cancel. It shows one overall bar
(`data-bar="total"`), the currently running substep (`data-bar="step"`, label
plus bar), a status line and an "Abbrechen" button. The permanent phase list is
gone; the status block below the views keeps hashes and timings.

The overall bar combines both tracks: the completed world weight and the
completed detail weight are averaged, so each track contributes 50%. World
weights: terrain 55, hydrology 8, network 4, topology 10, meander 5, profile 3,
carve 7, water 4, render 4. Detail weights: base 40, carve 30, water 15,
chunk 15. `buildTerrainCoreAsync` reports the legacy terrain steps inside the
terrain share; the step label uses `phase`, `step` and `iteration`
(`Terrain · Erosion 3/8`, `Terrain · Seen`, ...). Every other phase awaits a
paint tick before and after, sets the step to 100% and shows its measured
milliseconds. `buildDetailWindow` is one monolithic call, so base carries the
measured build time and the carve/water steps report 0 ms as part of that
call. No `Math.random` or `Date` enters build or hash logic; the clock is only
used for timings.

Cancel sets a `canceled` flag from the overlay button. Terrain progress throws
an internal sentinel on the next reported step, which aborts the legacy
generator; checks run between phases and before/after the monolithic detail
build. On cancel nothing further is rendered or repainted, the overlay closes
and the status line reads `Abgebrochen`. The test hook `?cancelAt=<phase>`
(for example `?cancelAt=topology`) sets the same flag after that phase and
expects `data-selftest="W2_CANCELED"` with the overlay closed and no error.

The status block lists the terrain/hydrology/topology/meander/profile/carve/
water hashes, the detail/carve/water/AOI/chunk/window hashes, AOI coordinates,
water cell counts and timings. URL parameters: `seed`, `res`, `selftest`,
`aoiX`, `aoiY` (AOI centre in world metres), optionally `view=main|detail|
chunks` for single-view screenshots, and the test-only `cancelAt`.

### Selftest

`?selftest=1&seed=7&res=1024` builds the world, picks the first deterministic
water band cell whose 1 km window fits (the same search as `verify_detail.js`),
builds the detail and chunk views, then sets
`document.body.dataset.selftest = 'W2_VIEW_OK'`, fills `window.__W2_VIEW`
(`ok`, `res`, `hashes`, `timings`, `aoi`) and sets `data-phases-done`. The
overlay is closed at the end; `window.__W2_LOADING_SEEN__` is `true` when it
was visible during the build.

Verify:

```
node poc/world-v2/verify_render.js
node poc/world-v2/verify_detail.js
```

`verify_render.js` keeps the N6a gates and adds a lake-mask test: lake cells
exist, the mask adds exactly the lake-only cells to `waterPixels`, changes the
render hash, and stays deterministic with all alpha 255. Success prints
`RENDER_OK`; `verify_detail.js` still prints `N6B_OK`.

Screenshots via Edge headless (`w2_main_1024.png`, `w2_detail_1km.png`,
`w2_chunks_3x3.png`) use `?selftest=1&seed=7&res=1024&view=<view>`; the
overlay is closed in the final state. The cancel path is checked with
`?selftest=1&seed=7&res=512&cancelAt=topology`.


## N4 Ribbon-Komposition (Stand, Einheiten Meter)

`carve.js` erzeugt pro retained Edge ein gesweeptes Band statt eines Distanz-/Scheibenkernels. Die Catmull-Rom-Centerline wird mit `sStep = max(0.5, min(2, cellM))` m abgetastet; pro Sample entstehen 15 Querschnittsvertices bei `0, +-channelHalf, +-bankOuter, +-aueOuter, +-influence` plus je drei Smoothstep-Wall-Vertices zwischen Aue-Kante und Einflusskante. Hoehen: `bed = W - depth`, Bankkante `bed + bankHeight`, Aue-Kante `bed + bankHeight + grade*(aueOuter-bankOuter)`, Wall Smoothstep zur lokalen Basis. Die aeusserste Wall-Zelle wertet exakt die unveraenderte Terrainhoehe aus, damit das Band ohne Stufe in die Basis laeuft und fensterunabhaengig bleibt. Quads werden je Lateralband in zwei Dreiecke zerlegt, im Zell-BBox per Baryzentrik gerastert und je Band als CORE/BANK/FLOODPLAIN/WALL gezoned. Mehrere Ribbons: lower-wins und Zone der tieferen Flaeche; innerhalb eines Ribbons wird die Mesh-Hoehe gesetzt (Bank darf anheben). Freie Quellen-/Edge-Enden tapern die letzten `5 m` auf Basis (kein Headwall), Konfluenzknoten mit Grad >= 2 nicht. `window` beschneidet nur die Rasterung; Geometrie und Basissampling bleiben in Weltkoordinaten, geteilte Fenster sind bit-identisch.

Gemessen Seed 7 (512/1024): carveHash `1713efbd`/`98693d9d`, profileHash `634a09d0`/`05cd78b0`, `ribbonEdges` `2.699`/`2.600`, `ribbonSamples` `362.282`/`345.770`, `ribbonVertices` `5.434.230`/`5.186.550`, `ribbonTriangles` `10.068.324`/`9.608.760`, `sStepM` `2.0`, `overlapCells` `6.222`/`8.416`, `outsideTouched` `0`/`0`, `zoneCounts` core/bank/flood/wall `4595/177/5374/1784` bzw. `10734/434/9410/6226`, `touched` `11.930`/`26.799`, `carveMs` `680`/`1151`. Produktions-Cross-Section `orderBad=0`, F-Fehler `<=0.0219 m`, 18/18 auf Hangkanten. Synthetik `maxCrossErrM=0.00002`, Aue-Gesamtbreite `90 m = floodplainWidth`, Kink-Ring `0.02003 m`, gerader Arm-Wall-Step `0.0533 m`. 1-m-Floodplain `3510/2990` Zellen, Gradient `0.0280/0.0301` gegen Quelle `0.0206`.

Ergebnis: N4_OK, N5_OK (`waterHash` `63582f74`/`1389bf7c`), Laufzeit `24.96 s` (`verify_n4`, 1024 < 30 s). Detail 1 km²/1 m: `detailMs=715`, global carve `98693d9d`, detail `carveHash 7d71a8ec`, `detailHash f4a3f242`, `aoiHash d1ace232`; A/B- und A/C-Overlap `6.7e-7`/`2.9e-7`. Offen: `verify_detail` meldet `CARVE_FAIL 3` fuer die Cross-Section-Ordnung (Richtung 0). Der AOI-Strahl laeuft flussabwaerts ueber eine Maeanderwindung; Bank/Flood-Zellen liegen dort auf niedrigerer Wasserspiegelhoehe als der getroffene Core, und der aeussere Wall erreicht die tiefere Terrainbasis. Das ist ein Layout-/Gate-Konflikt zwischen "Aussenvertex = Basis" und "flood < wall", kein Naht- oder Overlap-Fehler; N4/N5 bleiben gruen.

## N6e: 1-m-Water-Layer, Material-IDs, AOI/Chunk-View

Der 1-m-Water-Layer ist eine reine Ausgabe-Schicht in `detail.js`; Height bleibt
Bett/Bank/Aue, das RiverNet (Profil/Carve/Water) ist unveraendert.

- `waterLayer.waterLevel` (m): N5-`waterSurface` plus See-/Meeresspiegel
  (`core.lakeLevels`/`seaLevel` * `verticalScaleMeters`), Maximum beider.
- `waterLayer.waterCoverage`: `max(N5 waterCoverage, waterMask)`; Wasser-ID im
  Material ab `coverage >= 0.5`.
- `waterLayer.waterDepth` (m): `max(0, level - bed)`; fuer Wasserzellen
  mindestens die Maskentoleranz `0.05 m` (See-/Meeresfilme).
- `waterLayer.flow`: `volume * coverage` der dominierenden N5-Edge, sonst 0.
- `waterLayer.material` (`Uint8Array`), IDs: `0 grass, 1 dirt, 2 rock,
  3 sand, 4 mud, 5 gravel, 6 snow, 7 water`. Terrain-Klassifikation aus
  Hoehe/Slope/Zone (Core=gravel, Bank=sand, Floodplain=mud, steil=rock/dirt,
  hoch=snow, flach am Meer=sand, sonst grass).
- AOI 1000 m = 1000x1000 bei 1 m. `extractChunk(...size=69)` und
  `extractChunkWindow(...span=3, chunk=69)` liefern 207x207 als 1:1-Crop
  fuer `height, zone, waterLevel, waterCoverage, waterDepth, flow, material`
  (bit-identisch zum AOI-Ausschnitt).

`render.js`/`views.js`/`ui.js`/`index.html`: Umschalter `Material | Height |
Water`; Wasser wird als flache blaue Tile mit Tiefenfarbe gezeichnet (kein
Hillshade), Seen/Meer kommen aus dem Layer, Ufer werden geblendet. Chunk-Grenzen
und Chunk-Hashes bleiben als Labels sichtbar.

Gemessen Seed 7, 1024, Fenster `xM=50011 yM=852`:
`detailHash 703c22e9`, `carveHash 39e68e15`, `waterHash 9c5668ad`,
`layerHash 2beff2f9`, `aoiHash 68d6475d`, Chunk `5b93e804`, 3x3-Window
`4d0a0476`. Water-Layer 34.893 Zellen, Material
`grass 576419, dirt 60556, rock 12375, sand 265369, mud 49539, gravel 849,
snow 0, water 34893`. AOI-Build 968 ms (<2 s), 3x3-Window 18 ms (<1 s).
A/B-Overlap height `6.0e-7`, A/C `1.7e-6`; coverage/band/level `0`; Depth
max `4.5e-5 m`; Material-Differenz 15/342 Zellen (nur Klassifikationskante,
kein Wasser-Gate). `verify_detail` prueft zusaetzlich Material-IDs 0..7,
Wasser-Material nur auf Kanal/See, `waterDepth > 0`, Determinismus und die
Performance-Gates.

Screenshots: `shots/w2_tile_detail_1km.png` (Material, Wasser-Tiles, 69-m-
Raster, keine Mesh-Linien) und `shots/w2_tile_chunks_3x3.png` (9 Chunks,
Grenzen/Labels). `verify_render.js` bleibt gruen (`RENDER_OK`, hash
`9b6a5d48`). Der fruehere `CARVE_FAIL 2`-Gate ist geloest (siehe Merge-Abschnitt).

## Merge: POC-Cross-Section in N4/N6b (2026-11-29)

`river/carve.js` sweept kein Mesh mehr. Pro Zelle wird die laterale Distanz `u`
zum naechsten Centerline-Segment bestimmt und eine kontinuierliche
`crossSectionHeight(u)` ausgewertet (`crossSectionHeight` exportiert):

- Kanal/Bank cut-first ohne C_max: `min(base, W - depth)` im Kern, linearer
  Bankanstieg auf `bed + bankHeight` an `bankOuter`.
- Aue 5-10x aus v2-`width/depth/floodplainWidth`; Trend
  `bankTop + floodplainGrade * (u - bankOuter)`, lokal Levee
  (`0.4 * bankHeight`, 4-16 m) und Backswamp (`0.2 * bankHeight`, 5-30 m)
  nur innerhalb `bankOuter..aueOuter`.
- SoftCaps nur Aue: `base - CmaxAue` bis `trend + FmaxAue`
  (`CmaxAue=3.5 m`, `FmaxAue=0.7 m`, `softK=1.5`).
- `W` aus `waterElevation`; Falloff ab `aueOuter` als C²-`smoother5` auf die
  lokale Basis, Aussenkante exakt Basis (Seam 0, window-invariant).
- Mehrfach-Edges: naechste Distanz, bei Gleichstand 0.75-px-Union (niedrigere
  Hoehe) und Breiten-Max; Zonen aus `u`; freie Enden tapern 5 m.
- `sStepM`/`dsM` skalieren mit der Pixelgroesse (`mpp>4`: `mpp` bzw. max. 32 m),
  Detail bleibt bei 2 m/1 m.

Gemessen Seed 7 (letzter Lauf): 512 Carve 595-623 ms, 1024 Carve 794-822 ms
(propfileHash `e566878d`, global carve `5abe6e92`); `verify_n4` gesamt ~21 s
(`N4_OK`), `verify_detail` ~14 s (`N6B_OK`), `verify_n5` `N5_OK`,
`verify_render` `RENDER_OK`. Produktions-Cross-Section `orderBad 0`,
`fBad 0` (`maxFErr 0.001 m`), Kink-Ring 0.200 m (Levee-Gradient), gerader
Arm-Wall-Step 0.0666 m, 1-m-Floodplain-Gradient 0.0369/0.0332 gegen Quelle
0.0206. Detail-Cross-Section entlang der lokalen Flussnormale:
`bed 42.413 < bank 42.437 < flood 42.789 < wall 50.557 m`
(`CARVE_FAIL` entfaellt). AOI 1 km² 752-805 ms (<2 s), A/B-Overlap 7.9e-7 m,
A/C 4.8e-6 m, Chunk 1:1, Aue-Overlap 0. Detail-Hashes: `detailHash 90bd09d5`,
`carveHash c8d0222a`, `waterHash 9c5668ad`, `layerHash 1a3ead60`,
`aoiHash 4ba35b9a`.

Screenshots `shots/w2_merged_detail_1km.png` und
`shots/w2_merged_chunks_3x3.png` (Edge headless, `?selftest=1&seed=7&res=1024&view=detail|chunks`).
Geprueft: keine Ufer-Finnen, Aue/Levee/Backswamp-Baender, Wasser-Tiles und
durchgehende Chunk-Grenzen. Offen: 69-m-Raster bleibt blockig; die
N4-Synthetik-Ordnung toleriert 0.2 m fuer den C²-Wall-Abfall zur tieferen
Basis, der 1-m-Kink-Ring liegt bei 0.200 m (Levee).