"""Schemas for Focus Sessions, Reports (Week/Month/Year), and Ranking Leaderboard."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class SessionCreate(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., min_length=1, max_length=64)
    mode: int = Field(default=0, ge=0, le=2)
    duration_sec: int = Field(..., alias="durationSec", ge=60, le=10800)
    started_at: datetime = Field(..., alias="startedAt")
    ended_at: datetime = Field(..., alias="endedAt")
    local_date: date | None = Field(default=None, alias="date")
    task_id: str | None = Field(default=None, alias="taskId", max_length=64)
    task_name: str = Field(default="", alias="taskName", max_length=200)

    @field_validator("task_id", mode="before")
    @classmethod
    def _coerce_task_id(cls, v: object) -> str | None:
        if v is None or v == "":
            return None
        return str(v)[:64]

    @field_validator("task_name", mode="before")
    @classmethod
    def _clean_task_name(cls, v: object) -> str:
        if v is None:
            return ""
        return str(v).strip()[:200]


class SessionBatchRequest(BaseModel):
    sessions: list[SessionCreate] = Field(..., min_length=1, max_length=500)


class SessionSyncItemResult(BaseModel):
    id: str
    status: Literal["created", "duplicate", "rejected"]
    reason: str | None = None


class SessionBatchResponse(BaseModel):
    created: int
    duplicates: int
    rejected: int
    results: list[SessionSyncItemResult]


class ReportBucketOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    key: str
    focus_sec: int = Field(serialization_alias="focusSec")
    focus_count: int = Field(serialization_alias="focusCount")


class TaskBreakdownOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_name: str = Field(serialization_alias="taskName")
    focus_sec: int = Field(serialization_alias="focusSec")
    session_count: int = Field(serialization_alias="sessionCount")


class ReportSummaryOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    period: Literal["week", "month", "year"]
    start_date: date = Field(serialization_alias="startDate")
    end_date: date = Field(serialization_alias="endDate")
    total_focus_sec: int = Field(serialization_alias="totalFocusSec")
    session_count: int = Field(serialization_alias="sessionCount")
    streak: int
    tasks_done_count: int = Field(serialization_alias="tasksDoneCount")
    avg_focus_sec: int = Field(serialization_alias="avgFocusSec")
    buckets: list[ReportBucketOut]
    task_breakdown: list[TaskBreakdownOut] = Field(serialization_alias="taskBreakdown")


class RankingEntryOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    rank: int
    public_name: str = Field(serialization_alias="publicName")
    avatar_url: str | None = Field(default=None, serialization_alias="avatarUrl")
    focus_seconds: int = Field(serialization_alias="focusSeconds")
    focus_count: int = Field(serialization_alias="focusCount")
    is_me: bool = Field(default=False, serialization_alias="isMe")


class MyRankOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    opted_in: bool = Field(serialization_alias="optedIn")
    public_name: str | None = Field(default=None, serialization_alias="publicName")
    rank: int | None = None
    focus_seconds: int = Field(default=0, serialization_alias="focusSeconds")
    focus_count: int = Field(default=0, serialization_alias="focusCount")


class RankingResponseOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    period: Literal["week", "month", "year"]
    start_date: date = Field(serialization_alias="startDate")
    end_date: date = Field(serialization_alias="endDate")
    total_participants: int = Field(serialization_alias="totalParticipants")
    entries: list[RankingEntryOut]
    my_rank: MyRankOut | None = Field(default=None, serialization_alias="myRank")
