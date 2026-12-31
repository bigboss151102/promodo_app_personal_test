"""Tests for Focus Session anti-cheat, Week/Month/Year reports, UTF-8 BOM CSV, and Opt-in Ranking."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from tests.conftest import auth_headers, login_user


def _make_session(sid: str, end_dt: datetime, duration_sec: int = 1500, mode: int = 0, task_name: str = ""):
    start_dt = end_dt - timedelta(seconds=duration_sec)
    return {
        "id": sid,
        "mode": mode,
        "durationSec": duration_sec,
        "startedAt": start_dt.isoformat(),
        "endedAt": end_dt.isoformat(),
        "date": end_dt.date().isoformat(),
        "taskName": task_name,
    }


def test_session_sync_anti_cheat_rules(client):
    alice = login_user(client, "valid-token-alice-00000001")
    h = auth_headers(alice["accessToken"])
    now = datetime.now(UTC) - timedelta(minutes=10)

    # 1. Valid session + duplicate id -> idempotent
    s1 = _make_session("s-valid-1", now, duration_sec=1500, task_name="Ôn thi Giải tích")
    res = client.post("/api/reports/sessions", json={"sessions": [s1, s1]}, headers=h)
    assert res.status_code == 200
    body = res.json()
    assert body["created"] == 1
    assert body["duplicates"] == 1
    assert body["rejected"] == 0

    # 2. Fake duration exceeding elapsed wall-clock time -> rejected
    cheat_fast = {
        "id": "s-cheat-fast",
        "mode": 0,
        "durationSec": 3600,
        "startedAt": (now - timedelta(hours=2)).isoformat(),
        "endedAt": (now - timedelta(hours=2) + timedelta(seconds=30)).isoformat(),
    }
    # 3. Overlapping focus session with s1 -> rejected
    cheat_overlap = _make_session("s-cheat-overlap", now - timedelta(minutes=5), duration_sec=1500)
    # 4. Future timestamp -> rejected
    cheat_future = _make_session("s-cheat-future", datetime.now(UTC) + timedelta(hours=2), duration_sec=1500)

    res2 = client.post(
        "/api/reports/sessions",
        json={"sessions": [cheat_fast, cheat_overlap, cheat_future]},
        headers=h,
    )
    assert res2.status_code == 200
    b2 = res2.json()
    assert b2["created"] == 0
    assert b2["rejected"] == 3


def test_daily_24h_focus_cap(client):
    alice = login_user(client, "valid-token-alice-00000001")
    h = auth_headers(alice["accessToken"])

    # Fill a full previous day with 8 x 3h = 24h (86400s) of non-overlapping focus sessions
    target_day = date.today() - timedelta(days=2)
    base_dt = datetime(target_day.year, target_day.month, target_day.day, 0, 0, tzinfo=UTC)
    sessions = []
    for i in range(8):
        start_dt = base_dt + timedelta(hours=i * 3)
        end_dt = start_dt + timedelta(hours=3)
        sessions.append(
            {
                "id": f"cap-{i}",
                "mode": 0,
                "durationSec": 10800,
                "startedAt": start_dt.isoformat(),
                "endedAt": end_dt.isoformat(),
                "date": target_day.isoformat(),
            }
        )
    res_ok = client.post("/api/reports/sessions", json={"sessions": sessions}, headers=h)
    assert res_ok.status_code == 200
    assert res_ok.json()["created"] == 8

    # Adding 1 more minute attributed to target_day (e.g. timezone shift) must be rejected
    extra = {
        "id": "cap-overflow",
        "mode": 0,
        "durationSec": 300,
        "startedAt": (base_dt + timedelta(hours=24, minutes=1)).isoformat(),
        "endedAt": (base_dt + timedelta(hours=24, minutes=6)).isoformat(),
        "date": target_day.isoformat(),
    }
    res_over = client.post("/api/reports/sessions", json=extra, headers=h)
    assert res_over.status_code == 200
    assert res_over.json()["rejected"] == 1
    assert "24h" in res_over.json()["results"][0]["reason"]


def test_report_summary_and_utf8_bom_csv(client):
    alice = login_user(client, "valid-token-alice-00000001")
    h = auth_headers(alice["accessToken"])

    anchor = datetime.now(UTC) - timedelta(hours=1)
    s1 = _make_session("rep-1", anchor, duration_sec=1500, task_name='Báo cáo, "Quý 4"')
    s2 = _make_session("rep-2", anchor - timedelta(minutes=40), duration_sec=1800, task_name="Ôn tập FastAPI")
    assert client.post("/api/reports/sessions", json={"sessions": [s1, s2]}, headers=h).json()["created"] == 2

    # Week / Month / Year summary
    for p, expected_buckets in [("week", 7), ("year", 12)]:
        res = client.get(f"/api/reports/summary?type={p}&anchor={anchor.date().isoformat()}", headers=h)
        assert res.status_code == 200
        body = res.json()
        assert body["totalFocusSec"] == 3300
        assert body["sessionCount"] == 2
        assert len(body["buckets"]) == expected_buckets
        assert len(body["taskBreakdown"]) == 2

    # CSV export includes UTF-8 BOM and properly escaped Vietnamese text
    csv_res = client.get(f"/api/reports/export?type=week&anchor={anchor.date().isoformat()}", headers=h)
    assert csv_res.status_code == 200
    assert csv_res.content.startswith(b"\xef\xbb\xbf")
    text = csv_res.content.decode("utf-8-sig")
    assert "Date,Start Time,End Time,Mode,Duration (min),Task Name,Session ID" in text
    assert '"Báo cáo, ""Quý 4"""' in text
    assert "Ôn tập FastAPI" in text

    # Delete session recomputes report summary cleanly
    assert client.delete("/api/reports/sessions/rep-1", headers=h).status_code == 204
    summary_after = client.get(
        f"/api/reports/summary?type=week&anchor={anchor.date().isoformat()}", headers=h
    ).json()
    assert summary_after["totalFocusSec"] == 1800
    assert summary_after["sessionCount"] == 1


