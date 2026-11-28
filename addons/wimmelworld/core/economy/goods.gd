class_name WWGoods
extends RefCounted

## Minimal goods vocabulary for the M3a economy. Keeping this small makes the
## production/logistics loop easy to reason about; more goods can be added
## later without changing the transport code.

const FOOD := &"food"
const WOOD := &"wood"
const STONE := &"stone"

const ALL := [FOOD, WOOD, STONE]

## Base values in coins. Food is the only good currently traded; wood and stone
## are construction inputs and become relevant for deeper trade later.
const BASE_PRICE := {FOOD: 2, WOOD: 1, STONE: 2}
