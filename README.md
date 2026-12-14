# MarketPulse

MarketPulse is an AI-powered B2B Sales and Marketing Intelligence Platform. This repository starts with three independent applications: a CRM frontend, a demo business website, and an Express backend.

## Technology stack

- Frontends: React, Vite, and JavaScript
- Backend: Node.js, Express, Mongoose, dotenv, bcrypt, jsonwebtoken, and JavaScript

Each application has its own `package.json` and can be installed and run independently.

## Repository structure

```text
frontend/
  client/                 Main CRM frontend
  demo-website/           Separate demo business website
backend/                  Express API
docs/                     Architecture, decisions, API, and project notes
```

## Setup and run

Use Node.js and npm. From the repository root, install dependencies in each application:

```sh
cd backend && npm install
cd ../frontend/client && npm install
cd ../demo-website && npm install
```

Before starting the backend, create a root `.env` file and set `MONGO_URI` to your MongoDB connection string and `JWT_SECRET` to a strong private secret. Keep both values private; `.env` is ignored by Git. The root `.env.example` lists the required variable names with placeholders. The backend connects to MongoDB before it starts listening for requests.

### Local MongoDB on macOS

Install Homebrew using its [official instructions](https://brew.sh/). Then use MongoDB's [official macOS Homebrew instructions](https://www.mongodb.com/docs/manual/administration/install-community-macos/?macos-method=brew):

```sh
brew tap mongodb/brew
brew trust mongodb/brew
brew update
brew install mongodb-community@9.0
brew services start mongodb-community@9.0
```

The Community formula includes MongoDB Shell as a recommended dependency. If `mongosh` is still unavailable after installation, install it separately with `brew install mongosh`. Verify the installation and connect locally with:

```sh
mongod --version
mongosh --version
brew services list
mongosh "mongodb://127.0.0.1:27017/marketpulse"
```

The backend's local `.env` settings are `MONGO_URI=mongodb://127.0.0.1:27017/marketpulse`, `PORT=3000`, and `NODE_ENV=development`. Start it with `cd backend && npm run dev` after the MongoDB service is running.

The backend's Mongoose model is `backend/src/models/User.js`. `POST /api/auth/register` creates users through that model and hashes passwords with the existing bcrypt utility. `POST /api/auth/login` verifies credentials and returns a one-day JWT. Authenticated users can retrieve or update their own name and email with `GET /api/users/profile` and `PUT /api/users/profile`; role and password are not editable through the profile API. Admin-only user management is also available. See [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) for endpoint details.

### Local demo accounts

With MongoDB running and the root `.env` configured, create or update the four local demo users by running:

```sh
cd backend && npm run seed
```

All four accounts use the local-development password `MarketPulseDemoOnly!2026`:

| Email | Role |
| --- | --- |
| `admin@marketpulse.local` | `admin` |
| `manager@marketpulse.local` | `sales_manager` |
| `sales@marketpulse.local` | `sales_representative` |
| `marketing@marketpulse.local` | `marketing_manager` |

These accounts and this shared password are for local development and demos only. Never use them in production. The seed command updates only these fixed demo email addresses, hashes the password, preserves unrelated records, and can be rerun safely.

Start each application from its own directory:

```sh
# backend (http://localhost:3000)
cd backend && npm run dev

# CRM frontend (http://localhost:5173)
cd frontend/client && npm run dev

# demo website (http://localhost:5174)
cd frontend/demo-website && npm run dev
```

The demo website sends best-effort visitor events to the backend at `http://localhost:3000` by default. To use another backend URL, copy `frontend/demo-website/.env.example` to `frontend/demo-website/.env.local` and set `VITE_TRACKING_API_URL`. The backend's tracking CORS policy allows the local demo origins on port `5174`; it does not enable CORS for the other API routes. Visitor IDs are stored in local storage and session IDs in session storage. Tracking is anonymous and should not include personal details.

The backend health endpoint is `GET http://localhost:3000/api/health`; registration and login are `POST /api/auth/register` and `POST /api/auth/login`. Admin-only user management is available at `/api/users` and `/api/users/:id` for list, get, update, and delete operations. See [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) for request and response details. Each frontend can also be production-built with `npm run build` from its directory.

See [docs/architecture.md](docs/architecture.md) for the initial architecture and [docs/TESTING.md](docs/TESTING.md) for the recorded project checks.
