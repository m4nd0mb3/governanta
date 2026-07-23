from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, extract
from sqlalchemy.orm import selectinload
from datetime import datetime, timedelta, date

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import (
    Transaction, Contract, Debt, Event, Notification,
    TrainingSession, RentPayment, ContractStatus, DebtStatus,
    TransactionType, NotificationStatus
)
from app.schemas.schemas import DashboardStats, EventResponse, TransactionResponse

router = APIRouter()


def _with_categories():
    return selectinload(Transaction.category)


@router.get("/stats", response_model=DashboardStats)
async def dashboard_stats(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    uid = current_user.id
    now = datetime.utcnow()
    today = date.today()
    month_start = today.replace(day=1)
    week_start = today - timedelta(days=today.weekday())

    # Monthly income
    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(
                Transaction.user_id == uid,
                Transaction.type == TransactionType.income,
                Transaction.date >= month_start,
            )
        )
    )
    monthly_income = r.scalar() or 0.0

    # Monthly expense
    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(
                Transaction.user_id == uid,
                Transaction.type == TransactionType.expense,
                Transaction.date >= month_start,
            )
        )
    )
    monthly_expense = r.scalar() or 0.0

    # Total balance (all time net)
    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(Transaction.user_id == uid, Transaction.type == TransactionType.income)
        )
    )
    total_income_all = r.scalar() or 0.0
    r = await db.execute(
        select(func.sum(Transaction.amount)).where(
            and_(Transaction.user_id == uid, Transaction.type == TransactionType.expense)
        )
    )
    total_expense_all = r.scalar() or 0.0
    total_balance = total_income_all - total_expense_all

    # Pending rents (unpaid this month)
    r = await db.execute(
        select(func.sum(RentPayment.amount_due)).where(
            and_(
                RentPayment.is_paid == False,
                RentPayment.contract_id.in_(
                    select(Contract.id).where(
                        and_(Contract.user_id == uid, Contract.status == ContractStatus.active)
                    )
                ),
            )
        )
    )
    pending_rents = r.scalar() or 0.0

    # Active debts balance
    r = await db.execute(
        select(func.sum(Debt.total_amount - Debt.paid_amount)).where(
            and_(
                Debt.user_id == uid,
                Debt.status.in_([DebtStatus.pending, DebtStatus.partial, DebtStatus.overdue]),
            )
        )
    )
    active_debts = r.scalar() or 0.0

    # Active contracts count
    r = await db.execute(
        select(func.count()).where(
            and_(Contract.user_id == uid, Contract.status == ContractStatus.active)
        )
    )
    active_contracts = r.scalar() or 0

    # Unread notifications
    r = await db.execute(
        select(func.count()).where(
            and_(
                Notification.user_id == uid,
                Notification.read_at.is_(None),
            )
        )
    )
    unread = r.scalar() or 0

    # Upcoming events (next 7 days)
    r = await db.execute(
        select(Event).where(
            and_(
                Event.user_id == uid,
                Event.start_datetime >= now,
                Event.start_datetime <= now + timedelta(days=7),
                Event.is_completed == False,
            )
        ).order_by(Event.start_datetime.asc()).limit(5)
    )
    upcoming = r.scalars().all()

    # Recent transactions (last 5)
    r = await db.execute(
        select(Transaction)
        .where(Transaction.user_id == uid)
        .options(_with_categories())
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
        .limit(5)
    )
    recent_txs = r.scalars().all()

    # Training this week
    r = await db.execute(
        select(func.sum(TrainingSession.actual_distance_km)).where(
            and_(
                TrainingSession.user_id == uid,
                TrainingSession.date >= week_start,
                TrainingSession.is_completed == True,
            )
        )
    )
    training_km = r.scalar() or 0.0

    return DashboardStats(
        total_balance=round(total_balance, 2),
        monthly_income=round(monthly_income, 2),
        monthly_expense=round(monthly_expense, 2),
        pending_rents=round(pending_rents, 2),
        active_debts=round(active_debts, 2),
        active_contracts=active_contracts,
        upcoming_events=[EventResponse.model_validate(e) for e in upcoming],
        recent_transactions=[TransactionResponse.model_validate(t) for t in recent_txs],
        unread_notifications=unread,
        training_this_week_km=round(training_km, 2),
    )
