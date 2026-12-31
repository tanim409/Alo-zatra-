"""add_notification_outbox_and_dedupe

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-12-31 14:15:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, Sequence[str], None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'notification_outbox',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('event_type', sa.String(length=64), nullable=False),
        sa.Column('event_key', sa.String(length=200), nullable=False),
        sa.Column('case_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('cases.id', ondelete='CASCADE'), nullable=True),
        sa.Column('actor_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('payload', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('attempts', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('last_error', sa.Text(), nullable=True),
        sa.Column('next_retry_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('processed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('NOW()')),
        sa.UniqueConstraint('event_key', name='uq_notification_outbox_event_key'),
    )
    op.create_index('ix_notification_outbox_event_type', 'notification_outbox', ['event_type'])
    op.create_index('ix_notification_outbox_next_retry_at', 'notification_outbox', ['next_retry_at'])
    op.create_index('ix_notification_outbox_processed_at', 'notification_outbox', ['processed_at'])
    op.execute("ALTER TABLE notification_outbox ENABLE ROW LEVEL SECURITY;")

    op.add_column('notifications', sa.Column('case_code', sa.String(length=32), nullable=True))
    op.add_column('notifications', sa.Column('event_type', sa.String(length=64), nullable=True))
    op.add_column('notifications', sa.Column('event_key', sa.String(length=200), nullable=True))

    # Backfill case_code on existing notifications
    op.execute("""
        UPDATE notifications n
        SET case_code = c.case_code
        FROM cases c
        WHERE n.case_id = c.id AND n.case_code IS NULL;
    """)

    # Delete existing duplicate notifications (keep the earliest row per user/case/title/message)
    op.execute("""
        DELETE FROM notifications a
        USING notifications b
        WHERE a.id > b.id
          AND a.user_id = b.user_id
          AND COALESCE(a.case_id::text, '') = COALESCE(b.case_id::text, '')
          AND a.title = b.title
          AND a.message = b.message;
    """)

    op.create_unique_constraint(
        'uq_notifications_event_key_user_id',
        'notifications',
        ['event_key', 'user_id'],
    )


def downgrade() -> None:
    op.drop_constraint('uq_notifications_event_key_user_id', 'notifications', type_='unique')
    op.drop_column('notifications', 'event_key')
    op.drop_column('notifications', 'event_type')
    op.drop_column('notifications', 'case_code')
    op.drop_index('ix_notification_outbox_processed_at', table_name='notification_outbox')
    op.drop_index('ix_notification_outbox_next_retry_at', table_name='notification_outbox')
    op.drop_index('ix_notification_outbox_event_type', table_name='notification_outbox')
    op.drop_table('notification_outbox')
