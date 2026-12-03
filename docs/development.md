# Development

## Prerequisites and setup

Use a supported Node version (`^22.12.0`, `^24.0.0`, or `>=26.0.0`), npm 11.21.1 and Docker Compose with PostgreSQL. Run commands from the repository root; use `npm.cmd` when PowerShell blocks `npm.ps1`. Install all workspaces with `npm ci` and maintain the root lockfile.

Copy `.env.example` to `.env`, replace the database password and authentication secret, and keep the file untracked. Start the development database with `docker compose up -d --wait`. Apply migrations to the development database with `npm exec --workspace @nexo/api -- prisma migrate deploy`, then start `npm run dev:api` and `npm run dev:web` in separate terminals. The development Compose file starts PostgreSQL only. See [deployment](deployment.md) for the separate production topology.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Development Compose database initialization. |
| `DATABASE_URL` | PostgreSQL connection used by the API and Prisma. |
| `TEST_DATABASE_URL` | Separate integration test database; see below. |
| `BETTER_AUTH_SECRET` | Authentication secret of at least 32 characters. |
| `BETTER_AUTH_URL` | API's HTTP(S) authentication base URL. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Comma-separated explicit canonical HTTP(S) origins, without paths or wildcards. |
| `VITE_API_URL` | Development API origin, normally `http://localhost:3000`. |
| `PORT` | Optional API port, default 3000. |

Use matching database credentials in Compose and the URLs. The example uses `http://localhost:5173` as the trusted frontend origin. Keep secrets out of version control. For production variables and origin configuration see [deployment](deployment.md#local-production-compose).

## Commands and quality tools

| Command | Purpose |
| --- | --- |
| `npm run dev:web`, `npm run dev:api` | Start Vite and the Nest watcher. |
| `npm run build` | Build both workspaces. |
| `npm run test`, `npm run test:web`, `npm run test:api` | Run Vitest unit and component suites. |
| `npm run lint`, `npm run typecheck` | Run Oxlint or TypeScript checks in both workspaces. |
| `npm run test:integration --workspace @nexo/api` | Run PostgreSQL integration tests after the preparation hook. |
| `npm run prisma:generate --workspace @nexo/api`, `npm run prisma:validate --workspace @nexo/api` | Generate Prisma Client or validate the schema. |
| `npm run db:check --workspace @nexo/api` | Build the API and check its configured database. |

Workspace scripts may also be invoked with `--workspace @nexo/web` or `--workspace @nexo/api`. API prehooks generate Prisma Client for development, builds, tests and type checking. The watcher outputs to `apps/api/dist-dev`; production builds use `apps/api/dist`, so a build does not replace watcher output. Frontend tests use React Testing Library and jsdom; API integration tests use the Nest application and PostgreSQL.

## Integration tests

After completing the local setup, set `TEST_DATABASE_URL` to a separate database such as `nexo_test`, using the local PostgreSQL credentials. Run `npm run test:integration --workspace @nexo/api` from the repository root.

The `pretest:integration` hook generates Prisma Client, then prepares the test database automatically. It connects to the built-in `postgres` maintenance database using the credentials and server in `TEST_DATABASE_URL`, checks the PostgreSQL catalog, and creates the test database only when missing. The connecting role becomes its owner and needs `CREATEDB` permission; the user initialized by this project's official PostgreSQL image already has it.

Existing databases are preserved. Preparation then runs `prisma migrate deploy` against the test database to apply pending migrations. It never resets or drops a database. The `nexo` development database is not migrated by this command.

Both database URLs are required. Test database names must start with a lowercase letter, contain only lowercase letters, digits or underscores, end in `_test`, and have at most 63 characters. The decoded name must differ from both `DATABASE_URL`'s database and `POSTGRES_DB`, regardless of credentials, hostname spelling or schema. Connection-routing overrides in URL query parameters are rejected.

Keep `.env` untracked. Integration tests use the separate test database and clean up only the records they create. They do not require a second PostgreSQL container or a manual `createdb` command.

Integration fixtures send a trusted Origin on business mutations. See the [API security policy](api.md#business-route-csrf-policy) for the request requirements.

### Test environment isolation

API Vitest setup assigns fixed test values to `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS`. Integration suites load the root `.env`, validate the dedicated test database configuration and replace `DATABASE_URL` in the test process before creating the application. The migration preparation script passes the validated test URL as `DATABASE_URL` only to its child Prisma process. These assignments do not change `.env` or the parent shell environment. Existing environment variables take precedence when Node loads the file, so check shell overrides if configuration differs from the file.

Frontend Vitest uses jsdom and its setup assigns `VITE_API_URL=http://localhost:3000`; this prevents tests from depending on the developer's configured API origin. Tests that vary environment values must restore them after use. API unit tests and integration tests have separate include patterns; the root test command does not run the integration suite.
