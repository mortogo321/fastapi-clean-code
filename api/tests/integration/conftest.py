"""A real PostgreSQL database, only for the tests. The migrations create its tables."""

import asyncio
import os
from collections.abc import AsyncIterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config.settings import get_postgres_settings
from app.infrastructure.database.postgres.connector import postgres_session_factory, postgres_url
from app.interface.repositories.postgres.orm import Base

# Only the server is from .env, so the tests never touch your data
os.environ["POSTGRES_DB"] = "app_test"


async def _create_database() -> None:
    url = postgres_url(get_postgres_settings())
    engine = create_async_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    async with engine.connect() as connection:
        databases = await connection.scalars(text("SELECT datname FROM pg_database"))
        if url.database not in databases.all():
            await connection.execute(text(f"CREATE DATABASE {url.database}"))
    await engine.dispose()


@pytest.fixture(scope="session")
def migrations() -> Config:
    """Create the tables, and return the configuration of Alembic."""
    asyncio.run(_create_database())
    config = Config(Path(__file__).parents[2] / "alembic.ini")
    # Once up and down before the tests, because nothing else tries the way down
    command.upgrade(config, "head")
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    return config


@pytest.fixture
async def session_factory(migrations: Config) -> AsyncIterator[async_sessionmaker[AsyncSession]]:
    async with postgres_session_factory(get_postgres_settings()) as factory:
        async with factory.begin() as session:
            for table in reversed(Base.metadata.sorted_tables):
                await session.execute(table.delete())
        yield factory
