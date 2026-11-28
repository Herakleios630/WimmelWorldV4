extends Node

## Tests für den eigenen V2-Jobkatalog.

const JobCatalogScript = preload("res://src/data/job_catalog.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_default_catalog()
	_test_invalid_catalog()
	if _failures.is_empty():
		print("V2_JOB_CATALOG_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_JOB_CATALOG_TESTS_FAILED: " + failure)
		print("V2_JOB_CATALOG_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_default_catalog() -> void:
	var catalog = JobCatalogScript.new()
	_check(catalog.load_defaults(), "default job catalog loads")
	_check(catalog.is_valid(), "default job catalog is valid")
	_check_eq(catalog.job_count(), 12, "twelve core jobs")
	for id in [
		"farmer", "woodcutter", "miner", "gatherer", "hunter", "butcher",
		"shopkeeper", "carrier", "builder", "soldier", "beggar", "unemployed",
	]:
		_check(catalog.has_job(id), "job '%s' exists" % id)
	var farmer: Dictionary = catalog.get_job("farmer")
	_check_eq(farmer["workplace_kind"], "field", "farmer works on fields")
	_check_eq(farmer["seasonal"], true, "farmer is seasonal")
	_check_eq(farmer["primary_resource"], "grain", "farmer produces grain")
	var ids: Array[String] = catalog.ids()
	var sorted_ids: Array[String] = ids.duplicate()
	sorted_ids.sort()
	_check_eq(ids, sorted_ids, "job ids are sorted")
	_check_eq(catalog.get_state()["schema_version"], 1, "catalog state schema")


func _test_invalid_catalog() -> void:
	var bad = JobCatalogScript.new()
	_check(not bad.load_from_records([]), "empty catalog rejected")
	var duplicate = JobCatalogScript.new()
	_check(not duplicate.load_from_records([{
		"schema_version": 1,
		"jobs": [
			{"id": "same", "display_name": "A", "workplace_kind": "field", "primary_resource": "grain", "seasonal": false},
			{"id": "same", "display_name": "B", "workplace_kind": "field", "primary_resource": "grain", "seasonal": false},
		],
	}]), "duplicate job rejected")
	var unknown = JobCatalogScript.new()
	_check(not unknown.load_from_records([{
		"schema_version": 1,
		"jobs": [{
			"id": "bad", "display_name": "Bad",
			"workplace_kind": "not_a_place", "primary_resource": "",
			"seasonal": false,
		}],
	}]), "unknown workplace kind rejected")
