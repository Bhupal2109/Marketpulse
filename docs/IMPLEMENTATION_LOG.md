# Implementation log

## Task 1 – Project structure and initialization

- Created independent React/Vite applications for the CRM and demo website.
- Created the Express backend with separate application configuration and server startup files.
- Added the initial `/api/health` endpoint.
- Added repository setup guidance, agent rules, architecture and decision notes, and initial testing documentation.
- No database, authentication, CRM modules, tracking, scoring, campaigns, or analytics were implemented.

## Task 2 – MongoDB database connection

- Added Mongoose and dotenv to the backend dependencies.
- Added reusable `connectDB()` in `backend/src/config/db.js`, using `MONGO_URI` and clear missing URI/connection error messages.
- Updated server startup to load the root `.env`, connect to MongoDB before listening, and exit if startup fails.
- Added the `MONGO_URI` placeholder to `.env.example` and updated setup, architecture, learning, and testing documentation.
- No models, authentication, or API modules were added.

## Local MongoDB setup – in progress

- Inspected the development Mac: macOS 27.2.1, Apple Silicon (`arm64`). Homebrew, `mongod`, and `mongosh` were not found; no MongoDB installer receipts or process were found.
- The official Homebrew installer was attempted with the user's approval, but the session could not provide the administrator password required to write to `/opt/homebrew`. The installer exited before installing Homebrew; no MongoDB packages or services were changed.
- Created the previously absent root `.env` with the requested local URI, port, and environment mode, without replacing any existing values. `.env` remains ignored.
- Added official macOS installation and verification instructions. MongoDB and backend connection verification remain pending Homebrew installation.

## Task 3 – User Mongoose model

- Added `backend/src/models/User.js` with required name, email, password, and role fields; validation; email normalization and uniqueness; timestamps; and password exclusion by default.
- Documented the schema and its security boundary in the database design and learning notes.
- No accounts were created, no passwords were hashed, and no routes or authentication behavior were added.
- Schema validation checks were run in memory only; no MongoDB persistence was attempted.

## Task 4 – Password hashing utility

- Added `bcrypt` to the backend dependencies and created `backend/src/utils/password.js`.
- Exported async `hashPassword()` and `comparePassword()` functions using bcrypt with 12 salt rounds and clear input validation.
- Tested hashing and comparisons with temporary values; no password or hash was logged, stored in a file, or persisted to MongoDB.
- Did not modify the User model or add registration, login, authentication, or JWT functionality.

## Task 5 – User registration API

- Added `POST /api/auth/register` through a dedicated auth route and controller.
- Reused the existing User schema and bcrypt utility; validated request types, normalization, email, password length, and duplicate email.
- Registration ignores any submitted role and assigns `sales_representative`.
- The success response returns only `_id`, name, email, role, and timestamps. Validation errors, duplicate emails, and unexpected errors return HTTP 400, 409, and 500 respectively.
- Exercised the endpoint over HTTP against MongoDB with unique temporary test users; all test users were deleted and verified absent afterward.
- No login, JWT, or authentication middleware was added.

## Task 6 – User login API with JWT

- Added `jsonwebtoken` to the backend dependencies and mounted `POST /api/auth/login` on the existing auth router.
- Login normalizes email, explicitly selects the password hash, and reuses `comparePassword()`.
- Successful login returns a signed one-day JWT containing only `sub` and `role` application claims, plus safe user fields.
- Added a strong locally generated `JWT_SECRET` to root `.env` because it was absent; the value is not recorded here. Added only a placeholder variable to `.env.example`.
- Tested login and registration over HTTP against MongoDB with one temporary test user; the user was removed and confirmed absent afterward.
- No authentication middleware or protected routes were added.

## Task 7 – JWT authentication middleware

- Added `backend/src/middleware/authMiddleware.js`, which requires a Bearer Authorization header and verifies JWTs using `JWT_SECRET`.
- Valid object claims are attached to `request.user`, then Express `next()` is called. Verification errors return a generic 401; missing configuration or unexpected errors return a generic 500.
- No MongoDB lookup, role authorization, protected business route, or login/registration behavior change was added.
- Tested the middleware on a temporary Express app and confirmed registration/login regressions against MongoDB. Temporary user data was deleted and confirmed absent.

## Task 8 – Role-based authorization middleware

- Added `backend/src/middleware/roleMiddleware.js` with the reusable `authorizeRoles(...allowedRoles)` factory.
- The factory derives supported values from the existing User schema enum and rejects empty or unsupported configurations.
- The middleware reads only `request.user.role`, returns 401 when no authenticated user is attached, returns 403 when the role is missing or not allowed, and calls `next()` when allowed.
- Tested temporary route chains and registration/login regressions; the generated test account was removed and confirmed absent.
- No existing middleware, route, model, or authentication behavior was modified. No permanent protected route or role permissions were added.

