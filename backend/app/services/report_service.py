"""Focus session anti-cheat validation, daily stats aggregation, Reports, CSV export, and Opt-in Ranking."""

from __future__ import annotations

import calendar
import csv
import io
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Literal

from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.models.focus import FocusSession, UserDailyStats
from app.models.user import User, utcnow
from app.schemas.report import (
    MyRankOut,
    RankingEntryOut,
    RankingResponseOut,
    ReportBucketOut,
    ReportSummaryOut,
    SessionCreate,
    SessionSyncItemResult,
    TaskBreakdownOut,
)
from app.services.auth_service import default_public_alias

MAX_DAILY_FOCUS_SECONDS = 86_400
MAX_FUTURE_SKEW_SECONDS = 300
MIN_ELAPSED_TOLERANCE_SECONDS = 15
MAX_SPAN_SECONDS = 86_400
OVERLAP_TOLERANCE_SECONDS = 30

MODE_LABELS = {0: "Focus", 1: "Short Break", 2: "Long Break"}


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def period_bounds(
    period: Literal["week", "month", "year"],
    anchor: date,
    week_start: int = 1,
) -> tuple[date, date]:
    if period == "year":
        return date(anchor.year, 1, 1), date(anchor.year, 12, 31)
    if period == "month":
        last_day = calendar.monthrange(anchor.year, anchor.month)[1]
        return date(anchor.year, anchor.month, 1), date(anchor.year, anchor.month, last_day)
    # week: week_start=1 (Monday) or 0 (Sunday)
    py_wd = anchor.weekday()  # Mon=0 .. Sun=6
    days_since_start = (py_wd + 1) % 7 if week_start == 0 else py_wd
    start = anchor - timedelta(days=days_since_start)
    return start, start + timedelta(days=6)


def recompute_daily_stats(db: Session, user_id: str, stat_date: date) -> None:
    row = db.execute(
        select(
            func.coalesce(func.sum(FocusSession.duration_sec), 0),
            func.count(FocusSession.id),
        ).where(
            FocusSession.user_id == user_id,
            FocusSession.local_date == stat_date,
            FocusSession.mode == 0,
        )
    ).one()
    total_sec = int(row[0] or 0)
    total_cnt = int(row[1] or 0)

    existing = db.get(UserDailyStats, (user_id, stat_date))
    if total_sec == 0 and total_cnt == 0:
        if existing is not None:
            if existing.tasks_done == 0:
                db.delete(existing)
            else:
                existing.focus_seconds = 0
                existing.focus_count = 0
                existing.updated_at = utcnow()
        return

    if existing is None:
        db.add(
            UserDailyStats(
                user_id=user_id,
                stat_date=stat_date,
                focus_seconds=total_sec,
                focus_count=total_cnt,
                tasks_done=0,
                updated_at=utcnow(),
            )
        )
    else:
        existing.focus_seconds = total_sec
        existing.focus_count = total_cnt
        existing.updated_at = utcnow()


def validate_and_record_session(
    db: Session,
    user_id: str,
    item: SessionCreate,
    *,
    now: datetime | None = None,
) -> SessionSyncItemResult:
    """Validate a single Pomodoro session against anti-cheat rules and persist it."""
    current_time = _as_utc(now or utcnow())

    existing = db.get(FocusSession, (user_id, item.id))
    if existing is not None:
        return SessionSyncItemResult(id=item.id, status="duplicate", reason="Session already recorded")

    started_at = _as_utc(item.started_at)
    ended_at = _as_utc(item.ended_at)

    if ended_at <= started_at:
        return SessionSyncItemResult(id=item.id, status="rejected", reason="endedAt must be after startedAt")

    if ended_at > current_time + timedelta(seconds=MAX_FUTURE_SKEW_SECONDS):
        return SessionSyncItemResult(
            id=item.id, status="rejected", reason="Session timestamp cannot be in the future"
        )

    elapsed = (ended_at - started_at).total_seconds()
    if elapsed < item.duration_sec - MIN_ELAPSED_TOLERANCE_SECONDS:
        return SessionSyncItemResult(
            id=item.id,
            status="rejected",
            reason="Duration exceeds elapsed wall-clock time",
        )
    if elapsed > MAX_SPAN_SECONDS:
        return SessionSyncItemResult(
            id=item.id,
            status="rejected",
            reason="Session time span exceeds 24 hours",
        )

    local_date = item.local_date or ended_at.date()
    if abs((local_date - ended_at.date()).days) > 1:
        return SessionSyncItemResult(
            id=item.id,
            status="rejected",
            reason="Local date does not match session timestamp",
        )

    if item.mode == 0:
        # Anti-cheat 1: Prevent overlapping focus sessions (multi-tab / scripted farming).
        nearby = db.scalars(
            select(FocusSession).where(
                FocusSession.user_id == user_id,
                FocusSession.mode == 0,
                FocusSession.local_date >= local_date - timedelta(days=1),
                FocusSession.local_date <= local_date + timedelta(days=1),
            )
        ).all()
        for prev in nearby:
            prev_start = _as_utc(prev.started_at)
            prev_end = _as_utc(prev.ended_at)
            overlap = (min(ended_at, prev_end) - max(started_at, prev_start)).total_seconds()
            if overlap > OVERLAP_TOLERANCE_SECONDS:
                return SessionSyncItemResult(
                    id=item.id,
                    status="rejected",
                    reason="Overlapping focus session detected",
                )

        # Anti-cheat 2: Cap total focus duration at 24h per calendar day.
        day_total = int(
            db.scalar(
                select(func.coalesce(func.sum(FocusSession.duration_sec), 0)).where(
                    FocusSession.user_id == user_id,
                    FocusSession.local_date == local_date,
                    FocusSession.mode == 0,
                )
            )
            or 0
        )
        if day_total + item.duration_sec > MAX_DAILY_FOCUS_SECONDS:
            return SessionSyncItemResult(
                id=item.id,
                status="rejected",
                reason="Daily focus limit (24h) exceeded",
            )

    db.add(
        FocusSession(
            user_id=user_id,
            id=item.id,
            mode=item.mode,
            duration_sec=item.duration_sec,
            started_at=started_at,
            ended_at=ended_at,
            local_date=local_date,
            task_id=item.task_id,
            task_name=item.task_name,
        )
    )
    db.flush()
    if item.mode == 0:
        recompute_daily_stats(db, user_id, local_date)
    return SessionSyncItemResult(id=item.id, status="created")


