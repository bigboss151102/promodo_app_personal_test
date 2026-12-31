"""Opt-in Ranking Leaderboard endpoint (Week / Month / Year)."""

from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.rate_limit import rate_limit_dep
from app.schemas.report import RankingResponseOut
from app.security import get_optional_user
from app.services.report_service import get_ranking

router = APIRouter(prefix="/api", tags=["ranking"])

ranking_rate_limit = rate_limit_dep("ranking", lambda s: s.rate_limit_report_per_min)


@router.get("/ranking", response_model=RankingResponseOut, dependencies=[Depends(ranking_rate_limit)])
def ranking_leaderboard(
    period: Literal["week", "month", "year"] = Query(default="week"),
    anchor: date | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    week_start: int = Query(default=1, ge=0, le=1),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> RankingResponseOut:
    return get_ranking(
        db,
        period,
        anchor or date.today(),
        limit=limit,
        current_user=current_user,
        week_start=week_start,
    )
