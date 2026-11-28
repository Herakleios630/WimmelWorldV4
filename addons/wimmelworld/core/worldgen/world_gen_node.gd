class_name WWWorldGenNode
extends RefCounted

## Base for a single step in the world generation graph. Nodes are pure
## transforms over the map plus a shared context dictionary, which makes the
## pipeline reorderable and data-driven.

var params: Dictionary = {}


func configure(p_params: Dictionary) -> void:
	params = p_params


func get_type_id() -> StringName:
	return &"base"


func apply(_map: WWWorldMap, _ctx: Dictionary) -> void:
	pass
