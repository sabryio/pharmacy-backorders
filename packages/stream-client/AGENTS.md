# stream-client (tauri-stream-client)

## Overview

`tauri-stream-client` wraps a Tauri `Channel` as a TypeScript `AsyncIterable` and provides `watchTauriStream`, which opens a subscription, yields values, and removes the Rust subscription when the consumer closes or aborts.

## Key files

| File                    | Owns                                                   |
| ----------------------- | ------------------------------------------------------ |
| `src/channel-stream.ts` | `ChannelStream`, Tauri `Channel` as an `AsyncIterable` |
| `src/stream.ts`         | `watchTauriStream` subscription lifecycle and cleanup  |
| `src/index.ts`          | Public exports                                         |

## Commands

```bash
bun run typecheck
```

## Conventions

- Keep the package generic and independent of pharmacy domain types; `tauri-orpc-link` and the desktop app consume it.
- Always unsubscribe through the Rust plugin when iteration ends, errors, or is aborted. Subscription setup errors surface when iteration starts.
- Messages that arrive before iteration starts are queued so the first value is never lost.
- `@tauri-apps/api` is a peer dependency.

## Gotchas

- There is no test script in this package; typecheck is the available check. Tests for stream behavior live in `tauri-orpc-link` and `apps/desktop`.

## Related specs

None yet.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._

<!-- audit-stamp: 0ac3a00 2026-12-28, run `git diff 0ac3a00 HEAD` to see what changed since this doc was last reviewed -->
