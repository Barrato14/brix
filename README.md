# Nexora

A responsive discovery and personal-workspace web prototype, styled around the NEXORA UI direction: deep graphite/navy surfaces, restrained violet accents, high-contrast typography, and mobile-first navigation.

## Current experience

- Home dashboard and curated discovery cards
- Search and topic filtering
- Save/unsave discoveries
- Personal collections (create and rename)
- Workspace notes (create and delete)
- Activity timeline
- Profile and local preferences
- Browser-local persistence using localStorage
- Responsive layouts for desktop, tablet, and mobile

## Run locally

No build step is required. Open `index.html` in a browser, or serve the repository root:

```bash
npx serve .
```

## Deployment

The project is a static site and can be deployed from the repository root on Vercel. No build command or output directory is required.

## Important prototype boundaries

This version uses sample discovery content and browser-local storage. It does not yet include real user accounts, server-side authorization, cloud persistence, social graph, live notifications, moderation workflows, or an admin console. Do not treat localStorage as secure storage for private data. Those capabilities require a backend, database schema, authentication provider, environment configuration, and security review.

## Next engineering phases

1. Stabilize the static experience and accessibility.
2. Add a typed API/backend and database migrations.
3. Implement secure authentication, sessions, and role-based authorization.
4. Move saved items, collections, notes, and activity to server persistence.
5. Implement moderation, audit logs, admin workflows, tests, and production observability.


## Backend foundation (in progress)

The first backend layer is now scaffolded with TypeScript, Vercel Functions, Prisma, and PostgreSQL.

### Data model

The initial migration defines users and OAuth account/session records, discovery content, saved items, collections and collection items, workspace notes, activity events, follows, notifications, moderation reports, and audit logs. Foreign keys, uniqueness constraints, and common query indexes are included.

### Configure a database

1. Provision a PostgreSQL database with TLS enabled.
2. Copy `.env.example` to `.env` for local development.
3. Set `DATABASE_URL` to the provider's pooled/runtime connection string.
4. Set `DIRECT_URL` to its direct connection string (or the same URL if the provider does not offer pooling).
5. Install dependencies with `npm install`.
6. Generate the client with `npm run db:generate`.
7. Apply the committed migration with `npm run db:migrate:deploy`.
8. Load the starter discovery records with `npm run db:seed`.

Set both variables in the Vercel project environment before using database-backed functions. Do not commit real credentials. Use separate database instances or credentials for preview and production.

### Public discovery API

- `GET /api/discoveries?limit=12&category=Design&q=calm` lists published discoveries with bounded pagination.
- `GET /api/discoveries/:slug` returns one published discovery.

Both endpoints expose published content only, validate query input, cap page size, and return generic service errors without leaking database details. They return an empty list until the database migration and seed are applied.

### API health check

`GET /api/health` returns a minimal service/database status. It does not expose connection details. Until a database URL is configured, it intentionally returns HTTP 503 with `not_configured`.

### CI

GitHub Actions validates the Prisma schema and runs Prisma client generation plus TypeScript type-checking on pushes and pull requests to `main`.

This is infrastructure scaffolding only: no public data CRUD or authentication endpoints are exposed yet. All user-owned queries must be scoped to the authenticated user in the service layer before any such routes are added.


### Authentication foundation

The first account-security routes are implemented:

- `POST /api/auth/register` creates an account and sends an email-verification link through Brevo.
- `POST /api/auth/verify-email` consumes a one-time, 30-minute verification token.
- `POST /api/auth/forgot-password` requests a password-reset email without revealing whether an account exists.
- `POST /api/auth/reset-password` consumes a one-time, 30-minute reset token and revokes all existing sessions.
- `GET /api/auth/google` starts Google OAuth with state validation and PKCE; the callback verifies the Google ID token audience and verified email before creating a session.
- `POST /api/auth/login` verifies scrypt password hashes and creates a database-backed session.
- `GET /api/auth/me` returns the current verified account.
- `POST /api/auth/logout` revokes the current session.

Sessions use random opaque tokens stored only as SHA-256 hashes in PostgreSQL and an HttpOnly, SameSite=Lax cookie. Mutating browser requests validate the request origin. Authentication endpoints use Upstash sliding-window rate limits and fail closed when rate limiting is not configured. Passwords are never stored in plaintext; login errors do not reveal whether an email exists.

Configure `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `APP_URL`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` in Vercel and local environment settings. Register the exact callback URL `${APP_URL}/api/auth/google/callback` in Google Cloud OAuth settings. The static NEXORA sign-in modal is connected to these endpoints, including registration, sign-in, verification, password recovery, Google sign-in, session check, and sign-out. Email links return to the app root with a short-lived query token. The discovery workspace remains browser-local for now; cloud-sync and server-side ownership for saved items, collections, and notes are still separate work.

Apply the new migration before using these routes. No live database or provider credentials have been configured by this code change.
