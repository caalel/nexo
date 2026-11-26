# Resume library API

This is temporary API documentation. It will be consolidated into the definitive API documentation in a future cycle.

All `/resumes` routes require the existing Better Auth session cookie. The owner is always taken from the authenticated session. There is no application relationship or frontend functionality.

| Method | Path | Success |
| --- | --- | --- |
| POST | `/resumes` | 201, created metadata |
| GET | `/resumes` | 200, metadata array, possibly empty |
| GET | `/resumes/:id` | 200, metadata |
| GET | `/resumes/:id/download` | 200, original PDF bytes |
| DELETE | `/resumes/:id` | 204, empty body, permanent deletion |

Metadata contains exactly `id`, `fileName`, `fileSize` (bytes), and `createdAt` (ISO timestamp). Listing orders by `createdAt DESC, id DESC`. Prisma explicitly selects metadata fields for creation, listing and retrieval; only downloading selects `content`. Deletion does not fetch the record.

Upload one file in the `file` field using `multipart/form-data`. Additional files, unexpected file fields, text fields, missing or empty files, and content that fails basic PDF structural screening return 400. A structural screening failure uses the message `File does not pass basic PDF structural screening`. Listing does not accept query parameters. The size limit is 5 MiB (5,242,880 bytes), inclusive; larger files return 413. Authentication failures return 401. Metadata, download and deletion return the same 404 for missing records and records owned by another user. Errors use the standard Nest HTTP exception format.

## Persistence and ownership

The `Resume` Prisma model maps to `resume`, uses the existing Better Auth ID generator, and stores `content` as Prisma `Bytes` / PostgreSQL `BYTEA`. Its composite index is `(userId, createdAt, id)`. The user foreign key has `ON DELETE CASCADE` and `ON UPDATE CASCADE`, matching existing ownership conventions. The migration only creates this table, index and foreign key. Apply it to the target database using the existing Prisma migration deployment process; integration tests apply it only to the dedicated test database.

Names and contents may be duplicated. Uploaded names are preserved, including UTF-8 characters; multipart header parameters default to UTF-8, and path stripping is disabled to avoid altering client-supplied names. Names remain untrusted data. There is no update or replacement endpoint. All reads and deletions constrain both the record ID and the session user ID in PostgreSQL. Deleting an owner cascades to their resumes.

## Upload processing and basic PDF structural screening

Nest's `FileInterceptor` uses the installed Multer memory storage default, without a filesystem destination. Multipart limits restrict uploads to one file, no text fields and at most 5 MiB of file content. Multer enforces the byte limit while reading the file stream and Nest maps its size error to 413. The installed Multer version treats the configured limit as inclusive. Rejected uploads are not persisted; oversized requests may be drained by the multipart middleware before sending the error, without buffering the remaining bytes. A second size check in the file pipe is defense in depth.

The pipe performs basic PDF structural screening on bytes rather than the extension or declared MIME type. It requires a PDF 1.0–1.7 or 2.0 header at byte zero, a final `startxref` / `%%EOF` sequence and an in-range cross-reference offset pointing to a table or cross-reference stream object. The final marker and referenced cross-reference prefix are inspected in bounded 4 KiB windows to keep structural scanning small. Content passing these checks can be uploaded under another extension or MIME type; merely naming arbitrary content `.pdf` does not make it acceptable.

Passing basic structural screening does not guarantee document integrity, readability, or absence of malicious content. These checks do not comprehensively validate a PDF, parse every object, render pages, or scan for malware. Deliberately crafted, unreadable, internally corrupt, or malicious documents may pass. Readers that repair damaged files may open files this API rejects, including files with leading junk, invalid offsets, nonstandard endings, or unusually large cross-reference dictionaries. Cross-reference streams are recognized without decompressing their contents. The API does not extract text, inspect active content, sanitize documents, or rewrite bytes.

## Downloads

Downloads use `Content-Type: application/pdf`, the actual binary length as `Content-Length`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`. `Content-Disposition` uses attachment mode, a safe ASCII fallback (`resume.pdf`), and the original name encoded in UTF-8 `filename*`. Control characters are replaced only in the download header; stored metadata is preserved. Quotes, separators and non-ASCII characters cannot introduce response headers. Files are returned through Nest's binary `StreamableFile`, without temporary files or Base64 conversion.

## Tests

Run `npm run test --workspace @nexo/api` and `npm run test:integration --workspace @nexo/api` from the repository root (`npm.cmd` on PowerShell when needed). The fixtures generate complete, byte-accurate PDFs, including a padded PDF exactly at the size boundary. Unit tests cover basic PDF structural screening, file presence and size limits, and Prisma field projections; PostgreSQL HTTP integration tests cover persistence, multipart limits, ownership, ordering, private download headers, exact binary round trips, deletion and user cascades. These tests do not establish comprehensive PDF validity or safety. See `apps/api/test/README.md` for the isolated database setup.
