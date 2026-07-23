"""merge step2 and finance

Revision ID: 15eb843da1e0
Revises: 002_finance_house, de3011a9d899
Create Date: 2026-05-05 20:23:39.536554

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '15eb843da1e0'
down_revision: Union[str, None] = ('002_finance_house', 'de3011a9d899')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
