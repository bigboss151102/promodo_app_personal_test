"""Focus sessions sync, Week/Month/Year report summaries, and UTF-8 BOM CSV export endpoints."""

from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.rate_limit import rate_limit_dep
from app.schemas.report import (
    ReportSummaryOut,
    SessionBatchRequest,
    SessionBatchResponse,
    SessionCreate,
    SessionSyncItemResult,
)
from app.security import get_current_user
from app.services.report_service import (
    delete_focus_session,
    export_sessions_csv,
    get_report_summary,
    validate_and_record_session,
)

router = APIRouter(prefix="/api/reports", tags=["reports"])

report_rate_limit = rate_limit_dep("reports", lambda s: s.rate_limit_report_per_min)


@router.post(
    "/sessions",
    response_model=SessionBatchResponse,
    dependencies=[Depends(report_rate_limit)],
)
def sync_sessions(
    payload: SessionBatchRequest | SessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SessionBatchResponse:
    items = payload.sessions if isinstance(payload, SessionBatchRequest) else [payload]
    results: list[SessionSyncItemResult] = []
    created = 0
    duplicates = 0
    rejected = 0

    for item in items:
        res = validate_and_record_session(db, current_user.id, item)
        results.append(res)
        if res.status == "created":
            created += 1
        elif res.status == "duplicate":
            duplicates += 1
        else:
            rejected += 1

    db.commit()
    return SessionBatchResponse(
        created=created,
        duplicates=duplicates,
        rejected=rejected,
        results=results,
    )


@router.delete(
    "/sessions/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(report_rate_limit)],
)
def remove_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    deleted = delete_focus_session(db, current_user.id, session_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/summary",
    response_model=ReportSummaryOut,
    dependencies=[Depends(report_rate_limit)],
)
def report_summary(
    type: Literal["week", "month", "year"] = Query(default="week"),
    anchor: date | None = Query(default=None),
    week_start: int = Query(default=1, ge=0, le=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ReportSummaryOut:
    return get_report_summary(db, current_user.id, type, anchor or date.today(), week_start=week_start)


@router.get("/export", dependencies=[Depends(report_rate_limit)])
def export_report_csv(
    type: Literal["week", "month", "year", "all"] = Query(default="week"),
    anchor: date | None = Query(default=None),
    week_start: int = Query(default=1, ge=0, le=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    period = None if type == "all" else type
    csv_text = export_sessions_csv(
        db,
        current_user.id,
        period=period,
        anchor=anchor or date.today(),
        week_start=week_start,
    )
    suffix = f"{type}-{(anchor or date.today()).isoformat()}"
    return Response(
        content=csv_text.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="timer-traker-report-{suffix}.csv"',
            "Cache-Control": "no-store",
        },
    )
