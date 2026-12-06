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
3. **Vercel.** Import the GitHub repo and name the project `productivity989`, which gives you `productivity989.vercel.app`. Set `DATABASE_URL` to the Neon connection string. The API creates or updates its tables on startup.
4. **Accounts.** Everyone signs up on the site, and each account only sees its own courses and assignments. Assignments from before accounts existed belong to no one until you claim them:
   ```sh
   node scripts/claim.mjs <username>           # preview
   node scripts/claim.mjs <username> --apply   # move them into that account's current semester
   ```

5. **Spring 2026 courses.** `npm run migrate` dropped them; this puts them back from its backup as Semester 1 (hidden until you check them in "view all courses"):
   ```sh
   node scripts/restore-spring.mjs <username>           # preview
   node scripts/restore-spring.mjs <username> --apply
   ```

## Local dev

```sh
npx vercel link   # once
npx vercel env pull .env.local
npx vercel dev
```
