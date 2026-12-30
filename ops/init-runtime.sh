#!/bin/sh
set -eu
: "${POSTGRES_RUNTIME_PASSWORD:?Set the database runtime password}"
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set=ON_ERROR_STOP=1 --set=runtime_password="$POSTGRES_RUNTIME_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE gather_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L', :'runtime_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gather_runtime') \gexec
GRANT CONNECT ON DATABASE gather TO gather_runtime;
GRANT USAGE ON SCHEMA public TO gather_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE gather_admin IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gather_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE gather_admin IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO gather_runtime;
SQL
