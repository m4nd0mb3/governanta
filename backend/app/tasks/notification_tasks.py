"""
Tarefas assíncronas para notificações push, email e verificações automáticas.
"""
from celery import shared_task
from datetime import date, timedelta
import httpx
import logging

logger = logging.getLogger(__name__)


# ── Push Notification (Expo) ──────────────────────────────────────────────────

async def send_expo_push(token: str, title: str, body: str, data: dict = None):
    """Envia push notification via Expo Push API."""
    from app.core.config import settings
    if not token or not token.startswith("ExponentPushToken"):
        return False
    payload = {
        "to": token,
        "title": title,
        "body": body,
        "data": data or {},
        "sound": "default",
        "priority": "high",
    }
    headers = {"Accept": "application/json"}
    token_val = settings.EXPO_ACCESS_TOKEN or ""
    if token_val and not token_val.startswith("xxx"):
        headers["Authorization"] = f"Bearer {token_val}"

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.post(
                "https://exp.host/--/api/v2/push/send",
                json=payload,
                headers=headers,
                timeout=10,
            )
            if resp.status_code == 200:
                item = resp.json().get("data", {})
                if item.get("status") == "error":
                    logger.error("Expo push error: %s", item.get("message"))
                    return False
            return resp.status_code == 200
        except Exception as e:
            logger.error("Push error: %s", e)
            return False


# ── Email (Resend) ────────────────────────────────────────────────────────────

async def send_email(to: str, subject: str, html: str):
    """Envia email via Resend."""
    from app.core.config import settings
    if not settings.RESEND_API_KEY:
        logger.warning("RESEND_API_KEY não configurado")
        return False
    async with httpx.AsyncClient() as client:
        try:
            resp = await client.post(
                "https://api.resend.com/emails",
                json={
                    "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>",
                    "to": [to],
                    "subject": subject,
                    "html": html,
                },
                headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                timeout=10,
            )
            return resp.status_code == 200
        except Exception as e:
            logger.error(f"Email error: {e}")
            return False


# ── Celery Tasks ──────────────────────────────────────────────────────────────


@shared_task(
    name="app.tasks.notification_tasks.check_expiring_contracts",
    bind=True,
    max_retries=3,
)
def check_expiring_contracts(self):
    """Verifica contratos a vencer nos próximos N dias e envia alertas."""
    import asyncio
    from sqlalchemy.ext.asyncio import AsyncSession
    from app.core.database import AsyncSessionLocal
    from app.models.models import Contract, ContractStatus, Notification, NotificationType, NotificationStatus
    from sqlalchemy import select, and_

    async def _run():
        async with AsyncSessionLocal() as db:
            # Contratos que vencem em 1, 7 ou 14 dias
            for days_ahead in [1, 7, 14]:
                target = date.today() + timedelta(days=days_ahead)
                result = await db.execute(
                    select(Contract).where(
                        and_(
                            Contract.end_date == target,
                            Contract.status == ContractStatus.active,
                        )
                    )
                )
                contracts = result.scalars().all()
                for c in contracts:
                    # In-app
                    notif = Notification(
                        user_id=c.user_id,
                        type=NotificationType.in_app,
                        status=NotificationStatus.pending,
                        title=f"Contrato a vencer em {days_ahead} dia(s)",
                        body=f"O contrato de {c.tenant_name} vence em {target.strftime('%d/%m/%Y')}.",
                        data={"contract_id": c.id, "type": "contract_expiry"},
                    )
                    db.add(notif)

                    # Push
                    if c.user.expo_push_token:
                        await send_expo_push(
                            c.user.expo_push_token,
                            f"Contrato vence em {days_ahead} dia(s)",
                            f"{c.tenant_name} — vence {target.strftime('%d/%m')}",
                            {"contract_id": c.id},
                        )
            await db.commit()

    asyncio.get_event_loop().run_until_complete(_run())
    return "check_expiring_contracts done"