def delete_focus_session(db: Session, user_id: str, session_id: str) -> bool:
    sess = db.get(FocusSession, (user_id, session_id))
    if sess is None:
        return False
    stat_date = sess.local_date
    was_focus = sess.mode == 0
    db.delete(sess)
    db.flush()
    if was_focus:
        recompute_daily_stats(db, user_id, stat_date)
    db.commit()
    return True


def _compute_streak(db: Session, user_id: str, today: date) -> int:
    dates = set(
        db.scalars(
            select(UserDailyStats.stat_date).where(
                UserDailyStats.user_id == user_id,
                UserDailyStats.focus_seconds > 0,
            )
        ).all()
    )
    if not dates:
        return 0
    cursor = today if today in dates else today - timedelta(days=1)
    streak = 0
    while cursor in dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def get_report_summary(
    db: Session,
    user_id: str,
    period: Literal["week", "month", "year"],
    anchor: date,
    week_start: int = 1,
) -> ReportSummaryOut:
    start_date, end_date = period_bounds(period, anchor, week_start)
    sessions = db.scalars(
        select(FocusSession)
        .where(
            FocusSession.user_id == user_id,
            FocusSession.mode == 0,
            FocusSession.local_date >= start_date,
            FocusSession.local_date <= end_date,
        )
        .order_by(FocusSession.ended_at.desc())
    ).all()

    bucket_sec: dict[str, int] = defaultdict(int)
    bucket_cnt: dict[str, int] = defaultdict(int)
    task_sec: dict[str, int] = defaultdict(int)
    task_cnt: dict[str, int] = defaultdict(int)

    total_sec = 0
    for s in sessions:
        total_sec += s.duration_sec
        if period == "year":
            bkey = f"{s.local_date.year:04d}-{s.local_date.month:02d}"
        else:
            bkey = s.local_date.isoformat()
        bucket_sec[bkey] += s.duration_sec
        bucket_cnt[bkey] += 1
        tname = s.task_name or ""
        task_sec[tname] += s.duration_sec
        task_cnt[tname] += 1

    buckets: list[ReportBucketOut] = []
    if period == "year":
        for m in range(1, 13):
            key = f"{start_date.year:04d}-{m:02d}"
            buckets.append(ReportBucketOut(key=key, focus_sec=bucket_sec[key], focus_count=bucket_cnt[key]))
    else:
        cursor = start_date
        while cursor <= end_date:
            key = cursor.isoformat()
            buckets.append(ReportBucketOut(key=key, focus_sec=bucket_sec[key], focus_count=bucket_cnt[key]))
            cursor += timedelta(days=1)

    tasks_done = int(
        db.scalar(
            select(func.coalesce(func.sum(UserDailyStats.tasks_done), 0)).where(
                UserDailyStats.user_id == user_id,
                UserDailyStats.stat_date >= start_date,
                UserDailyStats.stat_date <= end_date,
            )
        )
        or 0
    )

    task_breakdown = sorted(
        [
            TaskBreakdownOut(task_name=name, focus_sec=sec, session_count=task_cnt[name])
            for name, sec in task_sec.items()
        ],
        key=lambda x: (-x.focus_sec, x.task_name),
    )

    divisor = max(1, len(buckets))
    return ReportSummaryOut(
        period=period,
        start_date=start_date,
        end_date=end_date,
        total_focus_sec=total_sec,
        session_count=len(sessions),
        streak=_compute_streak(db, user_id, date.today()),
        tasks_done_count=tasks_done,
        avg_focus_sec=round(total_sec / divisor),
        buckets=buckets,
        task_breakdown=task_breakdown,
    )


