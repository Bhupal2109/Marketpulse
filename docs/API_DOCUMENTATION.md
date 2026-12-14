# API documentation

## Health check

- **Method:** `GET`
- **Path:** `/api/health`
- **Success response:** HTTP `200`
- **Content type:** JSON
- **Example:**

```json
{
  "status": "ok",
  "message": "MarketPulse backend is running"
}
```

## Register a user

- **Method:** `POST`
- **Path:** `/api/auth/register`
- **Content type:** `application/json`
- **Request fields:** `name`, `email`, and `password` are required strings. Name is trimmed; email is trimmed and lowercased. Password must be at least 8 characters and no more than 72 UTF-8 bytes for bcrypt.
- A public registration always receives the `sales_representative` role. Any `role` field in the request is ignored.

Example request:

```json
{
  "name": "Riley Example",
  "email": "riley@example.com",
  "password": "<your password>"
}
```

On success, the API returns HTTP `201`. The response contains only the safe user fields; it does not include the password or password hash.

```json
{
  "status": "success",
  "message": "User registered successfully.",
  "data": {
    "user": {
      "_id": "<new-user-id>",
      "name": "Riley Example",
      "email": "riley@example.com",
      "role": "sales_representative",
      "createdAt": "<created-at timestamp>",
      "updatedAt": "<updated-at timestamp>"
    }
  }
}
```

### Error responses

- **HTTP `400`** – the body or a required field is invalid, the name/email is empty, email format is invalid, or the password does not meet the length limits.
- **HTTP `409`** – an account already exists for the normalized email.
- **HTTP `500`** – an unexpected database or server error occurred. Internal error details are not returned.

The controller validates the request and model fields, checks for an existing normalized email, hashes the password with the existing bcrypt utility, and saves a User document. MongoDB's unique email index also protects against duplicate registrations that race after the initial lookup. The response is constructed from an explicit allowlist of user fields.

## Log in

- **Method:** `POST`
- **Path:** `/api/auth/login`
- **Content type:** `application/json`
- **Request fields:** `email` and `password` are required strings. Email is trimmed and lowercased; the password is compared as submitted.
- **Configuration:** the backend requires `JWT_SECRET` in the root `.env` or process environment. The token expires after one day.
- Login attempts are limited to 10 per client IP in a 15-minute window. Further attempts return HTTP `429` and a `Retry-After` header.

Example request:

```json
{
  "email": "riley@example.com",
  "password": "<your password>"
}
```

On success, the API returns HTTP `200` with a signed JWT and safe user fields:

```json
{
  "status": "success",
  "message": "Login successful.",
  "data": {
    "token": "<signed-jwt>",
    "user": {
      "_id": "<user-id>",
      "name": "Riley Example",
      "email": "riley@example.com",
      "role": "sales_representative"
    }
  }
}
```

The token contains the user's ID (`sub`), current role, and `tokenVersion` as application claims, along with the standard issued-at and expiration claims. It contains no password or password hash. The response also omits both password fields.

### Login error responses

- **HTTP `400`** – email/password are missing, not strings, empty, or exceed bcrypt's 72-byte password limit.
- **HTTP `401`** – the email is unknown or the password does not match. Both cases return the same `Invalid email or password.` message.
- **HTTP `429`** – the login IP exceeded the request limit; check `Retry-After` before trying again.
- **HTTP `500`** – JWT configuration is missing or an unexpected server/database error occurred. Internal details are not returned.

## JWT authentication middleware

Protected routes use the reusable `authMiddleware` from `backend/src/middleware/authMiddleware.js`. Send the login token in the HTTP header:

```http
Authorization: Bearer <signed-jwt>
```

The middleware verifies the token signature with `JWT_SECRET`, loads the current User by `sub`, and requires the token's role and `tokenVersion` to match the current record before attaching the verified identity to `req.user`. A token issued before Task 45 without `tokenVersion` is treated as version `0`; password or role changes increment the stored version and invalidate it. Deleted users and role/version-stale tokens are rejected. The middleware does not read tokens from request bodies or query parameters; route role checks remain a separate step.

- **HTTP `401`** – the header is missing or malformed, the token is invalid/expired, the User was deleted, or the token role/version is stale. The response is generic and does not expose verification details.
- **HTTP `500`** – the JWT secret is not configured or the current User lookup fails unexpectedly. The response does not expose internal details.

Example route usage for a future endpoint:

```js
import authMiddleware from '../middleware/authMiddleware.js';

router.get('/example', authMiddleware, (request, response) => {
  response.json({ userId: request.user.sub });
});
```

The authentication middleware protects the current user and company APIs. Role checks are described below.

## Role authorization middleware

`authorizeRoles(...allowedRoles)` from `backend/src/middleware/roleMiddleware.js` allows a route only when the authenticated `req.user.role` is one of the supplied roles. Allowed roles are validated when the middleware is configured and must match the User model's role values: `admin`, `sales_manager`, `sales_representative`, or `marketing_manager`.

Authentication must run first so `authMiddleware` can verify the Bearer token and attach its claims to `req.user`. Authorization runs second:

```js
router.delete('/users/:id', authMiddleware, authorizeRoles('admin'), deleteUser);
```

- **HTTP `401`** – no authenticated `req.user` is available.
- **HTTP `403`** – the authenticated user has no role or their role is not allowed for this route.

The role middleware trusts only `req.user.role`; it ignores roles supplied in request bodies, query strings, or headers. It does not verify JWTs again or query MongoDB. Company routes use it to enforce the access policy documented below.

### Role permission overview

The route-specific permissions below are the implemented policy; a role name supplied in request data cannot grant access.

| Role | Main capabilities |
| --- | --- |
| `admin` | User administration; Company, Contact, Lead, Campaign, and Task management; all permitted reads; platform dashboard and team analytics |
| `sales_manager` | Company, Contact, Lead, Campaign, and Task management; Campaign target management; team-level sales analytics; no user administration |
| `sales_representative` | Read CRM records allowed to all roles; update Lead stage; update status on assigned Tasks; view only Tasks visible by the creator/assignee rules and their own sales performance |
| `marketing_manager` | Read CRM records; update Campaigns and manage Campaign targets; create Tasks under the Task permission policy; view marketing/dashboard data; no sales-team analytics |

Notification operations are recipient-scoped for every role, including admins. Campaign target permissions are separate from Campaign CRUD. Detailed operation-level permissions are listed in the sections below.

## Centralized Express error handling

The Express error middleware is registered after the API routes. Error responses use the JSON envelope `{ "status": "error", "message": "..." }`; the HTTP response status carries the numeric status code. Request-validation failures may additionally contain safe field-path details. In development only, a `debug` object may also contain the error name and stack frames. The original error message and cause are not included in debug output.

The middleware maps Mongoose validation errors to HTTP `400`, duplicate-key errors to `409`, Mongoose CastErrors to `400`, invalid or expired JWTs to `401`, malformed JSON to `400`, oversized request bodies to `413`, explicit `ApplicationError` instances to their configured status/message, and unexpected errors to a generic `500`. It does not return database error details, submitted passwords, JWTs, or database credentials. Existing controllers retain checks for database references and business rules and normalize caught database errors through the same centralized response handler. The public tracking route preserves its existing malformed-JSON and payload-size messages.

