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
