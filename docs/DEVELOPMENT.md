# API development and production output

Run commands from the repository root using npm workspaces (`npm.cmd` on PowerShell when required).

| Command | Output | TypeScript configuration |
| --- | --- | --- |
| `npm run dev:api` | `apps/api/dist-dev` | `apps/api/tsconfig.dev.json` |
| `npm run build --workspace @nexo/api` | `apps/api/dist` | `apps/api/tsconfig.build.json` |
| `npm run start --workspace @nexo/api` | Runs `apps/api/dist/main.js` | No compilation |

The root `npm run build` also builds the API into `dist`. Development inherits the production compilation settings and source selection, overriding only the output directory and incremental cache path. Each cache stays inside its corresponding output directory.

Nest retains `deleteOutDir: true`: starting development cleans only `dist-dev`, while a production build cleans only `dist`. This prevents a production build from removing or replacing files used by the development watcher. Both directories are ignored by Git and excluded from the base TypeScript project's inputs, so type checking does not consume generated declarations.

Restart any development process started before this configuration change to use the new output directory. An already running watcher keeps the old configuration until restarted and can still write to `dist`.

Production consumers, including deployment builds and `db:check`, continue to use `dist`. The repository's Docker Compose configuration runs PostgreSQL only; it does not compile or run the API. There is no versioned API Dockerfile or CI/CD pipeline to update.

## Lint and control-flow braces

Both workspaces use the installed Oxlint implementation of ESLint rules. Their `.oxlintrc.json` configurations enforce `"curly": ["error", "all"]`, requiring braces for every control-flow body, including a single statement. Keep `else if` chains in their conventional form; each branch body still requires braces.

Run `npm run lint` at the root to check both apps. The API script covers `src/`, `test/`, `scripts/` and `prisma.config.ts`; the frontend configuration covers its source, tests and maintained configuration files. The rule has no test or script exemptions. Generated code and dependencies remain outside the maintained source scope. Do not add permanent behavioral tests for this formatting convention.
