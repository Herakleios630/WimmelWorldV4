class_name WWHash
extends RefCounted

## Small deterministic hash helpers. Used where we want per-tile variation
## that does not depend on iteration order or on how many consumers drew from
## a shared RNG.


static func hash32(x: int, y: int, seed_value: int) -> int:
	var h := (x * 374761393 + y * 668265263 + seed_value * 1274126177) & 0xFFFFFFFF
	h = (h ^ (h >> 13)) * 1274126177
	h &= 0xFFFFFFFF
	h = h ^ (h >> 16)
	return h & 0x7FFFFFFF


static func hash01(x: int, y: int, seed_value: int) -> float:
	return float(hash32(x, y, seed_value)) / 2147483647.0
