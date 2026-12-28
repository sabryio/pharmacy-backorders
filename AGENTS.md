

## Data policy

This is a development project. There is no backwards compatibility and the data is worthless. Prefer data loss: never backfill, migrate, or preserve existing rows, and never spend effort on keeping old data working. Every schema change means a clean slate.
Queries are held to the same bar: never loop queries over rows (N+1). Resolve related data with one batched lookup or a join, and check for N+1 on every change that reads children of a list, before it is called done.

## UI SDK first

UI primitives come from `@ui-sdk/react` + `@ui-sdk/core` (public npm, headless parts), use `Field`/`FieldControl`/`FieldError` instead of hand-rolled label and error markup, and give every submit `Button` a promise onClick so its pending state works. The SDK reads the page direction, so every swap is verified in Arabic.

## Rules

- Delete, never orphan: anything a change makes unreachable is removed in that same change — files, components, hooks, schemas, routes, types, exports, assets, tests. When you change functionality, the code path it replaced goes with it (old handler, dead branch, unused prop, superseded helper, stale fixture): no commented out code, no `_old`/`_v2` copies, no "keep for reference" files, no unused exports parked for later. Verify with `bunx fallow` and rg: if nothing imports, calls, or routes to it, it does not stay.

- Every read is an audit, and every finding lands in [BUGS.md](BUGS.md): whenever you search or analyze the app to answer a question, plan a change, or write a guide, log every defect you meet (an absolute stock write after an unlocked read, `MAX(...) + 1` document numbering without a lock, missing input validation, N+1 reads, swallowed errors, stale caches) as a row in `BUGS.md` before anything else — date, symptom, the correct behavior, the test that proves it, and the commit once it lands. That row is the record even when the fix is outside the current change; report it to the user too, and fix it in the same change only when that fix is the task. Never leave a bug you found unmentioned because it sat outside the change, and a row leaves this file when the tree proves the defect gone: a landed commit, a case that names it, or a test that would fail if it came back. A row that only looks done stays.

## Context files

- [apps/desktop/AGENTS.md](apps/desktop/AGENTS.md): React and Tauri desktop workspace overview, commands, conventions
- [apps/desktop/src-tauri/AGENTS.md](apps/desktop/src-tauri/AGENTS.md): Rust backend crates, clean architecture boundaries, persistence
- [packages/orpc-link/AGENTS.md](packages/orpc-link/AGENTS.md): `TauriLink` oRPC transport, stream routes, error mapping
- [packages/stream-client/AGENTS.md](packages/stream-client/AGENTS.md): Tauri `Channel` async iterable and stream lifecycle helpers

<!-- audit-stamp: 4867153 2026-12-28, run `git diff 4867153 HEAD` to see what changed since this doc was last reviewed -->
