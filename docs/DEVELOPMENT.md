# Development and container images

Run commands from the repository root using npm workspaces (`npm.cmd` on PowerShell when required).

| Command | Output | TypeScript configuration |
| --- | --- | --- |
| `npm run dev:api` | `apps/api/dist-dev` | `apps/api/tsconfig.dev.json` |
| `npm run build --workspace @nexo/api` | `apps/api/dist` | `apps/api/tsconfig.build.json` |
| `npm run start --workspace @nexo/api` | Runs `apps/api/dist/main.js` | No compilation |

The root `npm run build` also builds the API into `dist`. Development inherits the production compilation settings and source selection, overriding only the output directory and incremental cache path. Each cache stays inside its corresponding output directory.

Nest retains `deleteOutDir: true`: starting development cleans only `dist-dev`, while a production build cleans only `dist`. This prevents a production build from removing or replacing files used by the development watcher. Both directories are ignored by Git and excluded from the base TypeScript project's inputs, so type checking does not consume generated declarations.

Restart any development process started before this configuration change to use the new output directory. An already running watcher keeps the old configuration until restarted and can still write to `dist`.

Production consumers, including deployment builds and `db:check`, continue to use `dist`. The development `compose.yaml` runs PostgreSQL only. The separate `compose.production.yaml` runs published API, web and migration images with PostgreSQL; `compose.build.yaml` adds local build configuration.

## Continuous integration and delivery

GitHub Actions runs `.github/workflows/ci-cd.yml` for pull requests targeting `main` and pushes to `main`. The checks and PostgreSQL 18 integration jobs run independently; the Docker job runs after both pass, builds and validates the production images, reports logs on failure and removes its containers, networks and volumes. A successful push to `main` publishes the validated images to GHCR with `sha-<full commit SHA>` tags. Main publication is serialized, and `latest` is updated only if the commit is still the head of `main`. Pull requests never publish. Test credentials are disposable. The workflow uses Node 24, npm 11.21.1 and the root lockfile for installation and npm caching.

The Docker job's concurrency group may replace an older pending run when another run is queued, even with `cancel-in-progress: false`; a running job is not cancelled by that setting.

## Backend container

Build from the repository root:

```sh
docker build -f apps/api/Dockerfile -t nexo-api:local .
```

The multi-stage build uses Node 24 on Debian slim, pinned by version and image digest, and npm 11.21.1 as declared by the repository. Refresh these pins deliberately when upgrading the toolchain. Both dependency installations run from the repository root with its lockfile and `npm ci`, scoped to `@nexo/api`. Only the root and API manifests enter the image: omitting the web workspace prevents its dependencies from retaining frontend peers in the API dependency tree. The root lockfile remains shared and is not rewritten during image builds.

Runtime installation uses `--omit=dev --omit=optional` with normal peer resolution. TypeScript remains installed because `@thallesp/nestjs-better-auth` declares it as a required peer, even though the application starts compiled JavaScript. Optional integrations such as Prisma CLI, React and Vitest are excluded. The omitted `pg-cloudflare` transport is unnecessary for the Node.js PostgreSQL driver used here. Neither `--legacy-peer-deps` nor manual dependency deletion is used.

Dependency installation uses `--ignore-scripts`: the current production packages are published registry tarballs with their runtime artifacts and require no install-time lifecycle scripts. Reassess that assumption when changing dependencies. This command-local option does not suppress the separate API build command, whose existing `prebuild` generates Prisma Client inside Linux before Nest compiles it. Generation does not need a database connection or build-time secrets.

The final stage contains Node, CA certificates/OpenSSL, API production dependencies, its package manifest and compiled JavaScript (including Prisma Client). It excludes source, tests, source maps, declarations, build caches, Prisma CLI and migrations. Files remain owned by root and the process runs as the unprivileged `node` user. Node starts directly as PID 1, allowing Nest's existing shutdown hooks to receive container stop signals.

The lockfile resolves `cross-spawn` to 7.1.0, fixing GHSA-ghv9-86vm-4v8m in the Prisma tooling chain without changing other package versions. That tooling is excluded from the runtime image. Check the repository and production audit results separately; a clean production report does not imply that all development tooling advisories are resolved.

Supply `DATABASE_URL`, `BETTER_AUTH_SECRET` (at least 32 characters), `BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` at runtime through the deployment environment or a secret manager. `PORT` defaults to `3000` and can be overridden. Publish the matching container port when external access is needed. The root `.dockerignore` allowlists build inputs and excludes local environment files, credentials, generated clients, dependencies and outputs. Never pass secrets as build arguments or copy a development `.env` into the image.

The database must be reachable from the container: `localhost` refers to the container itself. Use the database service's network hostname. Building and running the image does not change the local watcher, npm scripts or existing Compose configuration.

