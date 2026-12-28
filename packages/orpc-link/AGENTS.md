# orpc-link (tauri-orpc-link)

## Overview

`tauri-orpc-link` provides `TauriLink`, an oRPC `ClientLink` that forwards unary procedures to Tauri `invoke` commands and stream procedures to Tauri `Channel` subscriptions. It maps coded Rust command errors to `ORPCError` values while plain failures become readable `Error` values.

## Key files

| File                      | Owns                                                                |
| ------------------------- | ------------------------------------------------------------------- |
| `src/index.ts`            | `TauriLink`, stream route options, command overrides, error parsing |
| `test/tauri-link.test.ts` | Unary, stream, abort, and error mapping tests                       |

## Commands

```bash
bun test
bun run typecheck
```

## Conventions

- Procedure input is transmitted as the Tauri command arguments object. The desktop app wraps inputs in `{ input: ... }` to match the contract envelope, while the link passes the object through.
- Stream procedures are declared through `TauriLinkOptions.streams`; each route can override the Rust command and channel argument name. Unary commands can be remapped with `commands`.
- Keep error parsing tolerant: command errors may arrive as JSON strings, plain strings, or objects. Preserve `code`, `message`, and `data` when a code is present.

## Gotchas

- Tests run with `bun test`, not Vitest. This package has no dev server or build step.
- The peer dependencies `@orpc/client` and `@tauri-apps/api` are supplied by the consuming app.

## Related specs

None yet.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._

<!-- audit-stamp: 0ac3a00 2026-12-28, run `git diff 0ac3a00 HEAD` to see what changed since this doc was last reviewed -->
