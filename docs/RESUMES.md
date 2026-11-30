# Resume library API

This is temporary API documentation. It will be consolidated into the definitive API documentation in a future cycle.

All `/resumes` routes and application resume association operations require the existing Better Auth session cookie. The owner is always taken from the authenticated session. Upload and association are separate requests; there is no frontend functionality in this cycle.

| Method | Path | Success |
| --- | --- | --- |
| POST | `/resumes` | 201, created metadata |
| GET | `/resumes` | 200, metadata array, possibly empty |
| GET | `/resumes/:id` | 200, metadata |
| GET | `/resumes/:id/download` | 200, original PDF bytes |
| DELETE | `/resumes/:id` | 204, empty body, permanent deletion |

Metadata contains exactly `id`, `fileName`, `fileSize` (bytes), and `createdAt` (ISO timestamp). Listing orders by `createdAt DESC, id DESC`. Prisma explicitly selects metadata fields for creation, listing and retrieval; only downloading selects `content`. Deletion does not fetch the record.

Upload one file in the `file` field using `multipart/form-data`. Additional files, unexpected file fields, text fields, missing or empty files, and content that fails basic PDF structural screening return 400. A structural screening failure uses the message `File does not pass basic PDF structural screening`. Listing does not accept query parameters. The size limit is 5 MB (5,000,000 bytes), inclusive; larger files return 413. Authentication failures return 401. Metadata, download and deletion return the same 404 for missing records and records owned by another user. Errors use the standard Nest HTTP exception format.

## Persistence and ownership

The `Resume` Prisma model maps to `resume`, uses the existing Better Auth ID generator, and stores `content` as Prisma `Bytes` / PostgreSQL `BYTEA`. Its composite index is `(userId, createdAt, id)`. The user foreign key has `ON DELETE CASCADE` and `ON UPDATE CASCADE`, matching existing ownership conventions. Apply migrations to the target database using the existing Prisma migration deployment process; integration tests apply them only to the dedicated test database.

Names and contents may be duplicated. Uploaded names are preserved, including UTF-8 characters; multipart header parameters default to UTF-8, and path stripping is disabled to avoid altering client-supplied names. Names remain untrusted data. There is no update or replacement endpoint. All reads and deletions constrain both the record ID and the session user ID in PostgreSQL. Deleting an owner cascades to their resumes.

## Application resume association

An application has an optional `resumeId`; one resume can be reused by multiple applications. Application representations returned by creation, listing, detail, generic editing, status changes, undo and resume association include `resumeId`, using `null` when unlinked. They never include the resume object or its binary content. Timeline and note responses retain their existing contracts.

`POST /applications` accepts an optional `resumeId` alongside the existing fields (`title`, `company`, `url`, `appliedAt`, `timeZone`). Omission or explicit `null` creates an unlinked application. A non-empty string identifies a resume belonging to the authenticated user. Success remains 201 with the application representation, preserving compatibility with clients that omit this field.

`PATCH /applications/:id/resume` requires `Content-Type: application/json` and a JSON object containing exactly the `resumeId` property:

```json
{ "resumeId": "resume-id" }
```

Use `{ "resumeId": null }` to detach. Missing properties, additional properties, invalid bodies, non-JSON requests, incompatible types and blank identifiers return 400. String identifiers are trimmed. Both the application and the supplied resume must belong to the session user; missing or foreign records return 404. Authentication failures return 401. Success returns 200 with the updated application. Association, replacement and detachment are permitted in every application status. Assigning the same resume again or detaching an already unlinked application returns 200 without updating `updatedAt`; effective endpoint changes update `updatedAt`. No association operation writes timeline events or changes event sequence counters.

The generic `PATCH /applications/:id` continues to reject `resumeId`. Application endpoints accept JSON, not multipart uploads. Upload through `POST /resumes` first, then send the returned ID to application creation or the dedicated association endpoint.

