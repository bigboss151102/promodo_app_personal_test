"""Schemas & allowlist for /api/data/{key} key-value sync."""

from __future__ import annotations

ALLOWED_KV_KEYS: frozenset[str] = frozenset(
    {
        "settings",
        "countdownEvents",
        "countdownActive",
        "pomoTasks",
        "pomoTaskActive",
        "pomoSessions",
        "pomoTaskDoneLog",
        "pomoDone",
        "pomoCycle",
    }
)
