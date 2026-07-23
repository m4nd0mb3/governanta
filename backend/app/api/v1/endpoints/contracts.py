from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional
from datetime import date

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Contract, RentPayment, ContractStatus, Property
from app.schemas.schemas import (
    ContractCreate, ContractUpdate, ContractResponse,
    RentPaymentCreate, RentPaymentResponse
)

router = APIRouter()


def _with_relations():
    return [
        selectinload(Contract.property).selectinload(Property.maintenances),
        selectinload(Contract.rent_payments),
    ]


async def _fetch(db: AsyncSession, contract_id: int, user_id: int):
    result = await db.execute(
        select(Contract)
        .where(Contract.id == contract_id, Contract.user_id == user_id)
        .options(*_with_relations())
    )
    return result.scalar_one_or_none()


@router.get("/", response_model=List[ContractResponse])
async def list_contracts(
    status: Optional[ContractStatus] = None,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = (
        select(Contract)
        .where(Contract.user_id == current_user.id)
        .options(*_with_relations())
        .order_by(Contract.created_at.desc())
    )
    if status:
        q = q.where(Contract.status == status)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/", response_model=ContractResponse, status_code=201)
async def create_contract(
    payload: ContractCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    contract = Contract(**payload.model_dump(), user_id=current_user.id)
    db.add(contract)
    await db.flush()

    # Gerar pagamento de renda automático para o mês corrente
    from datetime import datetime
    from calendar import monthrange
    now = datetime.now()
    ref = f"{now.year}-{now.month:02d}"
    _, last_day = monthrange(now.year, now.month)
    due = date(now.year, now.month, min(payload.due_day, last_day))
    db.add(RentPayment(
        contract_id=contract.id,
        reference_month=ref,
        due_date=due,
        amount_due=payload.monthly_amount,
    ))
    await db.flush()
    return await _fetch(db, contract.id, current_user.id)


@router.get("/{contract_id}", response_model=ContractResponse)
async def get_contract(
    contract_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    c = await _fetch(db, contract_id, current_user.id)
    if not c:
        raise HTTPException(404, "Contrato não encontrado")
    return c


@router.put("/{contract_id}", response_model=ContractResponse)
async def update_contract(
    contract_id: int,
    payload: ContractUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    c = await _fetch(db, contract_id, current_user.id)
    if not c:
        raise HTTPException(404, "Contrato não encontrado")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    await db.flush()
    return await _fetch(db, c.id, current_user.id)


@router.delete("/{contract_id}", status_code=204)
async def delete_contract(
    contract_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Contract).where(Contract.id == contract_id, Contract.user_id == current_user.id)
    )
    c = result.scalar_one_or_none()
    if not c:
        raise HTTPException(404, "Contrato não encontrado")
    await db.delete(c)


# ── Rent payments ──────────────────────────────────────────────────────────────

@router.get("/{contract_id}/payments", response_model=List[RentPaymentResponse])
async def list_payments(
    contract_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Contract).where(Contract.id == contract_id, Contract.user_id == current_user.id)
    )
    if not result.scalar_one_or_none():
        raise HTTPException(404, "Contrato não encontrado")
    r = await db.execute(
        select(RentPayment).where(RentPayment.contract_id == contract_id)
        .order_by(RentPayment.due_date.desc())
    )
    return r.scalars().all()


@router.post("/{contract_id}/payments", response_model=RentPaymentResponse, status_code=201)
async def register_payment(
    contract_id: int,
    payload: RentPaymentCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Contract).where(Contract.id == contract_id, Contract.user_id == current_user.id)
    )
    contract = result.scalar_one_or_none()
    if not contract:
        raise HTTPException(404, "Contrato não encontrado")

    # Verificar se já existe pagamento para este mês
    r = await db.execute(
        select(RentPayment).where(
            RentPayment.contract_id == contract_id,
            RentPayment.reference_month == payload.reference_month,
        )
    )
    payment = r.scalar_one_or_none()
    if payment:
        payment.paid_date = payload.paid_date
        payment.amount_paid = payload.amount_paid
        payment.is_paid = True
        payment.notes = payload.notes
    else:
        from calendar import monthrange
        y, m = map(int, payload.reference_month.split("-"))
        _, last_day = monthrange(y, m)
        payment = RentPayment(
            contract_id=contract_id,
            reference_month=payload.reference_month,
            due_date=date(y, m, min(contract.due_day, last_day)),
            amount_due=contract.monthly_amount,
            paid_date=payload.paid_date,
            amount_paid=payload.amount_paid,
            is_paid=True,
            notes=payload.notes,
        )
        db.add(payment)

    # Criar transacção automática
    from app.models.models import Transaction, TransactionType
    tx = Transaction(
        user_id=current_user.id,
        contract_id=contract_id,
        type=TransactionType.income,
        amount=payload.amount_paid,
        currency=contract.currency,
        description=f"Renda — {contract.tenant_name} ({payload.reference_month})",
        date=payload.paid_date,
        account_id=payload.account_id,
    )
    db.add(tx)
    await db.flush()
    await db.refresh(payment)
    return payment