## Task 9 – User management APIs

- Added admin-only list, get-by-ID, update, and delete endpoints under `/api/users` using the existing authentication and role middleware in that order.
- Responses include only safe user fields. Updates accept only name, email, and role; deletion blocks self-deletion and deletion of the last admin.
- Tested the endpoints against MongoDB with temporary fixture users, then deleted and verified those fixtures by ID.
- No existing user data, schema, frontend, or authentication configuration was changed.

## Task 10 – User profile API

- Added authenticated `GET /api/users/profile` and `PUT /api/users/profile` routes before the dynamic user-ID routes. Both use the existing `authMiddleware`; admin authorization is not required.
- Profile lookup uses only `req.user.sub`. The update accepts only `name` and `email`, normalizes them using the existing model conventions, and relies on model validation and the unique email index.
- Both endpoints return an allowlisted safe profile without a password or hash. Unsupported/empty updates return 400, missing accounts return 404, duplicate emails return 409, and unexpected errors use the existing generic 500 response.
- Verified both endpoints against local MongoDB with temporary users and JWTs. All 21 assertions passed; fixtures were removed and verified absent. No existing user record was changed.

## Task 11 – Password change API

- Added authenticated `PUT /api/users/change-password` using the existing auth middleware and `req.user.sub`; it does not require admin authorization.
- Validates all three non-empty password strings, rejects unsupported fields and mismatched confirmation, and enforces the User model minimum plus bcrypt's 72-byte limit without trimming password values.
- Explicitly selects the stored password, verifies the current password with `comparePassword()`, and stores only the hash produced by `hashPassword()`. The response is a simple success message and contains no password or hash.
- Ran local MongoDB and HTTP integration checks with temporary users: all 30 password-change assertions and six additional admin user-management regression assertions passed, including registration/login/profile checks and fixture cleanup. Existing user records were not modified.

## Task 12 – Demo account and seed data

- Added `backend/src/scripts/seed.js` and the `npm run seed` backend command. It seeds only the four fixed demo email addresses using the existing User model, connection utility, and bcrypt password utility.
- The script creates missing demo users and updates existing demo users' names, roles, and password when needed. It preserves unrelated accounts and always disconnects Mongoose in a `finally` block.
- Documented the shared demo password as local-development-only in the README and learning notes. No production credentials or environment values were added.
- Ran two actual local MongoDB seed passes, verified roles/hashes/password comparisons/query projection/no duplicates, compared unrelated-user snapshots, and checked registration/login regressions. A targeted update-path check also confirmed an altered demo account's name, role, and password are restored. A safe unreachable-local-port run verified the connection-failure cleanup path. All 35 assertions passed; temporary registration data was removed.

## Task 13 – Company Mongoose model

- Added `backend/src/models/Company.js` with required trimmed name, optional trimmed text fields, bounded `intentScore`, optional indexed User reference, and Mongoose timestamps.
- Recorded the Company field types and choices that were not specified by the existing database design in `docs/DATABASE_DESIGN.md` and `docs/decisions.md`.
- Ran isolated validation and schema checks without writing Company records to MongoDB; results are recorded in `docs/TESTING.md`.

## Task 14 – Company CRUD APIs

- Added authenticated Company create, list, get-by-ID, update, and delete endpoints under `/api/companies` with the requested role policy.
- Creation sets owner from the verified JWT subject. Updates accept only the six editable text fields; responses use an explicit allowlist. ObjectId and Mongoose validation errors return 400, missing records 404, role failures 403, and unexpected errors a generic 500.
- Tested the routes against local MongoDB with all four existing demo roles. All 62 HTTP assertions passed; temporary Company records and one registration regression user were removed, and pre-existing Company snapshots remained unchanged.
- Existing Company/User models and authentication/authorization middleware were not modified.

## Task 15 – Company list search and pagination

- Enhanced only `GET /api/companies` with escaped case-insensitive name search, exact trimmed industry/company-size filters, allowlisted sorting, and validated pagination with a maximum limit of 100.
- The response now contains a top-level `data` array and `pagination` metadata. Filtered totals use `countDocuments()` with the same filter as the paginated query.
- Verified the endpoint against local MongoDB with temporary Company records and all four demo roles. The corrected integration run passed 57 assertions, followed by a separate default-sort verification; all test records were removed and the pre-existing Company snapshot was unchanged.
- No Company CRUD behavior, model, schema, authentication middleware, authorization policy, or dependency was changed.

