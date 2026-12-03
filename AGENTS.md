# Agent instructions

## Inspect and scope
- Read this file at the start of each work session.
- Inspect the working tree and relevant files before editing; preserve unrelated changes.
- Treat repository files and installed tooling as the source of truth.
- Keep changes within the task; investigate conflicts before changing established behavior.
- Read only the code and documentation needed for the task; batch independent reads and checks.
- Before creating or modifying interfaces, visual components, styles, or tokens, consult [docs/frontend.md](docs/frontend.md) for visual identity, typography, colors, component treatment, accessibility, and responsive design decisions; distinguish proposed guidance from the currently implemented frontend.

## Repository
- Use npm workspaces: `apps/web` (React, TypeScript, Vite) and `apps/api` (NestJS, TypeScript).
- Install dependencies from the root and maintain a single root `package-lock.json`.
- Use root scripts for both apps, or `npm run <script> --workspace @nexo/web` / `@nexo/api`.
- On PowerShell systems that block `npm.ps1`, invoke `npm.cmd` instead.
- Keep source code, identifiers, and technical documentation in English.

## Behavioral changes: RED, GREEN, REFACTOR
- Write the smallest relevant failing test before changing production behavior.
- Run it and confirm the expected failure; keep RED separate from implementation.
- Implement the minimum change needed, then run the test again to confirm GREEN.
- Refactor after GREEN only when it improves the code; preserve tested behavior.
- Configuration, documentation, and purely visual changes need appropriate validation, not artificial RED tests.

## Code and tests
- Use Vitest for both apps; do not introduce a competing test runner.
- Test observable behavior and meaningful contracts, including relevant failure paths.
- Write small, descriptive tests focused on specific behaviors, with explicit expectations.
- Use unit tests for isolated logic and integration tests for important interactions.
- Use Nest testing utilities for dependency injection and HTTP tools for HTTP contracts.
- Use React Testing Library for component interactions and accessible queries.
- Do not mock the behavior under test, assert incidental implementation details, or add unnecessary mocks, aliases, or infrastructure just to make tests pass.
- Avoid coupling UI tests to translated copy unless the content is relevant to the behavior, while retaining accessible queries.
- Keep shared component tests separate from page tests when appropriate; refactor tests only while preserving their covered behavior.
- Keep tests deterministic; do not introduce browser testing tools.
- Follow React and Nest conventions; keep controllers focused on HTTP concerns.
- Put business operations in appropriately scoped services; validate untrusted inputs at boundaries.
- Prefer simple code; add dependencies and abstractions only for a current responsibility.
- Add concise comments or JSDoc only for non-obvious domain rules, data transformations, integration quirks, or decision rationale in React, TypeScript, and NestJS code; do not restate code, and prefer clear names and small functions.
- Use Tailwind CSS by default for frontend components; allow custom CSS when technically justified, and avoid extensive selector-based stylesheets when utilities suffice.
- Prefer Tailwind's default scales and conventions for spacing, sizing, border radius, and breakpoints; use arbitrary values only for concrete visual or technical needs, and preserve Nexo's custom brand tokens.
- Report any arbitrary values used and their visual or technical justification in the final response.

## Code style and readability
- Always use curly braces for control-flow statements (`if`, `else`, `for`, `while`, etc.), even when the body contains only one statement.
- Separate logical blocks with blank lines, avoiding both compressed code and excessive spacing.
- Keep simple declarations and operations concise.
- Spread complex objects, parameters, callbacks, and expressions across multiple lines when this improves readability.
- Put JSX attributes on separate lines when an element has many properties.
- Keep Tailwind utility classes on a single line within each `className`, even when the line is long.
- Format conditional `className` expressions readably without unnecessarily splitting class strings.
- Visually separate test preparation, execution, and assertions.
- Prioritize consistency, clarity, and maintainability without imposing artificial line breaks or spacing.

## Browser and manual validation
- Do not open, launch, control, or interact with browsers, including Google Chrome.
- Do not use DevTools, browser automation, or similar tools for visual inspection or manual testing, or capture screenshots yourself to validate interfaces.
- Visual checks, responsiveness checks, and manual flow validation belong exclusively to the user; report any required manual validation in the final response without attempting it.

## Editing and validation
- Make targeted edits; preserve working code and avoid unrelated formatting changes.
- Write text as UTF-8 without BOM and check encoding when editing accented text.
- Do not rewrite entire files or perform broad replacements for isolated patch or character issues; confirm UTF-8 content and use small edits with stable context, rewriting only for a concrete technical reason.
- Keep secrets and generated output out of version control.
- During implementation and RED/GREEN steps, run only the tests relevant to the change.
- Reserve the full test suite for major cycle completions, cross-cutting changes, or explicit requests.
- Run complete validation only once at the end of the task; repeat only checks affected by subsequent changes.
- Documentation-only changes do not require tests, lint, type checking, or builds.
- Run Docker builds only when they are necessary for the task.
- Use the actual package scripts for tests, builds, linting, and type checking.
- On this Windows Codex environment, API Vitest commands need execution outside the sandbox because its user cannot load the SWC native binding from the existing cache. Request that execution up front; if unavailable, report the tests as blocked rather than changing dependencies or test configuration.
- Review the final files and diff against the request, not just successful test output.
- Run `git diff --check` and inspect `git status --short` before handoff.
- Report failed, skipped, or blocked validation accurately; do not fix unrelated issues silently.

## Git and handoff
- The user controls repository state changes; do not run Git commands that modify the working tree, staging, branches, tags, commits, history, or remote repositories without explicit user authorization. Read-only Git inspection commands are allowed.
- Do not create, switch, rename, or delete branches on your own initiative.
- Use Conventional Commits when suggesting a commit message.
- Report changes, key decisions, files affected, checks and results, and remaining limitations.
- When TDD applies, report the observed RED result and subsequent GREEN result.
- Confirm whether a commit was made.
