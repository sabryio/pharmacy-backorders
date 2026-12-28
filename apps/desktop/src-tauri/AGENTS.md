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

## Adding a feature

Every new workspace feature crosses the same four layers. Keep each layer doing only its job.

1. Domain (`crates/domain/src/<feature>.rs`)
   - Give each model private fields and derive `Clone, Debug, PartialEq, Eq, TypedBuilder, Getters`.
   - Put `#[builder(setter(into))]` on every owned `String` field. Leave integers, booleans, enums, and vectors with their direct setters.
   - Derive `Clone, Copy, Debug, PartialEq, Eq` for small state enums such as statuses and priorities, and put transitions in methods on the enum.
   - Put behavior on the model. Methods that change state take `&mut self` and return `Result<(), DomainError>`, and they must check every rule before changing a field.
   - Model user input as its own struct such as `NewRequest`, built with `TypedBuilder` and read through `Getters`. Its `validate` method trims and checks fields, then returns a `pub(crate)` validated struct.
   - Enums cannot hide their variant fields in Rust, so keep validation of enum inputs in the domain method that accepts them.
   - Coordinate cross entity rules in `Workspace`. Validate, look up related records, and check counters before any mutation. Issue IDs with `Counters`, never in outer layers.
   - Export the new public types from `crates/domain/src/lib.rs`.
   - Add behavior tests in `crates/domain/tests/workspace.rs`.

2. Application (`crates/application/src/service.rs`)
   - Add one `WorkspaceService` method per use case. Get time from `Clock`, get activity IDs from `ActivityIdGenerator`, then call `self.commit(|workspace| workspace.<use_case>(...))`.
   - Return `Result<Workspace, ApplicationError>`. The commit helper locks, clones, mutates the draft, saves, swaps, and publishes, so a failed rule or save leaves state untouched.
   - Add a port in `ports.rs` only for new outside I/O, time, or ID needs, and implement it in infrastructure.
   - Add use case tests in `crates/application/tests/workspace_service.rs` with fake ports.

3. Infrastructure
   - Entity: add `crates/infrastructure/src/entities/<table>.rs` with `#[sea_orm::model]`, `#[derive(DeriveEntityModel)]`, `#[sea_orm(table_name = "...")]`, a `String` primary key with `auto_increment = false`, a `position: i64` column for ordered lists, and `belongs_to` or `has_many` relations. Register it in `entities/mod.rs`.
   - Store: add `crates/infrastructure/src/stores/<table>.rs`. Define `Find`, `FindMany`, `Create`, `CreateMany`, `Update`, `UpdateMany`, `Delete`, and `DeleteMany` input structs with `TypedBuilder` and `Getters`. Put `#[builder(setter(into))]` on owned strings, `#[builder(default)]` on optional filters, and use `Option<Option<T>>` only when a filter must distinguish absent from null. Expose the standard eight methods and re-export the types from `stores/mod.rs`.
   - Bulk methods: use one batched query or one transaction. Never loop a query per row. `stores/bulk_update.rs` handles the batched `update_many` statement for every typed store.
   - Schema: add the entity to `sqlite::create_schema` in parent to child order. Bump `SCHEMA_VERSION` in the domain and in `apps/desktop/src/rpc/schemas.ts`. Reset old data instead of migrating.
   - Wire: add private DTOs in `wire.rs` with `camelCase` serialization and `From` conversions in both directions. Map status and state strings explicitly.
   - Seed: add CSV rows under `seed/` and build the domain models in `seed.rs` through their builders.
   - Repository: `load` uses batched queries and `load_many` for child rows. `save` runs in one transaction, deletes children before parents, inserts parents before children, and checks every foreign key on load.
   - Add store tests in `crates/infrastructure/tests/stores.rs` and repository tests in `crates/infrastructure/tests/sea_orm_repository.rs`.

4. Presentation (`apps/desktop/src-tauri/src/`)
   - Define private serde DTOs with `#[serde(rename_all = "camelCase")]` and private fields. Convert each DTO into the domain input struct with `From` and the domain builder. Keep serde out of the domain crate.
   - Keep each `#[tauri::command]` to one service call: check `state.service()?`, call the use case, map the result with `snapshot(...)`, and map errors with `ApiError::from`.
   - Register the command in `src/lib.rs` `generate_handler!`.
   - Add a `From<ApplicationError>` branch in `src/error.rs` only when you add a new error variant, and add the matching code to the oRPC contract in `apps/desktop/src/rpc`.
   - If the feature has a UI, add the matching Zod schema, contract procedure, hook, and screen under `apps/desktop/src`.

5. Check the result
   - Run `cargo fmt --all --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check`, `cargo check --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml`, and `cargo test --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml`.
   - Run `bun run test` and `bun run typecheck`.
   - Check that no relation read loops queries and no domain rule lives in a Tauri command or store.

## Related specs

None yet.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._

<!-- audit-stamp: f55ec95 2026-12-28, run `git diff f55ec95 HEAD` to see what changed since this doc was last reviewed -->
