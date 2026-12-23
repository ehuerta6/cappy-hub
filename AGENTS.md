# Cappy Hub agent guidance

## Project and sources

- Coding Interview Club (CIC) operates Cappy Hub, its internal administrative application.
- Officers, Events, and Points are core product domains. The Dashboard summarizes product data rather than becoming an independent system. Other workflows belong only when already established by the Product & Technical Specification or explicitly approved.
- [`docs/README.md`](docs/README.md) is the navigation index for product contracts, visual guidance, journeys, database references, and operations. The current Cappy Hub **Product & Technical Specification** at [`docs/product/design-doc.md`](docs/product/design-doc.md) remains the primary source of truth for product behavior, terminology, scope, and technical decisions.
- After that, use the user's newest explicit decision, approved feature specifications, the active GitHub Issue and accepted clarifications, repository documentation and migrations, then existing code as evidence of current implementation.
- Existing code does not automatically redefine intended product behavior.
- When authoritative sources materially conflict, surface the conflict instead of silently inventing or choosing a requirement.
- Read surrounding implementation before editing.

## Product decisions and implementation

- The active GitHub Issue is the implementation scope boundary.
- **Choose the simplest approach that meets the current need well. Do not add features, restrictions, or infrastructure based on assumed needs. If an assumption affects the design, state it explicitly and confirm it with the user before relying on it.**
- Reuse established project patterns before introducing new abstractions.
- Avoid unrelated refactors. Only change architecture or add dependencies when there is a concrete need.
- Update meaningful tests when behavior changes.
- Do not silently include additional work discovered while implementing an Issue. Surface it separately.
- The frontend uses Next.js, React, TypeScript, and Tailwind CSS. The backend uses Supabase/PostgreSQL.
- Inspect the repository and `package.json` before assuming framework versions, APIs, dependencies, scripts, or conventions.
- For UI work, [`docs/design.md`](docs/design.md) is the stable entry point and [`docs/design/`](docs/design/) contains the visual and interaction references. Product requirements and permissions always outrank design recommendations.

## Database and security

- `supabase/migrations/` is the source of truth for database schema and reproducible database behavior.
- `supabase/seed.sql` contains synthetic local development and test data only.
- Use PostgreSQL keys, nullability, uniqueness, checks, foreign keys, and other appropriate constraints for invariants that must hold regardless of client behavior.
- Keep Row Level Security enabled where required.
- Enforce sensitive authorization at a trusted database or server boundary. Do not rely only on hidden or disabled UI controls.
- Never expose Supabase service-role or other privileged credentials to browser code.
- Never use production data for development or testing.
- Never copy synthetic local data into production or deploy `supabase/seed.sql` to production.
- Schema changes must be reproducible through migrations. Manual Supabase Dashboard or SQL editor changes are not the project source of truth.
- Regenerate and check database types when schema changes require it.
- Use `database-change` for schema, migrations, constraints, RLS, database functions, authorization, generated database types, or other persistent database behavior.
- Use `local-database-workflow` for local Supabase state, pgTAP, database-backed test state, seeded development state, database connection failures, and transitions between those states.
- Never run the full database-backed test suite against arbitrary local database state.

## Workflow skills

Reusable project workflows live in `.agents/skills/`.

When a workflow applies, read its `SKILL.md` before performing that workflow.

Before changing established product behavior, inspect `knowledge/README.md` and search only for task-relevant decisions; follow canonical links and keep the source precedence above. For Cappy Hub capability discovery, slice maintenance, or coverage audits, use `.agents/skills/cappy-knowledge/SKILL.md` alongside the reusable `project-knowledge` workflow. At delivery, consider only genuinely new verified context that belongs in `knowledge/`; add capability entries only for behavior shipped on `main` or historical workflows needed to explain current records. Skip notes when a canonical source already owns it.

