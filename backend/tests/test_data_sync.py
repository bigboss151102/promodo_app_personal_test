"""Tests for /api/data/{key} Cloud Sync: CRUD, IDOR isolation, payload limits, and base64 rejection."""

from __future__ import annotations

from tests.conftest import auth_headers, login_user


def test_kv_crud_and_user_isolation(client):
    alice = login_user(client, "valid-token-alice-00000001")
    bob = login_user(client, "valid-token-bob-0000000002")
    h_alice = auth_headers(alice["accessToken"])
    h_bob = auth_headers(bob["accessToken"])

    # Unset key returns 404
    assert client.get("/api/data/pomoTasks", headers=h_alice).status_code == 404

    # Alice writes her tasks
    alice_tasks = [{"id": "a1", "name": "Alice Thesis", "est": 4, "act": 1, "done": False}]
    assert client.put("/api/data/pomoTasks", json=alice_tasks, headers=h_alice).status_code == 204

    # Alice reads them back
    r_alice = client.get("/api/data/pomoTasks", headers=h_alice)
    assert r_alice.status_code == 200
    assert r_alice.json() == alice_tasks

    # Bob CANNOT see Alice's data (anti-IDOR isolation)
    assert client.get("/api/data/pomoTasks", headers=h_bob).status_code == 404
    assert client.get("/api/data", headers=h_bob).json() == {}

    # Bob writes his own data
    bob_tasks = [{"id": "b1", "name": "Bob Lab", "est": 2, "act": 0, "done": False}]
    assert client.put("/api/data/pomoTasks", json=bob_tasks, headers=h_bob).status_code == 204
    assert client.get("/api/data/pomoTasks", headers=h_alice).json() == alice_tasks
    assert client.get("/api/data/pomoTasks", headers=h_bob).json() == bob_tasks

    # Delete Alice's key does not affect Bob
    assert client.delete("/api/data/pomoTasks", headers=h_alice).status_code == 204
    assert client.get("/api/data/pomoTasks", headers=h_alice).status_code == 404
    assert client.get("/api/data/pomoTasks", headers=h_bob).json() == bob_tasks


def test_kv_rejects_unauthenticated_and_unknown_keys(client):
    assert client.get("/api/data/settings").status_code == 401

    alice = login_user(client, "valid-token-alice-00000001")
    h = auth_headers(alice["accessToken"])
    assert client.put("/api/data/bgImage", json="data:image/jpeg;base64,AAA", headers=h).status_code == 400
    assert client.get("/api/data/unknownKey", headers=h).status_code == 400


def test_kv_rejects_oversized_payload_and_embedded_base64_images(client):
    alice = login_user(client, "valid-token-alice-00000001")
    h = auth_headers(alice["accessToken"])

    # Embedded data:image URI must be blocked
    res_img = client.put(
        "/api/data/settings",
        json={"theme": "dark", "customBg": "data:image/png;base64,iVBORw0KGgo="},
        headers=h,
    )
    assert res_img.status_code == 400

    # Local uploaded wallpaper flag is sanitized to 'none' in cloud settings
    res_wp = client.put("/api/data/settings", json={"theme": "dark", "wallpaper": "upload"}, headers=h)
    assert res_wp.status_code == 204
    assert client.get("/api/data/settings", headers=h).json()["wallpaper"] == "none"

    # Oversized payload (> 1 MB) returns 413
    huge_payload = {"blob": "x" * 1_100_000}
    res_big = client.put("/api/data/settings", json=huge_payload, headers=h)
    assert res_big.status_code == 413
