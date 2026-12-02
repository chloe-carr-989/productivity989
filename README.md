# Productivity 2.0

A lean version of the productivity app with only the assignments calendar. It's a Vite + React front end with one Vercel function (`api/assignments.js`), backed by its own Neon Postgres database.

## Setup

1. **Database.** Create a new Neon project and copy its connection string.
2. **Slim the database down to what v2 uses.** Only Fall 2026 assignments are kept, and nested tasks become "parent - child".
   ```sh
   npm install
   npm run migrate                                  # preview only
   npm run migrate -- --apply                       # back up everything to backups/, then apply
   npm run migrate -- --apply --drop-other-tables   # also drop every table except assignment
   ```
   The script uses `NEON_DATABASE_URL` from `~/.secrets/productivity.env`.
3. **Vercel.** Import the GitHub repo and name the project `productivity989`, which gives you `productivity989.vercel.app`. Then set these environment variables:
   - `DATABASE_URL`: the v2 Neon connection string
   - `APP_PASSWORD`: optional but recommended. Without it, anyone with the URL can read and edit.

## Local dev

```sh
npx vercel link   # once
npx vercel env pull .env.local
npx vercel dev
```