## Task 16 – Contact Mongoose model

- Added `backend/src/models/Contact.js` with required trimmed first and last names, normalized validated email, optional trimmed phone/job title, required indexed Company reference, optional indexed User owner reference, and timestamps.
- Contact email is intentionally not unique; one Company can have many Contact records.
- Ran syntax and isolated model validation checks without writing to MongoDB. Actual results are recorded in `docs/TESTING.md`.

## Task 17 – Contact CRUD APIs

- Added authenticated Contact create, list, get-by-ID, update, and delete APIs under `/api/contacts`, using the existing role middleware and the requested access matrix.
- Creation validates and normalizes Contact fields, verifies the Company exists, and assigns owner from the JWT subject. Updates allow only the documented editable fields and verify replacement Company references.
- Responses use explicit safe fields, with generic errors and the expected HTTP statuses.
- Ran live MongoDB HTTP integration tests with the four demo roles and temporary Companies, Contacts, and a registration regression user. All 74 assertions passed; generated records were removed and pre-existing Contact and Company snapshots remained unchanged.
- Existing schemas, Company APIs, and authentication/authorization middleware were not modified.

## Task 18 – Lead Mongoose model

- Added `backend/src/models/Lead.js` with required trimmed names/email, optional phone and notes, Company/Contact/User ObjectId references, source/stage enums and defaults, indexes, and timestamps.
- Lead email is not globally unique. References do not perform cross-document existence checks in the schema.
- Ran syntax and isolated model validation checks without MongoDB writes; actual results are recorded in `docs/TESTING.md`.

## Task 19 – Lead CRUD APIs

- Added authenticated Lead create, list, get-by-ID, update, and delete endpoints under `/api/leads` with the requested role matrix.
- Creation validates Company and optional Contact references, verifies Contact/Company association, assigns owner from the JWT subject, and returns safe fields. Updates validate changed references against the Lead's resulting Company and allow `contact: null` to clear the Contact.
- Ran live MongoDB HTTP integration checks with the four demo roles and temporary User, Company, Contact, and Lead records. All 88 assertions passed; temporary records were removed and existing Lead, Contact, and Company snapshots remained unchanged.
- Existing schemas, Contact/Company APIs, and authentication/authorization middleware were not modified.

## Task 20 – Lead assignment and stage management

- Added `PATCH /api/leads/:id/assign` for admins and sales managers. It accepts only an `owner` ID, verifies that the User exists and is a sales representative, and updates only the Lead owner.
- Added `PATCH /api/leads/:id/stage` for all four roles. It accepts only a stage from the existing Lead model enum and updates only that field.
- Both endpoints use the existing authentication and authorization middleware and return the existing safe Lead response shape. The User schema has no active/inactive field, so assignment eligibility is checked by role.
- Actual checks and outcomes are recorded in `docs/TESTING.md`.

## Task 21 – Activity Mongoose model

- Added `backend/src/models/Activity.js` with optional Company and visitor identifiers, required event/page/session fields, an event enum, occurrence time, flexible metadata, and Mongoose timestamps.
- A document validation hook requires at least one of `company` or `visitorId`; both may be provided.
- Added indexes for company, visitorId, eventType, sessionId, and occurredAt. Isolated validation results are recorded in `docs/TESTING.md`.

## Task 22 – Activities APIs

- Added authenticated Activity creation, filtered/paginated listing, and get-by-ID endpoints under `/api/activities`. Creation is limited to admins and sales managers; all four roles can read.
- Creation validates supported fields, event types, dates, and Company existence; responses use an explicit safe-field list. List queries apply MongoDB filters, count matching records, paginate, and sort by occurredAt descending.
- No Activity update/delete endpoint or public tracking endpoint was added. Live MongoDB/HTTP and regression test results are recorded in `docs/TESTING.md`.

## Task 23 – Public website tracking API

- Added unauthenticated `POST /api/tracking` separately from the protected Activity routes. It accepts only the supported event fields, verifies a supplied Company, uses the existing Activity event enum, and assigns `occurredAt` on the server.
- Added bounds for request body size, string lengths, and metadata size; rejects server-managed/unsupported fields and common sensitive metadata keys. No CORS middleware, dependencies, model changes, or frontend changes were introduced.
- Live MongoDB/HTTP results and cleanup checks are recorded in `docs/TESTING.md`.

## Task 24 – Demo website visitor tracking integration