### Isolated startup validation

Use a dedicated internal Docker network and a disposable PostgreSQL container, with no published database port, no bind mounts and a temporary data filesystem. For example (the credentials below are disposable smoke-test values):

```sh
docker network create --internal nexo-api-smoke
docker run -d --name nexo-api-smoke-db --network nexo-api-smoke --tmpfs /var/lib/postgresql -e POSTGRES_DB=nexo_smoke -e POSTGRES_USER=smoke -e POSTGRES_PASSWORD=smoke postgres:18
docker exec nexo-api-smoke-db pg_isready -U smoke -d nexo_smoke
docker run -d --name nexo-api-smoke --network nexo-api-smoke --read-only --cap-drop=ALL --security-opt=no-new-privileges -e DATABASE_URL=postgresql://smoke:smoke@nexo-api-smoke-db:5432/nexo_smoke -e BETTER_AUTH_SECRET=isolated-smoke-secret-at-least-32-characters -e BETTER_AUTH_URL=http://localhost:3000 -e BETTER_AUTH_TRUSTED_ORIGINS=http://localhost:5173 nexo-api:local
docker logs nexo-api-smoke
docker exec nexo-api-smoke node --input-type=module -e "const r = await fetch('http://127.0.0.1:3000'); if (r.status !== 200 || await r.text() !== 'Hello World!') { process.exit(1); }"
docker stop nexo-api-smoke nexo-api-smoke-db
docker rm -v nexo-api-smoke nexo-api-smoke-db
docker network rm nexo-api-smoke
```

Wait until PostgreSQL reports readiness before starting the API, and until Nest reports startup before the HTTP probe. These checks prove startup and HTTP availability against an empty isolated database; they do not validate business flows requiring tables. An empty database should remain empty after startup, demonstrating that the container does not apply migrations. Remove only the disposable resources created for validation.

## Local production Compose

Keep development running with its existing `.env`, `compose.yaml`, `npm run dev:api` and `npm run dev:web`. Do not merge the production Compose file with the development file. Production uses a separate project (`nexo-production`), an internal network, a project-scoped `production_postgres_data` volume, and `PRODUCTION_*` variables that cannot accidentally reuse the development database variables.

```sh
cp .env.production.example .env.production
# Edit .env.production with disposable local credentials and the intended public origin.
docker compose --env-file .env.production -f compose.production.yaml config --quiet
docker compose --env-file .env.production -f compose.production.yaml pull
docker compose --env-file .env.production -f compose.production.yaml up -d --no-build --wait
```

Set `NEXO_VERSION` in `.env.production` to `latest` or `sha-<full commit SHA>` to select all three published images. Prefer a SHA tag for a consistent set of images: `latest` is updated separately for each image. Pulling private GHCR packages requires an account with access and a registry login. A SHA tag identifies the commit by convention; registry tags are not immutable. The first run requires published images to exist.

To build and run local images instead, choose a distinct tag and use both Compose files. The build override uses `pull_policy: build` for the three application images:

```sh
export NEXO_VERSION=local
docker compose --env-file .env.production -f compose.production.yaml -f compose.build.yaml up -d --build --wait
```

In PowerShell, use `$env:NEXO_VERSION = 'local'` instead of `export`. Unset the shell variable to return to the version in `.env.production`. Local build labels use `GITHUB_SHA` when supplied and `unknown` otherwise; the CI sets it to the validated commit.

On PowerShell, use `Copy-Item .env.production.example .env.production`. Fill the empty `PRODUCTION_POSTGRES_PASSWORD` and `PRODUCTION_AUTH_SECRET` fields with independently generated credentials. Run the following command twice and use a different output for each field:

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Each output contains 32 random bytes represented by 64 alphanumeric hexadecimal characters, exceeding Better Auth's existing minimum of 32 characters. Use simple alphanumeric database/user names (underscores are also suitable) and an alphanumeric password: Compose interpolates them directly into `DATABASE_URL` without URL encoding. Avoid reserved characters such as `@`, `:`, `/`, `?`, `#`, `%` and `$` in these database values. This is configuration guidance, not a new custom validation rule. Never reuse development credentials or pass credentials as build arguments.

The real `.env.production` is ignored by Git, and `.dockerignore` excludes `.env` and `.env.*` files at every depth, including examples, from image builds. Only the example files are versioned. Compose injects the selected values at runtime; the frontend image needs no environment credentials. Keep the existing Compose and backend validation behavior: Compose rejects missing/empty required values, and Better Auth validates its secret, URL and explicit trusted origins. `docker compose ... config --quiet` checks Compose configuration without printing its resolved credentials; it does not check database connectivity or enforce an alphanumeric password.