The backend uses Express `5.3`, which automatically forwards rejected promises from async route handlers to error middleware; no async wrapper is needed. If response headers have already been sent, the error middleware delegates to Express rather than attempting a second response. The app also sets `nosniff`, frame, referrer, permissions, and restrictive Content Security Policy headers. HSTS is sent only when Express sees a secure request; a TLS-terminating reverse proxy must set HSTS itself unless proxy trust is deliberately configured.

## Request validation

The API applies the reusable `validateRequest()` middleware and schemas before route controllers. Authentication and role authorization still run first on protected routes. The schemas validate request bodies, route parameters, and supported query parameters; unknown body fields and unsupported query parameters are rejected instead of being silently ignored. Model enums are taken from the existing Mongoose schemas. Controllers continue to verify that referenced database records exist and enforce their existing role/business rules.

Validation errors return HTTP `400` through the centralized error handler. The response includes field paths and fixed rule descriptions, but never echoes submitted values:

```json
{
  "status": "error",
  "message": "Request validation failed.",
  "errors": [
    { "path": "body.email", "message": "must be a valid email address." }
  ]
}
```

In production, validation errors do not include the development-only `debug` field.

Current request limits include:

| Input | Validation |
| --- | --- |
| User name | 1–120 characters |
| Email | Valid email shape, at most 254 characters |
| Password | Registration/new password at least 8 characters; all password inputs at most 72 UTF-8 bytes for bcrypt |
| Company | Name at most 200; website 2,048; industry 120; company size 64; location 200; description 5,000 characters; `intentScore` from 0 to 100 |
| Contact and Lead | Names at most 120; email 254; phone 64; Contact job title 150; Lead notes 5,000 characters |
| Campaign | Name at most 200; description 5,000 characters; finite nonnegative budget; start/end dates must be valid and ordered |
| Activity and tracking | Visitor/session IDs at most 128; visited page at most 2,048 characters; metadata at most 4,096 UTF-8 bytes |
| Task | Title at most 200; description at most 5,000 characters |
| Pagination | Positive integer page; limit from 1 to 100 |
| Campaign target batch | 1–100 valid Company ObjectIds |
| Analytics dates | Valid date strings; when both are supplied, `startDate` cannot follow `endDate` |

Optional values remain optional where supported by the endpoint. Explicit Activity `occurredAt` remains an event-time field; database timestamps such as `createdAt` and `updatedAt` are not accepted as client input. Public registration cannot set a role; the existing admin-only user update can still change a role, and Lead assignment remains limited to its existing dedicated authorized endpoint.

## User profile

These endpoints let any authenticated user view and update their own profile. They use `authMiddleware` without admin-only role authorization. The account is always selected using the JWT subject in `req.user.sub`; IDs and roles supplied by the client are not used to identify the account.

### Get the authenticated user's profile

- **Method/path:** `GET /api/users/profile`
- **Authentication:** required; send `Authorization: Bearer <signed-jwt>`.
- **Success:** HTTP `200`, with the user in `data.user`.
- The response contains only `_id`, `name`, `email`, `role`, `createdAt`, and `updatedAt`.

### Update the authenticated user's profile

- **Method/path:** `PUT /api/users/profile`
- **Authentication:** required; send `Authorization: Bearer <signed-jwt>`.
- **Request fields:** a non-empty subset of `name` and `email`, both strings. Name is trimmed; email is trimmed and lowercased, then checked by the User model. Fields such as `role`, `password`, `_id`, and any unknown field are rejected.
- **Success:** HTTP `200`, with the updated safe profile in `data.user`.

### Profile errors

- **HTTP `400`** – empty body, unsupported field, or invalid value.
- **HTTP `401`** – missing or invalid JWT.
- **HTTP `404`** – no account exists for the authenticated JWT subject.
- **HTTP `409`** – the normalized email belongs to another account.
- **HTTP `500`** – unexpected database or server error; internal details are not returned.

Profile updates cannot change a user's role or password. Password hashes are excluded from lookup projections and the explicit response field list.

## Change password

- **Method/path:** `PUT /api/users/change-password`
- **Authentication:** required; send `Authorization: Bearer <signed-jwt>`. The account is selected only from the JWT `sub` claim; no user ID is accepted from the request.
- **Request fields:** `currentPassword`, `newPassword`, and `confirmPassword` are all required non-empty strings. Passwords are used exactly as supplied and are not trimmed. The new password must contain at least 8 characters, be within bcrypt's 72 UTF-8 byte limit, and match the confirmation. Extra fields such as `role`, `email`, `name`, or `password` are rejected.

Example request:

```json
{
  "currentPassword": "<current password>",
  "newPassword": "<new password>",
  "confirmPassword": "<new password>"
}
```

On success, HTTP `200` returns a simple confirmation message. It contains no user password or hash:

```json
{
  "status": "success",
  "message": "Password changed successfully."
}
```

- **HTTP `400`** – missing, empty, non-string, or unsupported request fields; short/over-limit new password; or confirmation mismatch.
- **HTTP `401`** – missing/invalid JWT or incorrect current password.
- **HTTP `404`** – no account exists for the authenticated JWT subject.
- **HTTP `500`** – unexpected database or server error; internal details are not returned.

The controller loads the password explicitly because the User model excludes it from normal query results, checks the submitted current password with the existing `comparePassword()` utility, hashes the new password with `hashPassword()`, increments `tokenVersion`, and saves the hash. This invalidates existing HTTP tokens and disconnects the user's active sockets; the user must log in again.

## Company management

All company routes require a valid JWT in `Authorization: Bearer <signed-jwt>`. The controllers return only `_id`, `name`, `website`, `industry`, `companySize`, `location`, `description`, `intentScore`, `owner`, `createdAt`, and `updatedAt`. Optional fields without a value are returned as `null`. All authenticated roles can view all companies; owner-based filtering is not applied.

| Method and path | Allowed roles | Behavior |
| --- | --- | --- |
| `POST /api/companies` | `admin`, `sales_manager` | Create a company; the owner is taken from the authenticated JWT subject |
| `GET /api/companies` | all four roles | Search, filter, sort, and paginate companies |
| `GET /api/companies/high-intent` | all four roles | Retrieve companies with `intentScore >= 70`, sorted highest first and paginated |
| `GET /api/companies/:id` | all four roles | Retrieve one company |
| `PUT /api/companies/:id` | `admin`, `sales_manager` | Update a non-empty subset of `name`, `website`, `industry`, `companySize`, `location`, and `description` |
| `DELETE /api/companies/:id` | `admin`, `sales_manager` | Delete only the requested company |

Create requests accept `name`, `website`, `industry`, `companySize`, `location`, `description`, and `intentScore`. Name is required. Clients cannot set `owner`, `_id`, `createdAt`, or `updatedAt`; owner is assigned from `req.user.sub`. Update requests reject empty bodies and every field outside the editable list, including `owner` and `intentScore`. Mongoose validates company data on create and update. Delete does not cascade to related records.