def test_ranking_opt_in_privacy_and_my_rank_outside_top_n(client):
    alice = login_user(client, "valid-token-alice-00000001")
    bob = login_user(client, "valid-token-bob-0000000002")
    carol = login_user(client, "valid-token-carol-00000003")

    h_alice = auth_headers(alice["accessToken"])
    h_bob = auth_headers(bob["accessToken"])
    h_carol = auth_headers(carol["accessToken"])

    # Alice & Carol opt-in with nicknames; Bob stays opted OUT (default)
    r_opt_a = client.patch(
        "/api/auth/me",
        json={"rankingOptIn": True, "publicName": "AliceFocus"},
        headers=h_alice,
    )
    assert r_opt_a.status_code == 200
    r_opt_c = client.patch(
        "/api/auth/me",
        json={"rankingOptIn": True, "publicName": "CarolDeep"},
        headers=h_carol,
    )
    assert r_opt_c.status_code == 200

    now = datetime.now(UTC) - timedelta(minutes=15)
    # Bob has the most focus time (3600s), Carol has 2400s, Alice has 1500s
    r_b = client.post("/api/reports/sessions", json=_make_session("b-1", now, 3600), headers=h_bob)
    r_c = client.post("/api/reports/sessions", json=_make_session("c-1", now, 2400), headers=h_carol)
    r_a = client.post("/api/reports/sessions", json=_make_session("a-1", now, 1500), headers=h_alice)
    assert r_b.json()["created"] == 1
    assert r_c.json()["created"] == 1
    assert r_a.json()["created"] == 1

    # Query Top 1 as Alice -> only Carol is in Top 1 (Bob is hidden because opted-out!),
    # and Alice still gets her own rank (#2) in myRank!
    res = client.get(f"/api/ranking?period=week&anchor={now.date().isoformat()}&limit=1", headers=h_alice)
    assert res.status_code == 200
    body = res.json()
    assert body["totalParticipants"] == 2
    assert len(body["entries"]) == 1
    assert body["entries"][0]["publicName"] == "CarolDeep"
    assert body["entries"][0]["focusSeconds"] == 2400
    # Privacy check: email MUST never appear in ranking entries
    assert "email" not in body["entries"][0]
    # Privacy check: Google profile photo MUST never be exposed publicly
    assert "avatarUrl" not in body["entries"][0]
    assert "googleusercontent" not in str(body)
    assert "bob" not in str(body).lower()

    assert body["myRank"]["optedIn"] is True
    assert body["myRank"]["rank"] == 2
    assert body["myRank"]["focusSeconds"] == 1500

    # Bob queries ranking -> sees optedIn=False, rank=None, but still sees his own private focusSeconds
    bob_res = client.get(f"/api/ranking?period=week&anchor={now.date().isoformat()}", headers=h_bob).json()
    assert bob_res["myRank"]["optedIn"] is False
    assert bob_res["myRank"]["rank"] is None
    assert bob_res["myRank"]["focusSeconds"] == 3600
