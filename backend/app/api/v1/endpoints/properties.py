from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List
import os, uuid, shutil

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.config import settings
from app.models.models import Property, Maintenance
from app.schemas.schemas import (
    PropertyCreate, PropertyUpdate, PropertyResponse,
    MaintenanceCreate, MaintenanceResponse
)

router = APIRouter()


def _with_maintenances():
    return selectinload(Property.maintenances)


@router.get("/", response_model=List[PropertyResponse])
async def list_properties(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property)
        .where(Property.user_id == current_user.id)
        .options(_with_maintenances())
        .order_by(Property.created_at.desc())
    )
    return result.scalars().all()


@router.post("/", response_model=PropertyResponse, status_code=201)
async def create_property(
    payload: PropertyCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    prop = Property(**payload.model_dump(), user_id=current_user.id)
    db.add(prop)
    await db.flush()
    result = await db.execute(
        select(Property).where(Property.id == prop.id).options(_with_maintenances())
    )
    return result.scalar_one()


@router.get("/{prop_id}", response_model=PropertyResponse)
async def get_property(
    prop_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property)
        .where(Property.id == prop_id, Property.user_id == current_user.id)
        .options(_with_maintenances())
    )
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Imóvel não encontrado")
    return p


@router.put("/{prop_id}", response_model=PropertyResponse)
async def update_property(
    prop_id: int,
    payload: PropertyUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property)
        .where(Property.id == prop_id, Property.user_id == current_user.id)
        .options(_with_maintenances())
    )
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Imóvel não encontrado")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    await db.flush()
    await db.refresh(p)
    result2 = await db.execute(
        select(Property).where(Property.id == p.id).options(_with_maintenances())
    )
    return result2.scalar_one()


@router.delete("/{prop_id}", status_code=204)
async def delete_property(
    prop_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property).where(Property.id == prop_id, Property.user_id == current_user.id)
    )
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Imóvel não encontrado")
    await db.delete(p)


@router.post("/{prop_id}/photos")
async def upload_photo(
    prop_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property).where(Property.id == prop_id, Property.user_id == current_user.id)
    )
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Imóvel não encontrado")

    allowed = {"image/jpeg", "image/png", "image/webp"}
    if file.content_type not in allowed:
        raise HTTPException(400, "Formato de imagem inválido (use JPEG, PNG ou WebP)")

    ext = file.filename.rsplit(".", 1)[-1].lower()
    filename = f"prop_{prop_id}_{uuid.uuid4().hex[:8]}.{ext}"
    save_dir = os.path.join(settings.UPLOAD_DIR, "properties")
    os.makedirs(save_dir, exist_ok=True)
    save_path = os.path.join(save_dir, filename)

    with open(save_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    url = f"/uploads/properties/{filename}"
    photos = list(p.photos or [])
    photos.append(url)
    p.photos = photos
    await db.flush()
    return {"url": url}


@router.delete("/{prop_id}/photos")
async def delete_photo(
    prop_id: int,
    url: str,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property).where(Property.id == prop_id, Property.user_id == current_user.id)
    )
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Imóvel não encontrado")
    p.photos = [u for u in (p.photos or []) if u != url]
    await db.flush()
    return {"ok": True}


# ── Maintenances ──────────────────────────────────────────────────────────────

@router.get("/{prop_id}/maintenances", response_model=List[MaintenanceResponse])
async def list_maintenances(
    prop_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property).where(Property.id == prop_id, Property.user_id == current_user.id)
    )
    if not result.scalar_one_or_none():
        raise HTTPException(404, "Imóvel não encontrado")
    r = await db.execute(
        select(Maintenance).where(Maintenance.property_id == prop_id)
        .order_by(Maintenance.date.desc())
    )
    return r.scalars().all()


@router.post("/{prop_id}/maintenances", response_model=MaintenanceResponse, status_code=201)
async def add_maintenance(
    prop_id: int,
    payload: MaintenanceCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Property).where(Property.id == prop_id, Property.user_id == current_user.id)
    )
    if not result.scalar_one_or_none():
        raise HTTPException(404, "Imóvel não encontrado")
    m = Maintenance(property_id=prop_id, **payload.model_dump())
    db.add(m)
    await db.flush()
    await db.refresh(m)
    return m


@router.delete("/{prop_id}/maintenances/{maint_id}", status_code=204)
async def delete_maintenance(
    prop_id: int,
    maint_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Maintenance).where(
            Maintenance.id == maint_id,
            Maintenance.property_id == prop_id,
        )
    )
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(404, "Manutenção não encontrada")
    await db.delete(m)