### List query parameters

`GET /api/companies` accepts these optional query parameters:

| Parameter | Behavior |
| --- | --- |
| `search` | Case-insensitive partial match against company name. Regex metacharacters are treated literally. Empty or whitespace-only values are ignored. |
| `industry` | Exact match after trimming surrounding whitespace. If supplied, it cannot be empty. |
| `companySize` | Exact match after trimming surrounding whitespace. If supplied, it cannot be empty. |
| `sortBy` | One of `name`, `createdAt`, or `intentScore`; defaults to `createdAt`. |
| `sortOrder` | `asc` or `desc`; defaults to `desc`. |
| `page` | Positive integer; defaults to `1`. |
| `limit` | Positive integer from `1` through `100`; defaults to `10`. |

Industry and company size filters combine when both are supplied. Sorting and filters use allowlisted fields; arbitrary query keys, arrays/objects, and invalid values are rejected.

Example: `GET /api/companies?search=Acme&industry=Software&companySize=51-200&sortBy=intentScore&sortOrder=desc&page=1&limit=10`

The response uses a top-level `data` array and `pagination` object:

```json
{
  "data": [
    {
      "_id": "<company-id>",
      "name": "Acme Systems",
      "website": null,
      "industry": "Software",
      "companySize": "51-200",
      "location": null,
      "description": null,
      "intentScore": 72,
      "owner": "<user-id>",
      "createdAt": "<created-at timestamp>",
      "updatedAt": "<updated-at timestamp>"
    }
  ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 10,
    "totalPages": 1
  }
}
```

`total` counts all records matching the filters before pagination. `totalPages` is zero when there are no matches; the response then contains an empty `data` array.

### High-intent companies

`GET /api/companies/high-intent` uses the existing High Intent boundary of `70` and returns only companies whose `intentScore` is at least 70. A valid JWT is required; all four roles may access it. Optional `page` and `limit` use the same rules as the company list (`page=1`, `limit=10`, maximum limit `100`). Results sort by `intentScore` descending and use the same safe Company fields and `{ "data": [...], "pagination": {...} }` response structure. Empty results return an empty data array and `totalPages: 0`.

Example: `GET /api/companies/high-intent?page=1&limit=10`

### Company analytics

- **Method/path:** `GET /api/companies/analytics`
- **Allowed roles:** all four roles that can read Companies (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`).
- **Optional query:** `startDate` and `endDate`, both parseable date strings. They are inclusive timestamps and filter by Company `createdAt`; when both are supplied, `startDate` must not be later than `endDate`. The date range applies to `totalCompanies`, industry and size groups, and the creation trend.
- Unsupported query keys, repeated values, invalid dates, and reversed ranges return HTTP `400`.
- **Success:** HTTP `200` with `{ "status": "success", "data": { "analytics": <company analytics> } }`.

The analytics object contains `totalCompanies`, `companiesByIndustry`, `companiesBySize`, `companiesByIntentLevel`, `highIntentCompanies`, and `companiesCreatedOverTime`. Industry and size groupings are arrays of `{ "industry": <string-or-null>, "count": <number> }` and `{ "companySize": <string-or-null>, "count": <number> }`; `null` represents a missing optional field. These fields are free-form strings in the Company model, not enums.

Intent levels are a current snapshot across all Companies, independent of `startDate`/`endDate`. The score ranges follow the existing scorer: `low` is 0–39, `medium` is 40–69, and `high` is 70–100. The model's default score of zero is used for Companies missing a stored score; `unclassified` captures out-of-range values. `highIntentCompanies` independently counts current scores `>= 70`, matching `/api/companies/high-intent`. The creation trend contains one `{ "date": "YYYY-MM-DD", "count": <number> }` entry per UTC day with matching Companies; days with no matching Companies are omitted.

An empty database returns zero totals and intent counts and empty industry, size, and trend arrays. Missing/invalid JWTs return `401`; an authenticated role outside the existing Company read policy returns `403`; unexpected database errors return a generic `500`.

### Company API status codes

- **HTTP `200`** – successful list, retrieval, update, or deletion.
- **HTTP `201`** – company created.
- **HTTP `400`** – invalid ID, request fields, or Company model validation error.
- **HTTP `401`** – missing or invalid JWT.
- **HTTP `403`** – authenticated role is not allowed for the operation.
- **HTTP `404`** – company ID is valid but no record exists.
- **HTTP `500`** – unexpected database or server error; internal details are not returned.

For the list endpoint, invalid filters, unsupported sort fields/directions, invalid page/limit values, and unsupported query parameters return HTTP `400` with a generic query-validation message.

## Contact management

All Contact endpoints require a valid JWT. Create, update, and delete require `admin` or `sales_manager`; list and get-by-ID allow all four roles (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`). Authentication runs before role authorization. Contact responses expose only `_id`, `firstName`, `lastName`, `email`, `phone`, `jobTitle`, `company`, `owner`, `createdAt`, and `updatedAt`. Missing optional phone/job-title values are returned as `null`.

### Create a contact

- **Method/path:** `POST /api/contacts`
- **Allowed roles:** `admin`, `sales_manager`
- **Required fields:** `firstName`, `lastName`, `email`, and `company` (Company ObjectId).
- **Optional fields:** `phone` and `jobTitle`.
- Names and email are trimmed; email is lowercased and checked for valid format. Email is not unique across contacts. The Company must exist. `owner` is set from the authenticated JWT subject; clients cannot provide it or internal fields.
- **Success:** HTTP `201`, with the safe Contact in `data.contact`.

Example request:

```json
{
  "firstName": "Taylor",
  "lastName": "Morgan",
  "email": "taylor@example.com",
  "phone": "+1 555 0100",
  "jobTitle": "Director",
  "company": "<company-id>"
}
```

### List contacts

- **Method/path:** `GET /api/contacts`
- **Allowed roles:** all four roles.
- **Success:** HTTP `200`, with a safe Contact array in `data`; no matches return `data: []`.

### Get a contact

- **Method/path:** `GET /api/contacts/:id`
- **Allowed roles:** all four roles.
- **Success:** HTTP `200`, with the safe Contact in `data.contact`.

### Update a contact

- **Method/path:** `PUT /api/contacts/:id`
- **Allowed roles:** `admin`, `sales_manager`
- **Allowed fields:** a non-empty subset of `firstName`, `lastName`, `email`, `phone`, `jobTitle`, and `company`. A replacement Company reference must be a valid ObjectId for an existing Company. Owner, IDs, timestamps, and all other fields are rejected.
- **Success:** HTTP `200`, with the updated safe Contact in `data.contact`.

### Delete a contact

- **Method/path:** `DELETE /api/contacts/:id`
- **Allowed roles:** `admin`, `sales_manager`
- **Success:** HTTP `200` with a success message. Deletion affects only the Contact; it does not delete its Company or User.

### Contact API status codes

