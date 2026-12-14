# Backend security audit

**Scope:** MarketPulse backend security review for Task 45. The review examined the root `AGENTS.md`, backend implementation, API and architecture documentation, and the task history in `docs/IMPLEMENTATION_LOG.md`. No separate 84-task roadmap file was present. This report records the findings before remediation; verification status is updated below as fixes are tested.

## Findings

| # | Severity | Affected files | Finding and impact | Recommended remediation | Status |
|---|---|---|---|---|---|
| 1 | High | `backend/src/middleware/authMiddleware.js`; `backend/src/controllers/authController.js`; `backend/src/controllers/userController.js` | HTTP authentication trusted the JWT's one-day-old `role` claim without checking the current User record. A demoted or deleted account could continue to use an old token with its former access until expiry. | Load the current User for every authenticated request, verify the token version and current role, and reject deleted or changed accounts. Increment the token version after password/role changes and disconnect that user's active sockets. | Fixed; focused integration tests passed |
| 2 | Medium | `backend/src/controllers/trackingController.js`; `backend/src/routes/trackingRoutes.js`; `backend/src/validation/requestSchemas.js` | The public tracking API accepted caller-supplied Company and Campaign IDs. A caller could fabricate Company-associated events, alter intent scores, and inject false campaign attribution. CORS does not authenticate non-browser requests. | Keep public tracking anonymous and visitor-only; reject public Company/Campaign attribution. Retain the authenticated Activity API for trusted CRM-associated events and rate-limit public ingestion. | Fixed; visitor-only and rate-limit tests passed |
| 3 | Low (hardening gap) | `backend/src/app.js`; `backend/src/server.js` | The Express app did not set baseline browser security headers. No direct exploit was confirmed; the effect depends on deployment/browser exposure. | Add safe headers for the JSON API and HSTS only when the request is served over TLS. Ensure a TLS-terminating proxy sets HSTS when Express cannot observe TLS. | Baseline headers fixed and tested; deployed TLS/proxy HSTS remains deployment-dependent |
| 4 | Low (hardening gap) | `backend/src/routes/authRoutes.js`; `backend/src/controllers/authController.js` | Login had no application-level request throttling, so repeated credential guesses were not slowed by the app. No successful attack was demonstrated. | Add a bounded per-client login rate limit and return HTTP `429` with `Retry-After`. Use a shared store if the backend is deployed across multiple instances. | Fixed; focused integration tests passed; limiter is process-local |

## Areas reviewed with no confirmed finding

- Passwords use bcrypt with 12 rounds, a 72 UTF-8 byte limit, and generic invalid-credential responses. Password hashes are excluded from normal User selections and safe API responses.
- Role middleware is applied before protected controllers. Public registration fixes the role to `sales_representative`; request validation rejects unexpected and protected fields.
- Company, Contact, Lead, Activity, Campaign, Task, and Notification APIs use allowlisted fields and existing role/ownership policies. Task records are scoped by creator/assignee and notifications by recipient.
- MongoDB filters are built from validated values and allowlisted fields. Company search escapes regular-expression input.
- Tracking CORS and Socket.IO CORS use explicit origin rules. Socket.IO verifies JWTs and emits notifications only to recipient-specific rooms.
- Centralized production errors suppress stack traces, causes, and sensitive configuration. No confirmed API response or log exposed passwords, JWTs, `MONGO_URI`, or `JWT_SECRET`.
- `.env` is ignored by the root `.gitignore`; `.env.example` contains placeholders only. The actual configured secret value was not read.

## Verification and limitations

The focused Task 45 test suite ran against an isolated temporary MongoDB database and passed **3 tests, 0 failures, 0 skipped**. It verified stale HTTP and Socket.IO credentials after role/password changes and account deletion, socket disconnect calls, login and tracking throttling, visitor-only tracking with no Company score change, and baseline response headers. A JavaScript syntax check over `backend/src/` and `backend/tests/` and a `backend/package.json` parse check also passed. Test fixture cleanup drops only its generated isolated database.

The audit and tests do not verify deployed proxy/TLS settings, production environment permissions, or a distributed rate-limit store. HSTS depends on Express observing TLS or the proxy setting the header. Rate limits are process-local and are not a shared abuse-control system across multiple backend instances. Anonymous tracking can still be abused to submit visitor events within its configured limit. Socket disconnect verification uses a fake Socket.IO server; it does not constitute a real network-client integration test. The repository has no separate 84-task roadmap file; `docs/IMPLEMENTATION_LOG.md` records Tasks 1–45.