- Added the demo site's reusable tracking service, browser-persistent visitor ID, session-scoped session ID, homepage event, and one repeat event for returning visitors per app initialization. The service is best-effort and sends no JWT.
- Added a route-specific CORS policy for the demo dev origins (`localhost:5174` and `127.0.0.1:5174`) and configured the demo app's tracking API URL through `VITE_TRACKING_API_URL` with the documented local backend default.
- The inspected demo app contains only the welcome homepage. It has no product/pricing/about routes, brochure download, or contact form, so corresponding frontend triggers were not invented. No frontend or backend features for those actions were added.
- Live HTTP/MongoDB and tracking-service behavior checks, skipped feature checks, and cleanup results are recorded in `docs/TESTING.md`.

## Task 25 – Intent scoring service

- Added the pure calculation module `backend/src/services/intentScoringService.js`, centralizing the six Activity event point values and implementing score calculation, classification, and an event count/points breakdown.
- The service caps final scores at 100, preserves the raw total, and rejects invalid input and unsupported event types. It does not import models or connect scoring to Company updates.
- Ran isolated assertion tests only; no database records or models were modified. Results are recorded in `docs/TESTING.md`.

## Task 26 – Automatic intent score updates

- Added `backend/src/services/intentUpdateService.js` to query saved Activities for a Company, reuse `calculateIntentScore()`, and persist the resulting final score.
- The public tracking controller invokes recalculation only after saving an Activity with a Company. Visitor-only events do not trigger a Company update.
- If Activity persistence succeeds but score recalculation/save fails, the Activity is retained and HTTP 201 reports the partial outcome with `data.intentScoreUpdate.status: "failed"`; no internal error is exposed. The normal success response remains unchanged.
- Live MongoDB/HTTP results, including a simulated Company score write failure, are recorded in `docs/TESTING.md`.

## Task 27 – High-intent Company detection

- Added `backend/src/services/highIntentService.js` with a centralized threshold of 70, a safe Company projection, descending intent-score ordering, and MongoDB-backed pagination/counting.
- Added authenticated `GET /api/companies/high-intent` before the dynamic Company ID route. It reuses the existing all-role Company read policy and list pagination rules.
- Live verification and the pagination-aware correction to one initial test assertion are recorded in `docs/TESTING.md`.

## Task 28 – Campaign Mongoose model

- Added `backend/src/models/Campaign.js` with the proposed campaign type/status enums, budget defaults and bounds, optional dates with date-order validation, and a required indexed User owner reference.
- Documented the finalized campaign enum and date behavior in `docs/decisions.md` and `docs/DATABASE_DESIGN.md`.
- Isolated model validation and compatibility test results are recorded in `docs/TESTING.md`.

## Task 29 – Campaign CRUD APIs

- Added authenticated Campaign create, paginated list, get-by-ID, update, and delete routes under `/api/campaigns`.
- Applied the requested role policy: admins and sales managers can create/delete; all four roles can read; admins, sales managers, and marketing managers can update. Authentication runs before authorization.
- Controllers use explicit safe fields, assign owner from the JWT subject, reject owner/internal/unknown input fields, validate pagination and date ranges, and return generic errors.
- Live local MongoDB/HTTP integration and regression results, including data cleanup and pre-existing record checks, are recorded in `docs/TESTING.md`.

## Task 30 – Campaign Account Targeting

- Added the `CampaignAccount` join model for the many-to-many Campaign–Company relationship, with authenticated `addedBy`, timestamps, a unique Campaign/Company compound index, and a Company lookup index.
- Added nested endpoints to batch-add targets idempotently, list safe Companies with pagination, and remove only a matching relationship. Batch IDs and Company existence are fully checked before writes.
- Applied the confirmed targeting-specific permissions: admins, sales managers, and marketing managers can add/view/remove; sales representatives can view only. Existing Campaign CRUD authorization remains unchanged.
- Live local MongoDB/HTTP test results, cleanup, and pre-existing data snapshots are recorded in `docs/TESTING.md`.

## Task 31 – Campaign Analytics and Attribution

- Added optional indexed Campaign references to Lead and Activity. Lead, Activity, and public tracking APIs accept explicit attribution and verify the Campaign exists; omitted references preserve backward-compatible unattributed records. Lead update accepts `campaign: null` to clear attribution.
- Added read-only `GET /api/campaigns/:id/analytics`. It counts CampaignAccount targets, explicitly campaign-attributed company Activities among current targets, explicitly attributed Leads, and converted attributed Leads; zero attributed Leads produce a zero conversion rate.
- Campaign analytics uses the existing all-role Campaign read policy. Campaign CRUD and Campaign Account Targeting authorization were preserved.
- Live regression, attribution, cleanup, and data snapshot results are recorded in `docs/TESTING.md`.

