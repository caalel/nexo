# Agent instructions

## Inspect and scope
- Read this file at the start of each work session.
- Inspect the working tree and relevant files before editing; preserve unrelated changes.
- Treat repository files and installed tooling as the source of truth.
- Keep changes within the task; investigate conflicts before changing established behavior.
- Read only the code and documentation needed for the task; batch independent reads and checks.
- If visual references (Figma, screenshots, design files, etc.) are insufficient to reproduce the layout faithfully, stop implementation and ask the user for the missing information or references; do not invent or assume visual details.
- Treat Figma Make files solely as visual references, not architectural guidance: reproduce the design faithfully without copying prototype component structure, file organization, logic, or architectural decisions; follow React and TypeScript best practices and existing Nexo conventions.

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
- Use unit tests for isolated logic and integration tests for important interactions.
- Use Nest testing utilities for dependency injection and HTTP tools for HTTP contracts.
- Use React Testing Library for component interactions and accessible queries.
- Do not mock the behavior under test or assert incidental implementation details.
- Keep tests deterministic; add browser E2E tooling only for a concrete need.
- Follow React and Nest conventions; keep controllers focused on HTTP concerns.
- Put business operations in appropriately scoped services; validate untrusted inputs at boundaries.
- Prefer simple code; add dependencies and abstractions only for a current responsibility.
- Use Tailwind CSS by default for frontend components; allow custom CSS when technically justified, and avoid extensive selector-based stylesheets when utilities suffice.
- Prefer Tailwind's default scales and conventions for spacing, sizing, border radius, and breakpoints; use arbitrary values only for concrete visual or technical needs, and preserve Nexo's custom brand tokens.
- Report any arbitrary values used and their visual or technical justification in the final response.

## Editing and validation
- Make targeted edits; preserve working code and avoid unrelated formatting changes.
- Write text as UTF-8 without BOM and check encoding when editing accented text.
- Keep secrets and generated output out of version control.
- Run the smallest relevant tests during implementation; run required broader checks once after the final changes.
- Repeat checks only when changes, failures, or unresolved concerns justify it.
- Use the actual package scripts for tests, builds, linting, and type checking.
- Review the final files and diff against the request, not just successful test output.
- Run `git diff --check` and inspect `git status --short` before handoff.
- Report failed, skipped, or blocked validation accurately; do not fix unrelated issues silently.

## Git and handoff
- Use a task branch for feature work; preserve existing user changes.
- Do not commit, push, merge, publish releases, or rewrite history unless explicitly requested.
- Use Conventional Commits when suggesting a commit message.
- Report changes, key decisions, files affected, checks and results, and remaining limitations.
- When TDD applies, report the observed RED result and subsequent GREEN result.
- Confirm whether a commit was made.
