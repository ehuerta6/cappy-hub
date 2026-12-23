# Useful Commands

```bash
# Local app environment (starts Supabase + seeds if needed + Next.js dev)
npm run local:dev
npm run local:dev -- --reset   # reset DB + re-seed before starting Next.js
npm run local:dev -- --studio  # also start Supabase Studio

# Individual local Supabase & app commands
npm run local:start            # lightweight stack (Postgres, Auth, PostgREST, Kong)
npm run local:start:full       # full stack including Studio, Mailpit, Storage
npm run local:setup
npm run local:reset
npm run local:stop
npm run dev

# Formatting
npm run format
npm run format:check

# Code quality
npm run lint
npm run typecheck

# Production build
npm run build

# Unit tests and combined fast checks
npm run test:unit
npm run check

# Database tests (reset the local DB to migrations-only state first)
npm run db:start
npm run db:reset
npm run test:db
# Or run the full Vitest suite, including database tests
npm test

# Other database checks (see database-development.md for safe order)
npm run test:db:upgrade
npm run test:local-seed

# Generated database types
npm run db:types
npm run db:types:check

# Optional integration test; writes to the approved CAPPYHUB TEST calendar
npm run calendar:publish-test
```

`test:db:upgrade` and `test:local-seed` both change local database state. Follow [Database Development](database-development.md#database-test-stack) for their safe order and recovery. The calendar publication test makes real Google Calendar API writes and needs approved access; see [Google Calendar](google-calendar.md).

Production migrations and application deployment run automatically after a successful CI run for `main`. See [Production deployment](database-development.md#production-deployment) for its required GitHub and Vercel configuration and failure behavior. Do not run production migration commands manually.