- **HTTP `400`** – invalid ObjectId, request fields, email, or model validation.
- **HTTP `401`** – missing or invalid JWT.
- **HTTP `403`** – authenticated role is not allowed for the operation.
- **HTTP `404`** – Contact or referenced Company does not exist.
- **HTTP `409`** – conflicting data, if applicable.
- **HTTP `500`** – unexpected database or server error; internal details are not returned.

## Lead management

All Lead endpoints require a valid JWT. Create, update, and delete are restricted to `admin` and `sales_manager`; list and get-by-ID allow all four roles (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`). Responses expose only `_id`, `firstName`, `lastName`, `email`, `phone`, `company`, `campaign`, `contact`, `owner`, `source`, `stage`, `notes`, `createdAt`, and `updatedAt`. Optional campaign, phone, contact, owner, and notes values without a value are returned as `null`.

### Create a lead

- **Method/path:** `POST /api/leads`
- **Allowed roles:** `admin`, `sales_manager`
- **Required fields:** `firstName`, `lastName`, `email`, and `company` (Company ObjectId).
- **Optional fields:** `phone`, `campaign`, `contact`, `source`, `stage`, and `notes`.
- Names and email are trimmed; email is lowercased and validated. Email is not globally unique. The Company must exist. If supplied, Contact must exist and belong to the selected Company. `owner` is assigned from the authenticated JWT subject; clients cannot set it.
- `campaign`, when supplied, must be a valid existing Campaign ObjectId and explicitly attributes the Lead to that Campaign. Attribution is not inferred from the Lead's Company being targeted. Omit it for an unattributed Lead. On update, send `"campaign": null` to clear attribution.
- `source` defaults to `other`; `stage` defaults to `new`.
- **Success:** HTTP `201`, with the safe Lead in `data.lead`.

Create and update responses use `{ "status": "success", "data": { "lead": <safe lead> } }`. List responses use `{ "status": "success", "data": [<safe lead>, ...] }`; delete returns `{ "status": "success", "message": "Lead deleted successfully." }`.

Example request:

```json
{
  "firstName": "Jamie",
  "lastName": "Quinn",
  "email": "jamie@example.com",
  "phone": "+1 555 0300",
  "company": "<company-id>",
  "campaign": "<campaign-id>",
  "contact": "<contact-id>",
  "source": "referral",
  "stage": "new",
  "notes": "Requested a product overview"
}
```

### List leads

- **Method/path:** `GET /api/leads`
- **Allowed roles:** all four roles.
- **Success:** HTTP `200`, with safe Leads in `data`; no matches return `data: []`.

### Get a lead

- **Method/path:** `GET /api/leads/:id`
- **Allowed roles:** all four roles.
- **Success:** HTTP `200`, with the safe Lead in `data.lead`.

### Update a lead

- **Method/path:** `PUT /api/leads/:id`
- **Allowed roles:** `admin`, `sales_manager`
- **Allowed fields:** a non-empty subset of `firstName`, `lastName`, `email`, `phone`, `company`, `campaign`, `contact`, `source`, `stage`, and `notes`. Owner, IDs, timestamps, and unsupported fields are rejected.
- If both Company and Contact are associated with the Lead, the Contact must belong to that Company, including when only one reference is changed.
- To remove the optional Contact association, send `{"contact": null}`. An empty string is not the removal representation.
- `campaign` must reference an existing Campaign; send `{"campaign": null}` to clear explicit attribution.
- **Success:** HTTP `200`, with the updated safe Lead in `data.lead`.

### Delete a lead

- **Method/path:** `DELETE /api/leads/:id`
- **Allowed roles:** `admin`, `sales_manager`
- **Success:** HTTP `200` with a success message. Deletion affects only the Lead and does not delete its Company, Contact, or owner.

### Assign a lead

- **Method/path:** `PATCH /api/leads/:id/assign`
- **Allowed roles:** `admin`, `sales_manager`
- **Request body:** `{ "owner": "<user-id>" }` (no other fields are accepted).
- The target User must exist and have the `sales_representative` role. The User schema has no active/inactive field, so eligibility is based on role.
- Only the Lead's `owner` changes; its stage and other fields are preserved.
- **Success:** HTTP `200`, with the safe updated Lead in `data.lead`.

### Update a lead stage

- **Method/path:** `PATCH /api/leads/:id/stage`
- **Allowed roles:** all four roles (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`).
- **Request body:** `{ "stage": "qualified" }` (no other fields are accepted).
- Allowed stages are `new`, `contacted`, `qualified`, `proposal`, `converted`, and `lost`. Any enum value may be selected; there are no transition restrictions.
- Only the Lead's `stage` changes; its owner and other fields are preserved.
- **Success:** HTTP `200`, with the safe updated Lead in `data.lead`.

Both PATCH endpoints use `{ "status": "success", "data": { "lead": <safe lead> } }` on success. They return HTTP `400` for invalid IDs or input, `401` for missing/invalid JWT, `403` for insufficient permission or an ineligible assignment target, `404` when the Lead or assignment User does not exist, and a generic `500` for unexpected errors.

### Lead API status codes

- **HTTP `400`** – invalid ID, fields, email, enum value, or mismatched Company/Contact relationship.
- **HTTP `401`** – missing or invalid JWT.
- **HTTP `403`** – authenticated role is not allowed for the operation.
- **HTTP `404`** – Lead, Company, Contact, or assignment User does not exist.
- **HTTP `409`** – conflicting data, if applicable.
- **HTTP `500`** – unexpected database or server error; internal details are not returned.

### Lead analytics

