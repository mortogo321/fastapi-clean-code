from typing import Any

import pytest
from pydantic import ValidationError

from app.domain.entities.user import UserLoginRequest, UserRefreshTokenRequest, UserRegisterRequest


def register_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "email": "user@example.com",
        "password": "password123",
        "first_name": "Ada",
        "last_name": "Lovelace",
    }
    payload.update(overrides)
    return payload


@pytest.mark.parametrize(
    ("typed", "stored"),
    [
        ("Ada.L@Example.COM", "ada.l@example.com"),
        ("  ada@example.com ", "ada@example.com"),
        ("ada@MÜNCHEN.example.com", "ada@münchen.example.com"),
        # Browsers send such a domain in this form
        ("ada@xn--mnchen-3ya.example.com", "ada@münchen.example.com"),
    ],
)
def test_register_and_login_agree_on_the_email(typed: str, stored: str) -> None:
    register = UserRegisterRequest.model_validate(register_payload(email=typed))
    login = UserLoginRequest.model_validate({"email": typed, "password": "x"})
    assert (register.email, login.email) == (stored, stored)


@pytest.mark.parametrize("password", ["a" * 8, "a" * 72, "ก" * 24])
def test_password_boundaries_accepted(password: str) -> None:
    assert UserRegisterRequest.model_validate(register_payload(password=password)).password


@pytest.mark.parametrize("password", ["a" * 7, "a" * 73, "ก" * 25, ""])
def test_password_boundaries_rejected(password: str) -> None:
    with pytest.raises(ValidationError):
        UserRegisterRequest.model_validate(register_payload(password=password))


def test_login_password_byte_limit() -> None:
    with pytest.raises(ValidationError):
        UserLoginRequest.model_validate({"email": "a@b.co", "password": "ก" * 25})
    with pytest.raises(ValidationError):
        UserLoginRequest.model_validate({"email": "a@b.co", "password": ""})


def test_names_are_stripped() -> None:
    request = UserRegisterRequest.model_validate(
        register_payload(first_name="  Ada ", last_name="\tLovelace\n")
    )
    assert (request.first_name, request.last_name) == ("Ada", "Lovelace")


@pytest.mark.parametrize("field", ["first_name", "last_name"])
@pytest.mark.parametrize("value", ["", "   ", "\t\n", "a" * 101, "Ada\0"])
def test_invalid_names_rejected(field: str, value: str) -> None:
    with pytest.raises(ValidationError):
        UserRegisterRequest.model_validate(register_payload(**{field: value}))


@pytest.mark.parametrize("email", ["not-an-email", "ada\0@example.com"])
def test_invalid_email_rejected(email: str) -> None:
    with pytest.raises(ValidationError):
        UserRegisterRequest.model_validate(register_payload(email=email))
    with pytest.raises(ValidationError):
        UserLoginRequest.model_validate({"email": email, "password": "x"})


def test_extra_keys_forbidden() -> None:
    with pytest.raises(ValidationError):
        UserRegisterRequest.model_validate(register_payload(is_admin=True))
    with pytest.raises(ValidationError):
        UserLoginRequest.model_validate({"email": "a@b.co", "password": "x", "extra": 1})
    with pytest.raises(ValidationError):
        UserRefreshTokenRequest.model_validate({"refresh_token": "t", "extra": 1})