PostgreSQL initialization credentials apply to an empty volume. Editing the environment file does not rotate the password in an existing database; keep both consistent without deleting persistent data.

`PRODUCTION_HTTP_PORT` defaults to `8080`; `PRODUCTION_ORIGIN` must be the exact browser-facing HTTP(S) origin, including its port, for example `http://localhost:8080`. Use that hostname consistently when testing cookies. The origin configures both `BETTER_AUTH_URL` and its explicit trusted origin; it is runtime API configuration, never an image build argument. The local topology terminates HTTP at Nginx and binds to host loopback. TLS and external hosting are outside this cycle.

Configure the origin and host port together: for `PRODUCTION_HTTP_PORT=8081`, use `PRODUCTION_ORIGIN=http://localhost:8081`. Use HTTP for this local topology and do not add a path or trailing slash to the origin. Their correspondence is a manual configuration responsibility; no custom cross-variable validator is added.

Only Nginx publishes a host port. It joins a dedicated edge network for host access and the internal production network for proxying. API port 3000 and PostgreSQL port 5432 remain only on the internal Docker network, with no host bindings. The two application containers and migration job retain their Dockerfile non-root users, read-only root filesystems, writable `/tmp` tmpfs, dropped capabilities and `no-new-privileges`. PostgreSQL retains its standard image startup and persistent volume at `/var/lib/postgresql` for PostgreSQL 18. The development volume is untouched.

Startup waits for PostgreSQL readiness, then successful migrations, then the API HTTP healthcheck before starting Nginx. API health uses the existing public root endpoint; it checks HTTP availability, not full database readiness after startup. Nginx health checks static serving. Dependency conditions gate startup, not continuous recovery.

PostgreSQL, API and web use `restart: unless-stopped`; the migration job retains `restart: "no"`. Docker restarts an exited long-running service unless it was explicitly stopped. An unhealthy healthcheck alone does not trigger a restart. Restart policies do not rerun Compose dependency checks or the migration job during an engine-managed restart, so the initial startup order remains a Compose responsibility. Stop services explicitly before maintenance.

Inspect services and logs when a dependency fails:

```sh
docker compose --env-file .env.production -f compose.production.yaml ps -a
docker compose --env-file .env.production -f compose.production.yaml logs migrations api web
docker compose --env-file .env.production -f compose.production.yaml exec web nginx -t
docker compose --env-file .env.production -f compose.production.yaml stop
docker compose --env-file .env.production -f compose.production.yaml start --wait
```

Stopping or running `down` preserves database data. `down --volumes` destroys this project's database and must only be used deliberately for disposable validation. For an independent test stack, add `-p nexo-production-smoke` to **every** command and choose an unused host port. Never reuse the development project name or attach its volume.

### Migrations

The API Dockerfile's dedicated `migrations` target inherits the build stage with the exact Prisma CLI and dependencies installed by root-lockfile `npm ci`. It includes Prisma configuration, schema and historical migrations and runs the installed CLI directly with `prisma migrate deploy`; no startup package download, `npx`, `db push` or CLI in the final API image is needed. It runs as `node`, with its cache/home under writable `/tmp`.

The one-shot Compose service runs after PostgreSQL becomes healthy, before the API starts, including for a completely empty database. A failed migration prevents API startup. Subsequent deployments apply only pending migrations. After selecting and pulling a new release, explicitly run the job again before recreating the application services:

```sh
docker compose --env-file .env.production -f compose.production.yaml run --rm migrations
docker compose --env-file .env.production -f compose.production.yaml up -d --wait
```

Run only one migration/deployment operation at a time. Backups, release coordination and migration recovery procedures belong to the later deployment work. The API runtime startup continues to run only compiled application code.

## Frontend container and reverse proxy

Build from the repository root without API build arguments:

```sh
docker build -f apps/web/Dockerfile -t nexo-web:local .
```

The web image uses the existing pinned Node/npm build toolchain and root lockfile. Only compiled static files and configuration enter the final pinned Nginx Alpine image. Nginx runs directly as the unprivileged `nginx` user on port 8080; temporary files and PID live under `/tmp`, logs go to stdout/stderr, and SIGQUIT provides graceful shutdown. The shared `.dockerignore` continues to exclude local environments, credentials, dependencies and generated outputs.

### Routing and portable images

Without `VITE_API_URL`, the business HTTP clients resolve requests against the current browser origin under `/api`. Better Auth receives an **absolute** origin computed at runtime from `globalThis.location.origin` and appends its existing `/api/auth` path. Passing `/api` directly to Better Auth would violate its absolute URL contract. No public hostname or port is embedded in the production bundle, and setting a Vite variable on a running container does not reconfigure compiled JavaScript.

