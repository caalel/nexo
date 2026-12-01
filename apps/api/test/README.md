# Integration test environment

Run these commands from the repository root on a fresh checkout:

1. Run `npm ci`.
2. Copy `.env.example` to `.env` and replace the password and signing-secret placeholders. Set `DATABASE_URL` for `nexo` and `TEST_DATABASE_URL` for `nexo_test`, using the same local PostgreSQL credentials.
3. Start PostgreSQL with `docker compose up -d --wait`.
4. Run `npm run test:integration --workspace @nexo/api` (`npm.cmd` on PowerShell when required).

The npm pretest hook generates Prisma Client, then prepares the test database automatically. It connects to the built-in `postgres` maintenance database using the credentials and server in `TEST_DATABASE_URL`, checks the PostgreSQL catalog, and creates the test database only when missing. The connecting role becomes its owner and needs `CREATEDB` permission; the user initialized by this project's official PostgreSQL image already has it.

Existing databases are preserved. Preparation then runs `prisma migrate deploy` against the test database to apply pending migrations. It never resets or drops a database. The `nexo` development database is not migrated by this command.

Both database URLs are required. Test database names must start with a lowercase letter, contain only lowercase letters, digits or underscores, end in `_test`, and have at most 63 characters. The decoded name must differ from both `DATABASE_URL`'s database and `POSTGRES_DB`, regardless of credentials, hostname spelling or schema. Connection-routing overrides in URL query parameters are rejected.

Keep `.env` untracked. Integration tests use the separate test database and clean up only the records they create. They do not require a second PostgreSQL container or a manual `createdb` command.

Business mutations require an explicit trusted `Origin`, including requests from test clients and Postman. Existing integration fixtures send `Origin: http://localhost:5173`; the security suite deliberately omits or changes it to verify HTTP 403 and unchanged business data. `Referer` and `Sec-Fetch-Site` do not replace Origin. The real bootstrap and integration tests share the guards and CORS configuration in `AppModule`; there is no test bypass. See [API input security](../../../docs/API-SECURITY.md) for the policy and boundary inventory.
