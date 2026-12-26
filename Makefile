.PHONY: setup lint test api web up down smoke

setup:
	cd api && uv sync --locked
	cd web && bun install --frozen-lockfile

lint:
	cd api && uv run ruff check . && uv run ruff format --check . && uv run mypy
	cd web && bun run lint && bun run typecheck

# New keys, only if there is no .env yet
.env:
	scripts/create-env.sh

# The tests use a database of their own
test: .env
	docker compose up --wait db
	cd api && uv run --env-file ../.env pytest
	cd web && bun run test

# To work on the code, run "make api" and "make web" in two terminals
api: .env
	docker compose up --wait db
	cd api && uv run --env-file ../.env alembic upgrade head
	cd api && uv run --env-file ../.env uvicorn app.infrastructure.fastapi.main:app --reload --reload-dir src

web: .env
	cd web && bun run --env-file=../.env dev

up: .env
	docker compose up --build --wait

down:
	docker compose down

# Needs the running stack: make up
smoke: .env
	cd web && bunx playwright install --only-shell chromium
	cd web && bun run --env-file=../.env smoke
