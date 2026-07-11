# Contributing

Thanks for helping improve `the-artifact`.

## Development Setup

1. Install dependencies:

   ```bash
   bun install
   ```

2. Copy the local env template:

   ```bash
   cp .env.example .env.local
   ```

3. Create or select a Convex deployment:

   ```bash
   bunx convex dev
   ```

4. Start the web app:

   ```bash
   bun dev
   ```

The app runs at `http://localhost:3001` by default.

## Before Opening a Pull Request

Run the core checks:

```bash
bun test:once
bun run typecheck
bun run lint
bun run build
bun audit --audit-level=high
```

When changing Convex code, read `convex/_generated/ai/guidelines.md` first and
run `bunx convex codegen` after adding or renaming Convex modules.

## Contribution License

This project is licensed under Apache-2.0. Unless you explicitly state
otherwise, any contribution you intentionally submit is licensed under the same
Apache-2.0 terms.

## Public Repo Hygiene

Do not commit local secrets, `.env.local`, `.factory/`, private deployment
notes, production tokens, screenshots containing tokens, or generated artifacts
that expose customer or validator data.