The association migration adds a nullable `application.resumeId`, an index on `resumeId`, and a foreign key with `ON DELETE SET NULL` / `ON UPDATE CASCADE`. Existing application records are preserved with `resumeId = null`. Deleting a resume automatically unlinks all associated applications in PostgreSQL without deleting them, updating their `updatedAt`, or writing timeline events. The application does not manually update affected records. Deleting an application leaves its resume intact.

### Transactions and concurrent operations

Creation with a resume and the dedicated association endpoint use Prisma transactions. Before linking, a `SELECT ... WHERE id = ... AND userId = ... FOR SHARE` locks the owned resume without retrieving the PDF, preventing concurrent deletion or ownership changes until commit. Association then takes the existing application `FOR UPDATE` lock with both ID and owner predicates. The resume-before-application order matches resume deletion and its referential action, avoiding an inverted lock order. Detachment only needs the application lock. The current association is compared while holding that lock, so repeated concurrent requests do not cause timestamp updates.

If deletion commits before the resume lock is acquired, association or creation returns 404. If linking acquires the resume lock first, deletion waits for the transaction to commit, then PostgreSQL applies `SetNull`. A successful association response describes the committed operation; a subsequent concurrent deletion may already have unlinked it by the time the client reads the response. No preflight ownership check outside the transaction is relied upon for integrity. Resume ownership has no mutation endpoint.

## Upload processing and basic PDF structural screening

Nest's `FileInterceptor` uses the installed Multer memory storage default, without a filesystem destination. Multipart limits restrict uploads to one file, no text fields and at most 5 MB (5,000,000 bytes) of file content. Multer enforces the byte limit while reading the file stream and Nest maps its size error to 413. The installed Multer version treats the configured limit as inclusive. Rejected uploads are not persisted; oversized requests may be drained by the multipart middleware before sending the error, without buffering the remaining bytes. A second size check in the file pipe is defense in depth.

The pipe performs basic PDF structural screening on bytes rather than the extension or declared MIME type. It requires a PDF 1.0–1.7 or 2.0 header at byte zero, a final `startxref` / `%%EOF` sequence and an in-range cross-reference offset pointing to a table or cross-reference stream object. The final marker and referenced cross-reference prefix are inspected in bounded 4 KiB windows to keep structural scanning small. Content passing these checks can be uploaded under another extension or MIME type; merely naming arbitrary content `.pdf` does not make it acceptable.

Passing basic structural screening does not guarantee document integrity, readability, or absence of malicious content. These checks do not comprehensively validate a PDF, parse every object, render pages, or scan for malware. Deliberately crafted, unreadable, internally corrupt, or malicious documents may pass. Readers that repair damaged files may open files this API rejects, including files with leading junk, invalid offsets, nonstandard endings, or unusually large cross-reference dictionaries. Cross-reference streams are recognized without decompressing their contents. The API does not extract text, inspect active content, sanitize documents, or rewrite bytes.

## Downloads

Downloads use `Content-Type: application/pdf`, the actual binary length as `Content-Length`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`. `Content-Disposition` uses attachment mode, a safe ASCII fallback (`resume.pdf`), and the original name encoded in UTF-8 `filename*`. Control characters are replaced only in the download header; stored metadata is preserved. Quotes, separators and non-ASCII characters cannot introduce response headers. Files are returned through Nest's binary `StreamableFile`, without temporary files or Base64 conversion.

## Tests

Run `npm run test --workspace @nexo/api` and `npm run test:integration --workspace @nexo/api` from the repository root (`npm.cmd` on PowerShell when needed). The fixtures generate complete, byte-accurate PDFs, including a padded PDF exactly at the size boundary. Unit tests cover basic PDF structural screening, file presence and size limits, and Prisma field projections; PostgreSQL HTTP integration tests cover persistence, multipart limits, ownership, ordering, private download headers, exact binary round trips, deletion and user cascades. These tests do not establish comprehensive PDF validity or safety. See `apps/api/test/README.md` for the isolated database setup.
