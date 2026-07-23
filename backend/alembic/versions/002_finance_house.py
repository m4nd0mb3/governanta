"""finance and house management tables

Revision ID: 002_finance_house
Revises: 001_initial
Create Date: 2026-05-05
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSON

revision = "002_finance_house"
down_revision = "001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # accounts / wallets
    op.create_table("accounts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("type", sa.String(30), default="bank_checking"),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("initial_balance", sa.Float, default=0.0),
        sa.Column("color", sa.String(7), default="#C9A84C"),
        sa.Column("icon", sa.String(50), default="wallet"),
        sa.Column("bank_name", sa.String(120)),
        sa.Column("account_number", sa.String(50)),
        sa.Column("is_active", sa.Boolean, default=True),
        sa.Column("include_in_total", sa.Boolean, default=True),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # account_transfers
    op.create_table("account_transfers",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("from_account_id", sa.Integer, sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("to_account_id", sa.Integer, sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("amount", sa.Float, nullable=False),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("description", sa.String(255)),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # Add account_id columns to transactions
    op.add_column("transactions", sa.Column("account_id", sa.Integer, sa.ForeignKey("accounts.id"), nullable=True))
    op.add_column("transactions", sa.Column("destination_account_id", sa.Integer, sa.ForeignKey("accounts.id"), nullable=True))

    # house_bills
    op.create_table("house_bills",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("category", sa.String(80)),
        sa.Column("amount", sa.Float, nullable=False),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("frequency", sa.String(20), default="monthly"),
        sa.Column("due_day", sa.Integer, default=10),
        sa.Column("status", sa.String(20), default="pending"),
        sa.Column("due_date", sa.Date),
        sa.Column("paid_date", sa.Date),
        sa.Column("paid_amount", sa.Float),
        sa.Column("account_id", sa.Integer, sa.ForeignKey("accounts.id")),
        sa.Column("supplier", sa.String(120)),
        sa.Column("reference_month", sa.String(7)),
        sa.Column("auto_generate", sa.Boolean, default=True),
        sa.Column("notes", sa.Text),
        sa.Column("reminder_days", sa.Integer, default=3),
        sa.Column("icon", sa.String(50), default="zap"),
        sa.Column("color", sa.String(7), default="#3B8BD4"),
        sa.Column("parent_bill_id", sa.Integer, sa.ForeignKey("house_bills.id")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # shopping_lists
    op.create_table("shopping_lists",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("frequency", sa.String(20)),
        sa.Column("is_template", sa.Boolean, default=False),
        sa.Column("is_completed", sa.Boolean, default=False),
        sa.Column("budget", sa.Float),
        sa.Column("spent", sa.Float, default=0.0),
        sa.Column("account_id", sa.Integer, sa.ForeignKey("accounts.id")),
        sa.Column("notes", sa.Text),
        sa.Column("planned_date", sa.Date),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # shopping_items
    op.create_table("shopping_items",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("shopping_list_id", sa.Integer, sa.ForeignKey("shopping_lists.id"), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("quantity", sa.Float, default=1.0),
        sa.Column("unit", sa.String(30)),
        sa.Column("estimated_price", sa.Float),
        sa.Column("actual_price", sa.Float),
        sa.Column("category", sa.String(80)),
        sa.Column("is_purchased", sa.Boolean, default=False),
        sa.Column("priority", sa.Integer, default=2),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # financial_goals
    op.create_table("financial_goals",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("description", sa.Text),
        sa.Column("target_amount", sa.Float, nullable=False),
        sa.Column("current_amount", sa.Float, default=0.0),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("target_date", sa.Date),
        sa.Column("status", sa.String(20), default="active"),
        sa.Column("account_id", sa.Integer, sa.ForeignKey("accounts.id")),
        sa.Column("color", sa.String(7), default="#C9A84C"),
        sa.Column("icon", sa.String(50), default="target"),
        sa.Column("monthly_contribution", sa.Float),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # budgets
    op.create_table("budgets",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("category_id", sa.Integer, sa.ForeignKey("categories.id")),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("month", sa.Integer, nullable=False),
        sa.Column("year", sa.Integer, nullable=False),
        sa.Column("amount", sa.Float, nullable=False),
        sa.Column("currency", sa.String(3), default="AOA"),
        sa.Column("alert_at_pct", sa.Integer, default=80),
        sa.Column("alerted", sa.Boolean, default=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade() -> None:
    for t in ["budgets","financial_goals","shopping_items","shopping_lists","house_bills","account_transfers","accounts"]:
        op.drop_table(t)
    op.drop_column("transactions", "account_id")
    op.drop_column("transactions", "destination_account_id")
