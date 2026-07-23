from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from typing import List, Optional
from datetime import datetime, date

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Event, EventType
from app.schemas.schemas import EventCreate, EventUpdate, EventResponse

router = APIRouter()


@router.get("/", response_model=List[EventResponse])
async def list_events(
    type: Optional[EventType] = None,
    from_date: Optional[datetime] = None,
    to_date: Optional[datetime] = None,
    completed: Optional[bool] = None,
    limit: int = Query(100, le=500),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = select(Event).where(Event.user_id == current_user.id)
    if type:
        q = q.where(Event.type == type)
    if from_date:
        q = q.where(Event.start_datetime >= from_date)
    if to_date:
        q = q.where(Event.start_datetime <= to_date)
    if completed is not None:
        q = q.where(Event.is_completed == completed)
    q = q.order_by(Event.start_datetime.asc()).limit(limit)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/", response_model=EventResponse, status_code=201)
async def create_event(
    payload: EventCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    ev = Event(**payload.model_dump(), user_id=current_user.id)
    db.add(ev)
    await db.flush()
    await db.refresh(ev)
    return ev


@router.get("/upcoming", response_model=List[EventResponse])
async def upcoming_events(
    days: int = Query(7, le=30),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    now = datetime.utcnow()
    future = now + __import__("datetime").timedelta(days=days)
    q = select(Event).where(
        and_(
            Event.user_id == current_user.id,
            Event.start_datetime >= now,
            Event.start_datetime <= future,
            Event.is_completed == False,
        )
    ).order_by(Event.start_datetime.asc()).limit(20)
    result = await db.execute(q)
    return result.scalars().all()


@router.get("/{event_id}", response_model=EventResponse)
async def get_event(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Event).where(Event.id == event_id, Event.user_id == current_user.id)
    )
    ev = result.scalar_one_or_none()
    if not ev:
        raise HTTPException(404, "Evento não encontrado")
    return ev


@router.put("/{event_id}", response_model=EventResponse)
async def update_event(
    event_id: int,
    payload: EventUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Event).where(Event.id == event_id, Event.user_id == current_user.id)
    )
    ev = result.scalar_one_or_none()
    if not ev:
        raise HTTPException(404, "Evento não encontrado")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(ev, k, v)
    await db.flush()
    await db.refresh(ev)
    return ev


@router.post("/{event_id}/complete", response_model=EventResponse)
async def complete_event(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Event).where(Event.id == event_id, Event.user_id == current_user.id)
    )
    ev = result.scalar_one_or_none()
    if not ev:
        raise HTTPException(404, "Evento não encontrado")
    ev.is_completed = True
    await db.flush()
    await db.refresh(ev)
    return ev


@router.delete("/{event_id}", status_code=204)
async def delete_event(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Event).where(Event.id == event_id, Event.user_id == current_user.id)
    )
    ev = result.scalar_one_or_none()
    if not ev:
        raise HTTPException(404, "Evento não encontrado")
    await db.delete(ev)
