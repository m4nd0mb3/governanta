from celery import Celery
from celery.schedules import crontab
from app.core.config import settings

celery_app = Celery(
    "governanta",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=[
        "app.tasks.notification_tasks",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Africa/Luanda",
    enable_utc=True,
    task_track_started=True,
    worker_prefetch_multiplier=1,
)

# Tarefas agendadas (cron)
celery_app.conf.beat_schedule = {
    # Verificar contratos a vencer a cada manhã às 08h
    "check-expiring-contracts": {
        "task": "app.tasks.notification_tasks.check_expiring_contracts",
        "schedule": crontab(hour=8, minute=0),
    },
    # Verificar rendas em atraso todos os dias às 09h
    "check-overdue-rents": {
        "task": "app.tasks.notification_tasks.check_overdue_rents",
        "schedule": crontab(hour=9, minute=0),
    },
    # Verificar dívidas em atraso todos os dias às 09h30
    "check-overdue-debts": {
        "task": "app.tasks.notification_tasks.check_overdue_debts",
        "schedule": crontab(hour=9, minute=30),
    },
    # Lembrete de treino às 06h nos dias configurados
    "training-reminder": {
        "task": "app.tasks.notification_tasks.send_training_reminders",
        "schedule": crontab(hour=6, minute=0),
    },
    # Relatório financeiro mensal no último dia do mês às 20h
    "monthly-report": {
        "task": "app.tasks.notification_tasks.generate_monthly_report",
        "schedule": crontab(hour=20, minute=0, day_of_month="28-31"),
    },
}

# Check house bills due soon
celery_app.conf.beat_schedule["check-house-bills"] = {
    "task": "app.tasks.notification_tasks.check_house_bills_due",
    "schedule": crontab(hour=8, minute=30),
}
