# Initial architecture

MarketPulse begins as three independent applications in one repository:

1. `frontend/client/` is the React and Vite CRM frontend.
2. `frontend/demo-website/` is a separate React and Vite demo business website.
3. `backend/` is a Node.js and Express API.

Each application owns its dependencies and run scripts. The backend keeps Express configuration in `src/app.js`; `src/server.js` starts the HTTP server. Its initial API surface contains only `GET /api/health`. The two frontends each have their own Vite entry point and welcome page.

The backend source folders (`config`, `models`, `controllers`, `routes`, `middleware`, `services`, and `utils`) provide places for related code. `src/config/db.js` exports a reusable Mongoose connection function. `src/server.js` loads the root `.env`, waits for MongoDB to connect, and only then starts the Express server. If the URI is missing or the connection fails, startup stops with an error.

The connection string is supplied through the root `MONGO_URI` environment variable. Put a private value in a local root `.env` file; `.env.example` shows the variable name with a placeholder. The initial Mongoose model is `src/models/User.js`; no authentication or other domain modules are included.

For local macOS development, MongoDB Community Server runs as a Homebrew service and listens on loopback at port 27017. The local MarketPulse database URI is `mongodb://127.0.0.1:27017/marketpulse`; the database is created by MongoDB when data is first written. Homebrew installation and service commands are documented in the README and use MongoDB's official tap.

## Notification Socket.IO infrastructure

The backend uses one shared Node HTTP server for Express and Socket.IO. `src/config/socket.js` attaches the Socket.IO server, while `src/services/notificationSocketService.js` owns notification room membership and recipient event delivery.

Sockets authenticate with the existing JWT verification utility. The JWT `sub` claim becomes the recipient identity and determines membership in a `user:<recipientId>` room. The service emits `notification:new` only to that recipient room and uses a safe notification field allowlist.

Socket.IO does not create notifications and does not run notification-generation triggers. Notification producers can use the reusable `emitNotificationToRecipient(notificationId)` service in a future task. Frontend Socket.IO integration is outside this architecture phase.

## Backend authentication and request hardening

HTTP and Socket.IO authentication verify the signed JWT and check its subject, role, and `tokenVersion` against the current User record. Password or role changes increment the hidden token version; those changes and account deletion also disconnect active sockets for that user. Deleted accounts and stale credentials are rejected on subsequent authentication.

The public website tracking endpoint accepts visitor-only events and cannot set CRM Company or Campaign attribution. Authenticated Activity APIs remain the path for CRM-associated events. Login and public tracking have bounded per-process IP rate limits. The Express app sets baseline browser security headers; HSTS is conditional on Express observing a secure request, so TLS-terminating deployments must provide HSTS at the proxy unless proxy trust is intentionally configured.
