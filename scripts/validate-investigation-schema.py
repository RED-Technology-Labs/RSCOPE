"""Validate the Phase 0 contract with the jsonschema[format] extra installed."""
import copy
import hashlib
import json
from pathlib import Path

from jsonschema import Draft202012Validator


ROOT = Path(__file__).resolve().parents[1]
schema = json.loads((ROOT / "schemas/investigation.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(schema, format_checker=Draft202012Validator.FORMAT_CHECKER)
now = "2026-01-01T12:00:00Z"
fixture = {
    "schema_version": "1.0",
    "export_mode": "complete",
    "investigation": {"id": "sample", "status": "partial"},
    "target": {"kind": "domain", "input": "example.test", "normalized": "example.test", "entity_id": "domain"},
    "scope": {"mode": "passive", "policy_version": "1"},
    "summary": {"description": "DNS evidence with unavailable CT"},
    "entities": [{"id": "domain", "kind": "domain", "key": "example.test"}],
    "relationships": [],
    "observations": [],
    "evidence": [
        {"id": "raw", "source_id": "dns", "captured_at": now, "media_type": "application/json",
         "sha256": hashlib.sha256(b"{}").hexdigest(), "storage": "embedded", "encoding": "base64", "body": "e30="}
    ],
    "sources": [{"id": "dns", "name": "Fixture DNS", "version": "1", "category": "native",
                 "availability": "available", "attribution": "Synthetic fixture"}],
    "collector_results": [{"id": "dns-task", "source_ids": ["dns"], "status": "completed",
                           "attempts": 1, "observation_ids": ["ipv4", "ipv6"]}],
    "events": [{"sequence": 1, "at": now, "kind": "collector.completed", "collector_id": "dns-task"}],
    "errors": [{"code": "source_unavailable", "message": "Fixture CT timeout", "retryable": True}],
    "limitations": ["Certificate history unavailable"],
    "timestamps": {"started_at": now, "ended_at": now, "exported_at": now},
}
for record_id, address in (("ipv4", "192.0.2.10"), ("ipv6", "2001:db8::10")):
    fixture["entities"].append({"id": record_id, "kind": "ip", "key": address})
    fixture["observations"].append({
        "id": record_id, "entity_id": "domain", "source_id": "dns", "collector_id": "dns-task",
        "kind": "dns.address", "normalized": address, "collected_at": now, "classification": "observed",
        "provenance": "public_lookup", "confidence": 1, "verification": "verified", "evidence_ids": ["raw"],
    })
    fixture["relationships"].append({
        "id": "resolve-" + record_id, "kind": "resolves_to", "from": "domain", "to": record_id,
        "observation_ids": [record_id], "confidence": 1,
    })

validator.validate(json.loads(json.dumps(fixture)))
referenced = copy.deepcopy(fixture)
blob = referenced["evidence"][0]
del blob["body"], blob["encoding"]
blob.update(storage="referenced", blob_id=blob["sha256"])
assert not validator.is_valid(referenced), "Complete export must embed exportable bodies"
referenced["export_mode"] = "referenced"
validator.validate(referenced)

bad = copy.deepcopy(fixture)
bad["observations"][0].update(confidence=1.5, collected_at="yesterday", classification="guessed")
assert {error.path[-1] for error in validator.iter_errors(bad)} == {
    "confidence", "collected_at", "classification"
}
bad = copy.deepcopy(fixture)
del bad["evidence"][0]["body"]
assert not validator.is_valid(bad), "Embedded evidence requires a body"

fixture["entities"].extend(
    {"id": f"name-{index}", "kind": "subdomain", "key": f"name-{index}.example.test"}
    for index in range(5000 - len(fixture["entities"]))
)
validator.validate(fixture)
print("Schema validation passed, including 5,000 entities and invalid export fixtures.")
