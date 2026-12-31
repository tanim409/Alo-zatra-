"""add_case_nickname_and_optional_need_amount

Revision ID: f1a2b3c4d5e6
Revises: e47f9d1e6632
Create Date: 2026-12-31 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = 'e47f9d1e6632'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('cases', sa.Column('nickname', sa.String(length=80), nullable=True))
    op.alter_column(
        'case_needs',
        'amount_required',
        existing_type=sa.Numeric(precision=10, scale=2),
        nullable=True,
    )
    op.drop_constraint('ck_case_needs_req_pos', 'case_needs', type_='check')
    op.drop_constraint('ck_case_needs_no_overpledge', 'case_needs', type_='check')


def downgrade() -> None:
    op.create_check_constraint(
        'ck_case_needs_no_overpledge',
        'case_needs',
        'amount_pledged <= amount_required',
    )
    op.create_check_constraint(
        'ck_case_needs_req_pos',
        'case_needs',
        'amount_required > 0',
    )
    op.alter_column(
        'case_needs',
        'amount_required',
        existing_type=sa.Numeric(precision=10, scale=2),
        nullable=False,
    )
    op.drop_column('cases', 'nickname')