@shared_task(
    name="app.tasks.notification_tasks.check_overdue_rents", bind=True, max_retries=3
)
def check_overdue_rents(self):
    """Verifica rendas não pagas após o vencimento."""
    import asyncio
    from app.core.database import AsyncSessionLocal
    from app.models.models import RentPayment, Notification, NotificationType, NotificationStatus, Contract
    from sqlalchemy import select, and_

    async def _run():
        async with AsyncSessionLocal() as db:
            today = date.today()
            result = await db.execute(
                select(RentPayment).where(
                    and_(
                        RentPayment.is_paid == False,
                        RentPayment.due_date < today,
                    )
                )
            )
            overdue = result.scalars().all()
            for rp in overdue:
                days_late = (today - rp.due_date).days
                if days_late in [1, 3, 7, 14, 30]:
                    contract = await db.get(Contract, rp.contract_id)
                    if not contract:
                        continue
                    notif = Notification(
                        user_id=contract.user_id,
                        type=NotificationType.in_app,
                        status=NotificationStatus.pending,
                        title=f"Renda em atraso — {days_late} dia(s)",
                        body=f"{contract.tenant_name}: {rp.amount_due:,.0f} AOA em atraso desde {rp.due_date.strftime('%d/%m')}.",
                        data={"contract_id": contract.id, "rent_payment_id": rp.id, "type": "rent_overdue"},
                    )
                    db.add(notif)

                    if contract.user.expo_push_token:
                        await send_expo_push(
                            contract.user.expo_push_token,
                            f"Renda em atraso ({days_late}d)",
                            f"{contract.tenant_name} — {rp.amount_due:,.0f} AOA",
                            {"contract_id": contract.id},
                        )
            await db.commit()

    asyncio.get_event_loop().run_until_complete(_run())
    return "check_overdue_rents done"


@shared_task(name="app.tasks.notification_tasks.check_overdue_debts")
def check_overdue_debts():
    """Alerta sobre dívidas com vencimento ultrapassado."""
    import asyncio
    from app.core.database import AsyncSessionLocal
    from app.models.models import Debt, DebtStatus, Notification, NotificationType, NotificationStatus
    from sqlalchemy import select, and_

    async def _run():
        async with AsyncSessionLocal() as db:
            today = date.today()
            result = await db.execute(
                select(Debt).where(
                    and_(
                        Debt.due_date < today,
                        Debt.status.in_([DebtStatus.pending, DebtStatus.partial]),
                    )
                )
            )
            for debt in result.scalars().all():
                remaining = debt.total_amount - debt.paid_amount
                notif = Notification(
                    user_id=debt.user_id,
                    type=NotificationType.in_app,
                    status=NotificationStatus.pending,
                    title=f"Dívida em atraso — {debt.counterpart_name}",
                    body=f"Restam {remaining:,.0f} {debt.currency}. Venceu em {debt.due_date.strftime('%d/%m/%Y')}.",
                    data={"debt_id": debt.id, "type": "debt_overdue"},
                )
                db.add(notif)
            await db.commit()

    asyncio.get_event_loop().run_until_complete(_run())


@shared_task(name="app.tasks.notification_tasks.send_training_reminders")
def send_training_reminders():
    """Lembrete matinal de treino."""
    import asyncio
    from datetime import datetime
    from app.core.database import AsyncSessionLocal
    from app.models.models import User, TrainingSession
    from sqlalchemy import select, and_

    async def _run():
        async with AsyncSessionLocal() as db:
            today = date.today()
            result = await db.execute(
                select(User).where(User.is_active == True)
            )
            for user in result.scalars().all():
                prefs = user.notification_prefs or {}
                if not prefs.get("training_reminder", True):
                    continue
                session_result = await db.execute(
                    select(TrainingSession).where(
                        and_(
                            TrainingSession.user_id == user.id,
                            TrainingSession.date == today,
                            TrainingSession.is_completed == False,
                        )
                    )
                )
                sessions = session_result.scalars().all()
                if sessions and user.expo_push_token:
                    s = sessions[0]
                    await send_expo_push(
                        user.expo_push_token,
                        "🏃 Bom dia! Treino de hoje",
                        s.title,
                        {"training_session_id": s.id},
                    )

    asyncio.get_event_loop().run_until_complete(_run())