- **Method/path:** `GET /api/leads/analytics`
- **Allowed roles:** all four roles that can read Leads (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`).
- **Optional query:** `startDate` and `endDate`, both parseable date strings. They are inclusive timestamps and filter by Lead `createdAt`; when both are supplied, `startDate` must not be later than `endDate`. The same range applies to totals, group counts, conversion metrics, and the time series.
- Unsupported query keys, repeated values, invalid dates, and reversed ranges return HTTP `400`.
- **Success:** HTTP `200` with `{ "status": "success", "data": { "analytics": <lead analytics> } }`.

The analytics object contains `totalLeads`, `leadsByStage`, `leadsBySource`, `leadsOverTime`, `totalConvertedLeads`, and `conversionRate`. Stage and source maps include every Lead schema enum with a zero for empty groups. `leadsOverTime` contains one `{ "date": "YYYY-MM-DD", "count": 0 }` entry per UTC day with matching Leads; days with no matching Leads are omitted. `totalConvertedLeads` counts Leads whose stage is `converted`; `conversionRate` is `totalConvertedLeads / totalLeads * 100`, rounded to two decimal places, or zero when there are no matching Leads.

The Lead schema has no priority field, so this endpoint does not return priority groupings. An empty database returns zero totals, zero for every stage/source group, an empty time series, and a zero conversion rate. Missing/invalid JWTs return `401`; an authenticated role outside the existing Lead read policy returns `403`; unexpected database errors return a generic `500`.

## Admin user management

The user management endpoints require both a valid JWT and the `admin` role. Routes run `authMiddleware` first, then `authorizeRoles('admin')`, then the controller. All responses use the safe user fields `_id`, `name`, `email`, `role`, `createdAt`, and `updatedAt`; password hashes and `tokenVersion` are never returned.

### List users

- **Method/path:** `GET /api/users`
- **Success:** HTTP `200`, with a `data.users` array.
- Each array entry contains only the safe user fields listed above.

### Get a user

- **Method/path:** `GET /api/users/:id`
- **Success:** HTTP `200`, with the safe user in `data.user`.

### Update a user

- **Method/path:** `PUT /api/users/:id`
- **Request fields:** any non-empty subset of `name`, `email`, and `role`. Name is trimmed; email is trimmed and lowercased; schema validation checks email and role values. Password and all other fields are rejected.
- **Success:** HTTP `200`, with the updated safe user in `data.user`.
- A role change increments the account's hidden `tokenVersion`, invalidating its existing HTTP tokens and disconnecting its live sockets; the affected user must log in again.

### Delete a user

- **Method/path:** `DELETE /api/users/:id`
- **Success:** HTTP `200`, with the deleted safe user in `data.user`.
- An admin cannot delete their own account. Deleting an admin is rejected if that would remove the last admin.
- Deletion disconnects the user's live sockets; subsequent HTTP and Socket.IO authentication rejects the deleted account.

### User management errors

- **HTTP `400`** – malformed user ID, invalid update body, unsupported update field, or schema validation failure.
- **HTTP `401`** – no valid authenticated user is attached to the request.
- **HTTP `403`** – the caller is not an admin, or an admin attempts to delete their own account.
- **HTTP `404`** – no user exists with the requested ID.
- **HTTP `409`** – duplicate email or an attempt to delete the last admin.
- **HTTP `500`** – unexpected database error; internal details are not returned.

## Activity management

Activities are historical website event records. The Activity management endpoints require a valid JWT. Creating activities is limited to `admin` and `sales_manager`; all four roles (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`) may list or retrieve activities. There are no Activity update or delete endpoints. Public website event ingestion is provided separately through `POST /api/tracking` below.

Activity responses expose only `_id`, `company`, `campaign`, `visitorId`, `eventType`, `visitedPage`, `sessionId`, `occurredAt`, `metadata`, `createdAt`, and `updatedAt`. If the optional company, campaign, or visitor ID is absent, it is returned as `null`.

### Create an activity

- **Method/path:** `POST /api/activities`
- **Allowed roles:** `admin`, `sales_manager`
- **Fields:** optional `company` (existing Company ObjectId), optional `campaign` (existing Campaign ObjectId), optional `visitorId`, required `eventType`, `visitedPage`, and `sessionId`, optional valid date-string `occurredAt`, and optional object `metadata`.
- At least one of `company` or `visitorId` is required; both may be supplied. String values are trimmed. The event type must be one of `homepage_visit`, `product_page_visit`, `pricing_page_visit`, `brochure_download`, `contact_form_submission`, or `repeat_visit`. Unsupported fields such as `_id` and timestamps are rejected.
- A supplied `campaign` explicitly attributes this event to that Campaign, which must exist. Omit it for an unattributed event. Campaign attribution alone does not identify a Company; analytics requires an Activity with both Campaign and Company references and a Company currently targeted by that Campaign to count an engaged targeted Company.
- **Success:** HTTP `201`, with the safe Activity in `data.activity`.

Example request:

```json
{
  "company": "<company-id>",
  "campaign": "<campaign-id>",
  "visitorId": "visitor-123",
  "eventType": "pricing_page_visit",
  "visitedPage": "/pricing",
  "sessionId": "session-456",
  "occurredAt": "2026-12-13T12:00:00.000Z",
  "metadata": { "source": "demo-site" }
}
```

### List activities

- **Method/path:** `GET /api/activities`
- **Allowed roles:** all four roles.
- **Optional exact filters:** `company` (Company ObjectId), `visitorId`, `eventType`, and `sessionId`. Multiple filters combine.
- **Pagination:** `page` defaults to `1`, `limit` defaults to `10`, and the maximum limit is `100`. Both must be positive integers. Results are sorted newest first by `occurredAt`.
- **Success:** HTTP `200`, with `data` as a safe Activity array and pagination metadata: `total`, `page`, `limit`, and `totalPages`. No matches return `data: []`, `total: 0`, and `totalPages: 0`.

Example response:

```json
{
  "data": [],
  "pagination": { "total": 0, "page": 1, "limit": 10, "totalPages": 0 }
}
```

### Get an activity

- **Method/path:** `GET /api/activities/:id`
- **Allowed roles:** all four roles.
- **Success:** HTTP `200`, with the safe Activity in `data.activity`.

### Activity API status codes

- **HTTP `400`** – invalid body, unsupported field, invalid filter/pagination, or malformed Activity/Company ObjectId.
- **HTTP `401`** – missing or invalid JWT.
- **HTTP `403`** – authenticated role cannot create activities.
- **HTTP `404`** – Activity or supplied Company does not exist.
- **HTTP `500`** – unexpected database or server error; internal details are not returned.

## Public website tracking

### Record a website event

- **Method/path:** `POST /api/tracking`
- **Authentication:** public; no CRM JWT or role is required. CORS is not authentication or abuse protection.
- **Request body:** accepts only `visitorId`, `eventType`, `visitedPage`, `sessionId`, and `metadata`. `visitorId` is required. Public callers cannot claim a CRM Company or Campaign association; use the authenticated Activity API for trusted CRM-associated events.
- `eventType` must exactly match one of `homepage_visit`, `product_page_visit`, `pricing_page_visit`, `brochure_download`, `contact_form_submission`, or `repeat_visit`. `visitedPage` and `sessionId` must be non-empty strings. Strings are trimmed.
- Maximum lengths are 128 characters for visitorId, 2,048 for visitedPage, and 128 for sessionId. Metadata must be an object no larger than 4,096 UTF-8 bytes. The overall JSON request body is limited to 12 KB. Metadata keys identifying common personal or credential fields (such as email, phone, name, password, or token) are rejected; clients should send only non-sensitive event context.
- The server sets `occurredAt` at receipt time. Client-supplied `_id`, `occurredAt`, `createdAt`, `updatedAt`, and all other unsupported fields are rejected.
- Public tracking records a visitor-only Activity with `company` and `campaign` returned as `null`. It does not change Company intent scores or campaign attribution.
- **Success:** HTTP `201` with `{ "status": "success", "message": "Activity recorded successfully.", "data": { "activity": <safe activity> } }`.
- The endpoint is limited to 60 requests per client IP per minute. **Errors:** HTTP `400` for invalid input, `413` for a body exceeding 12 KB, `429` with `Retry-After` when rate-limited, and generic HTTP `500` for unexpected failures.

Tracking CORS is limited to the demo website's local development origins (`http://localhost:5174` and `http://127.0.0.1:5174`), and only the tracking route responds to its preflight requests. Other API routes have no CORS change. CORS is not authentication; the anonymous endpoint remains subject to event spoofing and the per-process limiter is not a shared abuse-control system across multiple backend instances.

## Intent scoring

