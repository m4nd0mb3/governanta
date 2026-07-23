"""initial schema

Revision ID: 001_initial
Revises:
Create Date: 2026-05-05
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSON

revision = "001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # users
    op.create_table("users",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(255), unique=True, nullable=False),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("role", sa.String(20), default="viewer"),
        sa.Column("is_active", sa.Boolean, default=True),
        sa.Column("avatar_url", sa.String(500)),
        sa.Column("timezone", sa.String(50), default="Africa/Luanda"),
        sa.Column("expo_push_token", sa.String(255)),
        sa.Column("notification_prefs", JSON, default={}),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now()),
    )
    op.create_index("ix_users_email", "users", ["email"])

    # categories
    op.create_table("categories",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("type", sa.String(10), nullable=False),
        sa.Column("color", sa.String(7), default="#C9A84C"),
        sa.Column("icon", sa.String(50), default="tag"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # properties
    op.create_table("properties",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("type", sa.String(20), default="apartment"),
        sa.Column("address", sa.String(255), nullable=False),
        sa.Column("area_m2", sa.Float),
        sa.Column("market_value", sa.Float),
        sa.Column("purchase_value", sa.Float),
        sa.Column("purchase_date", sa.Date),
        sa.Column("notes", sa.Text),
        sa.Column("photos", JSON, default=[]),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # maintenances
    op.create_table("maintenances",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("property_id", sa.Integer, sa.ForeignKey("properties.id"), nullable=False),
        sa.Column("description", sa.String(255), nullable=False),
        sa.Column("cost", sa.Float),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("performed_by", sa.String(120)),
        sa.Column("notes", sa.Text),
        sa.Column("photos", JSON, default=[]),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # documents
    op.create_table("documents",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("file_path", sa.String(500), nullable=False),
        sa.Column("file_size", sa.BigInteger),
        sa.Column("mime_type", sa.String(100)),
        sa.Column("category", sa.String(80)),
        sa.Column("tags", JSON, default=[]),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # contracts
    op.create_table("contracts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("property_id", sa.Integer, sa.ForeignKey("properties.id")),
        sa.Column("document_id", sa.Integer, sa.ForeignKey("documents.id")),
        sa.Column("tenant_name", sa.String(120), nullable=False),
        sa.Column("tenant_phone", sa.String(30)),
        sa.Column("tenant_email", sa.String(255)),
        sa.Column("tenant_id_number", sa.String(50)),
        sa.Column("monthly_amount", sa.Float, nullable=False),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("start_date", sa.Date, nullable=False),
        sa.Column("end_date", sa.Date),
        sa.Column("due_day", sa.Integer, default=1),
        sa.Column("status", sa.String(20), default="active"),
        sa.Column("deposit_amount", sa.Float),
        sa.Column("notes", sa.Text),
        sa.Column("auto_renew", sa.Boolean, default=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # rent_payments
    op.create_table("rent_payments",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("contract_id", sa.Integer, sa.ForeignKey("contracts.id"), nullable=False),
        sa.Column("reference_month", sa.String(7), nullable=False),
        sa.Column("due_date", sa.Date, nullable=False),
        sa.Column("paid_date", sa.Date),
        sa.Column("amount_due", sa.Float, nullable=False),
        sa.Column("amount_paid", sa.Float),
        sa.Column("is_paid", sa.Boolean, default=False),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # transactions
    op.create_table("transactions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("category_id", sa.Integer, sa.ForeignKey("categories.id")),
        sa.Column("contract_id", sa.Integer, sa.ForeignKey("contracts.id")),
        sa.Column("document_id", sa.Integer, sa.ForeignKey("documents.id")),
        sa.Column("type", sa.String(10), nullable=False),
        sa.Column("amount", sa.Float, nullable=False),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("description", sa.String(255), nullable=False),
        sa.Column("notes", sa.Text),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("is_recurring", sa.Boolean, default=False),
        sa.Column("recurrence_rule", sa.String(50)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # debts
    op.create_table("debts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("document_id", sa.Integer, sa.ForeignKey("documents.id")),
        sa.Column("direction", sa.String(20), nullable=False),
        sa.Column("counterpart_name", sa.String(120), nullable=False),
        sa.Column("counterpart_phone", sa.String(30)),
        sa.Column("description", sa.String(255), nullable=False),
        sa.Column("total_amount", sa.Float, nullable=False),
        sa.Column("paid_amount", sa.Float, default=0.0),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("due_date", sa.Date),
        sa.Column("status", sa.String(20), default="pending"),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # debt_payments
    op.create_table("debt_payments",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("debt_id", sa.Integer, sa.ForeignKey("debts.id"), nullable=False),
        sa.Column("amount", sa.Float, nullable=False),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # events
    op.create_table("events",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text),
        sa.Column("type", sa.String(20), default="personal"),
        sa.Column("start_datetime", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_datetime", sa.DateTime(timezone=True)),
        sa.Column("all_day", sa.Boolean, default=False),
        sa.Column("location", sa.String(255)),
        sa.Column("color", sa.String(7), default="#C9A84C"),
        sa.Column("is_recurring", sa.Boolean, default=False),
        sa.Column("recurrence_rule", sa.String(100)),
        sa.Column("reminder_minutes", sa.Integer, default=30),
        sa.Column("is_completed", sa.Boolean, default=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # training_sessions
    op.create_table("training_sessions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("phase", sa.String(10), default="phase1"),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("type", sa.String(80), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("planned_distance_km", sa.Float),
        sa.Column("actual_distance_km", sa.Float),
        sa.Column("duration_minutes", sa.Integer),
        sa.Column("avg_pace", sa.String(10)),
        sa.Column("heart_rate_avg", sa.Integer),
        sa.Column("notes", sa.Text),
        sa.Column("is_completed", sa.Boolean, default=False),
        sa.Column("rpe", sa.Integer),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # weight_logs
    op.create_table("weight_logs",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("weight_kg", sa.Float, nullable=False),
        sa.Column("body_fat_pct", sa.Float),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # notifications
    op.create_table("notifications",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("type", sa.String(20), nullable=False),
        sa.Column("status", sa.String(20), default="pending"),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("body", sa.Text, nullable=False),
        sa.Column("data", JSON, default={}),
        sa.Column("read_at", sa.DateTime(timezone=True)),
        sa.Column("sent_at", sa.DateTime(timezone=True)),
        sa.Column("scheduled_for", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # notification_rules
    op.create_table("notification_rules",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("trigger", sa.String(80), nullable=False),
        sa.Column("days_before", sa.Integer, default=7),
        sa.Column("channels", JSON, default=["in_app", "push"]),
        sa.Column("is_active", sa.Boolean, default=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade() -> None:
    tables = [
        "notification_rules", "notifications", "weight_logs", "training_sessions",
        "events", "debt_payments", "debts", "transactions", "rent_payments",
        "contracts", "documents", "maintenances", "properties", "categories", "users"
    ]
    for t in tables:
        op.drop_table(t)


# Migration appended: new finance and house models (run separately as 002)
# See backend/alembic/versions/002_finance_house.py
