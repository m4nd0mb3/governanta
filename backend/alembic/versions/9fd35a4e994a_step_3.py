"""step 3

Revision ID: 9fd35a4e994a
Revises: 15eb843da1e0
Create Date: 2026-05-05 20:25:35.468709

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9fd35a4e994a'
down_revision: Union[str, None] = '15eb843da1e0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    # Create enum types before altering columns
    sa.Enum('bank_checking', 'bank_savings', 'cash_hand', 'cash_home', 'mobile_money', 'investment', 'other', name='accounttype').create(bind, checkfirst=True)
    sa.Enum('active', 'completed', 'paused', 'cancelled', name='goalstatus').create(bind, checkfirst=True)
    sa.Enum('once', 'weekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'annual', name='billfrequency').create(bind, checkfirst=True)
    sa.Enum('pending', 'paid', 'overdue', 'skipped', name='billstatus').create(bind, checkfirst=True)

    op.create_index(op.f('ix_account_transfers_id'), 'account_transfers', ['id'], unique=False)

    op.execute("ALTER TABLE accounts ALTER COLUMN type TYPE accounttype USING type::accounttype")
    op.create_index(op.f('ix_accounts_id'), 'accounts', ['id'], unique=False)

    op.create_index(op.f('ix_budgets_id'), 'budgets', ['id'], unique=False)

    op.execute("ALTER TABLE financial_goals ALTER COLUMN status TYPE goalstatus USING status::goalstatus")
    op.create_index(op.f('ix_financial_goals_id'), 'financial_goals', ['id'], unique=False)

    op.execute("ALTER TABLE house_bills ALTER COLUMN frequency TYPE billfrequency USING frequency::billfrequency")
    op.execute("ALTER TABLE house_bills ALTER COLUMN status TYPE billstatus USING status::billstatus")
    op.create_index(op.f('ix_house_bills_id'), 'house_bills', ['id'], unique=False)

    op.create_index(op.f('ix_shopping_items_id'), 'shopping_items', ['id'], unique=False)

    op.execute("ALTER TABLE shopping_lists ALTER COLUMN frequency TYPE billfrequency USING frequency::billfrequency")
    op.create_index(op.f('ix_shopping_lists_id'), 'shopping_lists', ['id'], unique=False)


def downgrade() -> None:
    bind = op.get_bind()

    op.drop_index(op.f('ix_shopping_lists_id'), table_name='shopping_lists')
    op.execute("ALTER TABLE shopping_lists ALTER COLUMN frequency TYPE VARCHAR(20) USING frequency::text")

    op.drop_index(op.f('ix_shopping_items_id'), table_name='shopping_items')

    op.drop_index(op.f('ix_house_bills_id'), table_name='house_bills')
    op.execute("ALTER TABLE house_bills ALTER COLUMN status TYPE VARCHAR(20) USING status::text")
    op.execute("ALTER TABLE house_bills ALTER COLUMN frequency TYPE VARCHAR(20) USING frequency::text")

    op.drop_index(op.f('ix_financial_goals_id'), table_name='financial_goals')
    op.execute("ALTER TABLE financial_goals ALTER COLUMN status TYPE VARCHAR(20) USING status::text")

    op.drop_index(op.f('ix_budgets_id'), table_name='budgets')

    op.drop_index(op.f('ix_accounts_id'), table_name='accounts')
    op.execute("ALTER TABLE accounts ALTER COLUMN type TYPE VARCHAR(30) USING type::text")

    op.drop_index(op.f('ix_account_transfers_id'), table_name='account_transfers')

    sa.Enum(name='billstatus').drop(bind, checkfirst=True)
    sa.Enum(name='billfrequency').drop(bind, checkfirst=True)
    sa.Enum(name='goalstatus').drop(bind, checkfirst=True)
    sa.Enum(name='accounttype').drop(bind, checkfirst=True)
