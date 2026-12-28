# Pharmacy Backorders

A Windows 11 desktop workspace for pharmacy special orders and supplier backorders. Use it when a customer asks for an item that is not on the shelf and the team needs to track the supplier order through to pickup.

The app follows the visual system in [styles.design.md](./styles.design.md).

## Workspace layout

This repository is a Bun workspace with shared packages and app entry points.

```text
pharmacy-backorders/
  package.json            # workspace root scripts
  apps/
    desktop/
      package.json
      index.html
      vite.config.ts
      tsconfig.json
      src/                # React app: routed pages, title bar, sidebar, oRPC layer
      src-tauri/          # Cargo workspace and native Windows app
        crates/
          domain/                 # pharmacy-domain rich models and business rules
          application/            # pharmacy-application use cases and ports
          infrastructure/         # pharmacy-infrastructure repository, wire, seed, adapters
          tauri-plugin-stream-hub/ # Tauri 2 plugin crate
      public/
  packages/
    orpc-link/            # tauri-orpc-link: TauriLink for oRPC procedures
    stream-client/        # tauri-stream-client: ChannelStream and watchTauriStream
  styles.design.md
```

The `tauri-plugin-stream-hub` crate is independent of the pharmacy app. It registers a Tauri plugin named `stream-hub` with a shared `StreamHub`, typed `Broadcaster<T>` handles, the `unsubscribe` command, and page load cleanup for every WebView. Apps register streams with `.plugin(tauri_plugin_stream_hub::init())` and add the `stream-hub:default` capability permission.

The native backend follows clean architecture across four layers. `pharmacy-domain` holds the rich models with private fields, `typed-builder` constructors, `derive-getters` accessors, `chrono` timestamps, and `thiserror` errors. `pharmacy-application` holds `WorkspaceService` and the repository, live update, clock, and activity id ports. `pharmacy-infrastructure` implements SQLite persistence through SeaORM v2 with typed stores for every table, the camelCase wire snapshot, CSV seed tables loaded with the `csv` crate, and the system clock and id adapters. `src-tauri/src` is the presentation layer with Tauri state, command handlers, input DTOs, channel stream mapping, and `ApiError` mapping. Dependencies point inward: infrastructure depends on application and domain, application depends on domain, and the domain crate has no Tauri or serialization dependency.

Each workspace mutation clones the current aggregate, applies the domain rule, saves the draft through the repository, replaces the in memory state, and broadcasts a fresh wire snapshot. A failed rule or a failed save leaves the in memory state and subscribers untouched.

The `tauri-stream-client` package wraps a Tauri `Channel` as an `AsyncIterable` and provides `watchTauriStream`, which opens a channel stream, yields values, and removes the Rust subscription through the plugin when closed or aborted.

The `tauri-orpc-link` package provides `TauriLink`, an oRPC `ClientLink` that calls Rust commands through `invoke` for normal procedures and through a Tauri `Channel` for procedures configured in its `streams` map. The app creates its typed client with `createORPCClient(new TauriLink(...))`, so screens call `rpc.request_create(...)` and `rpc.workspace_watch(...)` without any handwritten `invoke` wrapper. Coded Rust errors become `ORPCError` values with the same code, message, and data, plain invoke failures become `Error` values, and stream subscription failures surface as errors when iteration starts. Toasts and the workspace error banner show the readable message.

## What is in the app

1. **Overview**: open requests, supplier waitlist, expected deliveries, overdue follow ups, active shortages, and recent activity.
2. **Special orders**: searchable and filterable list with a detail pane, order progress, customer and supplier info, counter notes, linked backorders, activity trail, and status actions.
3. **Backorders**: active and resolved supplier shortages with expected release dates, shortage windows, supplier notes, and affected customer orders.
4. **Suppliers**: partner contacts, lead times, open order counts, and active shortage counts.
5. **Settings**: light and dark appearance choices, live sync status, and a restore action for the sample data.
6. **New special order page**: routed form with inline customer picker or new-customer fields (Egypt default phone input), supplier and priority; creates a local order and opens its detail view.

Screens read and write the workspace through a typed oRPC contract in `apps/desktop/src/rpc`. `TauriLink` forwards every procedure to its Rust command with `invoke` and opens configured streams with a Tauri `Channel`. The Rust workspace store applies the domain rules and persists the workspace to a local SQLite database at `workspace.sqlite` in the app data folder through SeaORM v2.

