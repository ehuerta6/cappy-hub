# Cappy Hub

[![CI](https://github.com/ehuerta6/CappyHub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ehuerta6/CappyHub/actions/workflows/ci.yml?query=branch%3Amain)
[![Production deployment](https://github.com/ehuerta6/CappyHub/actions/workflows/deploy-production.yml/badge.svg?branch=main)](https://github.com/ehuerta6/CappyHub/actions/workflows/deploy-production.yml?query=branch%3Amain)

![Next.js](https://img.shields.io/badge/Next.js-black?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)

![PWA](https://img.shields.io/badge/PWA-5A0FC8)
![Internal](https://img.shields.io/badge/Access-Internal-64748b)

Cappy Hub is the internal administrative application for the **Coding Interview Club (CIC)**. It helps officers manage officers, events, participation, points, warnings, and administrative activity.

The application uses Next.js, React, TypeScript, Supabase, PostgreSQL, Tailwind CSS, and Vitest. The project is maintained by CIC members and is intended to stay understandable for future officers.

## Quick start

```bash
npm ci
npm run local:dev
```

`npm run local:dev` starts the lightweight local Supabase stack (Postgres, Auth, PostgREST, and Kong), checks for the synthetic seed and local Auth accounts, updates `.env.local`, and starts the Next.js dev server. Use `npm run local:dev -- --reset` to discard local data and recreate the seed and accounts. Add `--studio` to start the full Supabase stack, including Studio. See [Local development](docs/local-development.md) for account availability and setup details.

## Documentation

- [Documentation index](docs/README.md): navigate product, design, journeys, data references, and operational guides.
- [Product & Technical Specification](docs/product/design-doc.md): canonical product behavior, domain lifecycles, authorization, and technical invariants.
- [Getting started](docs/getting-started.md): prerequisites and first-time setup.
- [Local development](docs/local-development.md): local Supabase, test accounts, Studio, and environment variables.
- [Contributing](docs/contributing.md): issues, contribution scope, and proposing ideas.
- [Development workflow](docs/development-workflow.md): branches, local checks, commits, and pushing work.
- [Pull requests](docs/pull-requests.md): review and merge expectations.
- [Database development](docs/database-development.md): migrations, local and production data, and the automated production deployment flow.
- [Recurring schedules](docs/recurring-series.md): scope choices, schedule segments, and history preservation.
- [Useful commands](docs/useful-commands.md): common application, test, and database commands.
- [Maintainers](docs/maintainers.md): project ownership and maintenance principles.
