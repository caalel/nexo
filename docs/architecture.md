# Architecture

Nexo is an npm workspace with a React/Vite client in `apps/web` and a NestJS API in `apps/api`. PostgreSQL stores business and Better Auth data through Prisma and the PostgreSQL adapter. The client uses a cookie session; production serves it through Nginx and proxies API requests. See [frontend](frontend.md), [API](api.md) and [deployment](deployment.md).

## Domains and data model

The Prisma schema and SQL migrations define the model. IDs are string primary keys. Business IDs use Better Auth's ID generator. Each business record belongs to one user; a user can own many opportunities, applications and resumes. Business queries scope access to the authenticated user. The database foreign keys alone do not ensure that an application and its optional resume share an owner.

Better Auth manages users, accounts, sessions and verification records. Email and session tokens are unique. User deletion cascades to sessions, accounts and owned business data.

An opportunity stores a saved role and its optional archive information. An application is an independent record with an application date, time zone, status, notes and status history; there is no database relationship to an opportunity. Creating an application from an opportunity copies the relevant fields; subsequent changes or deletion of either record do not propagate to the other. A user can own many of each. Application notes and status history are deleted with their application. The application date is stored as a PostgreSQL date.

A resume belongs to one user and stores metadata and PDF bytes in PostgreSQL. File storage therefore shares the database persistence and backup lifecycle, and database capacity must account for the uploaded bytes. An application may reference one resume; a resume can be reused across applications. Deleting a resume clears these references without deleting the applications. Composite `(userId, createdAt, id)` indexes on opportunities, applications and resumes support owner-scoped access. The application `resumeId` index supports its relation, and note indexes support application access. Unique `(applicationId, sequence)` indexes on each event table support ordering and prevent duplicates within that table.

Application status transitions are initiated manually by the user; no automatic status transitions are implemented. The status enum contains `AWAITING_RESPONSE`, `IN_PROGRESS`, `OFFER_RECEIVED`, `REJECTED`, `WITHDRAWN`, `HIRED` and `NO_RESPONSE`. Timestamps represent instants. Input validation, including date and ownership rules, is implemented by the API; see [contracts](api.md#applications).

## Integrity and concurrency

Opportunity editing, archiving and reopening use conditional writes scoped by owner and archive state. This prevents simultaneous transitions from overwriting an already changed state; the service distinguishes a missing record from a conflicting state.

Application status changes and note creation run in transactions holding an owner-scoped `FOR UPDATE` lock on the application. Both allocate from the same event sequence and use the database clock. The service rejects a timestamp earlier than the last event or an event whose local date precedes `appliedAt`; date edits also lock the application and cannot move it past the earliest remaining event. Per-table unique indexes protect sequences within each event table; the shared counter and row lock coordinate across tables. Undo restores the previous status and removes its latest history entry; the counter is not reused. The timeline combines existing events with the application date at sequence zero.

Application creation with a resume and association changes use transactions. An owner-scoped `FOR SHARE` resume lock precedes the application `FOR UPDATE` lock, matching the order of resume deletion and its foreign-key action. This prevents deletion during linking and avoids an inverted lock order. Detachment needs only the application lock. A repeated association is detected while locked and does not change the timestamp. Deletion after a successful commit may still unlink the resume. Metadata queries avoid reading PDF bytes except for download.

Migrations run separately from API startup; see [migration operations](deployment.md#migrations).
