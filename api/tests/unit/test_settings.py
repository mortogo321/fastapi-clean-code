import pytest
from pydantic import ValidationError

from app.config.settings import Settings


def test_empty_variables_count_as_not_set(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_SECRET_KEY", "x" * 32)
    monkeypatch.setenv("APP_DOCS_ENABLED", "")
    monkeypatch.setenv("APP_CORS_ORIGINS", "")
    settings = Settings()
    assert (settings.docs_enabled, settings.cors_origins) == (True, [])

    monkeypatch.setenv("APP_SECRET_KEY", "")
    with pytest.raises(ValidationError):
        Settings()
