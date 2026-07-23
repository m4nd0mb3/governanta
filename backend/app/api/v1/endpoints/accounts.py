from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from typing import List
from datetime import date

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.finance_models import Account, AccountTransfer, AccountType
from app.models.models import Transaction, TransactionType
from app.schemas.finance_schemas import (
    AccountCreate, AccountUpdate, AccountResponse,
    AccountTransferCreate, AccountTransferResponse,
    WalletSummary
)

router = APIRouter()


async def calc_balance(db: AsyncSession, account_id: int) -> float:
    """Calcula o saldo actual de uma conta com base nas transacções."""
    # Obter conta para o saldo inicial
    acc = await db.get(Account, account_id)
    if not acc:
        return 0.0

    # Soma receitas ligadas a esta conta
    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(
                Transaction.account_id == account_id,
                Transaction.type == TransactionType.income,
            )
        )
    )
    income = r.scalar() or 0.0

    # Soma despesas
    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(
                Transaction.account_id == account_id,
                Transaction.type == TransactionType.expense,
            )
        )
    )
    expense = r.scalar() or 0.0

    # Transferências recebidas
    r = await db.execute(
        select(func.sum(AccountTransfer.amount)).where(
            AccountTransfer.to_account_id == account_id
        )
    )
    in_transfers = r.scalar() or 0.0

    # Transferências enviadas
    r = await db.execute(
        select(func.sum(AccountTransfer.amount)).where(
            AccountTransfer.from_account_id == account_id
        )
    )
    out_transfers = r.scalar() or 0.0

    return acc.initial_balance + income - expense + in_transfers - out_transfers


