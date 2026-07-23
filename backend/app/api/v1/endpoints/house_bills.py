from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, extract
from typing import List, Optional
from datetime import date, timedelta
from calendar import monthrange

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.finance_models import HouseBill, BillStatus, BillFrequency
from app.schemas.finance_schemas import (
    HouseBillCreate, HouseBillUpdate, HouseBillResponse,
    HouseBillPayCreate, HouseSummary
)

router = APIRouter()


def next_due_date(bill: HouseBill) -> Optional[date]:
    """Calcula a próxima data de vencimento com base na frequência."""
    today = date.today()
    y, m = today.year, today.month

    if bill.frequency == BillFrequency.monthly:
        _, last = monthrange(y, m)
        day = min(bill.due_day, last)
        d = date(y, m, day)
        if d < today:
            m2 = m + 1 if m < 12 else 1
            y2 = y if m < 12 else y + 1
            _, last2 = monthrange(y2, m2)
            d = date(y2, m2, min(bill.due_day, last2))
        return d

    if bill.frequency == BillFrequency.weekly:
        return today + timedelta(days=(7 - today.weekday()))

    if bill.frequency == BillFrequency.annual:
        return date(y + 1, today.month, today.day)

    return None


@router.get("/", response_model=HouseSummary)
async def get_house_summary(
    month: Optional[int] = None,
    year: Optional[int] = None,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from datetime import datetime
    now = datetime.now()
    m = month or now.month
    y = year or now.year

    result = await db.execute(
        select(HouseBill).where(HouseBill.user_id == current_user.id)
        .order_by(HouseBill.due_date.asc())
    )
    bills = result.scalars().all()

    pending = [b for b in bills if b.status == BillStatus.pending]
    overdue = [b for b in bills if b.status == BillStatus.overdue]
    paid_month = [
        b for b in bills
        if b.status == BillStatus.paid
        and b.paid_date
        and b.paid_date.month == m
        and b.paid_date.year == y
    ]

    return HouseSummary(
        pending_count=len(pending),
        pending_total=sum(b.amount for b in pending),
        paid_this_month=sum(b.paid_amount or b.amount for b in paid_month),
        overdue_count=len(overdue),
        bills=[HouseBillResponse.model_validate(b) for b in bills],
    )


@router.get("/list", response_model=List[HouseBillResponse])
async def list_bills(
    status: Optional[BillStatus] = None,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = select(HouseBill).where(HouseBill.user_id == current_user.id)
    if status:
        q = q.where(HouseBill.status == status)
    q = q.order_by(HouseBill.due_date.asc())
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/", response_model=HouseBillResponse, status_code=201)
async def create_bill(
    payload: HouseBillCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    data = payload.model_dump()
    # Calcular due_date automaticamente se não fornecida
    if not data.get("due_date"):
        today = date.today()
        _, last = monthrange(today.year, today.month)
        data["due_date"] = date(today.year, today.month, min(payload.due_day, last))

    bill = HouseBill(**data, user_id=current_user.id)
    db.add(bill)
    await db.flush()
    await db.refresh(bill)
    return bill


@router.put("/{bill_id}", response_model=HouseBillResponse)
async def update_bill(
    bill_id: int,
    payload: HouseBillUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(HouseBill).where(HouseBill.id == bill_id, HouseBill.user_id == current_user.id)
    )
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(404, "Conta não encontrada")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(bill, k, v)
    await db.flush()
    await db.refresh(bill)
    return bill


@router.post("/{bill_id}/pay", response_model=HouseBillResponse)
async def pay_bill(
    bill_id: int,
    payload: HouseBillPayCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Marcar conta como paga e gerar a próxima (se recorrente)."""
    result = await db.execute(
        select(HouseBill).where(HouseBill.id == bill_id, HouseBill.user_id == current_user.id)
    )
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(404, "Conta não encontrada")

    bill.status = BillStatus.paid
    bill.paid_date = payload.paid_date
    bill.paid_amount = payload.paid_amount
    if payload.account_id:
        bill.account_id = payload.account_id

    # Criar transacção automática
    from app.models.models import Transaction, TransactionType
    tx = Transaction(
        user_id=current_user.id,
        type=TransactionType.expense,
        amount=payload.paid_amount,
        currency=bill.currency,
        description=f"{bill.name} — {bill.reference_month or payload.paid_date.strftime('%m/%Y')}",
        date=payload.paid_date,
        account_id=payload.account_id,
    )
    db.add(tx)

    # Gerar próxima conta (se recorrente)
    if bill.auto_generate and bill.frequency != BillFrequency.once:
        from calendar import monthrange as mr
        today = date.today()

        if bill.frequency == BillFrequency.monthly:
            nm = today.month + 1 if today.month < 12 else 1
            ny = today.year if today.month < 12 else today.year + 1
        elif bill.frequency == BillFrequency.annual:
            nm, ny = today.month, today.year + 1
        elif bill.frequency == BillFrequency.weekly:
            next_date = today + timedelta(days=7)
            nm, ny = next_date.month, next_date.year
        else:
            nm, ny = today.month, today.year

        _, last = mr(ny, nm)
        next_due = date(ny, nm, min(bill.due_day, last))
        ref = f"{ny}-{nm:02d}"

        # Verificar se já existe
        existing = await db.execute(
            select(HouseBill).where(
                and_(
                    HouseBill.user_id == current_user.id,
                    HouseBill.name == bill.name,
                    HouseBill.reference_month == ref,
                )
            )
        )
        if not existing.scalar_one_or_none():
            next_bill = HouseBill(
                user_id=current_user.id,
                name=bill.name,
                category=bill.category,
                amount=bill.amount,
                currency=bill.currency,
                frequency=bill.frequency,
                due_day=bill.due_day,
                due_date=next_due,
                status=BillStatus.pending,
                supplier=bill.supplier,
                account_id=bill.account_id,
                auto_generate=bill.auto_generate,
                reminder_days=bill.reminder_days,
                icon=bill.icon,
                color=bill.color,
                reference_month=ref,
                parent_bill_id=bill.id,
            )
            db.add(next_bill)

    await db.flush()
    await db.refresh(bill)
    return bill


@router.delete("/{bill_id}", status_code=204)
async def delete_bill(
    bill_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(HouseBill).where(HouseBill.id == bill_id, HouseBill.user_id == current_user.id)
    )
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(404, "Conta não encontrada")
    await db.delete(bill)