def export_sessions_csv(
    db: Session,
    user_id: str,
    period: Literal["week", "month", "year"] | None = None,
    anchor: date | None = None,
    week_start: int = 1,
) -> str:
    stmt = select(FocusSession).where(FocusSession.user_id == user_id)
    if period is not None:
        start_date, end_date = period_bounds(period, anchor or date.today(), week_start)
        stmt = stmt.where(
            FocusSession.local_date >= start_date,
            FocusSession.local_date <= end_date,
        )
    rows = db.scalars(stmt.order_by(FocusSession.ended_at.desc())).all()

    buf = io.StringIO()
    buf.write("\ufeff")  # UTF-8 BOM for clean Vietnamese display in Excel
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow(["Date", "Start Time", "End Time", "Mode", "Duration (min)", "Task Name", "Session ID"])
    for s in rows:
        writer.writerow(
            [
                s.local_date.isoformat(),
                _as_utc(s.started_at).strftime("%H:%M"),
                _as_utc(s.ended_at).strftime("%H:%M"),
                MODE_LABELS.get(s.mode, "Focus"),
                round(s.duration_sec / 60, 1),
                s.task_name or "",
                s.id,
            ]
        )
    return buf.getvalue()


def get_ranking(
    db: Session,
    period: Literal["week", "month", "year"],
    anchor: date,
    *,
    limit: int = 50,
    current_user: User | None = None,
    week_start: int = 1,
) -> RankingResponseOut:
    """Return Top N opt-in leaderboard + current user's rank (never exposing email or raw private name)."""
    start_date, end_date = period_bounds(period, anchor, week_start)

    agg_rows = db.execute(
        select(
            User.id,
            User.public_name,
            User.avatar_url,
            func.sum(UserDailyStats.focus_seconds).label("total_sec"),
            func.sum(UserDailyStats.focus_count).label("total_cnt"),
            func.max(UserDailyStats.updated_at).label("achieved_at"),
        )
        .join(UserDailyStats, UserDailyStats.user_id == User.id)
        .where(
            User.ranking_opt_in.is_(True),
            UserDailyStats.stat_date >= start_date,
            UserDailyStats.stat_date <= end_date,
        )
        .group_by(User.id, User.public_name, User.avatar_url)
        .having(func.sum(UserDailyStats.focus_seconds) > 0)
        .order_by(
            desc("total_sec"),
            desc("total_cnt"),
            asc("achieved_at"),
            asc(User.id),
        )
    ).all()

    total_participants = len(agg_rows)
    entries: list[RankingEntryOut] = []
    my_rank_num: int | None = None
    my_sec = 0
    my_cnt = 0

    for idx, row in enumerate(agg_rows, start=1):
        uid = row.id
        sec = int(row.total_sec or 0)
        cnt = int(row.total_cnt or 0)
        is_me = current_user is not None and uid == current_user.id
        if is_me:
            my_rank_num = idx
            my_sec = sec
            my_cnt = cnt
        if idx <= limit:
            alias = row.public_name or default_public_alias(uid)
            entries.append(
                RankingEntryOut(
                    rank=idx,
                    public_name=alias,
                    avatar_url=row.avatar_url,
                    focus_seconds=sec,
                    focus_count=cnt,
                    is_me=is_me,
                )
            )

    my_rank_out: MyRankOut | None = None
    if current_user is not None:
        if my_rank_num is None:
            own = db.execute(
                select(
                    func.coalesce(func.sum(UserDailyStats.focus_seconds), 0),
                    func.coalesce(func.sum(UserDailyStats.focus_count), 0),
                ).where(
                    UserDailyStats.user_id == current_user.id,
                    UserDailyStats.stat_date >= start_date,
                    UserDailyStats.stat_date <= end_date,
                )
            ).one()
            my_sec = int(own[0] or 0)
            my_cnt = int(own[1] or 0)

        my_rank_out = MyRankOut(
            opted_in=bool(current_user.ranking_opt_in),
            public_name=current_user.public_name or (
                default_public_alias(current_user.id) if current_user.ranking_opt_in else None
            ),
            rank=my_rank_num,
            focus_seconds=my_sec,
            focus_count=my_cnt,
        )

    return RankingResponseOut(
        period=period,
        start_date=start_date,
        end_date=end_date,
        total_participants=total_participants,
        entries=entries,
        my_rank=my_rank_out,
    )
