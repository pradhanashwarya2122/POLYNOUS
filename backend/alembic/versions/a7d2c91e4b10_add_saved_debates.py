"""add saved_debates

Revision ID: a7d2c91e4b10
Revises: 683d3822caae
Create Date: 2026-12-18
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'a7d2c91e4b10'
down_revision: Union[str, Sequence[str], None] = '683d3822caae'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('saved_debates',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.String(), nullable=False),
        sa.Column('topic', sa.Text(), nullable=False),
        sa.Column('mode', sa.String(length=20), nullable=False),
        sa.Column('winner', sa.String(length=20), nullable=True),
        sa.Column('for_score', sa.JSON(), nullable=True),
        sa.Column('against_score', sa.JSON(), nullable=True),
        sa.Column('payload', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('saved_debates', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_saved_debates_created_at'), ['created_at'], unique=False)
        batch_op.create_index(batch_op.f('ix_saved_debates_id'), ['id'], unique=False)
        batch_op.create_index(batch_op.f('ix_saved_debates_user_id'), ['user_id'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('saved_debates', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_saved_debates_user_id'))
        batch_op.drop_index(batch_op.f('ix_saved_debates_id'))
        batch_op.drop_index(batch_op.f('ix_saved_debates_created_at'))
    op.drop_table('saved_debates')
