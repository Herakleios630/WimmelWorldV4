extends RefCounted

## Pure, deterministic camera model for the view layer (V2-701).
##
## Owns only presentation state: world center, zoom and viewport size. It never
## reads or writes simulation state, never touches RNG, clock or scheduler and
## has no Node/renderer dependency. Every setter rejects invalid values with
## `false` and leaves the current value unchanged. `visible_world_rect()` is
## derived from the stored values only.

const DEFAULT_CENTER: Vector2 = Vector2.ZERO
const DEFAULT_ZOOM: float = 1.0
const DEFAULT_VIEWPORT_SIZE: Vector2 = Vector2(1280.0, 720.0)

var _center: Vector2 = DEFAULT_CENTER
var _zoom: float = DEFAULT_ZOOM
var _viewport_size: Vector2 = DEFAULT_VIEWPORT_SIZE


func center() -> Vector2:
	return _center


func zoom() -> float:
	return _zoom


func viewport_size() -> Vector2:
	return _viewport_size


func set_center(value: Vector2) -> bool:
	if not _is_finite_vector(value):
		return false
	_center = value
	return true


func set_zoom(value: float) -> bool:
	if not _is_finite_number(value) or value <= 0.0:
		return false
	_zoom = value
	return true


func set_viewport_size(value: Vector2) -> bool:
	if not _is_finite_vector(value):
		return false
	if value.x <= 0.0 or value.y <= 0.0:
		return false
	_viewport_size = value
	return true


## World-space rectangle covered by the viewport at the current zoom.
##
## Zoom magnifies the world, so the visible world extent is
## `viewport_size / zoom`. The rectangle is centered on `center`. Pure query,
## no simulation access.
func visible_world_rect() -> Rect2:
	var extent: Vector2 = _viewport_size / _zoom
	return Rect2(_center - extent * 0.5, extent)


func _is_finite_number(value: float) -> bool:
	return not (is_nan(value) or is_inf(value))


func _is_finite_vector(value: Vector2) -> bool:
	return (
		_is_finite_number(value.x)
		and _is_finite_number(value.y)
	)
