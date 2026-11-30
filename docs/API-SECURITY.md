# API input security

Cycle 8.2.1 addresses NX81-01 (NUL input) and NX81-P01 (business-route CSRF).

## NUL input boundaries

PostgreSQL text columns and text query parameters cannot contain U+0000. String type, length, trimming and URL parsing alone did not reject it before database access.

The shared NUL validator rejects the original text with HTTP 400 without stripping or replacing characters. Existing normalization, length, type and optional-field rules still apply. Other Unicode characters are unaffected.

| Boundary | Inputs | Validation |
| --- | --- | --- |
| Opportunity and application creation/update | `title`, optional `company`, optional `url` | Shared job field parsers |
| Opportunity archiving | Optional `archiveReason` | Archive input pipe |
| Application note creation/update | `content` | Note input pipe |
| Application creation/resume association | Optional/nullable `resumeId` | Shared resume ID parser |
| Business route parameters | Opportunity, application, note and resume IDs, including reads/downloads | `NoNulPipe` on every parameter |
| Resume upload | Original filename | PDF input pipe; malformed multipart filenames can also be rejected by the multipart parser |
| Application dates, time zone and status | `appliedAt`, `timeZone`, `status` | Existing strict date, IANA zone and enum validation already returns 400 for NUL |
| Enabled default authentication endpoints | `name`, `image`, `email`, `token`, `accountId`, `userId`, `providerId` in body, query or route parameters | Better Auth before hook, using its native HTTP 400 error |

Business list endpoints reject query parameters. Database IDs, event metadata and ownership IDs are generated internally or come from the authenticated session. HTTP parsing rejects literal NUL in header values. Passwords are hashed by Better Auth, so the text-column validation does not change their character policy. Binary PDF content may contain NUL and is preserved byte for byte.

## Business-route CSRF policy

`BusinessOriginGuard` applies to the opportunities, applications and resumes controllers. For POST, PUT, PATCH and DELETE, a request must supply an `Origin` exactly equal to an entry in `BETTER_AUTH_TRUSTED_ORIGINS`. That configuration already requires canonical, explicit HTTP(S) origins and forbids wildcards.

Exact membership checks the protocol, hostname and port together. Untrusted, malformed, opaque (`Origin: null`), empty and absent origins return HTTP 403 for authenticated business mutations. Paths, credentials, query strings, fragments and multiple-origin values are not accepted as origins. No origin normalization or substring matching occurs at the request boundary.

The approved policy requires Origin even when Referer or Sec-Fetch-Site is supplied. Neither substitutes for the configured origin check. Postman and other non-browser clients must explicitly send a configured Origin alongside their existing authentication cookie. For example, in the local environment configured for the frontend:

```http
Origin: http://localhost:5173
```

Origin is a browser CSRF boundary, not authentication: non-browser clients can set it themselves and still need a valid session and resource authorization. There are no development or test bypasses, CSRF tokens or new dependencies.

The controller guard runs before business handlers and before upload interceptors. It applies independently of whether the body is JSON, URL-encoded or multipart. Better Auth's session guard and service ownership checks remain in place. Its own `/api/auth` routes retain their native origin and CSRF checks; the business guard is not attached to them. The authentication NUL hook only validates inputs and does not replace those checks.

GET, HEAD and OPTIONS do not require Origin from the business guard. CORS still controls browser access to responses and preflights, independently of CSRF. `AppModule` configures credentialed CORS from the same trusted origins, advertising GET, HEAD, POST, PUT, PATCH, DELETE and OPTIONS. The adapter's narrower automatic CORS setup is disabled to prevent duplicate policies. Both the real bootstrap and integration tests use this module configuration.

## Verification and remaining boundaries

The input security integration suite uses the real Nest application, Better Auth cookies and PostgreSQL. It checks every current business mutation for untrusted and missing Origin, text and route NUL rejection, URL-encoded and multipart requests, Unicode preservation, binary PDF preservation, preflights and unchanged business-table snapshots after rejected requests. Existing integration tests send explicit trusted Origin for legitimate mutations and continue to check authentication, resource isolation and domain validation.

Manual validation remains with the user: frontend session/login/logout, opportunity and application mutations, note/archive flows, resume upload/download/deletion, deployment origins and proxy behavior, and Postman requests with and without the required header. No browser or visual automation is part of this change.

Trusted-origin configuration and frontend-origin security remain operational responsibilities. Origin checking does not protect against script execution in a trusted frontend, stolen credentials or a non-browser caller holding a valid session. PDF structural screening and the existing file size limit are unchanged.

## Cycle 8.2.1 file inventory

Created:

- `apps/api/src/common/no-nul.pipe.ts`
- `apps/api/src/common/input-boundary.spec.ts`
- `apps/api/src/common/business-origin.guard.ts`
- `apps/api/src/common/business-origin.guard.spec.ts`
- `apps/api/test/input-security.integration-spec.ts`
- `docs/API-SECURITY.md`

Modified:

- `apps/api/src/app.module.ts`
- `apps/api/src/main.ts`
- `apps/api/src/auth/auth.ts`
- `apps/api/src/common/job-fields.ts`
- `apps/api/src/opportunities/archive-opportunity.pipe.ts`
- `apps/api/src/opportunities/opportunities.controller.ts`
- `apps/api/src/applications/application-note.pipe.ts`
- `apps/api/src/applications/application-resume.pipe.ts`
- `apps/api/src/applications/applications.controller.ts`
- `apps/api/src/resumes/pdf-file.pipe.ts`
- `apps/api/src/resumes/resumes.controller.ts`
- `apps/api/test/opportunities.integration-spec.ts`
- `apps/api/test/applications.integration-spec.ts`
- `apps/api/test/application-notes.integration-spec.ts`
- `apps/api/test/application-timeline.integration-spec.ts`
- `apps/api/test/application-resume.integration-spec.ts`
- `apps/api/test/resumes.integration-spec.ts`
- `apps/api/test/README.md`