The reusable backend scoring service assigns points per Activity event: `homepage_visit` 5, `product_page_visit` 10, `pricing_page_visit` 20, `brochure_download` 15, `contact_form_submission` 30, and `repeat_visit` 10. The raw total is capped to a Company score from 0 to 100. Classification boundaries are 0–39 Low Intent, 40–69 Medium Intent, and 70–100 High Intent; the high-intent API uses `intentScore >= 70`.

The scoring utility and Company recalculation service are backend services, not HTTP endpoints. The public tracking endpoint deliberately accepts visitor-only events and does not update Company scores; there is no automatic scoring trigger attached to that public endpoint.

## Campaign management

All Campaign endpoints require a valid JWT. Authentication runs before role authorization. Responses expose only `_id`, `name`, `description`, `type`, `budget`, `status`, `startDate`, `endDate`, `owner`, `createdAt`, and `updatedAt`; missing optional description or dates are returned as `null`. The owner is set from the authenticated JWT subject on creation and cannot be changed through these APIs.

| Operation | Method and path | Allowed roles |
| --- | --- | --- |
| Create | `POST /api/campaigns` | `admin`, `sales_manager` |
| List | `GET /api/campaigns` | All four roles |
| Get one | `GET /api/campaigns/:id` | All four roles |
| Update | `PUT /api/campaigns/:id` | `admin`, `sales_manager`, `marketing_manager` |
| Delete | `DELETE /api/campaigns/:id` | `admin`, `sales_manager` |

Create requires `name` and `type`. It may also accept `description`, `budget`, `status`, `startDate`, and `endDate`. Update accepts a non-empty subset of those same fields. Names and descriptions are trimmed by the model; budget must be a non-negative number; campaign types are `email`, `social_media`, `paid_ads`, `webinar`, `event`, `content`, and `other`; statuses are `draft`, `active`, `paused`, and `completed`. Status defaults to `draft`, and budget defaults to `0`. Dates must be valid date strings, and when both are set the end date cannot precede the start date. Owner, IDs, timestamps, and unsupported fields are rejected.

Create returns HTTP `201`; successful retrieval, update, and deletion return HTTP `200`. Single-Campaign responses use `{ "status": "success", "data": { "campaign": <safe campaign> } }`. Deletion returns a success message. Invalid input or IDs return HTTP `400`; missing or invalid authentication returns `401`; authenticated but disallowed roles receive `403`; a valid but nonexistent Campaign ID returns `404`; unexpected errors return a generic `500` without database details.

`GET /api/campaigns` accepts optional positive integer `page` and `limit` values. Defaults are `page=1` and `limit=10`; the maximum limit is `100`. Results sort by `createdAt` descending. The response contains the safe current page in `data` and `pagination` metadata (`total`, `page`, `limit`, `totalPages`); an empty result has an empty array and `totalPages: 0`.

Example list response:

```json
{
  "data": [
    {
      "_id": "<campaign-id>",
      "name": "Spring product webinar",
      "description": null,
      "type": "webinar",
      "budget": 0,
      "status": "draft",
      "startDate": null,
      "endDate": null,
      "owner": "<user-id>",
      "createdAt": "<created-at timestamp>",
      "updatedAt": "<updated-at timestamp>"
    }
  ],
  "pagination": { "total": 1, "page": 1, "limit": 10, "totalPages": 1 }
}
```

### Campaign target companies

Campaign targeting is a separate resource from Campaign CRUD. These endpoints require a valid JWT and use this feature-specific role policy: admins, sales managers, and marketing managers can add, view, and remove targets; sales representatives can view targets only. This policy does not change the Campaign CRUD permissions above.

#### Add target companies

- **Method/path:** `POST /api/campaigns/:campaignId/accounts`
- **Allowed roles:** `admin`, `sales_manager`, `marketing_manager`
- **Request body:** a non-empty `companyIds` array of Company ObjectId strings. No other fields are accepted.

```json
{ "companyIds": ["<company-id-1>", "<company-id-2>"] }
```

The API validates every ID and confirms the Campaign and all Companies exist before writing any relationships. `addedBy` comes from the authenticated JWT; it cannot be supplied by the client. Duplicate IDs in one request are deduplicated. Existing campaign-company relationships are left intact and returned under `alreadyExisting`, making repeated requests safe.

Success is HTTP `200` with the relationship outcomes represented by Company IDs:

```json
{
  "status": "success",
  "data": {
    "added": ["<new-company-id>"],
    "alreadyExisting": ["<previously-targeted-company-id>"]
  }
}
```

#### List target companies

- **Method/path:** `GET /api/campaigns/:campaignId/accounts`
- **Allowed roles:** all four roles.
- **Pagination:** `page` defaults to `1`, `limit` defaults to `10`, and the maximum limit is `100`. Values must be positive integers. Results are ordered by relationship creation time, newest first.
- **Success:** HTTP `200`, with safe Company documents in `data` and `pagination` metadata (`total`, `page`, `limit`, `totalPages`). Safe fields are `_id`, `name`, `website`, `industry`, `companySize`, `location`, `description`, `intentScore`, `owner`, `createdAt`, and `updatedAt`.

#### Remove a target company

- **Method/path:** `DELETE /api/campaigns/:campaignId/accounts/:companyId`
- **Allowed roles:** `admin`, `sales_manager`, `marketing_manager`.
- **Success:** HTTP `200` with a success message. Only the CampaignAccount relationship is deleted; its Campaign and Company remain.

All three endpoints return HTTP `400` for malformed IDs, request bodies, unsupported fields, or invalid pagination; `401` for missing/invalid authentication; and `403` for an authenticated role without permission. They return `404` for a missing Campaign, Company, or relationship as applicable. Unexpected database errors return a generic `500` without internal details. Adding a batch containing a nonexistent Company returns `404` and creates none of the requested relationships.

## Campaign analytics

