from alembic import command
from alembic.config import Config


def test_migrations_create_the_tables_of_the_orm(migrations: Config) -> None:
    """Lists the differences if it fails. ``alembic revision --autogenerate`` writes them down."""
    command.check(migrations)
