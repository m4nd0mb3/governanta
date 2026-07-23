from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, extract
from sqlalchemy.orm import selectinload
from typing import Optional, List
from datetime import date

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Transaction, TransactionType
from app.schemas.schemas import (
    TransactionCreate, TransactionUpdate, TransactionResponse, FinancialSummary
)

router = APIRouter()


def _with_categories():
    return selectinload(Transaction.category)


@router.get("/", response_model=List[TransactionResponse])
async def list_transactions(
    type: Optional[TransactionType] = None,
    category_id: Optional[int] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    limit: int = Query(50, le=200),
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = select(Transaction).where(Transaction.user_id == current_user.id)
    if type:
        q = q.where(Transaction.type == type)
    if category_id:
        q = q.where(Transaction.category_id == category_id)
    if date_from:
        q = q.where(Transaction.date >= date_from)
    if date_to:
        q = q.where(Transaction.date <= date_to)
    q = (
        q.options(_with_categories())
        .order_by(Transaction.date.desc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/", response_model=TransactionResponse, status_code=201)
async def create_transaction(
    payload: TransactionCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    tx = Transaction(**payload.model_dump(), user_id=current_user.id)
    db.add(tx)
    await db.flush()
    # await db.refresh(tx)
    # return tx
    result = await db.execute(
        select(Transaction).where(Transaction.id == tx.id).options(_with_categories())
    )
    return result.scalar_one()


@router.get("/summary", response_model=FinancialSummary)
async def get_summary(
    month: Optional[int] = None,
    year: Optional[int] = None,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from datetime import datetime
    now = datetime.now()
    m = month or now.month
    y = year or now.year

    q = select(Transaction).where(
        and_(
            Transaction.user_id == current_user.id,
            extract("month", Transaction.date) == m,
            extract("year", Transaction.date) == y,
        )
    ).options(_with_categories())
    result = await db.execute(q)
    txs = result.scalars().all()

    total_income = sum(t.amount for t in txs if t.type == TransactionType.income)
    total_expense = sum(t.amount for t in txs if t.type == TransactionType.expense)

    # By category
    income_by_cat: dict = {}
    expense_by_cat: dict = {}
    for t in txs:
        cat_name = t.category.name if t.category else "Sem categoria"
        if t.type == TransactionType.income:
            income_by_cat[cat_name] = income_by_cat.get(cat_name, 0) + t.amount
        else:
            expense_by_cat[cat_name] = expense_by_cat.get(cat_name, 0) + t.amount

    return FinancialSummary(
        total_income=total_income,
        total_expense=total_expense,
        net=total_income - total_expense,
        income_by_category=[{"name": k, "amount": v} for k, v in income_by_cat.items()],
        expense_by_category=[{"name": k, "amount": v} for k, v in expense_by_cat.items()],
        monthly_trend=[],
    )


@router.get("/{tx_id}", response_model=TransactionResponse)
async def get_transaction(
    tx_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == current_user.id)
    )
    tx = result.scalar_one_or_none()
    if not tx:
        raise HTTPException(404, "Transacção não encontrada")
    return tx


@router.put("/{tx_id}", response_model=TransactionResponse)
async def update_transaction(
    tx_id: int,
    payload: TransactionUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == current_user.id)
    )
    tx = result.scalar_one_or_none()
    if not tx:
        raise HTTPException(404, "Transacção não encontrada")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(tx, k, v)
    await db.flush()
    await db.refresh(tx)
    return tx


@router.delete("/{tx_id}", status_code=204)
async def delete_transaction(
    tx_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == current_user.id)
    )
    tx = result.scalar_one_or_none()
    if not tx:
        raise HTTPException(404, "Transacção não encontrada")
    await db.delete(tx)
