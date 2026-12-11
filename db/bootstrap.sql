-- Run once per database by the Postgres administrator user (psql).
-- Variables: db_name, owner_password, app_password.

CREATE ROLE barbershop_owner LOGIN PASSWORD :'owner_password';
CREATE ROLE barbershop_app LOGIN PASSWORD :'app_password';

GRANT CONNECT, CREATE ON DATABASE :"db_name" TO barbershop_owner;
GRANT CONNECT ON DATABASE :"db_name" TO barbershop_app;

GRANT USAGE, CREATE ON SCHEMA public TO barbershop_owner;
GRANT USAGE ON SCHEMA public TO barbershop_app;
