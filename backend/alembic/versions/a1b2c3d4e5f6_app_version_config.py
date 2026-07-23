"""app_version_config table

Revision ID: a1b2c3d4e5f6
Revises: 9fd35a4e994a
Create Date: 2026-05-08 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = '9fd35a4e994a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'app_version_config',
        sa.Column('id',             sa.Integer(),     primary_key=True),
        sa.Column('latest_version', sa.String(20),    nullable=False, server_default='1.0.0'),
        sa.Column('min_version',    sa.String(20),    nullable=False, server_default='1.0.0'),
        sa.Column('download_url',   sa.Text(),        nullable=True),
        sa.Column('release_notes',  sa.Text(),        nullable=True),
        sa.Column('force_update',   sa.Boolean(),     nullable=False, server_default=sa.false()),
        sa.Column('updated_at',     sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), onupdate=sa.text('now()')),
    )


def downgrade() -> None:
    op.drop_table('app_version_config')