## Task 33 – Task Management APIs

- Added authenticated Task create, filtered/paginated list, get-by-ID, update, and delete endpoints under `/api/tasks`.
- Enforced the approved role and ownership matrix using `createdBy` and `assignedTo`; status-only updates use status permissions, while requests containing task details use detail permissions.
- Task creation derives `createdBy` from the JWT and verifies assigned User, Company, and Lead references. Responses use a safe allowlist and list visibility is scoped for marketing managers and sales representatives.
- Live API/regression and cleanup results are recorded in `docs/TESTING.md`.

## Task 32 – Task Mongoose Model

- Added `backend/src/models/Task.js` with required title, assignee, and creator; optional description, due date, Company, and Lead references; priority/status enums and defaults; and Mongoose timestamps.
- Added indexes for `assignedTo` and `status` to support common task queries. No controllers, routes, APIs, or dependencies were added.
- Isolated validation and model compatibility test results are recorded in `docs/TESTING.md`.

## Task 34 – Notification Mongoose Model

- Added `backend/src/models/Notification.js` with the specified recipient, type, title/message, related-record references, read-state fields, and timestamps.
- Added compound indexes for recipient notification feeds and recipient read-state filtering. The model does not generate notifications or automatically couple `isRead` and `readAt`.
- Isolated model validation and import test results are recorded in `docs/TESTING.md`.

## Task 35 – Notification APIs

- Added authenticated, ownership-scoped notification list, unread list, mark-one-read, mark-all-read, and delete endpoints under `/api/notifications`.
- Every query derives `recipient` from JWT `sub`, including for admins. Lists filter by read state when requested, paginate up to 100 records, and sort by creation time plus `_id` for stable ordering. Responses use an explicit safe notification field list.
- Marking one notification read is idempotent; mark-all only updates the caller's unread notifications. Live integration, regression, cleanup, and snapshot results are recorded in `docs/TESTING.md`.

## Task 36 – Notification real-time backend infrastructure

- Reused the existing Socket.IO server attachment in `backend/src/server.js` and `backend/src/config/socket.js`.
- Reused the existing JWT Socket.IO middleware and recipient-room notification service; no notification-generation triggers or frontend Socket.IO integration were added.
- Verified the server attaches Socket.IO to the same HTTP server as Express, authenticates sockets using the existing JWT secret and user `sub` claim, and isolates delivery through `user:<recipientId>` rooms.
- The reusable `emitNotificationToRecipient(notificationId)` service remains available for future notification producers. It reads the notification, emits `notification:new` with safe fields only, and reports whether a connected recipient room received the event.

## Task 37 – Dashboard Analytics APIs

- Added authenticated `GET /api/dashboard/summary` with total Company, Contact, and Lead counts; Lead counts by stage; high-intent Company count (`intentScore >= 70`); active Campaign count; and Task counts by status.
- Added a reusable analytics service using parallel MongoDB `countDocuments()` calls and grouped Lead/Task aggregation pipelines. The grouped response includes every schema enum with a zero count when no documents match.
- Applied existing read permissions: all four roles can read the CRM summary; Task counts for sales representatives and marketing managers are limited to Tasks they created or are assigned, while admins and sales managers see all Tasks.
- Extracted the existing Task visibility query into `backend/src/utils/taskVisibility.js` and reused it from the Task controller and dashboard service. The helper uses ObjectIds so both normal queries and aggregation pipelines apply the same visibility.
- No models, frontend components, filters, date ranges, dependencies, or unrelated API behavior were added or changed.
- Live integration and cleanup results are recorded in `docs/TESTING.md`.

## Task 38 – Lead Analytics

- Added authenticated `GET /api/leads/analytics` for total Leads, counts by existing stage and source enums, UTC daily creation counts, converted Lead count, and conversion rate.
- Added optional `startDate` and `endDate` filters applied consistently to all metrics using the Lead `createdAt` timestamp. Invalid, repeated, reversed, or unsupported query parameters return HTTP `400`.
- Reused the Lead schema for available groups; no priority metric was added because the existing Lead model has no priority field.
- All four existing Lead read roles may access the endpoint. No Lead model or unrelated API behavior was changed.
- Live integration and cleanup results are recorded in `docs/TESTING.md`.

## Task 39 – Company Analytics

