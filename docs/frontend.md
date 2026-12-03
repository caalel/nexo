# Frontend architecture

Nexo uses React, TypeScript and Vite. Unknown routes render a localized fallback.

Features under `apps/web/src/features` own their screens, request functions and interaction state. Shared controls live in `components`, navigation and the authenticated shell in `layouts`, and API and authentication helpers in `lib`.

## State, session and request lifecycle

Feature screens own their form drafts, loaded records, filters, pending states and errors with React hooks; there is no global business-state store. React Router separates login and sign-up from the session-protected dashboard, opportunities, applications and resume library. Better Auth's `useSession` drives the route gate: it renders a loading state while pending, redirects according to session presence and keys the outlet by user and session to clear private drafts on a session change. Application details also remount when the record changes. The server remains the authorization boundary.

Feature API clients map responses or errors to their screens. Loading, empty, missing and failure states are rendered explicitly; relevant failures offer retry, and forms retain feedback and drafts for correction. Pending flags and synchronous refs prevent repeated submissions. Detail-page mutations coordinate through a shared operation guard and refresh the history after changes.

Effects that load records use `AbortController` and clean up on unmount or dependency changes; handlers ignore aborted results. The resume selector additionally identifies its active list request and tracks completed uploads by version so an older list snapshot cannot hide a newly uploaded resume. Cancellation prevents stale UI updates; it does not guarantee that a request already received by the server was rolled back. Creating an application and uploading a resume are separate operations, and a selected resume can be reused.

A successful upload is a separate operation and remains in the resume library if subsequent application creation or association fails. The dialog displays an error and keeps the draft or selection for retry; it does not delete the uploaded file. On an API mutation error, the selector reloads the library and clears the selection if the resume is no longer available. For association failures, the dialog also refreshes the application to detect deletion or changes. Network failures still leave feedback for retry; cancellation cannot guarantee that the server did not complete the request.

## API integration

Business clients use `apiURL` and send credentials. In development `VITE_API_URL` selects the API origin. Without it, clients use the current origin with the `/api` prefix; Better Auth uses the absolute current origin and its `/api/auth` path. See [deployment routing](deployment.md#routing-and-portable-images) and the [API contracts](api.md).

## Internationalization

i18next and react-i18next load `pt-BR` and `en` resources from `locales`. Detection checks `nexo.language` in local storage and then browser preferences, normalizes Portuguese and English regional variants, and falls back to `pt-BR`. Explicit changes persist the choice and update the document language. Keep translations and accessible names aligned across languages.

Use translation keys rather than concatenated translated sentences. The language selector uses language autonyms and `PT`/`EN` identifiers; preserve accessible names and selection feedback.

Use locale-aware date presentation and allow translated text to expand without truncation.

## Visual identity

Nexo uses a warm, restrained editorial identity: cream backgrounds, beige navigation, terracotta actions and quiet surfaces. Semantic color tokens in `apps/web/src/index.css` are the source of truth for text, surfaces, actions, feedback and focus. The system font stacks use Georgia for display text, Arial for interface text and Courier New for suitable technical values. The `nexo.` wordmark uses the display font with accent-colored characters.

| CSS token | Value | Responsibility |
| --- | --- | --- |
| `--color-nexo-bg` | `#F7F3EA` | Page background |
| `--color-nexo-sidebar` | `#EBE3D5` | Navigation surfaces |
| `--color-nexo-surface` | `#FCF9F2` | Content and controls |
| `--color-nexo-surface-muted` | `#F0EADF` | Muted surfaces |
| `--color-nexo-text` | `#1F1B16` | Primary text |
| `--color-nexo-muted` | `#6D6256` | Secondary text |
| `--color-nexo-inactive` | `#797266` | Inactive status text |
| `--color-nexo-accent` | `#D4553A` | Brand accent |
| `--color-nexo-action` | `#AD402B` | Primary actions |
| `--color-nexo-action-hover` | `#963624` | Action hover |
| `--color-nexo-action-active` | `#7E2D1F` | Action pressed |
| `--color-nexo-on-action` | `#FCF9F2` | Content on actions |
| `--color-nexo-border` | `#DED5C6` | Structural borders |
| `--color-nexo-border-control` | `#8A7A68` | Control boundaries |
| `--color-nexo-border-hover` | `#6E5D4D` | Control boundary hover |
| `--color-nexo-focus` | `#AD402B` | Focus indicators |
| `--color-nexo-success` | `#4A6B2F` | Positive feedback |
| `--color-nexo-success-soft` | `#E8EDDD` | Positive surface |
| `--color-nexo-error` | `#A83232` | Errors and destructive actions |
| `--color-nexo-error-hover` | `#8E2929` | Destructive hover |
| `--color-nexo-error-soft` | `#F7E7E3` | Error surface |
| `--color-nexo-warning` | `#7A551C` | Caution text and icons |
| `--color-nexo-warning-soft` | `#F4EBD7` | Caution surface |
| `--color-nexo-overlay` | `rgb(31 27 22 / 40%)` | Modal backdrop |
| `--font-sans` | `Arial, Helvetica, sans-serif` | Interface text |
| `--font-display` | `Georgia, "Times New Roman", serif` | Editorial display text |
| `--font-mono` | `"Courier New", Courier, monospace` | Technical values and dates |
