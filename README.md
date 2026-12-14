# MarketPulse

MarketPulse is a multi-application B2B CRM and marketing analytics project. The repository contains an Express/MongoDB backend, a React CRM client, and a separate demo website that submits anonymous visitor events.

## Applications and technology

- `backend/`: Node.js, Express 5, Mongoose, MongoDB, JWT authentication, bcrypt password hashing, and Socket.IO.
- `frontend/client/`: React and Vite CRM application.
- `frontend/demo-website/`: independent React/Vite website used to exercise anonymous website tracking.

Each application has a separate package manifest, lockfile, dependency installation, and run command. No dependency is shared through a repository-level workspace.

## Repository layout

```text
backend/
  src/config/       MongoDB and Socket.IO setup
  src/controllers/  HTTP controllers
  src/middleware/   authentication, authorization, validation and errors
  src/models/       Mongoose schemas
  src/routes/       API route registration
  src/services/     analytics, scoring and notification delivery
  src/validation/   request schemas
  tests/            Node.js API/security integration tests
frontend/
  client/           CRM frontend
  demo-website/     separate visitor-tracking demo
docs/               API, architecture, database and testing documentation
postman/            exported collection and local environment
```

## Requirements and installation

Use Node.js 22 or newer, npm, and MongoDB 9.0-compatible local/server deployment. Install each app independently:

```sh
cd backend && npm ci
cd ../frontend/client && npm ci
cd ../demo-website && npm ci
```

Create a root `.env` using `.env.example` as a variable-name reference. Set private values locally; `.env` and `.env.*` are ignored by Git, while `.env.example` is tracked.

| Variable | Use |
| --- | --- |
| `MONGO_URI` | MongoDB connection string for the backend application database |
| `JWT_SECRET` | Private signing key used for HTTP and Socket.IO tokens |
| `PORT` | Backend HTTP port; defaults to `3000` |
| `NODE_ENV` | Environment mode; development error responses can include safe debug frames |
| `SOCKET_CORS_ORIGINS` | Optional comma-separated Socket.IO origin allowlist |

The backend connects to MongoDB before listening. Startup exits if `MONGO_URI` is missing or the connection/server fails.

### Local MongoDB on macOS

Follow MongoDB's [official macOS Homebrew instructions](https://www.mongodb.com/docs/manual/administration/install-community-macos/?macos-method=brew):

```sh
brew tap mongodb/brew
brew update
brew install mongodb-community@9.0
brew services start mongodb-community@9.0
mongosh "mongodb://127.0.0.1:27017/marketpulse"
```

For local development, a typical root `.env` uses `MONGO_URI=mongodb://127.0.0.1:27017/marketpulse`, `PORT=3000`, and `NODE_ENV=development`; generate a private `JWT_SECRET` rather than copying a placeholder.

## Run the applications

Run each command from its application directory:

```sh
cd backend && npm run dev                 # API at http://localhost:3000
cd frontend/client && npm run dev         # CRM client at http://localhost:5173
cd frontend/demo-website && npm run dev   # Demo site at http://localhost:5174
```

The backend health check is `GET /api/health`. The CRM frontend and demo website are independent apps. The demo site posts anonymous visitor-only events to the backend; its `VITE_TRACKING_API_URL` can be set in `frontend/demo-website/.env.local`. The backend allows tracking CORS from the demo site's local port only. Do not send personal information through anonymous tracking.

The CRM client reads `VITE_API_BASE_URL` from `frontend/client/.env.local` (copy `frontend/client/.env.example` for the same-origin `/api` default). During local development, Vite proxies `/api` to `API_PROXY_TARGET` (default `http://localhost:3000`), so browser requests do not require enabling cross-origin access on the backend. A production web server or reverse proxy must route the client origin's `/api` path to the backend. Vite variables are public browser configuration; never put credentials or secrets in them.

The CRM has backend-connected login and public registration pages, a shared authentication context, protected workspace routes, and a user menu with sign-out. It restores sessions through `GET /api/users/profile`, keeps the one-day access token in tab-scoped `sessionStorage`, and never persists passwords. Registration assigns the standard sales-representative role on the backend. The Dashboard displays live role-appropriate company, lead, campaign, and task analytics. The Companies page supports backend search, filtering, sorting, pagination, and role-authorized create, edit, and delete operations; the other CRM feature pages remain placeholders.

## Backend functionality

The backend provides registration/login, current-user profiles and password changes, admin user management, Companies, Contacts, Leads, Activities, visitor tracking, Campaigns and CampaignAccount targets, Tasks, Notifications, dashboard and detailed analytics, and Socket.IO notification delivery. Authentication checks the current User role/token version; route authorization and record-ownership scopes are applied according to the existing role policies.

Public registration creates only sales representatives. Local demo user seeding is available with `cd backend && npm run seed`; it updates only the four documented local demo accounts. The seed credentials are for disposable development environments only and must never be used in a deployed environment.

For route methods, request/response examples, validation rules, permission details, attribution semantics, and error responses, see [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md). Database relationships are described in [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md), and implementation boundaries are in [docs/architecture.md](docs/architecture.md).

## Testing and builds

The backend test command is `npm test` from `backend/`. API tests require a dedicated `TEST_MONGO_URI` whose database name ends in `_test`; tests create a unique run database and drop only that database. Never point `TEST_MONGO_URI` at the configured application database:

```sh
cd backend
TEST_MONGO_URI=mongodb://127.0.0.1:27017/marketpulse_test npm test
```

Without `TEST_MONGO_URI`, MongoDB integration checks are skipped; this does not verify the API workflows. The suite also includes Task 45 security tests. Run syntax checks with:

```sh
find backend/src backend/tests -name '*.js' -print0 | xargs -0 -n1 node --check
```

Build each frontend from its own directory with `npm run build`. See [docs/TESTING.md](docs/TESTING.md) for recorded commands/results and [postman/README.md](postman/README.md) for collection import and role testing.
