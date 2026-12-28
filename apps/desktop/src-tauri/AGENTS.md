# Native backend

## Overview

Tauri 2 shell and Rust workspace for the desktop app. The Cargo workspace contains `pharmacy-domain`, `pharmacy-application`, `pharmacy-infrastructure`, and the independent `tauri-plugin-stream-hub`. Dependencies point inward, with the Tauri layer in `src/` acting as presentation.

## Key files

| File                              | Owns                                                                       |
| --------------------------------- | -------------------------------------------------------------------------- |
| `Cargo.toml`                      | Tauri app package and workspace root for `crates/*`                        |
| `src/lib.rs`                      | Tauri setup, plugin registration, commands, window reveal fallback         |
| `src/workspace.rs`                | Managed workspace state, command handlers, input DTOs, stream mapping      |
| `src/error.rs`                    | `ApiError` wire shape and mapping from application errors                  |
| `src/window_chrome.rs`            | Windows DWM rounded corners and border cleanup                             |
| `crates/domain/`                  | Rich models, private fields, typed builders, getters, domain rules         |
| `crates/application/`             | `WorkspaceService`, repository and update ports, error types               |
| `crates/infrastructure/`          | SQLite schema, SeaORM entities and typed stores, seed CSVs, wire snapshots |
| `crates/tauri-plugin-stream-hub/` | Reusable broadcast stream plugin registered as `stream-hub`                |

## Commands

Run from the repository root:

```bash
cargo fmt --all --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check
cargo check --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml
cargo test --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml
```

## Conventions

- Keep dependencies pointing inward: infrastructure depends on application and domain, application depends on domain, and `pharmacy-domain` has no Tauri or serde dependency.
- Domain models use private fields with `typed-builder` constructors and `derive-getters` accessors; timestamps use `chrono` and errors use `thiserror`.
- Persistence is SQLite through SeaORM 2 in `pharmacy-infrastructure`. Each table has a typed store in `src/stores/`, and the repository loads relations with `load_many` instead of per row queries.
- Seed data lives in `crates/infrastructure/seed/*.csv` and is loaded with the `csv` crate.
- Workspace mutations clone the aggregate, apply the domain rule, save the draft, swap in memory state, and publish a fresh wire snapshot. A failed rule or save must leave memory state and subscribers unchanged.
- Commands map failures through `ApiError`; the frontend contract expects coded oRPC errors.
- Live updates use `StreamHub` and typed `Broadcaster<T>` handles from `tauri-plugin-stream-hub`. The plugin is app independent and requires the `stream-hub:default` capability permission.

## Gotchas

- Schema changes are breaking by project policy: reset instead of writing migrations. `WorkspaceRepository::load` rejects unsupported schema versions and surfaces a delete and reopen message.
- The database lives at `workspace.sqlite` inside the Tauri app data folder; tests use shared in memory SQLite through `open_in_memory_database`.
- Windows chrome polish in `src/window_chrome.rs` is gated by `#[cfg(target_os = "windows")]`.
- The stream hub plugin attaches cleanup on page load. Apps register `.plugin(tauri_plugin_stream_hub::init())` and grant `stream-hub:default`.

## Related specs

None yet.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._

<!-- audit-stamp: 0ac3a00 2026-12-28, run `git diff 0ac3a00 HEAD` to see what changed since this doc was last reviewed -->
