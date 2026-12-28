## Data policy

This is a development project. There is no backwards compatibility and the data is worthless. Prefer data loss: never backfill, migrate, or preserve existing rows, and never spend effort on keeping old data working. Every schema change means a clean slate.
Queries are held to the same bar: never loop queries over rows (N+1). Resolve related data with one batched lookup or a join, and check for N+1 on every change that reads children of a list, before it is called done.

## UI SDK first

UI primitives come from `@ui-sdk/react` + `@ui-sdk/core` (public npm, headless parts), use `Field`/`FieldControl`/`FieldError` instead of hand-rolled label and error markup, and give every submit `Button` a promise onClick so its pending state works. The SDK reads the page direction, so every swap is verified in Arabic.

## Rules

- Delete, never orphan: anything a change makes unreachable is removed in that same change — files, components, hooks, schemas, routes, types, exports, assets, tests. When you change functionality, the code path it replaced goes with it (old handler, dead branch, unused prop, superseded helper, stale fixture): no commented out code, no `_old`/`_v2` copies, no "keep for reference" files, no unused exports parked for later. Verify with `bunx fallow` and rg: if nothing imports, calls, or routes to it, it does not stay.

- Every read is an audit, and every finding lands in [BUGS.md](BUGS.md): whenever you search or analyze the app to answer a question, plan a change, or write a guide, log every defect you meet (an absolute stock write after an unlocked read, `MAX(...) + 1` document numbering without a lock, missing input validation, N+1 reads, swallowed errors, stale caches) as a row in `BUGS.md` before anything else — date, symptom, the correct behavior, the test that proves it, and the commit once it lands. That row is the record even when the fix is outside the current change; report it to the user too, and fix it in the same change only when that fix is the task. Never leave a bug you found unmentioned because it sat outside the change. A bug stays in `BUGS.md` while it is open; after you fix it and the tree proves the defect gone with a landed commit, a case that names it, or a test that would fail if it came back, remove its row from `BUGS.md` in the same change. A row that only looks done stays.

## Release workflow

Releases run locally from the repository root because CI is disabled. The commands are `bun run release:setup` and `bun run release:publish -- <version> [--notes <text>]`. The steps below match `apps/desktop/scripts/release-workflow.ts`.

1. Prerequisites for publish: a clean `main` branch, an authenticated `gh` session, a public origin repository, and a signing key at `~/.tauri/pharmacy-backorders.key` or in `TAURI_SIGNING_PRIVATE_KEY`. The key password comes from `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and never enters the repository.
2. Run `bun run release:setup` on a new machine or when rotating the key. It checks `gh` authentication and repository visibility, generates the keypair when missing, and writes the public key and update endpoint into `apps/desktop/src-tauri/tauri.conf.json`.
3. Run `bun run release:publish -- <version> [--notes <text>]` from the repository root. Publish refuses to start before writing any file when a prerequisite fails, the version is not strict SemVer or is not newer than `apps/desktop/src-tauri/tauri.conf.json`, the signing key is missing, the tag or GitHub release already exists, or `apps/desktop/src/data/changelog.json` is missing, invalid, or has a newest version that differs from `tauri.conf.json`.
4. Publish runs `bun run test` and `cargo test --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml`. A test failure leaves files unchanged.
5. Publish saves the original files, resolves the release notes once, captures one release timestamp, updates the version in `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml`, `apps/desktop/package.json`, and `apps/desktop/src-tauri/Cargo.lock`, prepends the release to `apps/desktop/src/data/changelog.json` before the build, removes old NSIS `_x64-setup.exe` and `.sig` files, and runs `bun run tauri build` with the signing key. The project key at `~/.tauri/pharmacy-backorders.key` wins over `TAURI_SIGNING_PRIVATE_KEY` when both exist.
6. Publish requires one NSIS installer and its `.sig`, verifies the signature against the updater public key in `tauri.conf.json`, and writes `apps/desktop/src-tauri/target/release/bundle/latest.json` with the same notes and timestamp as the new changelog entry.
7. Publish stages the four version files and `apps/desktop/src/data/changelog.json`, commits `release: v<version>`, creates tag `v<version>`, and pushes `main` and the tag atomically to `origin`.
8. Publish creates a draft GitHub release with the same resolved notes, uploads the installer, `.sig`, and `latest.json`, then marks the release as latest only after all three assets upload.
9. If a step fails before the push, publish restores the saved files including the changelog, resets the working tree to the original commit, and deletes a local tag it created. If a step fails after the push, it deletes a remaining draft release and reports the pushed tag and built file paths while leaving the pushed changelog entry in place.

## Context files

- [apps/desktop/AGENTS.md](apps/desktop/AGENTS.md): React and Tauri desktop workspace overview, commands, conventions
- [apps/desktop/src-tauri/AGENTS.md](apps/desktop/src-tauri/AGENTS.md): Rust backend crates, clean architecture boundaries, persistence
- [packages/orpc-link/AGENTS.md](packages/orpc-link/AGENTS.md): `TauriLink` oRPC transport, stream routes, error mapping
- [packages/stream-client/AGENTS.md](packages/stream-client/AGENTS.md): Tauri `Channel` async iterable and stream lifecycle helpers

<!-- audit-stamp: 0ac3a00 2026-12-28, run `git diff 0ac3a00 HEAD` to see what changed since this doc was last reviewed -->
