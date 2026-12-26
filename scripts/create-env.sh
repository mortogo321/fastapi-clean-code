#!/usr/bin/env bash
# Writes .env with new random keys. The Makefile runs this only if there is no .env yet.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -e .env ]; then
  echo "There already is a .env. Its password belongs to the database." >&2
  exit 1
fi

# Not inside the text below: there, the script would go on if openssl fails
secret_key=$(openssl rand -hex 32)
password=$(openssl rand -hex 32)

# Only you can read the file
umask 077
cat > .env <<END_OF_ENV
# The README lists all settings

# Signs the tokens of the logins. With a new one, everybody has to log in again.
APP_SECRET_KEY=$secret_key

# Docker Compose creates the database with this password
POSTGRES_PASSWORD=$password
END_OF_ENV
echo "Created .env with new keys"