Development keeps its explicit `VITE_API_URL=http://localhost:3000`: business requests retain their original paths and auth retains `/api/auth`, with credentials included in both modes. Local Vite still loads the root `.env`; it is excluded from Docker builds. The production Dockerfile accepts no `VITE_API_URL` build argument.

| Public production path | Destination |
| --- | --- |
| `/api/auth`, `/api/auth/*` | API, complete path preserved |
| `/api/*` | API, only the initial `/api/` removed |
| `/api` | API public root `/` |
| `/assets/*` | Static asset or HTTP 404 |
| Other paths, including `/applications/:id` | Static file or SPA `index.html` fallback |

Nest controllers and Better Auth endpoints remain unchanged. API errors stay API responses instead of falling back to HTML. Nginx resolves `api` through Docker DNS with upstream re-resolution, allowing API container replacement. A standalone web container can serve static files without an API but API calls need the Compose network and `api` service.

The existing upstream `resolve` option defers backend DNS resolution until runtime: a missing `api` hostname does not prevent Nginx startup. Static files and SPA routes remain available while the API is missing or stopped; API requests return HTTP 502 rather than the SPA entry point. With a reachable Docker resolver, Nginx discovers the backend when it becomes available without restarting the web container. A standalone container on Docker's default bridge may log DNS errors because Docker's embedded resolver is only available on user-defined networks; this does not block static serving. For a standalone static smoke test:

```sh
docker run --rm --name nexo-web-standalone -p 127.0.0.1:8080:8080 --read-only --tmpfs /tmp --cap-drop=ALL --security-opt=no-new-privileges nexo-web:local
```

Probe `/`, `/login`, `/applications/example` and the referenced assets with an HTTP CLI. Check that `/api`, `/api/me` and `/api/auth/get-session` return a gateway error without `index.html`. The web service's healthcheck can remain healthy during an API outage because it checks static serving; the Compose dependency still requires a healthy API at initial startup.

The proxy preserves the public Host (including the external port), cookies, Set-Cookie and Origin. It sets `X-Forwarded-Host` from that Host and `X-Forwarded-Proto` from its own scheme, overwrites `X-Forwarded-For`/`X-Real-IP` with the connecting client address, and clears the client-supplied `Forwarded` header. It is the public edge of this topology. Do not deploy another proxy in front without reviewing this trust boundary. Better Auth continues to use its explicit configured public URL and trusted origin; CSRF/origin checks and HttpOnly/SameSite cookie settings remain enabled. No broad Express proxy trust or origin bypass is introduced.

`client_max_body_size 6m` permits a 5,000,000-byte resume plus multipart overhead. The backend continues to enforce the exact decimal file limit; a file of 5,000,001 bytes must be rejected even if its request fits Nginx's ceiling. Requests larger than 6 MiB are rejected by Nginx itself.

### CLI validation and portability

Use a disposable project and new production volume to verify empty-database migrations, sign-up/sign-in/session/sign-out with a cookie jar, protected business routes, rejection of untrusted origins, and multipart uploads at 5,000,000 and 5,000,001 bytes. Also verify SPA fallback, asset MIME types, missing assets, API errors, and persistence after restarting services. Inspect application image users/security settings and absence of API/database port publication. Use HTTP CLI tools or Node fetch; no browser automation is required.

To reuse the **same** web image on another port, update `PRODUCTION_HTTP_PORT` and `PRODUCTION_ORIGIN` together (for example to `8081` and `http://localhost:8081`) in the local environment file, then run:

```sh
docker compose --env-file .env.production -f compose.production.yaml up -d --no-build --wait
```

The API is recreated with the new trusted origin and auth base URL; the web image is unchanged. Compare the web container image ID before/after with `docker inspect`, and repeat the HTTP auth probes through the new port. The automated web tests cover runtime URL resolution on multiple origins with the actual Better Auth client and business clients; HTTP probes do not execute the built React bundle.

Run resource-intensive image builds, tests and application builds sequentially. Visual layout, responsiveness and interactive browser flows require manual user validation. Comprehensive container validation belongs to cycle 9.5; external hosting is not implemented here.

## Lint and control-flow braces

Both workspaces use the installed Oxlint implementation of ESLint rules. Their `.oxlintrc.json` configurations enforce `"curly": ["error", "all"]`, requiring braces for every control-flow body, including a single statement. Keep `else if` chains in their conventional form; each branch body still requires braces.

Run `npm run lint` at the root to check both apps. The API script covers `src/`, `test/`, `scripts/` and `prisma.config.ts`; the frontend configuration covers its source, tests and maintained configuration files. The rule has no test or script exemptions. Generated code and dependencies remain outside the maintained source scope. Do not add permanent behavioral tests for this formatting convention.
