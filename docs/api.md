# API

NestJS controllers handle HTTP requests, pipes validate inputs and services enforce business rules through Prisma. Business paths below are direct API paths; see [proxy routing](deployment.md#routing-and-portable-images) for production paths. `GET /` is public and returns a health response. Errors use Nest HTTP exceptions; invalid input generally returns 400, a missing session 401 and a rejected origin 403. Creation normally returns 201, updates 200 and deletions 204.

## Authentication

Better Auth handles email/password sign-up, sign-in, session and sign-out under `/api/auth`. Cookies are HttpOnly and SameSite=Lax. `GET /me` returns `{ user }` for the current session. Clients include credentials. See [development configuration](development.md#environment-variables) for required origins and secrets.

## Authorization

Business operations require a session. The user ID comes from that session rather than the request body; services scope record access by owner. Missing and other users' records share a 404 response. The [architecture](architecture.md#integrity-and-concurrency) describes ownership and transaction boundaries.

## Opportunities

| Method and path | Contract |
| --- | --- |
| `POST /opportunities` | Create from `title`, optional `company` and `url`; returns the record. |
| `GET /opportunities` | Return an array ordered by `createdAt`, then `id`, descending; query parameters are rejected. |
| `PATCH /opportunities/:id` | Update at least one of `title`, `company`, `url` on an open record. |
| `PATCH /opportunities/:id/archive` | Archive with optional nullable `archiveReason`. |
| `PATCH /opportunities/:id/reopen` | Reopen and clear archive date and reason. |
| `DELETE /opportunities/:id` | Delete and return 204. |

Records expose `id`, `title`, `company`, `url`, `archivedAt`, `archiveReason`, `createdAt`, and `updatedAt`. Editing an archived record, archiving an archived record or reopening an open record returns 409. `title` is trimmed, required and at most 200 characters; `company` is nullable and at most 200 characters; `url` is nullable and must be an absolute HTTP(S) URL of at most 2048 characters. `archiveReason` is nullable and at most 500 characters. Optional blank strings become null.

## Applications

| Method and path | Contract |
| --- | --- |
| `POST /applications` | Create from `title`, optional `company`, `url`, `resumeId`, and required `appliedAt`, `timeZone`; returns the application. |
| `GET /applications` | List by `appliedAt`, `createdAt`, then `id`, descending; query parameters are rejected. |
| `GET /applications/:id` | Return one application. |
| `PATCH /applications/:id` | Edit at least one of `title`, `company`, `url`, `appliedAt`. |
| `DELETE /applications/:id` | Delete and return 204. |
| `PATCH /applications/:id/status` | Set `{ "status": "IN_PROGRESS" }` and return the application. |
| `POST /applications/:id/status/undo` | Undo the latest status change and return the application. |
| `GET /applications/:id/timeline` | Return the time zone and ordered application, status and note events. |
| `POST /applications/:id/notes`, `GET /applications/:id/notes` | Create a note or return `{ timeZone, notes }`. |
| `PATCH /applications/:id/notes/:noteId`, `DELETE /applications/:id/notes/:noteId` | Edit or delete a note; deletion returns 204. |
| `PATCH /applications/:id/resume` | Attach or detach a resume as described below. |

Application representations include `id`, `title`, `company`, `url`, `appliedAt`, `timeZone`, `status`, `resumeId`, `createdAt` and `updatedAt`. Job fields follow the opportunity limits. `appliedAt` is a valid `YYYY-MM-DD` date, no later than today in the supplied IANA time zone; the time zone cannot be edited. Creation starts at `AWAITING_RESPONSE`; valid statuses are listed in the [data model](architecture.md#domains-and-data-model). The current status cannot be selected again, and undo without a status change returns 400. Event dates cannot precede the application date; an edit cannot move that date after the earliest existing event. A backward database clock can cause 409 for event creation.

Notes accept exactly `{ "content": "..." }`, trimmed and nonempty, with at most 5000 characters. Note responses contain `id`, `applicationId`, `content`, `createdAt` and `updatedAt`. Timeline events include the applied date, status transitions and current notes ordered by sequence; editing or deleting a note changes the timeline. Body validators reject unexpected properties.

## Security

### Input safety

Text inputs and identifiers that reach PostgreSQL reject NUL with HTTP 400 without stripping it. Binary PDF bytes are preserved. Other input validation is described with each domain.

### Business-route CSRF policy

Business mutations require an `Origin` exactly matching a canonical HTTP(S) origin in `BETTER_AUTH_TRUSTED_ORIGINS`, including scheme and port. Missing, opaque, malformed or untrusted origins return 403. `Referer` and `Sec-Fetch-Site` cannot substitute for `Origin`; non-browser clients must send a trusted origin and a valid session. The guard applies to business routes regardless of request body type. Safe methods do not require Origin from this guard.

CORS separately controls browser access to responses and preflights using the trusted origins. Better Auth applies its own origin and CSRF checks to `/api/auth`; the business guard does not replace them. Origin checks do not authenticate non-browser clients or protect against stolen sessions.

## Resumes

| Method and path | Contract |
| --- | --- |
| `POST /resumes` | Upload one PDF and return metadata with 201. |
| `GET /resumes` | List metadata; query parameters are rejected. |
| `GET /resumes/:id` | Return metadata for one owned resume. |
| `GET /resumes/:id/download` | Return the original PDF bytes as an attachment. |
| `DELETE /resumes/:id` | Permanently delete it and return 204. |

Metadata contains exactly `id`, `fileName`, `fileSize` (bytes), and `createdAt` (ISO timestamp). Listing orders by `createdAt DESC, id DESC`.

Upload one file in the `file` field using `multipart/form-data`. Additional files, unexpected file fields, text fields, missing or empty files, and content that fails basic PDF structural screening return 400. The size limit is 5 MB (5,000,000 bytes), inclusive; larger files return 413.

Names and contents may be duplicated. Original UTF-8 names are preserved and remain untrusted data. There is no update or replacement endpoint. See [persistence and concurrency](architecture.md#integrity-and-concurrency).

### Application resume association

An application may reference one resume, and a resume can be reused. On [application creation](#applications), omitting `resumeId` or passing `null` leaves it unlinked; a non-empty ID identifies an owned resume. Application representations contain `resumeId` (or null), never the resume object or its binary content.

`PATCH /applications/:id/resume` requires `Content-Type: application/json` and a JSON object containing exactly the `resumeId` property:

```json
{ "resumeId": "resume-id" }
```

Use `{ "resumeId": null }` to detach. Missing properties, additional properties, invalid bodies, non-JSON requests, incompatible types and blank identifiers return 400. String identifiers are trimmed. The application and supplied resume must belong to the session user; see [authorization](#authorization). Success returns 200 with the updated application. Association, replacement and detachment are permitted in every application status. Assigning the same resume again or detaching an already unlinked application returns 200 without updating `updatedAt`; effective endpoint changes update `updatedAt`. No association operation writes timeline events or changes event sequence counters.

The generic `PATCH /applications/:id` rejects `resumeId`. Application endpoints accept JSON, not multipart uploads. Upload through `POST /resumes` first, then send the returned ID to application creation or the dedicated association endpoint.

Deleting a resume unlinks associated applications without deleting them, changing their timestamps or writing timeline events. Deleting an application leaves its resume intact.

A concurrent deletion can unlink a resume after a successful association response; linking a resume already deleted returns 404.

### PDF screening

Uploads are screened for a supported PDF header, final markers and an in-range cross-reference location. This is a basic structural check, not comprehensive validation, rendering, sanitization or malware scanning. Invalid or unreadable documents can pass, and some files that PDF readers repair may be rejected. Accepted bytes are stored unchanged.

### Downloads

Downloads use `Content-Type: application/pdf`, the actual binary length as `Content-Length`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`. `Content-Disposition` uses attachment mode, a safe ASCII fallback (`resume.pdf`), and the original name encoded in UTF-8 `filename*`. Control characters are replaced only in the download header; stored metadata is preserved. Quotes, separators and non-ASCII characters cannot introduce response headers. Files are returned through Nest's binary `StreamableFile`, without temporary files or Base64 conversion.

For test setup see [development](development.md#integration-tests).