- Added authenticated `GET /api/companies/analytics` for creation-filtered totals, industry and company-size groupings, UTC daily creation trend, current intent levels, and current high-intent count.
- Industry and `companySize` remain free-form strings; the analytics groups existing values without introducing enums or fields.
- Optional `startDate` and `endDate` filters apply to Company creation counts, industry/size groups, and trend. Current intent-level and high-intent metrics remain global and are not restricted by creation date.
- Shared the existing intent-score thresholds (`40`, `70`, `100`) with score classification and the high-intent query so analytics uses the approved boundaries.
- All four existing Company read roles can access the analytics. No Company model or unrelated API behavior was changed.
- Live integration and cleanup results are recorded in `docs/TESTING.md`.

## Task 40 – Campaign Performance Analytics

- Added authenticated `GET /api/campaigns/performance` for campaign totals/statuses, active count, total supported budget, and per-Campaign targeting, engagement, explicit Lead attribution, conversion, and comparison metrics.
- Added a reusable performance service using MongoDB aggregation lookups against CampaignAccount, Activity, and Lead. Engagement requires both matching Campaign and target Company references; Lead attribution requires an explicit Lead `campaign` reference.
- Refactored the Task 31 per-Campaign analytics controller to use the same service while preserving its existing endpoint and response contract.
- Campaign `budget` is summarized; no spending metrics were added because the schema has no spend field. All four existing Campaign read roles can access the new endpoint.
- No models, frontend components, dependencies, or unrelated API behavior were changed. Live integration and cleanup results are recorded in `docs/TESTING.md`.

## Task 41 – Sales Representative Performance Analytics

- Added authenticated `GET /api/sales-representatives/performance` for representative lists and per-user assigned Lead stage/conversion and assigned Task status/completion metrics.
- Added a reusable analytics service using grouped MongoDB aggregation pipelines for current assignments and UTC daily creation trends. Optional inclusive `startDate` and `endDate` filters apply only to trends; totals and breakdowns describe current assignments.
- Admins and sales managers can view team results; sales representatives can view only their own record; marketing managers are denied. Responses expose only representative IDs and names.
- Activity performance is omitted because Activity has no representative ownership field. No account-status filter is applied because User has no status field. Assignment attribution uses current Lead `owner` and Task `assignedTo`; no assignment history is available.
- No models, frontend components, dependencies, or unrelated API behavior were changed. Live integration and cleanup results are recorded in `docs/TESTING.md`.

## Task 42 – Role-Based Dashboard Data

- Extended authenticated `GET /api/dashboard/summary` to return role-specific summaries while retaining the Task 37 top-level fields for admins.
- Reused the Task 38 Lead, Task 39 Company, Task 40 Campaign, and Task 41 sales-representative analytics services. Team totals are combined from existing per-representative results; task visibility continues to use the shared Task API filter.
- Admins receive overall platform and detailed analytics; sales managers receive sales-representative team performance; sales representatives receive only their own performance and visible tasks; marketing managers receive Company, Campaign, and visible Task metrics.
- The role-specific response omits platform-wide metrics not needed by non-admin roles. No models, frontend components, dependencies, or unrelated APIs were changed. Live integration and cleanup results are recorded in `docs/TESTING.md`.

## Task 43 – Centralized Error Handling

- Added a reusable `ApplicationError` and centralized Express error middleware after all routes. It handles Mongoose validation, duplicate-key and cast errors; JWT authentication/expiration; malformed or oversized JSON bodies; explicit application errors; and unexpected failures.
- Refactored async controller catch paths and authentication/authorization middleware to forward normalized errors through Express 5's automatic async error propagation. Preserved existing domain error messages/statuses where practical and retained tracking parser messages.
- Production responses contain only the existing `{ status: "error", message }` envelope; development may include safe error-name/stack-frame diagnostics. Error causes and sensitive data are not returned. Headers-sent errors are delegated without a second response.
- No dependencies, models, frontend files, or business APIs were added. Live integration, regression, and cleanup results are recorded in `docs/TESTING.md`.

## Task 44 – Request Validation

- Added dependency-free reusable request-validation middleware and route schemas for authentication, user, Company, Contact, Lead, Activity, tracking, Campaign and target, Task, Notification, dashboard, and analytics endpoints. Schemas validate supported body fields, path IDs, query filters, types, lengths, formats, enums, numeric ranges, pagination, and date ranges.
- Enum rules are read from the existing Mongoose schemas. Strict request shapes reject unsupported or protected fields such as public registration roles, client-provided timestamps, and owner/creator fields outside the existing dedicated authorization flows. Existing role middleware remains before validation on protected routes.
- Validation failures use the Task 43 centralized error handler with HTTP `400` and safe field-path details. Existing controller checks remain in place for database references, authorization, and business rules; response structures for valid requests are unchanged.
- Added no dependencies and changed no models or frontend code. A local isolated MongoDB API test suite passed 99 counted endpoint/cleanup checks plus response-shape assertions; details and cleanup verification are recorded in `docs/TESTING.md`.