The contract declares the live stream as `workspace_watch` with `.output(asyncIteratorObject(workspaceSnapshotSchema))`. The workspace store gets a typed `Broadcaster<WorkspaceSnapshot>` from the stream hub and broadcasts a fresh snapshot after every commit or reset. `TauriLink` opens the workspace channel through `workspace_subscribe` with `watchTauriStream` and returns the snapshots as an async iterator. TanStack Query consumes it through `orpc.workspace_watch.liveOptions`, so each snapshot replaces the cache and updates every mounted view. The Settings screen shows the live sync status.

## Stack

1. Tauri 2 for the native Windows shell.
2. React 19 and TypeScript.
3. Tailwind CSS v4 with `@tailwindcss/vite`.
4. Lucide icons.
5. oRPC contract with Zod schemas, a `TauriLink` link over `invoke` and `Channel`, and TanStack Query hooks.
6. `@ui-sdk` components for dialogs, fields, selects, comboboxes, inputs, switches, buttons, and tooltips.
7. `class-variance-authority` for typed Tailwind variant recipes in `src/components/ui`.
8. `motion/react` for view, list, dialog error, progress, and toast animations.
9. `@tanstack/react-router` with file-based routes in `src/routes` and a generated `src/routeTree.gen.ts`.
10. `react-phone-number-input` for the new-customer phone field, defaulting to Egypt (`EG`) and storing E.164 values.

Component styling lives in Tailwind utility classes and tokens in `src/styles.css`. The one exception is `react-phone-number-input/style.css`, imported before `src/styles.css`; `src/styles.css` overrides its CSS variables and spacing for the app theme and RTL. The app entry imports `@ui-sdk/core/layer.css`, then the phone-input stylesheet, then `src/styles.css`.

Native Windows polish matches `reverse-api/app`:

1. Hidden, transparent window with Mica window effects and `noRedirectionBitmap`.
2. DWM rounded corners and default border removal in `src-tauri/src/window_chrome.rs`.
3. Flash free reveal through the theme bootstrap in `index.html` and `useWindowReveal`.
4. Custom 42 px title bar with drag region, status pill, and native minimize, maximize or restore, and close controls.

## Run it

Run these from the repository root:

```powershell
bun install
bun run dev          # Vite dev server at http://localhost:1420
bun run tauri dev    # native desktop window
bun run test
bun run typecheck
bun run build
```

Rust checks:

```powershell
cargo fmt --all --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check
cargo check --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml
cargo test --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml
```

## App file layout

```text
apps/desktop/src/
  App.tsx
  main.tsx
  router.tsx        # memory-history TanStack Router and typed registration
  routeTree.gen.ts  # generated by the TanStack Router Vite plugin
  routes/           # file-based routes: root, workspace layout, views, new order
  styles.css
  components/       # routed page views, title bar, sidebar, shared UI
    ui/             # individual cva primitives: button, card, dialog, select, etc.
  context/          # workspace context shared by layout and route pages
  hooks/            # theme, window reveal, workspace actions, form, live sync
  lib/              # shared types, routes, status metadata, validation, formatters
  rpc/
    schemas.ts      # Zod schemas and derived types
    contract.ts     # oRPC contract, async iterator stream, and typed errors
    client.ts       # TauriLink client and live query key
    hooks.ts        # React Query live query and mutation hooks
apps/desktop/src-tauri/
  Cargo.toml        # app package and workspace root for crates/*
  src/lib.rs        # window setup, plugin registration, commands, reveal fallback
  src/error.rs      # ApiError wire shape and mapping from application errors
  src/workspace.rs  # Tauri state, command handlers, input DTOs, stream mapping
  src/window_chrome.rs
  crates/domain/
    src/            # activity, backorder, counters, error, request, supplier, timestamp, workspace
    tests/workspace.rs
  crates/application/
    src/            # error, ports, service
    tests/workspace_service.rs
  crates/infrastructure/
    seed/           # suppliers, requests, activity, backorders, backorder_requests, counters tables
    src/            # SQLite runtime, SeaORM entities and stores, seed, wire
    tests/sea_orm_repository.rs
    tests/stores.rs
  crates/tauri-plugin-stream-hub/
    Cargo.toml
    build.rs
    permissions/default.toml
    src/lib.rs      # plugin init, unsubscribe command, page load cleanup
    src/broadcast.rs # StreamHub, Broadcaster, subscription registry
  capabilities/default.json
  tauri.conf.json
packages/orpc-link/
  src/index.ts      # TauriLink: oRPC ClientLink over invoke and Channel
  test/tauri-link.test.ts # unary, stream, abort, and error mapping tests
packages/stream-client/src/
  channel-stream.ts # Tauri Channel wrapped as a TypeScript AsyncIterable
  stream.ts         # generic Tauri stream lifecycle helper
  index.ts
```