@shared_task(name="app.tasks.notification_tasks.generate_monthly_report")
def generate_monthly_report():
    """Gera e envia relatório financeiro mensal por email."""
    import asyncio
    from datetime import datetime
    from app.core.database import AsyncSessionLocal
    from app.models.models import User, Transaction, TransactionType, Contract, Debt
    from sqlalchemy import select, and_, extract

    async def _run():
        async with AsyncSessionLocal() as db:
            now = datetime.now()
            prev_month = now.month - 1 if now.month > 1 else 12
            prev_year = now.year if now.month > 1 else now.year - 1

            users_result = await db.execute(select(User).where(User.is_active == True))
            for user in users_result.scalars().all():
                # Calcular totais
                txs = await db.execute(
                    select(Transaction).where(
                        and_(
                            Transaction.user_id == user.id,
                            extract("month", Transaction.date) == prev_month,
                            extract("year", Transaction.date) == prev_year,
                        )
                    )
                )
                txs_list = txs.scalars().all()
                income = sum(t.amount for t in txs_list if t.type == TransactionType.income)
                expense = sum(t.amount for t in txs_list if t.type == TransactionType.expense)

                html = f"""
                <h2>Relatório Mensal — {prev_month:02d}/{prev_year}</h2>
                <p>Olá {user.name},</p>
                <table>
                  <tr><td><b>Total Receitas:</b></td><td>{income:,.0f} AOA</td></tr>
                  <tr><td><b>Total Despesas:</b></td><td>{expense:,.0f} AOA</td></tr>
                  <tr><td><b>Saldo Líquido:</b></td><td>{income - expense:,.0f} AOA</td></tr>
                </table>
                <p>Acede ao painel para ver os detalhes completos.</p>
                """
                await send_email(
                    user.email,
                    f"[Governanta] Relatório de {prev_month:02d}/{prev_year}",
                    html,
                )

    asyncio.get_event_loop().run_until_complete(_run())


@shared_task(name="app.tasks.notification_tasks.check_house_bills_due")
def check_house_bills_due():
    """Alerta sobre contas da casa a vencer e em atraso."""
    import asyncio
    from app.core.database import AsyncSessionLocal
    from app.models.finance_models import HouseBill, BillStatus
    from app.models.models import Notification, NotificationType, NotificationStatus
    from sqlalchemy import select, and_

    async def _run():
        async with AsyncSessionLocal() as db:
            today = date.today()
            result = await db.execute(
                select(HouseBill).where(HouseBill.status == BillStatus.pending)
            )
            for bill in result.scalars().all():
                if not bill.due_date:
                    continue
                days_left = (bill.due_date - today).days
                # Alert on day of or overdue
                if days_left <= 0:
                    bill.status = BillStatus.overdue
                    db.add(bill)
                    notif = Notification(
                        user_id=bill.user_id,
                        type=NotificationType.in_app,
                        status=NotificationStatus.pending,
                        title=f"Conta em atraso — {bill.name}",
                        body=f"{bill.name}: {bill.amount:,.0f} AOA em atraso desde {bill.due_date.strftime('%d/%m')}.",
                        data={"bill_id": bill.id, "type": "house_bill_overdue"},
                    )
                    db.add(notif)
                elif days_left <= bill.reminder_days:
                    notif = Notification(
                        user_id=bill.user_id,
                        type=NotificationType.in_app,
                        status=NotificationStatus.pending,
                        title=f"Conta a vencer em {days_left} dia(s)",
                        body=f"{bill.name}: {bill.amount:,.0f} AOA vence em {bill.due_date.strftime('%d/%m/%Y')}.",
                        data={"bill_id": bill.id, "type": "house_bill_due"},
                    )
                    db.add(notif)
                    if hasattr(bill, 'user') and bill.user and bill.user.expo_push_token:
                        await send_expo_push(
                            bill.user.expo_push_token,
                            f"Conta vence em {days_left}d — {bill.name}",
                            f"{bill.amount:,.0f} AOA",
                            {"bill_id": bill.id},
                        )
            await db.commit()

    asyncio.get_event_loop().run_until_complete(_run())
