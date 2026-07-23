from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, extract
from typing import List, Optional
from datetime import date, timedelta

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import TrainingSession, WeightLog, TrainingPhase
from app.schemas.schemas import (
    TrainingSessionCreate, TrainingSessionResponse,
    WeightLogCreate, WeightLogResponse, TrainingStats
)

router = APIRouter()


@router.get("/sessions", response_model=List[TrainingSessionResponse])
async def list_sessions(
    phase: Optional[TrainingPhase] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    completed: Optional[bool] = None,
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = select(TrainingSession).where(TrainingSession.user_id == current_user.id)
    if phase:
        q = q.where(TrainingSession.phase == phase)
    if from_date:
        q = q.where(TrainingSession.date >= from_date)
    if to_date:
        q = q.where(TrainingSession.date <= to_date)
    if completed is not None:
        q = q.where(TrainingSession.is_completed == completed)
    q = q.order_by(TrainingSession.date.desc()).limit(limit)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/sessions", response_model=TrainingSessionResponse, status_code=201)
async def create_session(
    payload: TrainingSessionCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    s = TrainingSession(**payload.model_dump(), user_id=current_user.id)
    db.add(s)
    await db.flush()
    await db.refresh(s)
    return s


@router.put("/sessions/{session_id}", response_model=TrainingSessionResponse)
async def update_session(
    session_id: int,
    payload: TrainingSessionCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(TrainingSession).where(
            TrainingSession.id == session_id,
            TrainingSession.user_id == current_user.id
        )
    )
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(404, "Sessão não encontrada")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    await db.flush()
    await db.refresh(s)
    return s


@router.post("/sessions/{session_id}/complete", response_model=TrainingSessionResponse)
async def complete_session(
    session_id: int,
    actual_distance_km: Optional[float] = None,
    duration_minutes: Optional[int] = None,
    avg_pace: Optional[str] = None,
    rpe: Optional[int] = None,
    notes: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(TrainingSession).where(
            TrainingSession.id == session_id,
            TrainingSession.user_id == current_user.id
        )
    )
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(404, "Sessão não encontrada")
    s.is_completed = True
    if actual_distance_km is not None:
        s.actual_distance_km = actual_distance_km
    if duration_minutes is not None:
        s.duration_minutes = duration_minutes
    if avg_pace is not None:
        s.avg_pace = avg_pace
    if rpe is not None:
        s.rpe = rpe
    if notes is not None:
        s.notes = notes
    await db.flush()
    await db.refresh(s)
    return s


@router.delete("/sessions/{session_id}", status_code=204)
async def delete_session(
    session_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(TrainingSession).where(
            TrainingSession.id == session_id,
            TrainingSession.user_id == current_user.id
        )
    )
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(404, "Sessão não encontrada")
    await db.delete(s)


@router.get("/stats", response_model=TrainingStats)
async def get_stats(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    today = date.today()
    week_start = today - timedelta(days=today.weekday())
    month_start = today.replace(day=1)

    # Weekly km
    r = await db.execute(
        select(func.sum(TrainingSession.actual_distance_km)).where(
            and_(
                TrainingSession.user_id == current_user.id,
                TrainingSession.date >= week_start,
                TrainingSession.is_completed == True,
            )
        )
    )
    weekly_km = r.scalar() or 0.0

    # Monthly km
    r = await db.execute(
        select(func.sum(TrainingSession.actual_distance_km)).where(
            and_(
                TrainingSession.user_id == current_user.id,
                TrainingSession.date >= month_start,
                TrainingSession.is_completed == True,
            )
        )
    )
    monthly_km = r.scalar() or 0.0

    # Sessions this week
    r = await db.execute(
        select(func.count()).where(
            and_(
                TrainingSession.user_id == current_user.id,
                TrainingSession.date >= week_start,
                TrainingSession.is_completed == True,
            )
        )
    )
    sessions_done = r.scalar() or 0

    # Sessions planned this week
    r = await db.execute(
        select(func.count()).where(
            and_(
                TrainingSession.user_id == current_user.id,
                TrainingSession.date >= week_start,
                TrainingSession.date <= week_start + timedelta(days=6),
            )
        )
    )
    sessions_planned = r.scalar() or 0

    # Longest run
    r = await db.execute(
        select(func.max(TrainingSession.actual_distance_km)).where(
            and_(
                TrainingSession.user_id == current_user.id,
                TrainingSession.is_completed == True,
            )
        )
    )
    longest = r.scalar() or 0.0

    # Current weight
    r = await db.execute(
        select(WeightLog.weight_kg).where(WeightLog.user_id == current_user.id)
        .order_by(WeightLog.date.desc()).limit(1)
    )
    weight_row = r.scalar_one_or_none()

    # Current phase
    r = await db.execute(
        select(TrainingSession.phase).where(TrainingSession.user_id == current_user.id)
        .order_by(TrainingSession.date.desc()).limit(1)
    )
    phase_row = r.scalar_one_or_none()

    return TrainingStats(
        weekly_km=round(weekly_km, 2),
        monthly_km=round(monthly_km, 2),
        sessions_this_week=sessions_done,
        sessions_planned_week=sessions_planned,
        longest_run_km=round(longest, 2),
        current_weight=weight_row,
        phase=phase_row or TrainingPhase.phase1,
    )


# ── Weight logs ────────────────────────────────────────────────────────────────

@router.get("/weight-logs", response_model=List[WeightLogResponse])
async def list_weight_logs(
    limit: int = Query(30, le=100),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(WeightLog).where(WeightLog.user_id == current_user.id)
        .order_by(WeightLog.date.desc()).limit(limit)
    )
    return result.scalars().all()


@router.post("/weight-logs", response_model=WeightLogResponse, status_code=201)
async def add_weight_log(
    payload: WeightLogCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    wl = WeightLog(**payload.model_dump(), user_id=current_user.id)
    db.add(wl)
    await db.flush()
    await db.refresh(wl)
    return wl


@router.delete("/weight-logs/{log_id}", status_code=204)
async def delete_weight_log(
    log_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(WeightLog).where(WeightLog.id == log_id, WeightLog.user_id == current_user.id)
    )
    wl = result.scalar_one_or_none()
    if not wl:
        raise HTTPException(404, "Registo não encontrado")
    await db.delete(wl)
