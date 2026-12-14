# MarketPulse architecture

MarketPulse contains three independently installed applications:

1. `backend/`: JavaScript Node.js API using Express, Mongoose/MongoDB, JWT/bcrypt, and Socket.IO.
2. `frontend/client/`: React/Vite CRM client.
3. `frontend/demo-website/`: separate React/Vite demo site used for anonymous visitor tracking.

Each application owns its manifest, lockfile, development scripts, and build. The CRM client and demo site are not coupled to the backend process at build time.

## CRM client setup

The CRM client uses React Router with route definitions in `frontend/client/src/App.jsx`, a shared `CrmLayout` containing the responsive sidebar and top navigation, and focused page components under `src/pages/`. Login and public registration pages use the backend auth APIs. Dashboard is connected to real analytics; Companies, Contacts, Leads, Campaigns, Tasks, Notifications, and Settings are routed, with unfinished pages rendered as explicit placeholders and a not-found route for unknown paths. The layout has a desktop collapsible sidebar and a tablet/mobile navigation drawer. `src/main.jsx` remains the Vite entry point and `src/style.css` defines the light CRM design system.

`src/services/api.js` exports the normalized API base URL from `VITE_API_BASE_URL`, defaulting to the same-origin `/api` path. In development, the Vite server proxies `/api` to the non-`VITE_` `API_PROXY_TARGET` setting (default `http://localhost:3000`); this avoids cross-origin browser requests without changing backend CORS policy. Production hosting must provide equivalent same-origin `/api` routing. Vite `VITE_*` values are bundled for the browser and must not contain secrets.

`src/context/AuthContext.jsx` owns the authenticated user and restores a stored token through the actual `GET /api/users/profile` endpoint. Only the safe profile response populates user state; the JWT remains in tab-scoped `sessionStorage`, and passwords are never persisted. Public registration does not receive or store a token and assigns the standard sales-representative role on the server.

`src/routes/ProtectedRoute.jsx` gates the CRM workspace, redirects authenticated users away from login/registration, preserves a protected destination through login, and provides a reusable role check. The Dashboard uses the authenticated profile role and `GET /api/dashboard/summary`; it fills metrics omitted from a role-specific summary only through analytics endpoints whose backend routes permit that role. Sales representatives see their assigned Lead counts and role-visible Tasks, sales managers see team-assigned Lead counts, and marketing managers receive the general Lead analytics endpoint. Company intent, active-campaign performance, task status, and lead stages use backend values rather than client-generated samples. Backend authorization remains authoritative for API operations. The API client attaches the stored Bearer token by default, excludes public auth requests, and dispatches a session-invalid event only for authenticated HTTP 401 responses; ordinary 403 responses do not log the user out. There is no refresh-token endpoint.

## Backend process and request flow

`backend/src/server.js` loads the root `.env`, creates one Node HTTP server, attaches Express and Socket.IO to it, connects to MongoDB, and only then starts listening. Startup exits on a missing `MONGO_URI`, failed MongoDB connection, or listener error. `SIGINT` and `SIGTERM` close Socket.IO/HTTP and MongoDB. `backend/src/config/db.js` owns the Mongoose connection; `backend/src/app.js` configures HTTP middleware and mounts API routers.

Backend responsibilities are separated by route, controller, service, model, middleware, validation, and utility modules. Protected request flow is authentication → role authorization where required → request validation → controller/service/model. `backend/src/middleware/errorHandler.js` is registered after routes. Public tracking has a smaller JSON body limit and its own CORS and rate-limit middleware before it reaches the general API parser. The API currently exposes auth/users, Company, Contact, Lead, Activity, Campaign/CampaignAccount, Task, Notification, dashboard and analytics routes, plus health.

## Persistence and data relationships

MongoDB stores Users, Companies, Contacts, Leads, Activities, Campaigns, CampaignAccounts, Tasks, and Notifications as Mongoose collections. ObjectId references represent relationships; MongoDB does not enforce foreign keys. Controllers validate references where the API contract requires it. Deletion does not automatically cascade to related collections.

Companies own no embedded Contacts or Leads: those records refer to a Company. Leads can reference a Contact, current assigned User, and an explicitly attributed Campaign. Campaign-to-Company targeting uses the unique `(campaign, company)` CampaignAccount join record. Campaign analytics count only direct Lead and Activity campaign references; Company targeting alone does not imply attribution. Tasks reference their creator and assignee and may reference a Company or Lead. Notifications reference one recipient and optional related CRM records.

Detailed schemas, enums, indexes, and relationships are documented in [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

## Authentication, authorization, and validation

HTTP requests use a Bearer JWT. Authentication verifies the signature, loads the current User, and matches role and hidden `tokenVersion`; role/password changes increment the version and disconnect active sockets. Authorization remains route-specific. For example, Company and Contact management is limited to admins/sales managers; campaign targeting has a separate role policy; Task record visibility depends on creator/assignee and role; notification access is restricted to the recipient.

Request schemas validate body, path, and query input before controller logic. The centralized error handler returns `{ "status": "error", "message": "..." }`, with safe validation field details and development-only debug frames. Production error responses omit internal details. See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for all routes, request/response examples, permissions, and validation rules.

## Tracking and intent scoring

The public `POST /api/tracking` endpoint accepts anonymous visitor events only; it rejects CRM Company/Campaign claims and does not update Company scores. Authenticated Activity creation is used for trusted CRM-associated events. Intent scores are calculated by a reusable service from event-type weights and capped at 100; low, medium, and high bands are 0–39, 40–69, and 70–100. The current API has no automatic notification or public-tracking score-generation trigger.

## Socket.IO notifications

Socket.IO uses the same HTTP server, authenticates the current User with the JWT, and joins the socket to `user:<userId>`. `emitNotificationToRecipient(notificationId)` emits only to the notification recipient's room and uses a safe field allowlist. It returns false when no recipient socket is connected. Socket.IO does not persist or generate notifications; REST notification access is independently restricted to the authenticated recipient. The frontend client does not yet integrate the socket transport.

## Environment and deployment boundaries

`MONGO_URI`, `JWT_SECRET`, `PORT`, `NODE_ENV`, and optional `SOCKET_CORS_ORIGINS` are read from the process environment; local private settings belong in the ignored root `.env`. The public tracking and login rate limits are in-memory per process, not a distributed limiter. HSTS is emitted only when Express sees a secure request; a TLS-terminating proxy must set it unless proxy trust is intentionally configured.
