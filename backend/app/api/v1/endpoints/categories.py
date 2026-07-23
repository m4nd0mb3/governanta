from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Category
from app.schemas.schemas import CategoryCreate, CategoryResponse

router = APIRouter()

DEFAULT_CATEGORIES = [
    # income
    {"name": "Arrendamento", "type": "income", "color": "#C9A84C", "icon": "home"},
    {"name": "Salário", "type": "income", "color": "#4ADE80", "icon": "briefcase"},
    {"name": "Freelance", "type": "income", "color": "#60A5FA", "icon": "code"},
    {"name": "Investimentos", "type": "income", "color": "#A78BFA", "icon": "trending-up"},
    {"name": "Outros rendimentos", "type": "income", "color": "#94A3B8", "icon": "plus"},
    # expense
    {"name": "Alimentação", "type": "expense", "color": "#F97316", "icon": "utensils"},
    {"name": "Transportes", "type": "expense", "color": "#EF4444", "icon": "car"},
    {"name": "Saúde", "type": "expense", "color": "#EC4899", "icon": "heart"},
    {"name": "Imóvel / Manutenção", "type": "expense", "color": "#8B5CF6", "icon": "wrench"},
    {"name": "Utilities", "type": "expense", "color": "#06B6D4", "icon": "zap"},
    {"name": "Educação", "type": "expense", "color": "#3B82F6", "icon": "book"},
    {"name": "Lazer", "type": "expense", "color": "#F59E0B", "icon": "smile"},
    {"name": "Outros", "type": "expense", "color": "#94A3B8", "icon": "more-horizontal"},
]


@router.get("/", response_model=List[CategoryResponse])
async def list_categories(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Category).where(Category.user_id == current_user.id)
        .order_by(Category.type, Category.name)
    )
    return result.scalars().all()


@router.post("/", response_model=CategoryResponse, status_code=201)
async def create_category(
    payload: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    cat = Category(**payload.model_dump(), user_id=current_user.id)
    db.add(cat)
    await db.flush()
    await db.refresh(cat)
    return cat


@router.post("/seed", response_model=List[CategoryResponse])
async def seed_default_categories(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Cria categorias padrão para um novo utilizador."""
    existing = await db.execute(
        select(Category).where(Category.user_id == current_user.id)
    )
    if existing.scalars().all():
        raise HTTPException(400, "Já tens categorias criadas")
    cats = []
    for c in DEFAULT_CATEGORIES:
        cat = Category(**c, user_id=current_user.id)
        db.add(cat)
        cats.append(cat)
    await db.flush()
    for c in cats:
        await db.refresh(c)
    return cats


@router.delete("/{cat_id}", status_code=204)
async def delete_category(
    cat_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Category).where(Category.id == cat_id, Category.user_id == current_user.id)
    )
    cat = result.scalar_one_or_none()
    if not cat:
        raise HTTPException(404, "Categoria não encontrada")
    await db.delete(cat)
