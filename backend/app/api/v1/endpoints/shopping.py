from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.finance_models import ShoppingList, ShoppingItem
from app.schemas.finance_schemas import (
    ShoppingListCreate, ShoppingListUpdate, ShoppingListResponse,
    ShoppingItemCreate, ShoppingItemUpdate, ShoppingItemResponse
)

router = APIRouter()


def _with_items():
    return selectinload(ShoppingList.items)


def enrich(lst: ShoppingList) -> ShoppingListResponse:
    r = ShoppingListResponse.model_validate(lst)
    r.items_count = len(lst.items)
    r.items_done = sum(1 for i in lst.items if i.is_purchased)
    return r


async def _fetch(db: AsyncSession, list_id: int, user_id: int) -> ShoppingList:
    result = await db.execute(
        select(ShoppingList)
        .where(ShoppingList.id == list_id, ShoppingList.user_id == user_id)
        .options(_with_items())
    )
    return result.scalar_one_or_none()


@router.get("/", response_model=List[ShoppingListResponse])
async def list_shopping_lists(
    completed: Optional[bool] = None,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = (
        select(ShoppingList)
        .where(ShoppingList.user_id == current_user.id)
        .options(_with_items())
        .order_by(ShoppingList.created_at.desc())
    )
    if completed is not None:
        q = q.where(ShoppingList.is_completed == completed)
    result = await db.execute(q)
    return [enrich(lst) for lst in result.scalars().all()]


@router.post("/", response_model=ShoppingListResponse, status_code=201)
async def create_list(
    payload: ShoppingListCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    payload_dict = payload.model_dump()
    items_data = payload_dict.pop("items", []) or []
    lst = ShoppingList(**payload_dict, user_id=current_user.id)
    db.add(lst)
    await db.flush()

    for item_data in items_data:
        db.add(ShoppingItem(shopping_list_id=lst.id, **item_data))

    await db.flush()
    lst = await _fetch(db, lst.id, current_user.id)
    return enrich(lst)


@router.get("/{list_id}", response_model=ShoppingListResponse)
async def get_list(
    list_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    lst = await _fetch(db, list_id, current_user.id)
    if not lst:
        raise HTTPException(404, "Lista não encontrada")
    return enrich(lst)


@router.put("/{list_id}", response_model=ShoppingListResponse)
async def update_list(
    list_id: int,
    payload: ShoppingListUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    lst = await _fetch(db, list_id, current_user.id)
    if not lst:
        raise HTTPException(404, "Lista não encontrada")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(lst, k, v)
    await db.flush()
    lst = await _fetch(db, lst.id, current_user.id)
    return enrich(lst)


@router.delete("/{list_id}", status_code=204)
async def delete_list(
    list_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(ShoppingList).where(
            ShoppingList.id == list_id,
            ShoppingList.user_id == current_user.id
        )
    )
    lst = result.scalar_one_or_none()
    if not lst:
        raise HTTPException(404, "Lista não encontrada")
    await db.delete(lst)


# Duplicate list as a new shopping trip from a template
@router.post("/{list_id}/duplicate", response_model=ShoppingListResponse, status_code=201)
async def duplicate_list(
    list_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    src = await _fetch(db, list_id, current_user.id)
    if not src:
        raise HTTPException(404, "Lista não encontrada")

    from datetime import date
    new_lst = ShoppingList(
        user_id=current_user.id,
        name=src.name,
        frequency=src.frequency,
        is_template=False,
        budget=src.budget,
        account_id=src.account_id,
        planned_date=date.today(),
        notes=src.notes,
    )
    db.add(new_lst)
    await db.flush()

    for item in src.items:
        db.add(ShoppingItem(
            shopping_list_id=new_lst.id,
            name=item.name,
            quantity=item.quantity,
            unit=item.unit,
            estimated_price=item.estimated_price,
            category=item.category,
            priority=item.priority,
        ))

    await db.flush()
    new_lst = await _fetch(db, new_lst.id, current_user.id)
    return enrich(new_lst)


# ── Items ─────────────────────────────────────────────────────────────────────

@router.post("/{list_id}/items", response_model=ShoppingItemResponse, status_code=201)
async def add_item(
    list_id: int,
    payload: ShoppingItemCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(ShoppingList).where(
            ShoppingList.id == list_id,
            ShoppingList.user_id == current_user.id
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(404, "Lista não encontrada")
    item = ShoppingItem(shopping_list_id=list_id, **payload.model_dump())
    db.add(item)
    await db.flush()
    await db.refresh(item)
    return item


@router.put("/{list_id}/items/{item_id}", response_model=ShoppingItemResponse)
async def update_item(
    list_id: int,
    item_id: int,
    payload: ShoppingItemUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(ShoppingItem).where(
            ShoppingItem.id == item_id,
            ShoppingItem.shopping_list_id == list_id,
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Item não encontrado")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(item, k, v)

    # Actualizar total gasto na lista
    if payload.actual_price is not None:
        lst = await db.get(ShoppingList, list_id)
        if lst:
            r = await db.execute(
                select(ShoppingItem).where(ShoppingItem.shopping_list_id == list_id)
            )
            all_items = r.scalars().all()
            lst.spent = sum(i.actual_price or i.estimated_price or 0 for i in all_items)
            db.add(lst)

    await db.flush()
    await db.refresh(item)
    return item


@router.post("/{list_id}/items/{item_id}/toggle", response_model=ShoppingItemResponse)
async def toggle_item(
    list_id: int,
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(ShoppingItem).where(
            ShoppingItem.id == item_id,
            ShoppingItem.shopping_list_id == list_id,
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Item não encontrado")
    item.is_purchased = not item.is_purchased
    await db.flush()
    await db.refresh(item)
    return item


@router.delete("/{list_id}/items/{item_id}", status_code=204)
async def delete_item(
    list_id: int,
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(ShoppingItem).where(
            ShoppingItem.id == item_id,
            ShoppingItem.shopping_list_id == list_id,
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Item não encontrado")
    await db.delete(item)
