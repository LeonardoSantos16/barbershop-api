#!/bin/sh
set -e

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v db_name="$POSTGRES_DB" \
  -v owner_password="$BARBERSHOP_OWNER_PASSWORD" \
  -v app_password="$BARBERSHOP_APP_PASSWORD" \
  -f /bootstrap/bootstrap.sql
