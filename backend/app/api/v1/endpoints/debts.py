from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional
from datetime import date

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Debt, DebtPayment, DebtStatus, DebtDirection
from app.schemas.schemas import (
    DebtCreate, DebtPaymentCreate, DebtPaymentResponse, DebtResponse
)

router = APIRouter()


def _with_payments():
    return selectinload(Debt.payments)


@router.get("/", response_model=List[DebtResponse])
async def list_debts(
    direction: Optional[DebtDirection] = None,
    status: Optional[DebtStatus] = None,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = select(Debt).where(Debt.user_id == current_user.id)
    if direction:
        q = q.where(Debt.direction == direction)
    if status:
        q = q.where(Debt.status == status)
    q = q.options(_with_payments()).order_by(Debt.created_at.desc())
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/", response_model=DebtResponse, status_code=201)
async def create_debt(
    payload: DebtCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    debt = Debt(**payload.model_dump(), user_id=current_user.id)
    db.add(debt)
    await db.flush()
    # await db.refresh(debt)
    # return debt
    result = await db.execute(
        select(Debt).where(Debt.id == debt.id).options(_with_payments())
    )
    return result.scalar_one()


@router.get("/summary")
async def debt_summary(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Debt).where(Debt.user_id == current_user.id)
    )
    debts = result.scalars().all()
    receivable = sum(d.total_amount - d.paid_amount for d in debts if d.direction == DebtDirection.receivable and d.status != DebtStatus.paid)
    payable = sum(d.total_amount - d.paid_amount for d in debts if d.direction == DebtDirection.payable and d.status != DebtStatus.paid)
    overdue = [d for d in debts if d.due_date and d.due_date < date.today() and d.status != DebtStatus.paid]
    return {
        "total_receivable": receivable,
        "total_payable": payable,
        "overdue_count": len(overdue),
        "overdue_amount": sum(d.total_amount - d.paid_amount for d in overdue),
    }


@router.get("/{debt_id}", response_model=DebtResponse)
async def get_debt(
    debt_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Debt).where(Debt.id == debt_id, Debt.user_id == current_user.id)
    )
    d = result.scalar_one_or_none()
    if not d:
        raise HTTPException(404, "Dívida não encontrada")
    return d


@router.put("/{debt_id}", response_model=DebtResponse)
async def update_debt(
    debt_id: int,
    payload: DebtCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Debt).where(Debt.id == debt_id, Debt.user_id == current_user.id)
    )
    d = result.scalar_one_or_none()
    if not d:
        raise HTTPException(404, "Dívida não encontrada")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(d, k, v)
    await db.flush()
    await db.refresh(d)
    return d


@router.delete("/{debt_id}", status_code=204)
async def delete_debt(
    debt_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Debt).where(Debt.id == debt_id, Debt.user_id == current_user.id)
    )
    d = result.scalar_one_or_none()
    if not d:
        raise HTTPException(404, "Dívida não encontrada")
    await db.delete(d)


@router.post("/{debt_id}/payments", response_model=DebtPaymentResponse, status_code=201)
async def add_payment(
    debt_id: int,
    payload: DebtPaymentCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Debt).where(Debt.id == debt_id, Debt.user_id == current_user.id)
    )
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(404, "Dívida não encontrada")

    payment = DebtPayment(debt_id=debt_id, **payload.model_dump(exclude={"account_id"}))
    db.add(payment)

    debt.paid_amount = min(debt.paid_amount + payload.amount, debt.total_amount)
    if debt.paid_amount >= debt.total_amount:
        debt.status = DebtStatus.paid
    elif debt.paid_amount > 0:
        debt.status = DebtStatus.partial

    from app.models.models import Transaction, TransactionType
    is_payable = debt.direction == DebtDirection.payable
    label = "Pagamento" if is_payable else "Recebimento"
    db.add(Transaction(
        user_id=current_user.id,
        type=TransactionType.expense if is_payable else TransactionType.income,
        amount=payload.amount,
        currency=debt.currency,
        description=f"{label} dívida — {debt.counterpart_name}",
        date=payload.date,
        account_id=payload.account_id,
        notes=payload.notes,
    ))

    await db.flush()
    await db.refresh(payment)
    return payment
