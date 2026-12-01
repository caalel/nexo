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

Production consumers, including deployment builds and `db:check`, continue to use `dist`. The repository's Docker Compose configuration runs PostgreSQL only; it does not compile or run the API. The backend image is built separately with `apps/api/Dockerfile`; there is no CI/CD pipeline.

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

### Future migrations

Migrations remain versioned under `apps/api/prisma/migrations` and available with `prisma.config.ts` in the `build` stage. A future deployment step can package these files with the lockfile-matched Prisma CLI in a dedicated migration image/job and explicitly run `prisma migrate deploy` before starting the API. The runtime image deliberately omits that tooling; its startup command never generates a client, changes the schema or runs migrations. Do not use `npx` to download a CLI dynamically in the running production container.

## Frontend container

Build from the repository root with the API URL that the user's browser will reach:

```sh
docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=http://localhost:3000 -t nexo-web:local .
docker run --rm --name nexo-web -p 127.0.0.1:8080:8080 --read-only --tmpfs /tmp --cap-drop=ALL --security-opt=no-new-privileges nexo-web:local
```

The build stage uses the same pinned Node 24 base and npm 11.21.1 as the backend, the root lockfile, and `npm ci --workspace @nexo/web --include-workspace-root=false --ignore-scripts`. Only the root and web manifests are copied before installation. Development dependencies and platform-specific optional packages remain available for the existing `tsc -b && vite build` command. Install-time scripts are disabled; the Linux build verifies that the installed tooling can compile the application without them.

`VITE_API_URL` is required and must be an absolute HTTP(S) URL, matching the existing auth client contract. The Docker build fails when it is missing or invalid. Vite embeds it in the public JavaScript bundle at build time: changing `docker run -e VITE_API_URL=...` does not reconfigure an existing image. Rebuild the image to change the URL. Never supply secrets through `VITE_*` variables or build arguments. Local `.env` files remain excluded from the Docker context; the local Vite development workflow is unchanged.

The final image uses Nginx 1.30.8 on Alpine, pinned by digest. It contains the compiled static files and Nginx configuration, with no Node.js, npm dependencies, source or tests. Nginx runs directly as PID 1 under its unprivileged `nginx` user on port 8080. Temporary paths and the PID file live under `/tmp`, allowing a read-only root filesystem when `/tmp` is mounted as tmpfs. Logs go to stdout/stderr; the inherited Nginx stop signal is SIGQUIT for graceful shutdown. Refresh the image pins deliberately when upgrading.

`apps/web/nginx.conf` serves existing files and falls back to `index.html` for client-side routes, including direct visits to `/login`, `/dashboard` and `/applications/:id`. Missing files under Vite's `/assets/` directory return HTTP 404 rather than HTML. Nginx uses its MIME type mapping for JavaScript and CSS.

The shared `.dockerignore` allowlists the build inputs for both apps and excludes environment files, credentials, local dependencies, outputs, generated Prisma Client and API specs. Web tests remain build inputs because the existing TypeScript configuration includes them and Tailwind scans their class strings; excluding them would change the current build output. Only `dist` enters the final web image. Each Dockerfile copies only its own workspace: adding web inputs to the shared context does not add the web manifest or dependencies to the API image. The existing Compose file still runs PostgreSQL only.

### API communication and validation boundaries

This image serves the SPA only. It does not proxy requests or discover the API container. A Docker-only hostname such as `api` is generally unavailable to the user's browser; use a browser-reachable `VITE_API_URL`. The existing frontend sends requests directly to that URL with credentials. API trusted origins, CORS, cookies, TLS and the final reverse-proxy/Compose topology must be configured together in cycle 9.3. No backend configuration is changed by this image.

For isolated CLI validation, start the web image on a dedicated internal Docker network without published ports or backend access. Check `nginx -t`, GET/HEAD responses for `/` and nested routes, JavaScript/CSS content types, and HTTP 404 for a missing asset. Confirm that the generated bundle contains the supplied API URL and the final image excludes build inputs. These checks validate static serving and SPA fallback; they do not execute React or test authenticated flows. Visual inspection, responsiveness and browser flow validation remain manual user checks.

## Lint and control-flow braces

Both workspaces use the installed Oxlint implementation of ESLint rules. Their `.oxlintrc.json` configurations enforce `"curly": ["error", "all"]`, requiring braces for every control-flow body, including a single statement. Keep `else if` chains in their conventional form; each branch body still requires braces.

Run `npm run lint` at the root to check both apps. The API script covers `src/`, `test/`, `scripts/` and `prisma.config.ts`; the frontend configuration covers its source, tests and maintained configuration files. The rule has no test or script exemptions. Generated code and dependencies remain outside the maintained source scope. Do not add permanent behavioral tests for this formatting convention.
