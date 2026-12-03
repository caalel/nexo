# Nexo

[![CI/CD](https://github.com/caalel/nexo/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/caalel/nexo/actions/workflows/ci-cd.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Nexo is a web application for organizing job opportunities and tracking applications, their history, and the resumes used for them.

## Features

### Opportunities & Applications

- **Opportunity management:** save jobs, search by title or company, and archive them with an optional reason or reopen them later.
- **Application tracking:** create applications directly or from saved opportunities, filter them by status, and review active and recent applications on the dashboard.

### Application History & Resume Management

- **Application history:** manually change statuses, undo the latest change, and manage notes in an ordered timeline.
- **Resume library:** upload, download, and delete PDFs; reuse a resume across applications or change an association at any time.

### Authentication & Data Isolation

- **Account access:** register, sign in, and sign out with email and password using cookie-based sessions.
- **Data isolation:** keep opportunities, applications, and resumes scoped to the authenticated account.

### Localization & Interface

- **Bilingual interface:** use Brazilian Portuguese or English, with browser language detection and a persistent language selection.
- **Responsive navigation:** use layouts adapted to desktop and mobile devices.

## Screenshots

### Dashboard

![Dashboard](docs/screenshots/dashboard.webp)

### Opportunities

![Opportunity management](docs/screenshots/opportunity.gif)

### Applications

![Application management](docs/screenshots/application.gif)

### Mobile Interface

![Applications on mobile](docs/screenshots/applications-mobile.webp)

## Architecture

- A React frontend and NestJS API are maintained as separate npm workspaces. In production, Nginx serves the frontend and proxies API requests.
- PostgreSQL stores application data, authentication data, and PDF bytes through Prisma. Applications created from opportunities contain copied fields and remain independent records.
- Business operations derive ownership from the authenticated session and scope queries to that user. Business mutations require a trusted `Origin` as protection against CSRF.
- Conditional writes, transactions, and row locks protect state changes and resume associations under concurrent requests. Status changes and notes share a sequence for timeline ordering.

[Read the architecture documentation](docs/architecture.md)

## Technologies

- TypeScript, React, Vite, and Tailwind CSS
- NestJS, Better Auth, Prisma, and PostgreSQL
- Vitest and React Testing Library
- Docker, Nginx, and GitHub Actions

## Quality & Testing

- **900+ automated tests** cover frontend and API behavior, including component interactions, authentication, persistence, and integration paths.
- **TDD** defines the expected contract before production behavior changes.
- **Isolated integration tests** use a dedicated PostgreSQL database, validated before migrations run and separate from development data.
- **GitHub Actions CI/CD** runs lint, type checks, tests, builds, and PostgreSQL integration tests on pull requests and pushes to `main`. It validates production containers and publishes images to GHCR on successful pushes to `main`.

## Quick Start

Run the public images locally with Docker and Docker Compose; cloning the repository is not required. Download [compose.production.yaml](https://raw.githubusercontent.com/caalel/nexo/main/compose.production.yaml) and [.env.production.example](https://raw.githubusercontent.com/caalel/nexo/main/.env.production.example) into the same directory. These links point to `main`, which may differ from the published `latest` images. For a specific image version, obtain both files from the corresponding commit instead. Then:

```sh
cp .env.production.example .env.production
```

Set `PRODUCTION_POSTGRES_PASSWORD` and `PRODUCTION_AUTH_SECRET` to independently generated credentials in `.env.production`. Use an alphanumeric database password and an authentication secret of at least 32 characters. Select `NEXO_VERSION=latest` or a `sha-<full commit SHA>` image tag; a SHA tag is preferred for a consistent image set.

Optionally, generate credentials with the following command, running it twice and using a different output for each field. Node.js is needed for this command, but not to run the published images; another secure random generator can also be used.

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

```sh
docker compose --env-file .env.production -f compose.production.yaml config --quiet
docker compose --env-file .env.production -f compose.production.yaml pull
docker compose --env-file .env.production -f compose.production.yaml up -d --no-build --wait
```

Open `http://localhost:8080`. If changing the port, update both `PRODUCTION_HTTP_PORT` and `PRODUCTION_ORIGIN` to match. This local topology binds to loopback and does not configure TLS. See [deployment](docs/deployment.md) for credentials, upgrades, and migration operations.

## Local Development

Requirements: Node.js `^22.12.0`, `^24.0.0`, or `>=26.0.0`; npm 11.21.1; and Docker Compose for PostgreSQL.

Check the installed versions and install the required npm version if needed:

```sh
node --version
npm --version
npm install --global npm@11.21.1
```

```sh
git clone https://github.com/caalel/nexo.git
cd nexo
cp .env.example .env
npm ci
```

Set a local database password and an authentication secret of at least 32 characters in `.env`. Keep the credentials consistent in `POSTGRES_PASSWORD`, `DATABASE_URL`, and `TEST_DATABASE_URL`.

```sh
docker compose up -d --wait
npm exec --workspace @nexo/api -- prisma migrate deploy
npm run dev:api
```

In a separate terminal, run `npm run dev:web`. The frontend runs at `http://localhost:5173` and the API at `http://localhost:3000`. On PowerShell, use `Copy-Item` instead of `cp` and `npm.cmd` if `npm.ps1` is blocked. See [development](docs/development.md) for environment configuration.

## Tests and Build

Configure `TEST_DATABASE_URL` in `.env` with a separate PostgreSQL database whose name ends in `_test` and differs from the development database. The integration preparation step creates it if missing and applies migrations; the database role needs `CREATEDB` permission. See [integration test setup](docs/development.md#integration-tests) for the complete safety rules.

```sh
npm test
npm run test:integration --workspace @nexo/api
npm run lint
npm run typecheck
npm run build
```

The root test command runs the workspace unit and component suites; API integration tests run separately.

## Scope Boundaries

- Nexo records opportunities and applications entered by users; status changes are manual.
- Authentication covers registration, sign-in, and sign-out. Account recovery, email verification, social sign-in, and account management are outside the current scope.
- Resume uploads are limited to PDF files of 5 MB. Basic structural screening is not comprehensive PDF validation or malware scanning.
- The provided production Compose configuration is intended for local use; external hosting and TLS require additional configuration.

## Documentation

- [Architecture](docs/architecture.md)
- [API](docs/api.md)
- [Development](docs/development.md)
- [Deployment](docs/deployment.md)
- [Frontend](docs/frontend.md)

## License

Nexo is licensed under the [MIT License](LICENSE).
