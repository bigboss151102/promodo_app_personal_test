"""Initial schema: users, oauth_accounts, user_sessions, user_kv_data, focus_sessions, user_daily_stats.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-26
"""

import sqlalchemy as sa

from alembic import op

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("display_name", sa.String(120), nullable=False, server_default=""),
        sa.Column("avatar_url", sa.String(512), nullable=True),
        sa.Column("plan_tier", sa.String(16), nullable=False, server_default="free"),
        sa.Column("ranking_opt_in", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("public_name", sa.String(60), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "oauth_accounts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.String(32), nullable=False),
        sa.Column("provider_user_id", sa.String(255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("provider", "provider_user_id", name="uq_oauth_provider_sub"),
    )
    op.create_index("ix_oauth_accounts_user_id", "oauth_accounts", ["user_id"])

    op.create_table(
        "user_sessions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("family_id", sa.String(36), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])
    op.create_index("ix_user_sessions_token_hash", "user_sessions", ["token_hash"], unique=True)
    op.create_index("idx_user_sessions_user_family", "user_sessions", ["user_id", "family_id"])

    op.create_table(
        "user_kv_data",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("value", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "focus_sessions",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("mode", sa.SmallInteger(), nullable=False, server_default="0"),
        sa.Column("duration_sec", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("task_id", sa.String(64), nullable=True),
        sa.Column("task_name", sa.String(200), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("mode IN (0, 1, 2)", name="ck_focus_sessions_mode"),
        sa.CheckConstraint("duration_sec BETWEEN 60 AND 10800", name="ck_focus_sessions_duration"),
    )
    op.create_index("idx_focus_sessions_user_date", "focus_sessions", ["user_id", "local_date"])
    op.create_index("idx_focus_sessions_ended_at", "focus_sessions", ["ended_at"])

    op.create_table(
        "user_daily_stats",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("stat_date", sa.Date(), primary_key=True),
        sa.Column("focus_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("focus_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tasks_done", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("idx_daily_stats_date_sec", "user_daily_stats", ["stat_date", "focus_seconds"])


def downgrade() -> None:
    op.drop_index("idx_daily_stats_date_sec", table_name="user_daily_stats")
    op.drop_table("user_daily_stats")
    op.drop_index("idx_focus_sessions_ended_at", table_name="focus_sessions")
    op.drop_index("idx_focus_sessions_user_date", table_name="focus_sessions")
    op.drop_table("focus_sessions")
    op.drop_table("user_kv_data")
    op.drop_index("idx_user_sessions_user_family", table_name="user_sessions")
    op.drop_index("ix_user_sessions_token_hash", table_name="user_sessions")
    op.drop_index("ix_user_sessions_user_id", table_name="user_sessions")
    op.drop_table("user_sessions")
    op.drop_index("ix_oauth_accounts_user_id", table_name="oauth_accounts")
    op.drop_table("oauth_accounts")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
