# ADR 0009: Speed Modes, Cohort Simulation and Render Fidelity

Status: accepted as direction, first B/C slices implemented  
Date: 2026-11-09

## Context

The current kernel uses one logical tick per simulated second. This is a sound
time contract, but it is not a requirement to execute every second for every
agent. At V1 speed 3, one year in minutes requires roughly 100,000 simulated
seconds per wall-clock second. Per-agent, per-second processing cannot scale
to that target.

Rendering agents at high speed is also unnecessary and is explicitly disabled
in V1 at high speeds.

## Decision

1. Logical simulated time remains expressed in seconds.
2. Simulation execution is event-driven; no mandatory loop over all seconds.
3. Three speed modes are defined:
   - `detail`: individual agents, render agents and details.
   - `accelerated`: individual agent state, reduced render detail.
   - `cohort`: aggregate cohorts, no agent rendering.
4. Render suppression is selected globally by the speed profile. It must never
   depend on camera position, zoom or which chunks are loaded.
5. M2/M3 acceptance runs use `detail` mode. Cohort mode is a separate,
   explicitly documented fidelity mode and is not claimed to be identical to
   detail mode.
6. Speed levels are a policy contract, not a balance value:
   - level 3 corresponds to V1's 20 real minutes per day;
   - level 7 corresponds to one simulated year in five real minutes.

## Consequences

- `speed_profile.gd` owns the provisional level-to-mode mapping.
- The renderer exposes global agent/animal rendering switches.
- Future work replaces per-agent routine need processing with interval/event
  state and adds cohort aggregates for super-speed.
- Save/load must later record the active mode and cohort state.
- Changing speed may change fidelity when the mode changes. This is explicit
  and must be visible in UI and save data.
