class_name WWFreeCamera
extends Camera2D

## Pan with right/middle mouse drag, zoom with the wheel. Position is clamped
## to the world rectangle so the view cannot get lost.

var world_bounds := Rect2()
var min_zoom := 0.5
var max_zoom := 6.0

var _dragging := false


func setup(bounds: Rect2, center: Vector2, start_zoom: float) -> void:
	world_bounds = bounds
	position = center
	var z := clampf(start_zoom, min_zoom, max_zoom)
	zoom = Vector2(z, z)
	_clamp_position()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed:
			_set_zoom(zoom.x * 1.15)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			_set_zoom(zoom.x / 1.15)
		elif event.button_index == MOUSE_BUTTON_RIGHT or event.button_index == MOUSE_BUTTON_MIDDLE:
			_dragging = event.pressed
	elif event is InputEventMouseMotion and _dragging:
		position -= event.relative / zoom
		_clamp_position()


func _set_zoom(value: float) -> void:
	var z := clampf(value, min_zoom, max_zoom)
	zoom = Vector2(z, z)
	_clamp_position()


func _clamp_position() -> void:
	if world_bounds.size == Vector2.ZERO:
		return
	position.x = clampf(position.x, world_bounds.position.x, world_bounds.end.x)
	position.y = clampf(position.y, world_bounds.position.y, world_bounds.end.y)