- unresolved product or technical decisions → `.agents/skills/grill-me/SKILL.md`
- planning dependencies and execution batches across existing GitHub Issues → `.agents/skills/issue-flow/SKILL.md`
- resolved decisions needing a durable feature specification → `.agents/skills/to-spec/SKILL.md`
- approved work needing GitHub Issues → `.agents/skills/to-issues/SKILL.md`
- implementing one approved Issue → `.agents/skills/implement-issue/SKILL.md`
- GitHub issue, branch, commit, Pull Request, or merge workflow → `.agents/skills/github-flow/SKILL.md`; follow the repository workflow documents for Cappy Hub conventions
- substantial debugging → `.agents/skills/debug-with-evidence/SKILL.md`
- schema, migrations, constraints, RLS, database functions, authorization, or generated database types → `.agents/skills/database-change/SKILL.md`
- local Supabase or database-test state → `.agents/skills/local-database-workflow/SKILL.md`
- final implementation validation → `.agents/skills/verify-change/SKILL.md`
- independent implementation or Pull Request review → `.agents/skills/review-pr/SKILL.md`
- Google Calendar mirror, recovery, credentials, tests, or documentation changes → `.agents/skills/cappy-google-calendar-review/SKILL.md` alongside `review-pr`; also use database workflows when schema or database behavior changes.
- For Codex, when an independent review is useful, delegate to the `cappy-pr-reviewer` subagent (definition: `.codex/agents/cappy-pr-reviewer.toml`); for database/security changes, add the focused `cappy-database-reviewer` subagent (definition: `.codex/agents/cappy-database-reviewer.toml`). These agents are optional reviewers, not formal GitHub approvals or substitutes for required checks.
- retrieving, recording, reconciling, or reviewing durable project context → `.agents/skills/project-knowledge/SKILL.md`; for capability catalog/slices and coverage work, also use `.agents/skills/cappy-knowledge/SKILL.md` and follow `knowledge/README.md`
- UI/UX shaping, critique, audit, hardening, or polish → `.agents/skills/impeccable/SKILL.md`
- continuing unfinished work in another chat, agent, or session → `.agents/skills/handoff/SKILL.md`
- writing or maintaining `AGENTS.md`, skills, or other agent instructions → `.agents/skills/writing-for-agents/SKILL.md`

Do not force a workflow onto a simple task.

Project-specific requirements, repository documentation, and explicit user decisions override generic workflow defaults.

## Delivery

- Do not develop directly on `main`.
- Follow the repository's current development, Git, Pull Request, validation, and database documentation instead of duplicating those procedures here.
- Keep each Issue, branch, and Pull Request focused on one logical change.
- Use the repository's established commit and Pull Request conventions.
- Link implementation Pull Requests to their Issue when applicable.
- Do not claim a test, lint, typecheck, build, database check, browser check, or other validation passed unless it actually ran successfully.
- Before considering meaningful implementation complete, verify the requested behavior, run the applicable repository checks, and inspect the final diff for unintended changes.
- Do not merge unless explicitly authorized.
- Keep the application and its documentation understandable for future CIC officers.

## Documentation maintenance

- Keep evergreen documentation free of editorial creation/last-updated dates and date-stamped filenames. Preserve dates that define product behavior, migration identity, or necessary historical evidence.
- Track active plans and execution status in GitHub Issues and Pull Requests, not temporary plan documents in the repository.
- After implementation, remove task-specific plans and execution notes unless they contain unique approved decisions, constraints, or evidence; move only that durable context into its canonical source or `knowledge/` first.
- Do not remove an authoritative source or unique historical evidence just because it is old. Check its owner, references, and continuing use before pruning it.

## Testing policy

- Use agent-driven interactive browser validation against the local application with synthetic data when it materially improves confidence in UI interaction, navigation, client state, asynchronous behavior, or visual changes. Existing supported browser-control tools may be used for real interactions and temporary console, network, or performance inspection. Do not require browser validation for every PR or generate persistent screenshots automatically.
- Do not add browser-testing dependencies, committed E2E suites, CI/CD or deployment browser automation, or unapproved global browser configuration. Never use production data/accounts or automate production administrative workflows. Preview and Production smoke checks remain HTTP-only.
- Use Vitest, PostgreSQL/pgTAP, migration and upgrade checks, authorization/RLS and integration tests, ESLint, Prettier, TypeScript, and production builds where applicable.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
