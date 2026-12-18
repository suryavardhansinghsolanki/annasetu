"""Phase 0 tests for API health, DB verification, structured errors, and security headers."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_root_returns_service_info(client: TestClient) -> None:
    resp = client.get("/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["service"] == "annasetu-api"
    assert data["api_v1"] == "/api/v1"
    assert "safety_disclaimer" in data


def test_liveness_health_endpoint(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"]["connected"] is True
    assert "request_id" in data

    head_resp = client.head("/health")
    assert head_resp.status_code == 200
    head_v1_resp = client.head("/api/v1/health")
    assert head_v1_resp.status_code == 200


def test_v1_health_endpoint_contract(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "annasetu-api"
    assert data["version"] == "0.1.0"
    assert data["server_time_utc"].endswith("Z")
    assert data["database"]["connected"] is True
    if data["database"]["dialect"] == "postgresql":
        assert data["database"]["postgis_enabled"] is True
    assert "This system does not detect bacteria or certify food quality" in data["safety_disclaimer"]
    assert resp.headers.get("X-Request-ID") == data["request_id"]


def test_health_propagates_valid_request_id(client: TestClient) -> None:
    req_id = "123e4567-e89b-12d3-a456-426614174000"
    resp = client.get("/api/v1/health", headers={"X-Request-ID": req_id})
    assert resp.status_code == 200
    assert resp.headers.get("X-Request-ID") == req_id
    assert resp.json()["request_id"] == req_id


def test_health_rejects_malformed_request_id_and_replaces(client: TestClient) -> None:
    bad_req_id = "<script>alert(1)</script>\r\nInjected: bad"
    resp = client.get("/api/v1/health", headers={"X-Request-ID": bad_req_id})
    assert resp.status_code == 200
    returned_id = resp.headers.get("X-Request-ID")
    assert returned_id is not None
    assert returned_id != bad_req_id
    assert "<script>" not in returned_id


def test_structured_404_error_format(client: TestClient) -> None:
    resp = client.get("/api/v1/does-not-exist")
    assert resp.status_code == 404
    data = resp.json()
    assert data["code"] == "NOT_FOUND"
    assert "message" in data
    assert data["request_id"] == resp.headers.get("X-Request-ID")
