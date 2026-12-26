# FastAPI Clean Code

[![CI](https://github.com/mortogo321/fastapi-clean-code/actions/workflows/ci.yml/badge.svg)](https://github.com/mortogo321/fastapi-clean-code/actions/workflows/ci.yml)
[![Python 3.15](https://img.shields.io/badge/python-3.15-blue.svg)](https://www.python.org/downloads/)
[![Next.js 16](https://img.shields.io/badge/next.js-16-black.svg)](https://nextjs.org/)
[![PostgreSQL 19](https://img.shields.io/badge/postgresql-19-336791.svg)](https://www.postgresql.org/)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-yellow.svg)](LICENSE)

An example of Clean Architecture in Python. Users sign up, log in, and look at the data that is
stored about them. The code that decides about this knows nothing of FastAPI or PostgreSQL, so the
tests can check it without a server and without a database.

The idea is not mine: I implemented it to a requirement that I was given. It is a port of
[golang-clean-code-architecture](https://github.com/max38/golang-clean-code-architecture), a template
in Go, and adds a page. [The comparison](docs/go-comparison.md) shows which file became which, and what
is different.

Built with FastAPI, SQLAlchemy, PostgreSQL and Next.js.

## Architecture

```mermaid
flowchart LR
    browser(["Browser"]) -->|":3000"| web["Next.js<br>pages and forms"]
    web -->|":8000"| api["FastAPI<br>users, logins and data"]
    api --> db[("PostgreSQL")]
    migrate["Alembic<br>creates the tables"] --> db
```

The API has four layers. Each one is a folder in `api/src/app/`, and only imports from those to the
right of it:

```mermaid
flowchart LR
    infrastructure["infrastructure<br>FastAPI, connection, migrations"] --> interface["interface<br>routes and queries"]
    interface --> usecases["usecases<br>sign-up, login, reading data"]
    usecases --> domain["domain<br>models and errors"]
```

- **Ports:** [domain/repositories](api/src/app/domain/repositories) says what the use cases need from
  a database, as a `Protocol`. The queries in
  [interface/repositories](api/src/app/interface/repositories/postgres) do that with PostgreSQL, and
  the tests of the use cases do it with a dictionary.
- **One place that knows everything:** [main.py](api/src/app/infrastructure/fastapi/main.py) opens the
  database, builds the use cases, and gives them to the routes.
- **Errors:** a use case raises `InvalidCredentialsError`. Only the route knows that this is a `401`.
- **A test guards the layers:** [test_architecture.py](api/tests/unit/test_architecture.py) fails if
  one imports from a layer further out, or if the use cases or the domain import a framework.

Two more folders are next to the layers. `shared/` has the tokens, the password hashes and other
helpers for all of them. `config/` has the settings and the list of the tables that `/data` shows,
and only `infrastructure` reads it.

## Quick start

Needs Docker 25 or newer with Compose, `make` and `openssl`.

```bash
make up      # create the keys, build and start everything
```

Open http://localhost:3000 and sign up. The email address can be made up, for example
`me@example.com`, because nobody sends anything to it. The API has interactive documentation at
http://localhost:8000/swagger.

`make down` stops everything and keeps the data. The keys are in `.env`. Keep this file, because the
API cannot open the database without it.

## How the login works

- **Two tokens:** the access token is for the requests, and works for 15 minutes. The refresh token
  only gets a new pair, and works once. A login ends 7 days after it started, also if it is in use.
- **A logout works at once:** each login is a row in the database, and the API looks for it at every
  request. The row only has the SHA-256 hashes of the tokens, so nobody can use the logins from a
  copy of the database.
- **Passwords:** the database has their bcrypt hashes. The answer to an unknown email address is the
  same as to a wrong password, and takes as long.
- **The page:** the browser only talks to Next.js, which keeps the tokens in cookies that scripts
  cannot read. When the access token is too old, [proxy.ts](web/src/proxy.ts) gets a new pair before
  the page loads. Several tabs that need this at the same moment share one renewal.

## The data

The page "Data" and `/api/v1/data` show the tables of the users, their logins and their permissions.
Users only see their own rows, and nobody sees the hashes. This makes the user with the ID 1 an
administrator, who sees all rows:

```bash
docker compose exec db psql -U postgres -d fastapi_clean_code \
  -c "INSERT INTO user_permissions (user_id, permission) VALUES (1, 'admin')"
```

To show another table:

1. Add its model to `api/src/app/domain/models/`, with the name of the table and the column that has
   the ID of the owner.
2. Add the table to [orm.py](api/src/app/interface/repositories/postgres/orm.py), and let Alembic
   write the migration: `cd api && uv run --env-file ../.env alembic revision --autogenerate -m "add notes"`
3. Add the model to the list in [crud_models.py](api/src/app/config/crud_models.py).

The page needs no change, because the API also describes the columns.

## API

All paths start with `/api/v1`. "Token" means that the request needs the access token, as
`Authorization: Bearer <token>`.

| Endpoint | Token | What it does |
|---|---|---|
| `GET /` | | Returns the name and the version of the API |
| `POST /users/register` | | Creates a user from `email`, `password`, `first_name` and `last_name` |
| `POST /users/login` | | Returns the user and two tokens, for an `email` and a `password` |
| `POST /users/refresh-token` | | Returns two new tokens for a `refresh_token`. The old ones stop working. |
| `POST /users/logout` | | Ends the login of a `refresh_token` |
| `GET /users/profile` | Yes | Returns the user |
| `GET /data/` | Yes | Lists the models |
| `GET /data/{model}/describe` | Yes | Returns the names and types of the columns, similar to an Avro schema |
| `GET /data/{model}/?_page=1&_pageSize=10` | Yes | Returns one page of the rows, with at most 100 of them |
| `GET /data/{model}/{id}` | Yes | Returns one row |

Errors are JSON with a `message`, and a code in `trace_id`:

| Code | Status | Reason |
|---|---|---|
| `users-001` | 409 | There already is a user with this email address |
| `users-002` | 401 | The email address or the password is wrong |
| `users-003`, `users-004` | 401 | The refresh token is wrong, too old, or does not work any more. The second code is for the logout. |
| `data-001` | 404 | There is no such model |
| `data-002` | 404 | There is no such row, or it belongs to another user |
| `middleware-000` | 500 | Something in the API does not work, for example the database. The log has the reason. |
| `middleware-001` | 404, 405 | There is no such path, or it does not know the method |
| `middleware-002` | 401 | The access token is missing, wrong or too old, or its login has ended |
| `middleware-003` | 422 | The input is not valid. `details` has a message for each field. If the API cannot read the text at all, this is a 400 without details. |

## Settings

The first `make up` writes the first two of these to `.env`, with random values. They have no default,
and the API does not start without them. The others are optional lines in the same file, and an empty
one counts as not set. The deploy job in [ci.yml](.github/workflows/ci.yml) fills all of them, except
the ports and `API_URL`, from the variables and secrets of the GitHub repository.

| Variable | Default | Meaning |
|---|---|---|
| `APP_SECRET_KEY` | | Signs the tokens. At least 32 characters. With a new one, everybody has to log in again. |
| `POSTGRES_PASSWORD` | | Docker Compose creates the database with it when it first starts. To change it later, first change it in the database, with `ALTER USER`. |
| `APP_NAME` | `FastAPI Clean Code` | Name of the API. It is also in the tokens, so with a new one, everybody has to log in again. |
| `APP_JWT_ACCESS_EXPIRES` | `900` | Seconds that an access token works |
| `APP_JWT_REFRESH_EXPIRES` | `604800` | Seconds until a login ends |
| `APP_BCRYPT_ROUNDS` | `12` | Work for one password hash, from 4 to 31. One more takes twice as long. |
| `APP_CORS_ORIGINS` | `[]` | Other sites that may call the API from a browser, for example `["https://example.com"]`. The page does not need this. |
| `APP_DOCS_ENABLED` | `true` | `false` turns the interactive documentation off |
| `POSTGRES_USER`, `POSTGRES_DB` | `postgres`, `fastapi_clean_code` | Docker Compose creates both when the database first starts |
| `POSTGRES_HOST`, `POSTGRES_PORT` | `localhost`, `5432` | Address of PostgreSQL. In Docker Compose, the default host is its own container, and the port is the one on your computer. |
| `WEB_PORT`, `API_PORT` | `3000`, `8000` | Ports on your computer for the page and the API |
| `API_URL` | `http://localhost:8000` | Where `make web` finds the API. Docker Compose has its own value. |

## Good to know

- **It is not ready for the internet.** Everybody who can open the page can sign up, nobody can get a
  new password by email, and nothing slows down somebody who tries many passwords. So Docker Compose
  opens the ports on your own computer only.
- **HTTPS needs a server in front of the page.** If it sends `X-Forwarded-Proto: https`, browsers only
  send the cookies over HTTPS.
- **Run one web server, or send each user always to the same one.** Tabs can only share a renewal
  within one process, and for 10 seconds. With several web servers, two tabs that need a renewal at
  the same moment can end the login of the browser.

## Development

Needs [uv](https://docs.astral.sh/uv/), [Bun](https://bun.sh/), Docker, `make` and `openssl`, and
[Node.js](https://nodejs.org/) for `make smoke`.

```bash
make setup    # install Python 3.15 and the dependencies
make api      # the API on port 8000, restarts after a change
make web      # in a second terminal: the page on http://localhost:3000
make lint     # Ruff, mypy, Biome and TypeScript
make test     # starts PostgreSQL
make smoke    # uses the site with a real browser, after make up
```

`make api` and `make web` use the same ports as `make up`, so stop that one first with `make down`.

```
api/
  src/app/             The layers, see above
  tests/unit/          The use cases and helpers, without a server and without a database
  tests/api/           The routes, without a database
  tests/integration/   The queries, the migrations, and everything together, with PostgreSQL
web/
  src/app/             The pages
  src/components/      The forms, and other parts of the pages
  src/lib/             Calls the API, and keeps the tokens
  src/proxy.ts         Renews the session, and shows the login
  tests/               The code of the session, without a browser
  e2e/                 The browser tests
```

The tests with PostgreSQL have a database of their own, `app_test`. The first `make smoke` downloads
Chromium. CI also builds the images, starts them, and runs the browser tests.

## Upgrading from version 0.1

- Version 1 starts with a new database, and cannot read the old one.
- **Do not use the key and the password of version 0.1 again.** They are in the public Git history.
- `make up` is all that you need now. `compose.dev.yml` and the `.env` files of the environments are
  gone, and so is the variable `ENV`.
- `DB_PORT` is now `POSTGRES_PORT`.

## License

Apache-2.0 like the original, see [LICENSE](LICENSE).
