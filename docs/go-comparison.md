# Compared with the Go version

The API is a port of [golang-clean-code-architecture](https://github.com/max38/golang-clean-code-architecture),
compared here with its commit
[be30c67](https://github.com/max38/golang-clean-code-architecture/tree/be30c67013a5c4aaa6ab43b31bf33593ffa98a05)
from September 2023. The page is new.

Most paths, the form of the errors, and the codes `users-001` to `users-004` are the same. The
differences below are on purpose.

## Files

| Go, in `src/` | Python, in `api/src/app/` |
|---|---|
| `domain/entities`, `domain/models` | The same names, and `domain/errors.py` |
| `domain/repositories` | The same name. The interfaces are `Protocol`s. |
| `usecases/user`, `usecases/crud` | `usecases/user.py`, `usecases/crud.py` |
| `interface/handlers/gofiber` | `interface/handlers/fastapi` |
| `interface/repositories/postgres` | The same name |
| `infrastructure/gofiber` | `infrastructure/fastapi` |
| `infrastructure/database/postgres` | The same name, with the migrations of Alembic |
| `shared/authentication`, `shared/crud`, `shared/converter.go` | `shared/authentication`, `shared/crud`, `shared/converter.py` |
| `config/config.go`, `config/crudModels.go` | `config/settings.py`, `config/crud_models.py` |

## Security

| | Go | Python |
|---|---|---|
| Data of other users | Everybody who is logged in can read all rows of `/data`, also the tokens of the others | Users only see their own rows, and an administrator sees all. Nobody sees tokens. |
| Tokens in the database | As they are | Only their SHA-256 hashes |
| Check of a token | The signature and the times | Also the issuer, the audience and the type |
| Renewal | Two requests at the same moment can use the same refresh token | Only one of them gets new tokens |
| Lifetime of a refresh token | The one of the access token, because nothing reads `GOAPP_JWT_REFRESH_EXPIRES` | Has its own setting |
| Login with an unknown email address | Says "record not found", and "password is invalid" for a wrong password | Both get the same answer, which also takes as long |
| Error messages | Can have the text of a database error | Have a fixed text. The details of an unexpected error are only in the log. |
| Passwords | Can be empty | Have at least 8 characters, and at most 72 bytes |
| Work for a password hash | Always 10 | 12, with a setting |
| Other sites | All of them may call the API from a browser | Only those in `APP_CORS_ORIGINS` |

## API

| | Go | Python |
|---|---|---|
| Profile | `POST /users/profile` | `GET /users/profile` |
| List of the models | Does not exist | `GET /data/` |
| `/` | 404 | Leads to `/api/v1/` |
| Path without the `/` at its end | The same as with it | Leads to the path with it |
| Status of an error | 400 for most of them, 401 for a wrong access token, 500 for an email address that is taken, and 404 for a wrong method | One that fits the reason, see the [README](../README.md#api) |
| Codes of the errors | `middlware-001` and `middlware-002`, and `error` for `/data` | `middleware-000` to `middleware-003`, `data-001` and `data-002` |
| Input that is not valid | Only the form of the email address is checked | All fields are checked, and unknown ones are refused. The answer has a message for each field. |
| Logout | 200 and `null` | 204 |
| Answers with rows | Also have `code: 0` and an empty `message` | Do not have these fields |
| `total_data` and `total_page` | Only count the rows of this page | Count all rows |
| Order of the rows | Not defined | By their ID |
| Page size | At most 1000, but a negative one returns all rows. The API changes other wrong values, and does not say so. | At most 100. A wrong value is an error. |
| Columns of the logins and permissions | `ID`, `UserId`, and a `user` without data | `id` and `user_id` |
| Description of the columns | Has no names for `ID` and `UserId`, and does not list the columns of the users | Has all of them |
| Type of a whole number | `int` | `long`, because the database uses 64 bits |
| Swagger | Always on | `APP_DOCS_ENABLED=false` turns it off |

## Inside

| | Go | Python |
|---|---|---|
| Imports | The use case of `/data` imports from the interface layer, and the repositories import from the infrastructure | A layer never imports from one further out. `main.py` gives each class what it needs, and a test checks the imports. |
| Logins | One for each user, so a login on a second device ends the first one | One for each device |
| Connections to the database | Each request to `/data` opens new ones, and never closes them | All requests share a few |
| Tables | GORM changes them, when somebody starts a program for that | Alembic has a file for each change. Docker Compose applies the new ones before the API starts. |
| ID of the user in a token | In `claims`, which is not a standard field | In `sub`. So a token of one version does not work with the other. |
| Issuer in a token | The name of the app, with its spaces, because the result of `strings.Replace` is not used | The name of the app with `-` instead of spaces, so `fastapi-clean-code` |
| Log of the requests | From Fiber | From Uvicorn |
| Settings | `GOAPP_*` | `APP_*` and `POSTGRES_*`. The host and the port of the API are options of Uvicorn. |
| MongoDB | Has the code for it, but no model uses it | Not there. Each model still has a `datasource`, so another database can be added. |
