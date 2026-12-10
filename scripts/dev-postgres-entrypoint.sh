#!/usr/bin/env bash
set -euo pipefail

decode_url_field() {
  local target="$1" encoded="$2"
  local invalid_escape='%([^0-9a-fA-F]|$)|%[0-9a-fA-F]([^0-9a-fA-F]|$)|%00'
  [[ ! "$encoded" =~ $invalid_escape ]] || {
    printf '%s\n' 'Invalid percent escape in DATABASE_URL.' >&2
    exit 1
  }
  encoded="${encoded//\\/\\\\}"
  printf -v "$target" '%b' "${encoded//%/\\x}"
}

pattern='^postgres(ql)?://([^:/?#@]+):([^/?#@]+)@([^/?#@]+)/([^?#]+)([?][^#]*)?$'
[[ "$DATABASE_URL" =~ $pattern ]] || {
  printf '%s\n' 'DATABASE_URL must include a PostgreSQL username, password and database.' >&2
  exit 1
}

encoded_user="${BASH_REMATCH[2]}"
encoded_password="${BASH_REMATCH[3]}"
encoded_database="${BASH_REMATCH[5]}"
decode_url_field POSTGRES_USER "$encoded_user"
decode_url_field POSTGRES_PASSWORD "$encoded_password"
decode_url_field POSTGRES_DB "$encoded_database"
export POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB

exec docker-entrypoint.sh "$@"