@router.get("/", response_model=WalletSummary)
async def get_wallet_summary(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Retorna todas as contas com saldos e sumário total."""
    result = await db.execute(
        select(Account).where(Account.user_id == current_user.id, Account.is_active == True)
        .order_by(Account.created_at.asc())
    )
    accounts = result.scalars().all()

    accounts_with_balance = []
    total = 0.0
    for acc in accounts:
        bal = await calc_balance(db, acc.id)
        r = AccountResponse.model_validate(acc)
        r.current_balance = round(bal, 2)
        accounts_with_balance.append(r)
        if acc.include_in_total:
            total += bal

    # Receitas e despesas deste mês em todas as contas
    from datetime import datetime
    now = datetime.now()
    month_start = date(now.year, now.month, 1)

    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(
                Transaction.user_id == current_user.id,
                Transaction.type == TransactionType.income,
                Transaction.date >= month_start,
            )
        )
    )
    income_month = r.scalar() or 0.0

    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(
                Transaction.user_id == current_user.id,
                Transaction.type == TransactionType.expense,
                Transaction.date >= month_start,
            )
        )
    )
    expense_month = r.scalar() or 0.0

    return WalletSummary(
        total_balance=round(total, 2),
        accounts=accounts_with_balance,
        income_this_month=round(income_month, 2),
        expense_this_month=round(expense_month, 2),
    )


@router.get("/list", response_model=List[AccountResponse])
async def list_accounts(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Account).where(Account.user_id == current_user.id, Account.is_active == True)
        .order_by(Account.created_at.asc())
    )
    accounts = result.scalars().all()
    out = []
    for acc in accounts:
        bal = await calc_balance(db, acc.id)
        r = AccountResponse.model_validate(acc)
        r.current_balance = round(bal, 2)
        out.append(r)
    return out


@router.post("/", response_model=AccountResponse, status_code=201)
async def create_account(
    payload: AccountCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    acc = Account(**payload.model_dump(), user_id=current_user.id)
    db.add(acc)
    await db.flush()
    await db.refresh(acc)
    r = AccountResponse.model_validate(acc)
    r.current_balance = acc.initial_balance
    return r


@router.put("/{acc_id}", response_model=AccountResponse)
async def update_account(
    acc_id: int,
    payload: AccountUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Account).where(Account.id == acc_id, Account.user_id == current_user.id)
    )
    acc = result.scalar_one_or_none()
    if not acc:
        raise HTTPException(404, "Conta não encontrada")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(acc, k, v)
    await db.flush()
    await db.refresh(acc)
    bal = await calc_balance(db, acc.id)
    r = AccountResponse.model_validate(acc)
    r.current_balance = round(bal, 2)
    return r


@router.delete("/{acc_id}", status_code=204)
async def delete_account(
    acc_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Account).where(Account.id == acc_id, Account.user_id == current_user.id)
    )
    acc = result.scalar_one_or_none()
    if not acc:
        raise HTTPException(404, "Conta não encontrada")
    acc.is_active = False   # soft delete
    db.add(acc)


# ── Transferências ────────────────────────────────────────────────────────────

@router.post("/transfers", response_model=AccountTransferResponse, status_code=201)
async def create_transfer(
    payload: AccountTransferCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if payload.from_account_id == payload.to_account_id:
        raise HTTPException(400, "Conta de origem e destino não podem ser iguais")

    # Verificar que as contas pertencem ao utilizador
    for acc_id in [payload.from_account_id, payload.to_account_id]:
        r = await db.execute(
            select(Account).where(Account.id == acc_id, Account.user_id == current_user.id)
        )
        if not r.scalar_one_or_none():
            raise HTTPException(404, f"Conta {acc_id} não encontrada")

    transfer = AccountTransfer(**payload.model_dump(), user_id=current_user.id)
    db.add(transfer)
    await db.flush()
    await db.refresh(transfer)
    return transfer


@router.get("/transfers", response_model=List[AccountTransferResponse])
async def list_transfers(
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(AccountTransfer).where(AccountTransfer.user_id == current_user.id)
        .order_by(AccountTransfer.date.desc()).limit(limit)
    )
    return result.scalars().all()


@router.get("/{acc_id}/movements")
async def account_movements(
    acc_id: int,
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Todos os movimentos de uma conta: transacções + transferências."""
    result = await db.execute(
        select(Account).where(Account.id == acc_id, Account.user_id == current_user.id)
    )
    acc = result.scalar_one_or_none()
    if not acc:
        raise HTTPException(404, "Conta não encontrada")

    # Transacções desta conta
    txs_r = await db.execute(
        select(Transaction).where(Transaction.account_id == acc_id)
        .order_by(Transaction.date.desc()).limit(limit)
    )
    txs = txs_r.scalars().all()

    # Transferências desta conta (enviadas e recebidas)
    tr_out_r = await db.execute(
        select(AccountTransfer).where(AccountTransfer.from_account_id == acc_id)
        .order_by(AccountTransfer.date.desc())
    )
    tr_in_r = await db.execute(
        select(AccountTransfer).where(AccountTransfer.to_account_id == acc_id)
        .order_by(AccountTransfer.date.desc())
    )

    movements = []
    for t in txs:
        movements.append({
            "id": t.id, "type": "transaction", "direction": t.type,
            "amount": t.amount, "date": str(t.date),
            "description": t.description, "category_id": t.category_id,
        })
    for t in tr_out_r.scalars().all():
        movements.append({
            "id": t.id, "type": "transfer_out", "direction": "expense",
            "amount": t.amount, "date": str(t.date),
            "description": t.description or f"Transferência para conta #{t.to_account_id}",
        })
    for t in tr_in_r.scalars().all():
        movements.append({
            "id": t.id, "type": "transfer_in", "direction": "income",
            "amount": t.amount, "date": str(t.date),
            "description": t.description or f"Transferência de conta #{t.from_account_id}",
        })

    # Ordenar por data
    movements.sort(key=lambda x: x["date"], reverse=True)
    current_balance = await calc_balance(db, acc_id)

    return {
        "account": AccountResponse.model_validate(acc),
        "current_balance": round(current_balance, 2),
        "movements": movements[:limit],
    }