## Task 45 – Backend Security Review

- Audited authentication/JWT handling, password handling, role and ownership enforcement, request validation, MongoDB input handling, CORS, security headers, throttling, error disclosure, Socket.IO identity/room handling, environment-secret practices, and public tracking. Findings and verification status are recorded in `docs/SECURITY_AUDIT.md`.
- Fixed stale JWT authorization by checking the current User, role, and hidden `tokenVersion` on HTTP and Socket.IO authentication. Password/role changes increment the version; credential changes and account deletion disconnect active sockets. Deleted accounts and stale credentials are rejected.
- Restricted unauthenticated website tracking to visitor-only events; Company/Campaign claims are rejected and public events no longer update intent scores. Added bounded per-IP login and tracking throttles and baseline HTTP security headers.
- Added focused security tests using a generated isolated test database. No dependency was added and no frontend, business model fields beyond the hidden token-version counter, unrelated API, or notification-generation behavior was changed. No commit or push was performed.
- Verification results, limitations, and cleanup confirmation are recorded in `docs/TESTING.md`; the detailed security findings and residual deployment risks are recorded in `docs/SECURITY_AUDIT.md`.

## Task 46 – API Integration Testing

- Added `backend/tests/api.integration.test.js` using Node's built-in test runner and a dedicated, uniquely named MongoDB database derived from `TEST_MONGO_URI`. The test refuses to run on the configured application database and drops only its generated database in teardown.
- Covered registration/login and protected routes; all four roles' Company, Contact, Lead, Activity, Campaign, target, Task, notification, dashboard, and analytics workflows; validation and error responses; explicit campaign attribution; public tracking and intent scoring; notification ownership; and recipient-specific Socket.IO service delivery.
- Ran the complete available backend test suite, including Task 45 security tests: **6 tests passed, 0 failed, 0 skipped**. Initial test-harness expectation mismatches were corrected and the complete suite rerun successfully.
- The generated database was verified absent after teardown; the temporary MongoDB process and data directory were removed. No runtime dependency or application API change was made. Detailed results are in `docs/TESTING.md`.

## Task 47 – Postman Collection

- Added a Postman v2.1 collection with 56 requests for the implemented health, authentication, user, Company, Contact, Lead, Activity, tracking, Campaign/targeting, Task, Notification, dashboard, and sales-representative analytics routes.
- Added inherited Bearer authentication, unauthenticated overrides for public endpoints, login token/user-ID persistence, resource-ID persistence, request examples, descriptions, and success response tests. Added a local environment with blank credential/ID values and a separate four-role usage guide.
- Verified both exported JSON files parse, all 56 requests have valid request/body definitions, all referenced variables exist, and collection/request test scripts parse. No credentials or dependencies were added. Files are in `postman/`.

## Task 48 – Backend Documentation

- Updated the root setup guide with application boundaries, backend prerequisites, environment variables, startup, test database safety, and documentation/Postman links.
- Replaced the initial architecture notes with the current backend request flow, route layers, MongoDB relationships, authorization, visitor-only tracking, Socket.IO behavior, and deployment boundaries.
- Corrected stale User/authentication statements in the database design and documented `tokenVersion`, relationship behavior, and non-cascading deletion.
- Updated API docs with the implemented role overview, intent scoring boundaries, current JWT behavior, and Postman import/usage instructions. Added repeatable backend test instructions to `docs/TESTING.md`.
- Documentation was cross-checked against the current Express routes, Mongoose models, validation schemas, server startup, and Postman export. No runtime code or dependency was changed in this task.

## Task 49 – Backend Final Testing

- The complete available backend suite passed against a dedicated `TEST_MONGO_URI`: **6 tests passed, 0 failed, 0 skipped**, including the API integration and Task 45 security suites. JavaScript syntax checks passed.
- The Express app and all 62 backend config/controller/middleware/model/route/service/utility/validation modules loaded successfully.
- Started the backend against an isolated temporary database, verified the health endpoint, and confirmed graceful SIGTERM shutdown. A focused real WebSocket runtime check passed for Socket.IO authentication, multiple connections, recipient-only delivery, room isolation, and disconnected recipients.
- Revalidated Postman JSON structure (56 requests). `backend/package.json` defines no separate build or lint command. No dependencies were added.
- All temporary Task 49 test databases were verified absent after cleanup. Detailed commands/results are in `docs/TESTING.md`.

