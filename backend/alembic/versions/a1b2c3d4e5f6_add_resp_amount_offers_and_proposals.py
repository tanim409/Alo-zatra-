"""add_resp_amount_offers_and_proposals

Revision ID: a1b2c3d4e5f6
Revises: f1a2b3c4d5e6
Create Date: 2026-12-31 14:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = 'f1a2b3c4d5e6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('responsibility_requests', sa.Column('offered_monthly_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('offered_one_time_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('offered_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('proposed_monthly_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('proposed_one_time_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('proposed_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('proposal_note', sa.Text(), nullable=True))
    op.add_column('responsibility_requests', sa.Column('approved_monthly_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('approved_one_time_amount', sa.Numeric(10, 2), nullable=True))
    op.add_column('responsibility_requests', sa.Column('approved_amount', sa.Numeric(10, 2), nullable=True))


def downgrade() -> None:
    op.drop_column('responsibility_requests', 'approved_amount')
    op.drop_column('responsibility_requests', 'approved_one_time_amount')
    op.drop_column('responsibility_requests', 'approved_monthly_amount')
    op.drop_column('responsibility_requests', 'proposal_note')
    op.drop_column('responsibility_requests', 'proposed_amount')
    op.drop_column('responsibility_requests', 'proposed_one_time_amount')
    op.drop_column('responsibility_requests', 'proposed_monthly_amount')
    op.drop_column('responsibility_requests', 'offered_amount')
    op.drop_column('responsibility_requests', 'offered_one_time_amount')
    op.drop_column('responsibility_requests', 'offered_monthly_amount')