- **Method/path:** `GET /api/campaigns/:campaignId/analytics`
- **Allowed roles:** all four roles that can view Campaigns (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`).
- **Success:** HTTP `200` with the Campaign identity/budget and an `analytics` object:

```json
{
  "status": "success",
  "data": {
    "campaign": { "_id": "<campaign-id>", "name": "Spring product webinar", "budget": 2500 },
    "analytics": {
      "totalTargetedCompanies": 12,
      "engagedTargetedCompanies": 4,
      "totalLeadsGenerated": 5,
      "totalConvertedLeads": 2,
      "leadConversionRate": 40,
      "budget": 2500
    }
  }
}
```

`totalTargetedCompanies` counts CampaignAccount relationships. `engagedTargetedCompanies` counts distinct targeted Companies with at least one Activity explicitly referencing both that Campaign and Company. `totalLeadsGenerated` counts only Leads whose `campaign` reference explicitly names this Campaign; membership of the Lead's Company in CampaignAccount is not used to infer attribution. `totalConvertedLeads` counts those attributed Leads whose stage is `converted`. The rate is `totalConvertedLeads / totalLeadsGenerated * 100`, rounded to two decimal places; it is `0` when no Leads are attributed. Budget comes from the Campaign. Existing records with no campaign references remain valid and are excluded from campaign attribution metrics.

Analytics are read-only. The endpoint returns HTTP `400` for a malformed Campaign ID, `401` for missing/invalid authentication, `403` for a role without Campaign read access, `404` when the Campaign does not exist, and a generic `500` for unexpected errors.

## Campaign performance analytics

- **Method/path:** `GET /api/campaigns/performance`
- **Allowed roles:** all four roles that can view Campaigns (`admin`, `sales_manager`, `sales_representative`, `marketing_manager`).
- **Query parameters:** none; unsupported query parameters return HTTP `400`.
- **Success:** HTTP `200` with `{ "status": "success", "data": { "analytics": <campaign performance summary> } }`.

The summary contains `totalCampaigns`, `campaignsByStatus`, `activeCampaigns`, `totalBudget`, and `performanceByCampaign`. Status counts include every Campaign status enum, including zero-count statuses. `totalBudget` sums the existing Campaign `budget` field; Campaign and per-Campaign budgets are available, but spending is not tracked by the schema and no spend metric is returned.

Each `performanceByCampaign` entry includes `_id`, `name`, `status`, `budget`, `targetedCompanies`, `engagedTargetCompanies`, `attributedLeads`, `convertedAttributedLeads`, and `conversionRate`. Rows sort by attributed Leads descending, then converted Leads descending, engaged target companies descending, Campaign name ascending, and ID ascending.

`targetedCompanies` counts distinct CampaignAccount Company relationships. `engagedTargetCompanies` counts only currently targeted Companies with at least one Activity explicitly referencing both that Campaign and that Company. An Activity for the same Company under a different Campaign, an unattributed Activity, or an Activity for a non-target Company is not counted as engagement. `attributedLeads` counts only Leads whose `campaign` field explicitly references that Campaign; Company targeting does not infer Lead attribution. `convertedAttributedLeads` counts those explicit Leads with stage `converted`. `conversionRate` is the converted/attributed percentage rounded to two decimal places, or zero when no Leads are attributed.

Campaigns without targets, qualifying Activities, or attributed Leads remain in the comparison with zero metrics. The response includes no spending fields because the Campaign schema has no actual-spend field. This read-only summary complements `GET /api/campaigns/:campaignId/analytics`, which remains available with its existing response contract and uses the same underlying performance service. Missing/invalid JWTs return `401`; an authenticated role without Campaign read permission returns `403`; unexpected errors return a generic `500`.

## Sales representative performance analytics

- **Method/path:** `GET /api/sales-representatives/performance`
- **Authentication:** valid Bearer JWT required.
- **Allowed roles:** `admin`, `sales_manager`, and `sales_representative`. Admins and sales managers may view the team; a sales representative may view only their own record. Marketing managers receive `403`.
- **Optional query parameters:** `representativeId` (MongoDB ObjectId), `startDate`, and `endDate` (date strings). Admins and sales managers may filter by a representative ID. A sales representative may specify only their own ID. Unknown, malformed, repeated, or non-string parameters and reversed/invalid date ranges return HTTP `400`. A valid ID that does not identify a sales representative returns `404`.
- **Success:** HTTP `200` with `{ "status": "success", "data": { "representatives": [...] } }`. An empty database returns an empty array.

Each entry contains `representative` (`_id` and `name` only), `totalAssignedLeads`, `leadsByStage`, `convertedLeads`, `leadConversionRate`, `totalAssignedTasks`, `tasksByStatus`, `completedTasks`, `leadsCreatedOverTime`, and `tasksCreatedOverTime`. Stage and status breakdowns include every existing schema enum with a zero for empty groups. Conversion rate is `convertedLeads / totalAssignedLeads * 100`, rounded to two decimal places, or zero when no Leads are assigned. Completed Tasks are those with status `completed`.

Attribution uses the current Lead `owner` and Task `assignedTo` fields; `Task.createdBy` does not count as assignment. Trend arrays group currently assigned records by their UTC `createdAt` day. Inclusive `startDate`/`endDate` filters apply only to these creation trends; current assignment totals, stage/status breakdowns, and conversion metrics are not date-filtered. The schema has no assignment-history timestamp, so trends do not describe historical ownership.

Activity has no user or representative ownership field, so this endpoint does not return an activities-performed metric or infer ownership through related Companies or Leads. User has no account-status field; all Users with the `sales_representative` role are included. Missing/invalid JWTs return `401`; roles without access return `403`; unexpected errors return a generic `500`.

## Task management

All Task endpoints require a valid JWT. Responses expose only `_id`, `title`, `description`, `assignedTo`, `createdBy`, `dueDate`, `priority`, `status`, `company`, `lead`, `createdAt`, and `updatedAt`. User references are returned as IDs only; user passwords or other User fields are never populated.

### Task permission matrix

| Role | Create | Assign | View | Update details | Update status | Delete |
| --- | --- | --- | --- | --- | --- | --- |
| Admin | Any task | Any task | All tasks | Any task | Any task | Any task |
| Sales manager | Any task | Any task | All tasks | Any task | Any task | Any task |
| Marketing manager | Create tasks | Tasks they created | Tasks created or assigned to them | Tasks they created | Tasks created or assigned to them | Tasks they created |
| Sales representative | No | No | Tasks created or assigned to them | No | Tasks assigned to them | No |

### Create a task

- **Method/path:** `POST /api/tasks`
- **Allowed roles:** `admin`, `sales_manager`, `marketing_manager`.
- **Required fields:** `title` and `assignedTo` (User ObjectId).
- **Optional fields:** `description`, `dueDate`, `priority`, `status`, `company`, and `lead`.
- `createdBy` is set from the authenticated JWT subject. Clients cannot provide it. The assigned User and any supplied Company or Lead must exist. Marketing managers may choose an assignee when creating their own task.
- Priority is `low`, `medium`, or `high` and defaults to `medium`. Status is `pending`, `in_progress`, `completed`, or `cancelled` and defaults to `pending`.
- **Success:** HTTP `201`, with the safe Task in `data.task`.

### List and retrieve tasks

- **List:** `GET /api/tasks`; **retrieve:** `GET /api/tasks/:id`.
- All four authenticated roles may use these endpoints, subject to record visibility: admins and sales managers can view all tasks; marketing managers and sales representatives see only tasks they created or that are assigned to them.
- List filters are `status`, `priority`, `assignedTo`, `company`, and `lead`. Filter values are exact; reference filters must be valid ObjectIds.
- Pagination uses positive integer `page` and `limit`, defaulting to `1` and `10`; maximum `limit` is `100`. Results sort by creation time descending with `_id` as a stable tie-breaker. The list returns `{ "data": [...], "pagination": { "total": 0, "page": 1, "limit": 10, "totalPages": 0 } }`.
- Successful detail retrieval returns HTTP `200` with `{ "status": "success", "data": { "task": <safe task> } }`. A task outside a user's visibility scope returns `404`.

### Update a task

- **Method/path:** `PUT /api/tasks/:id`.
- **Allowed fields:** a non-empty subset of `title`, `description`, `assignedTo`, `dueDate`, `priority`, `status`, `company`, and `lead`. `createdBy`, `_id`, timestamps, and other unsupported fields are rejected.
- A request containing only `status` is a status update. Admins and sales managers may update any status; marketing managers may update status for tasks they created or are assigned; sales representatives may update status only for tasks assigned to them.
- A request containing task details uses detail-update permission. Admins and sales managers may update any task; marketing managers may update details only on tasks they created; sales representatives cannot update task details. If status and detail fields are combined, detail-update permission applies to the entire request.
- **Success:** HTTP `200` with the safe updated Task in `data.task`.

### Delete a task

- **Method/path:** `DELETE /api/tasks/:id`.
- Admins and sales managers may delete any task. Marketing managers may delete only tasks they created. Sales representatives cannot delete tasks.
- **Success:** HTTP `200` with a success message.

Invalid IDs, body fields, enum values, filters, or pagination return HTTP `400`; missing/invalid JWT returns `401`; authenticated users without permission receive `403` for prohibited mutations. Missing tasks and tasks outside a caller's visibility return `404`. Missing referenced Users, Companies, or Leads return `404`. Unexpected errors return a generic `500` without internal details.

## Notifications

All endpoints require a valid Bearer JWT. Notification ownership always comes from the token's `sub` claim. This is ownership-based for every role, including admins; callers can only list or change notifications whose `recipient` matches their own identity.

### List notifications

- **Method/path:** `GET /api/notifications`
- Optional query: `isRead=true|false`, `page`, and `limit`.
- Pagination defaults to page `1` and limit `10`; the maximum limit is `100`. Results sort by `createdAt` descending, then `_id` descending for stable ordering.
- **Success:** HTTP `200` with `{ "data": [<safe notification>], "pagination": { "total": 0, "page": 1, "limit": 10, "totalPages": 0 } }`.

### List unread notifications

- **Method/path:** `GET /api/notifications/unread`
- Returns only the authenticated user's unread notifications, with optional `page` and `limit` using the same pagination and ordering rules.
- **Success:** HTTP `200` with the same `data` and `pagination` structure.

### Mark notifications as read

- **One notification:** `PATCH /api/notifications/:id/read`. Sets `isRead` and the server-side `readAt` time. Calling it for an already-read owned notification succeeds and returns its existing read time.
- **All unread notifications:** `PATCH /api/notifications/read-all`. Marks only this user's unread notifications and returns `{ "status": "success", "data": { "updatedCount": 0 } }` with the number actually updated.
- Both operations return HTTP `200` on success.

### Delete a notification

- **Method/path:** `DELETE /api/notifications/:id`
- Deletes only a notification owned by the authenticated user. **Success:** HTTP `200` with a success message.

Invalid IDs or query values return HTTP `400`; a missing/invalid JWT returns HTTP `401`; a notification that does not exist or belongs to someone else returns HTTP `404` to avoid disclosing ownership. Unexpected errors return generic HTTP `500` responses. Responses contain notification fields and related record IDs only; they do not include User documents or other sensitive User data.

## Socket.IO notification delivery

The backend attaches Socket.IO to the same HTTP server as the Express API. Socket connections require a JWT in `auth.token`.

- Missing, malformed, expired, role-stale, or version-stale JWT values reject the Socket.IO connection. The server verifies that the current User still exists and matches the token role/version.
- A valid JWT must contain an ObjectId `sub` claim. Each accepted socket joins the private room `user:<sub>`. Password changes, role changes, and account deletion disconnect that user's active sockets.
- The reusable backend event is `notification:new`.
- Notification payloads contain only the notification's safe fields: `_id`, `recipient`, `type`, `title`, `message`, related record IDs, read state, timestamps, and no sensitive User document fields.
- `SOCKET_CORS_ORIGINS` accepts a comma-separated origin allowlist. Development defaults allow `http://localhost:5173` and `http://127.0.0.1:5173`.
- Delivery to a room is recipient-specific. Multiple connections for the same recipient may receive the event. Recipients with no connection receive no event and no notification is queued by the Socket.IO service.

This section describes backend delivery infrastructure only. The project does not currently generate notifications automatically, and the CRM frontend does not establish Socket.IO connections or listen for `notification:new`.

## Dashboard summary analytics

- **Method/path:** `GET /api/dashboard/summary`
- **Authentication:** valid Bearer JWT required.
- **Allowed roles:** `admin`, `sales_manager`, `sales_representative`, and `marketing_manager`.
- **Success:** HTTP `200` with `{ "status": "success", "data": { "summary": { ... } } }`.

The response includes the authenticated `role`. The summary content is role-specific:

- **Admin:** preserves the Task 37 fields `totalCompanies`, `totalContacts`, `totalLeads`, `leadsByStage`, `highIntentCompanies`, `activeCampaigns`, and `tasksByStatus`. It also includes `leadAnalytics`, `companyAnalytics`, `campaignPerformance`, and `salesPerformance` using the existing Task 38–41 analytics services.
- **Sales manager:** returns `tasksByStatus` and `salesPerformance` for the sales-representative team. `salesPerformance` contains `totalRepresentatives`, summed `totalAssignedLeads`, `leadsByStage`, `convertedLeads`, `leadConversionRate`, summed `totalAssignedTasks`, `tasksByStatus`, `completedTasks`, and per-representative metrics. Team totals include only current Lead owners and Task assignees with the `sales_representative` role.
- **Sales representative:** returns `tasksByStatus` and the same `salesPerformance` shape restricted to the authenticated representative. It contains no other representative's metrics or platform-wide Company, Contact, Lead, or Campaign totals.
- **Marketing manager:** returns `companyAnalytics`, `campaignPerformance`, and `tasksByStatus`. These use existing Company and Campaign read scopes; general sales-representative performance and platform-wide Lead totals are not included.

Lead and Task group keys come from their schema enums and include zero-count groups. Admin and sales-manager task counts include all Tasks under existing Task permissions. Sales-representative and marketing-manager task counts include only Tasks they created or are assigned, matching Task list visibility. The `salesPerformance` task totals are narrower: they count Tasks assigned to the listed sales representative(s), as defined by Task 41. High-intent Companies use the existing `intentScore >= 70` threshold; active Campaigns use status `active`. Campaign engagement and Lead attribution follow the explicit references described under Campaign analytics.

The role-specific services return zero metrics and empty arrays for empty collections. No query filters or date ranges are supported. Missing/invalid JWTs return HTTP `401`; an authenticated unsupported role returns `403`; an invalid authenticated identity returns `401`. Unexpected errors return a generic HTTP `500`.

## Postman collection

The exported collection and local environment are in [`postman/`](../postman/). Import `MarketPulse.postman_collection.json` and `MarketPulse Local.postman_environment.json` into Postman, choose the local environment, and set test credentials there. The Login request saves the Bearer token and user ID; create requests save the Company, Contact, Campaign, Lead, and Task IDs. Use only a disposable local/test database for write/delete requests. The environment intentionally contains no credentials.

The collection has successful request examples and response status/JSON-envelope checks. Public registration creates only sales representatives. To test the other role policies, log in separately as each role; details and dependency order are in [`postman/README.md`](../postman/README.md). Socket.IO uses a separate `auth.token` handshake and is documented above, not represented as a REST endpoint.