## Task 50 – React Frontend Setup

- Verified the existing `frontend/client/` React 19/Vite 8 setup, entry point, scripts, and welcome screen. Preserved the existing UI and all package manifests; did not change `frontend/demo-website/`.
- Added `frontend/client/src/services/api.js` to expose a normalized `VITE_API_BASE_URL`, defaulting to `http://localhost:3000/api`, and a tracked `.env.example` with that local value. The root ignore rules keep local `.env.local` files out of version control; no credentials are included.
- Documented the client setup and current non-API-connected welcome screen in the root README and architecture guide. Did not add empty feature directories or start CRM pages/features.
- The client production build and Vite dev-server checks passed; see `docs/TESTING.md`. No dependencies were added.

## Task 51 – Routing and Layout

- Added React Router and routed the application through a shared CRM layout with active Dashboard, Companies, Contacts, Leads, Campaigns, Tasks, Notifications, and Settings navigation, a collapsible desktop sidebar, a tablet/mobile drawer, and a topbar account placeholder.
- Added placeholder route components for unfinished pages and a not-found page. Kept dashboard data and Company management out of this task.
- Added a consistent light theme and responsive layout styles. Updated the architecture guide to match the routed client structure.
- Verified route navigation, active states, root redirect, not-found handling, sidebar collapse, and tablet/mobile open/close behavior in a browser. The production build passed; details are in `docs/TESTING.md`.

## Task 52 – Login and Registration Pages

- Added responsive login and registration pages that call the existing backend authentication endpoints through the shared API service. Added client-side validation matching the backend's name, email, password-length, and 72-byte constraints, password visibility controls, loading states, and API error feedback.
- Registration sends only name, email, and password and uses the returned account email to direct the user to sign in; it does not offer a role selector or assume the backend returns a token. Successful login stores only the returned one-day JWT in tab-scoped `sessionStorage`; password values are not persisted.
- Changed the CRM API default to same-origin `/api` and configured a Vite development proxy with a configurable `API_PROXY_TARGET`. This handles browser requests without changing the backend's route-specific CORS policy; production hosting must provide equivalent same-origin routing.
- No backend code, demo-website files, API contracts, or additional dependencies were changed. Build and live frontend-to-backend checks are recorded in `docs/TESTING.md`.

## Task 53 – Authentication Context and Protected Routes

- Added `AuthProvider` with user/authenticated/loading state, login and registration methods, logout, and startup session restoration through authenticated `GET /api/users/profile`. User state is populated from the safe profile response, not JWT claims or locally editable role data.
- Added public-only, authenticated, and reusable role-protected route guards, a session-check loading state, preserved login destinations, and an access-denied state. All four backend roles retain access to the current workspace: Dashboard and Company reads allow all four, while other feature routes remain placeholders. Backend authorization remains authoritative.
- The API client now attaches the session token by default, omits it from public auth requests, and dispatches session-invalid events only for authenticated 401 responses; the context handles concurrent events idempotently. HTTP 403 responses do not clear authentication. The account menu displays the backend profile name/email and signs out through the context.
- No backend code, new dependencies, refresh-token behavior, or Task 54/55 functionality was added. Build, route, role, and isolated-backend results are recorded in `docs/TESTING.md`.

## Task 54 – Dashboard UI

- Replaced the Dashboard placeholder with a responsive CRM overview using live company, lead, campaign, and task data. Added lead-stage bars, company intent distribution, task-status breakdown, and campaign performance rows with explicit loading, empty, retry, and API error states.
- The client uses the authenticated profile role and existing role-specific dashboard summary. Where the summary omits metrics, the page uses only authorized analytics routes: Company and Campaign analytics for sales roles, and Lead analytics for the marketing manager. Sales roles retain assigned/team Lead counts; task counts follow the backend summary's visibility scope.
- Used existing React/CSS and the shared API client; no dependencies or backend routes were changed. Updated the README and architecture guide. Build, syntax, role, and isolated-backend results are recorded in `docs/TESTING.md`.

## Task 55 – Companies Management UI

- Replaced the Companies placeholder with a responsive, backend-connected company list supporting the documented name search, industry and company-size filters, allowlisted sorting, and server-side pagination.
- Added create, edit, and confirmed-delete workflows for admins and sales managers. Sales representatives and marketing managers retain read-only access. The edit form respects the API's immutable `intentScore` behavior; badges use the documented Low, Medium, and High score ranges.
- Reused the existing API client and design system without adding dependencies or changing backend or demo-website code. Production build, isolated API/browser checks, role behavior, and cleanup results are recorded in `docs/TESTING.md`.
