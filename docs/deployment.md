# Deployment

For local development see [development](development.md). For application and database structure see [architecture](architecture.md).

To run Nexo using the public images without cloning the repository, start with [Local production Compose](#local-production-compose).

## Continuous integration and delivery

GitHub Actions runs `.github/workflows/ci-cd.yml` for pull requests targeting `main` and pushes to `main`. The checks and PostgreSQL 18 integration jobs run independently; the Docker job runs after both pass, builds and validates the production images, reports logs on failure and removes its containers, networks and volumes. A successful push to `main` publishes the validated images to GHCR with `sha-<full commit SHA>` tags. Main publication is serialized. The workflow checks the head of `main` before publishing `latest`; the check and subsequent image pushes are not atomic, so `main` can advance during publication. Pull requests never publish. Test credentials are disposable. The workflow uses Node 24, npm 11.21.1 and the root lockfile for installation and npm caching.

The Docker job's concurrency group may replace an older pending run when another run is queued, even with `cancel-in-progress: false`; a running job is not cancelled by that setting.

### Third-party licenses

All three Docker images include third-party license notices and corresponding system package sources. Source archives are generated during the build and stored in `/usr/share/nexo/sources/`. They can be extracted using `docker cp` from a container created from the corresponding image.

## Backend container

Build from the repository root:

```sh
docker build -f apps/api/Dockerfile -t nexo-api:local .
```

The multi-stage image builds the API from the root lockfile and runs compiled code as an unprivileged user. Prisma Client is generated during the build; the runtime image does not contain the migration CLI. Secrets are supplied at runtime.

Supply `DATABASE_URL`, `BETTER_AUTH_SECRET` (at least 32 characters), `BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` at runtime through the deployment environment or a secret manager. `PORT` defaults to `3000` and can be overridden. Publish the matching container port when external access is needed. Never pass secrets as build arguments or copy a development `.env` into the image.

The database must be reachable from the container: `localhost` refers to the container itself. Use the database service's network hostname.

## Local production Compose

Production uses a separate project (`nexo-production`), an internal network, a project-scoped `production_postgres_data` volume, and `PRODUCTION_*` variables that cannot accidentally reuse the development database variables.

To run the public images without cloning the repository, download [compose.production.yaml](https://raw.githubusercontent.com/caalel/nexo/main/compose.production.yaml) and [.env.production.example](https://raw.githubusercontent.com/caalel/nexo/main/.env.production.example) into the same directory with Docker and Docker Compose available. For a specific image version, obtain both files from the corresponding commit instead; for `latest`, the files on `main` may differ from the currently published images. No Dockerfiles, source tree, local build override or Prisma files are required: migrations are included in the published migration image.

```sh
cp .env.production.example .env.production
```

On PowerShell, use `Copy-Item .env.production.example .env.production`. Fill the empty `PRODUCTION_POSTGRES_PASSWORD` and `PRODUCTION_AUTH_SECRET` fields with independently generated credentials. Node.js is optional when running the published images; it is needed only for the following suggested credential-generation command. Run it twice and use a different output for each field, or use another secure random generator:

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Each output contains 32 random bytes represented by 64 alphanumeric hexadecimal characters, exceeding Better Auth's existing minimum of 32 characters. Use simple alphanumeric database/user names (underscores are also suitable) and an alphanumeric password: Compose interpolates them directly into `DATABASE_URL` without URL encoding. Avoid reserved characters such as `@`, `:`, `/`, `?`, `#`, `%` and `$` in these database values. Never reuse development credentials or pass credentials as build arguments.

The real `.env.production` is ignored by Git, and `.dockerignore` excludes `.env` and `.env.*` files at every depth, including examples, from image builds. Only the example files are versioned. Compose injects the selected values at runtime; the frontend image needs no environment credentials. Compose rejects missing/empty required values, and Better Auth validates its secret, URL and explicit trusted origins. `docker compose ... config --quiet` checks Compose configuration without printing its resolved credentials; it does not check database connectivity or enforce an alphanumeric password.

`PRODUCTION_HTTP_PORT` defaults to `8080`; `PRODUCTION_ORIGIN` must be the exact browser-facing HTTP(S) origin, including its port, for example `http://localhost:8080`. Use that hostname consistently when testing cookies. The origin configures both `BETTER_AUTH_URL` and its explicit trusted origin; it is runtime API configuration, never an image build argument. The local topology terminates HTTP at Nginx and binds to host loopback. TLS and external hosting are not configured by this topology.

Configure the origin and host port together: for `PRODUCTION_HTTP_PORT=8081`, use `PRODUCTION_ORIGIN=http://localhost:8081`. Use HTTP for this local topology and do not add a path or trailing slash to the origin. Their correspondence must be checked manually; it is not validated automatically.

Set `NEXO_VERSION` in `.env.production` to `latest` or `sha-<full commit SHA>` to select all three published images. Prefer a SHA tag for a consistent set: `latest` is updated separately for each image. Tags are not immutable.

After configuring the environment, check it, pull the images and start the stack:

```sh
docker compose --env-file .env.production -f compose.production.yaml config --quiet
docker compose --env-file .env.production -f compose.production.yaml pull
docker compose --env-file .env.production -f compose.production.yaml up -d --no-build --wait
```

To build locally, use a repository checkout and the build override with a distinct tag:

```sh
export NEXO_VERSION=local
docker compose --env-file .env.production -f compose.production.yaml -f compose.build.yaml up -d --build --wait
```

In PowerShell, use `$env:NEXO_VERSION = 'local'`; unset it to return to the version in `.env.production`. Local build labels use `GITHUB_SHA` when supplied and `unknown` otherwise.

PostgreSQL initialization credentials apply to an empty volume. Editing the environment file does not rotate the password in an existing database; keep both consistent without deleting persistent data.

Only Nginx publishes a host port. It joins a dedicated edge network for host access and the internal production network for proxying. API port 3000 and PostgreSQL port 5432 remain only on the internal Docker network, with no host bindings. The two application containers and migration job use their Dockerfile non-root users, read-only root filesystems, writable `/tmp` tmpfs, dropped capabilities and `no-new-privileges`. PostgreSQL uses its standard image startup and persistent volume at `/var/lib/postgresql` for PostgreSQL 18.

Startup waits for PostgreSQL readiness, then successful migrations, then the API HTTP healthcheck before starting Nginx. API health uses the public root endpoint; it checks HTTP availability, not full database readiness after startup. Nginx health checks static serving. Dependency conditions gate startup, not continuous recovery.

PostgreSQL, API and web use `restart: unless-stopped`; the migration job uses `restart: "no"`. Docker restarts an exited long-running service unless it was explicitly stopped. An unhealthy healthcheck alone does not trigger a restart. Restart policies do not rerun Compose dependency checks or the migration job during an engine-managed restart, so the initial startup order remains a Compose responsibility. Stop services explicitly before maintenance.

Inspect services and logs when a dependency fails:

```sh
docker compose --env-file .env.production -f compose.production.yaml ps -a
docker compose --env-file .env.production -f compose.production.yaml logs migrations api web
docker compose --env-file .env.production -f compose.production.yaml exec web nginx -t
docker compose --env-file .env.production -f compose.production.yaml stop
docker compose --env-file .env.production -f compose.production.yaml start --wait
```

Stopping or running `down` preserves database data. `down --volumes` deletes the production database volume. Never attach the development volume to the production stack.

### Migrations

The API Dockerfile's dedicated `migrations` target inherits the build stage with the exact Prisma CLI and dependencies installed by root-lockfile `npm ci`. It includes Prisma configuration, schema and historical migrations and runs the installed CLI directly with `prisma migrate deploy`; no startup package download, `npx`, `db push` or CLI in the final API image is needed. It runs as `node`, with its cache/home under writable `/tmp`.

The one-shot Compose service runs after PostgreSQL becomes healthy, before the API starts, including for a completely empty database. A failed migration prevents API startup. Subsequent deployments apply only pending migrations. After selecting and pulling a new release, explicitly run the job again before recreating the application services:

```sh
docker compose --env-file .env.production -f compose.production.yaml run --rm migrations
docker compose --env-file .env.production -f compose.production.yaml up -d --wait
```

Historical migrations have data-dependent prerequisites. `20261113180000_add_application_status_sequence` adds a required `sequence` to `application_status_history` without a default or backfill. `20261116150000_shared_application_event_sequence` adds required `timeZone` to `application` and required `sequence` to `application_note`, also without defaults or backfills. These migrations can fail when the respective tables already contain rows at the point they are applied. An empty database can apply them; for an existing populated database, assess migration history and prepare and validate a compatible data migration and recovery plan before deployment. Do not assume `prisma migrate deploy` backfills these values.

Run only one migration/deployment operation at a time. Plan backups, release coordination and migration recovery before deployment. The API runtime starts compiled application code.

## Frontend container and reverse proxy

Build from the repository root without API build arguments:

```sh
docker build -f apps/web/Dockerfile -t nexo-web:local .
```

The web image builds static assets from the root lockfile and serves them with Nginx as an unprivileged user.

### Routing and portable images

Without `VITE_API_URL`, the business HTTP clients resolve requests against the current browser origin under `/api`. Better Auth receives an **absolute** origin computed at runtime from `globalThis.location.origin` and appends its `/api/auth` path. Passing `/api` directly to Better Auth would violate its absolute URL contract. No public hostname or port is embedded in the production bundle, and setting a Vite variable on a running container does not reconfigure compiled JavaScript.

Development URL configuration is described in [development](development.md#environment-variables). The production Dockerfile accepts no `VITE_API_URL` build argument.

| Public production path | Destination |
| --- | --- |
| `/api/auth`, `/api/auth/*` | API, complete path preserved |
| `/api/*` | API, only the initial `/api/` removed |
| `/api` | API public root `/` |
| `/assets/*` | Static asset or HTTP 404 |
| Other paths, including `/applications/:id` | Static file or SPA `index.html` fallback |

API errors stay API responses instead of falling back to HTML. Nginx resolves `api` through Docker DNS at runtime and re-resolves it after container replacement: a missing `api` hostname does not prevent Nginx startup. Static files and SPA routes remain available while the API is missing or stopped; API requests return HTTP 502 rather than the SPA entry point. With a reachable Docker resolver, Nginx discovers the backend when it becomes available without restarting the web container. A standalone container on Docker's default bridge may log DNS errors because Docker's embedded resolver is only available on user-defined networks; this does not block static serving.

The proxy preserves the public Host (including the external port), cookies, Set-Cookie and Origin. It sets `X-Forwarded-Host` from that Host and `X-Forwarded-Proto` from its own scheme, overwrites `X-Forwarded-For`/`X-Real-IP` with the connecting client address, and clears the client-supplied `Forwarded` header. It is the public edge of this topology. Do not deploy another proxy in front without reviewing this trust boundary. Better Auth uses its configured public URL and trusted origin. See [API security](api.md#security) for origin checks and cookie settings.

`client_max_body_size 6m` permits a 5,000,000-byte resume plus multipart overhead. The backend enforces the exact decimal file limit; a file of 5,000,001 bytes must be rejected even if its request fits Nginx's ceiling. Requests larger than 6 MiB are rejected by Nginx itself.

### Changing the public origin

To reuse the **same** web image on another port, update `PRODUCTION_HTTP_PORT` and `PRODUCTION_ORIGIN` together (for example to `8081` and `http://localhost:8081`) in the local environment file, then run:

```sh
docker compose --env-file .env.production -f compose.production.yaml up -d --no-build --wait
```

The API is recreated with the new trusted origin and auth base URL; the web image is unchanged.
