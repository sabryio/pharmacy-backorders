# 0001. Add Tauri updater with manual checks and scripted releases

**Date**: 2026-12-28
**Status**: In Progress

## Summary

The desktop app will let a user check for a newer version from Settings and install it in place, but only when they click. Because CI is off, two local commands replace the release checklist: setup prepares the signing key, and publish builds, signs, and uploads a version to the app's GitHub Releases. Updates install only when they carry a valid signature from the maintainer's key, so a changed file on the host is rejected.

## Context

The Windows desktop app ships as a Tauri 2 installer and has no way to move an installed copy to a newer version. A user has to receive a new installer by hand. CI (GitHub Actions) is disabled because of billing, so releases currently come from the maintainer's machine. The engineer wants update checks to stay a deliberate user action rather than a background check, and wants the release steps driven by scripts instead of a remembered checklist.

The source repository `sabryio/pharmacy-backorders` is public as of today, so GitHub Releases can serve the manifest (a small JSON file listing the newest version and download URL) and the installer without authentication. If the repository is ever made private, those download URLs require a token and installed copies stop receiving updates. The setup and publish scripts therefore check repository visibility before doing any work. The maintainer's machine has Rust 1.100, satisfying the updater plugin's Rust 1.94 minimum, and an authenticated GitHub CLI.

The app already wires `tauri-plugin-process` with `process:allow-restart` for relaunch after workspace delete, and already depends on `@tauri-apps/api`. Settings currently shows a hardcoded `Version 0.1.0` badge. No updater plugin or signing key exists yet.

## Requirements

**User stories**:

- As a pharmacy team member using the desktop app, I want to check for updates from Settings and install one in place, so I can stay current without being sent a new installer.
- As the maintainer without CI, I want setup and publish commands that do the manual work, so each release is repeatable and does not depend on remembering every step.

**Acceptance criteria**:

- **AC-1**: In packaged builds, Settings shows the running app version from the Tauri runtime, not a hardcoded literal.
- **AC-2**: Settings provides a Check for updates action that runs only when the user clicks it. The app never checks for updates on launch. Development builds show the action disabled with a short note.
- **AC-3**: When no newer version exists, the check finishes with an up to date message and the check action can run again. When a newer version exists, the UI shows its version and release notes when present, plus a separate Download and install action.
- **AC-4**: During download and install the UI shows progress (a percentage when the total size is known, otherwise an indeterminate state) and disables repeat actions while checking, downloading, or installing.
- **AC-5**: After installing, the app runs the new version. On Windows the installer closes the app during install, so reopening the app shows the new version.
- **AC-6**: A failure (offline, server error, invalid manifest, rejected signature, download failure, install failure) shows a readable inline error with a Try again action. The app does not crash and workspace data is untouched.
- **AC-7**: A single local setup command, `bun run release:setup`, verifies the origin repository is public, generates the Tauri signing keypair when it is missing, and writes the public key and update endpoint into `tauri.conf.json`. The private key and password never enter the repository.
- **AC-8**: A single local publish command, `bun run release:publish -- <version> [--notes <text>]`, validates the version, runs the desktop and Rust test suites, bumps the version in all app manifests, builds the signed Windows installer, generates `latest.json` with the matching signature and asset URL, commits and tags the version, and publishes a GitHub release in the app repository with the installer, its `.sig`, and `latest.json`. The release becomes latest only after all three assets are uploaded.
- **AC-9**: The publish command refuses to run before changing anything when the working tree is dirty, the branch is not `main`, the repository is not public, the version is not a valid SemVer (the `major.minor.patch` version format) newer than the current one, the tag or release already exists, the signing key cannot be found, or the GitHub CLI is not authenticated. It stops on test or build failure, and any failure before the version commit is pushed restores the local repository to the state before publish started. Any failure after the push removes any draft release, leaves the pushed version commit and tag in place, and reports the pushed tag and built file paths.
- **AC-10**: A packaged build from an older version discovers a newer published version through the configured endpoint, verifies its signature, installs it, and reports the new version after relaunch.

## Options considered

### Option 1: Official Tauri updater with scripted releases on the app GitHub repository

Use `tauri-plugin-updater` with a static JSON manifest. A local setup script generates the signing keys and writes the public key into the app config. A local publish script builds, signs, generates the manifest, and uploads the files to the app's GitHub Releases with the GitHub CLI.

**Pros**:

- Signature verification, download, and Windows install come from the maintained official plugin.
- GitHub Releases hosts the files at no cost and the CLI is already authenticated on this machine.
- Relaunch support already exists through the installed process plugin.
- Two commands replace the release checklist, with no extra repository or hosting account to manage.
- The app repository is public, so GitHub Releases can serve the files without a token.

**Cons**:

- Installers, notes, and manifests are public.
- If the repository is made private later, installed copies can no longer reach the release files until hosting moves.
- Losing the private signing key blocks future updates for already installed copies.
- Releases depend on the maintainer's machine and GitHub being reachable.
- The publish script supports Windows x64 only for now.

### Option 2: Official Tauri updater with files on public object storage

Same plugin and flow, but the manifest and installer live in a public bucket (for example Cloudflare R2 or S3) uploaded by the publish script.

**Pros**:

- Decouples update downloads from the visibility of the source repository.
- Hosting is independent of GitHub and can serve any URL layout.

**Cons**:

- Adds a second account, bucket, and credential to manage and rotate.
- No hosting choice or credentials exist in the repo today, so setup is larger.
- More configuration in `tauri.conf.json` and in the script.

### Option 3: Version check with a manual download link

The app fetches a small version file and opens the release page in the browser when a newer version exists. The user downloads and installs the file themselves.

**Pros**:

- No signing keys, updater plugin, or install capability.
- Smallest change in the app.

**Cons**:

- Does not install in place, so the user still does the manual work.
- Still needs a public version file and download location.
- No signed manifest, so a changed file is not detected.

### Option 4: Keep manual installers only

Send users a new installer whenever a version ships.

**Pros**:

- No new code or credentials.

**Cons**:

- Users stay outdated unless someone tells them.
- Does not meet the requested goal.

## Decision

**Chosen option**: Option 1: Official Tauri updater with scripted releases on the app GitHub repository

Use `tauri-plugin-updater` with a static manifest on the app's GitHub Releases, checked on demand from Settings, plus two local CLI scripts that set up and publish a release.

## Rationale

The app already uses Tauri's process plugin for relaunch and has a Settings screen with a version badge, so the official updater fits the current stack with one new plugin. The repository is now public, so its own GitHub Releases can host the manifest and installer with no extra repository, account, or token. Option 2 is the fallback if the repository ever goes private again, but it adds a hosting account and credential that do not exist today. Option 3 avoids signing keys but keeps the user doing the manual install, which is the job this feature removes. Option 4 leaves the maintenance burden unchanged.

The scripts restore the checks that CI used to provide, since publish runs the test suites before it builds and refuses to start from a dirty tree. Because GitHub download URLs need a token on a private repository, setup and publish both fail with a clear message if the repository stops being public, so the maintainer learns before users hit a broken endpoint.

Confidence: high for the plugin and host choice. The key assumption is that the maintainer keeps the private signing key and its password outside the repository in a safe place, and that the repository stays public. If the project later goes private, Option 2 is the direct replacement.

## Feature design

**Data model sketch**:

No database or schema change. The feature adds:

- Client update state (not persisted):
  - `UpdateInfo`: `version` (text), `notes` (text or null), `date` (text or null).
  - `UpdateState`: `idle` | `checking` | `upToDate` | `available(UpdateInfo)` | `downloading(UpdateInfo, downloadedBytes, totalBytes or null)` | `installing(UpdateInfo)` | `error(stage: check | install, message, UpdateInfo or null)`.
- Release manifest (`latest.json`) served from the app GitHub Releases:
  - `version`: SemVer string.
  - `notes`: text.
  - `pub_date`: RFC 3339 timestamp.
  - `platforms["windows-x86_64"].signature`: contents of the installer `.sig` file.
  - `platforms["windows-x86_64"].url`: public HTTPS URL of the NSIS setup executable.

**State transitions**:

- `idle` to `checking` when the user clicks Check for updates.
- `checking` to `upToDate` when no update is returned.
- `checking` to `available` when a newer version is returned.
- `checking` to `error(check)` when the check fails.
- `available` to `downloading` when the user clicks Download and install.
- `downloading` stays `downloading` as progress events arrive and byte counts grow.
- `downloading` to `installing` when the download finishes.
- `installing` ends when the installer replaces the app and relaunches; on Windows the app exits during install.
- `downloading` or `installing` to `error(install)` when install fails, keeping the update info for retry.
- `upToDate` to `checking` when the user clicks Check again.
- `error(check)` to `checking` when the user clicks Try again.
- `error(install)` to `downloading` when the user clicks Try again.

**API surface**:

| Surface | Kind | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| Check for updates action | JS call `check({ timeout: 15000 })` from `@tauri-apps/plugin-updater` | timeout in ms | update object or null | none (capability `updater:default`) | network error, invalid manifest, no release yet |
| Download and install action | JS call `update.downloadAndInstall(callback)` then `relaunch()` from `@tauri-apps/plugin-process` | progress callback (Started, Progress, Finished) | completion or thrown error | none (capabilities `updater:default` and existing `process:allow-restart`) | signature mismatch, download failure, install failure |
| Settings version badge | JS call `getVersion()` from `@tauri-apps/api/app` | none | version string | none (already in `core:default`) | runtime unavailable |
| Update manifest | HTTP `GET https://github.com/sabryio/pharmacy-backorders/releases/latest/download/latest.json` | none | manifest JSON | public, no token | 404 no release, malformed JSON, signature mismatch |
| Installer asset | HTTP `GET` URL from manifest `platforms.windows-x86_64.url` | versioned asset path | installer bytes | public, no token | download error, signature mismatch |
| Release setup | CLI `bun run release:setup` | none | visibility check, signing keypair, updated `tauri.conf.json` | `gh` session | `gh` missing or unauthenticated, repository is private |
| Release publish | CLI `bun run release:publish -- <version> [--notes <text>]` | SemVer version, optional notes | git commit and tag, draft then published GitHub release with installer, `.sig`, `latest.json` | `gh` session, signing key env or default key path | preconditions and failures in AC-9 |

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Settings version badge | running app version | `getVersion()` from `@tauri-apps/api/app`, which reads the bundle version from `tauri.conf.json` |
| Check result, no update | up to date state | `check()` returns `null` |
| Check result, update found | version, notes, date | `update.version`, `update.body`, `update.date` from `check()` |
| Download progress | downloaded bytes, total bytes | Started event `contentLength` and Progress event `chunkLength` accumulated by the hook; total stays `null` when unknown |
| Progress percentage | 0 to 100 integer | derived from downloaded and total bytes when total is known |
| Error text | user facing message | fixed local messages chosen by failed stage; raw error logged to the console |
| Setup public key | `plugins.updater.pubkey` value | `.pub` file beside the generated signing key produced by the Tauri signer command |
| Setup endpoint | `plugins.updater.endpoints[0]` | fixed constant `https://github.com/sabryio/pharmacy-backorders/releases/latest/download/latest.json` |
| Setup repository check | repository visibility | `gh repo view --json visibility` for the origin repository |
| Setup signing key path | where the keypair is generated | `~/.tauri/pharmacy-backorders.key` |
| Publish version | new version and bundle version | CLI argument validated as strict SemVer greater than the current `tauri.conf.json` version |
| Publish notes | manifest `notes` and release body | `--notes` argument, or default `Pharmacy Backorders <version>` when omitted |
| Publish timestamp | manifest `pub_date` | script clock at manifest creation, formatted as UTC ISO 8601 |
| Publish signature | manifest `platforms["windows-x86_64"].signature` | trimmed contents of the installer `.sig` file produced by the signed build |
| Publish installer URL | manifest `platforms["windows-x86_64"].url` | template `https://github.com/sabryio/pharmacy-backorders/releases/download/v<version>/<encoded installer filename>` |
| Publish installer file | uploaded asset | the single `apps/desktop/src-tauri/target/release/bundle/nsis/*_x64-setup.exe` produced by the build |
| Publish manifest file | local `latest.json` before upload | `apps/desktop/src-tauri/target/release/bundle/latest.json`, inside the ignored `target` folder |
| Publish tag | local tag, pushed tag, and GitHub release tag | `v<version>` in the origin repository |
| Publish release title | GitHub release title | `v<version>` |
| Signing key path | key used for the signed build | `TAURI_SIGNING_PRIVATE_KEY` env var when set, otherwise `~/.tauri/pharmacy-backorders.key` |
| Signing key password | value that unlocks the key | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` env var, never written to disk by the scripts |

**Key invariants**:

- The app never checks for updates without a user click.
- Only installers matching the public key in `tauri.conf.json` are installed.
- The private signing key and its password never appear in the repository, in the installer, or in the manifest.
- `tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml`, and `apps/desktop/package.json` hold the same version after any publish run.
- The manifest signature is the content of the `.sig` file for the installer named in the manifest URL.
- A GitHub release becomes latest only after the installer, `.sig`, and `latest.json` are all attached.
- A failure before the version commit is pushed leaves a clean working tree, no new local commit or tag, and no draft release.
- A failure after the push leaves no draft release behind and reports the pushed tag and built file paths.
- The repository stays public so the manifest and installer URLs remain readable without a token.
- The update flow never writes to the workspace database.

**Security model**:

- The manifest, installer, and signatures are public by design; no secret is needed to read them.
- The private signing key is the trust anchor. It stays on the maintainer's machine (`~/.tauri` or a path in `TAURI_SIGNING_PRIVATE_KEY`) and its password is supplied only through an environment variable.
- Only the maintainer GitHub account authenticated in `gh` can push to `main` or publish releases.
- The scripts pass external command arguments as argument arrays without shell interpolation, and the version argument is restricted to strict SemVer.
- The app holds no GitHub token and contacts only the public HTTPS endpoint.
- No compliance scope applies. Workspace data stays local and is not part of the update.

**Configuration required**:

Committed:

- `apps/desktop/src-tauri/tauri.conf.json`: `bundle.createUpdaterArtifacts: true`, `plugins.updater.endpoints` with `["https://github.com/sabryio/pharmacy-backorders/releases/latest/download/latest.json"]`, `plugins.updater.pubkey` written by `release:setup`, and `plugins.updater.windows.installMode: "passive"` (small progress window, no user interaction).
- `apps/desktop/src-tauri/capabilities/default.json`: add `"updater:default"`.
- `apps/desktop/src-tauri/Cargo.toml`: `tauri-plugin-updater = "2"`.
- `apps/desktop/package.json` and root `package.json`: `@tauri-apps/plugin-updater` and the release script commands.

Machine local, never committed:

- `TAURI_SIGNING_PRIVATE_KEY`: path or content of the private key used by the build; defaults to `~/.tauri/pharmacy-backorders.key` when unset and that file exists.
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: password for the private key when it is encrypted.
- `gh` CLI authentication with permission to push to `sabryio/pharmacy-backorders` and publish releases there.

**Critical test scenarios**:

- Happy path: clicking Check calls the injected check once; a newer version shows version and notes; Download and install emits Started, Progress, Finished and calls relaunch; visible state moves through available, downloading, installing. Verifies **AC-3**, **AC-4**, **AC-5**.
- No update: injected check returns null and the UI shows the up to date message with the check action enabled again. Verifies **AC-3**.
- Manual and dev rules: mounting Settings with an injected check makes no call until the button is clicked; in dev mode the action is disabled with the note. Verifies **AC-2**.
- Version source: the Settings badge displays the value returned by the runtime version call rather than a constant. Verifies **AC-1**.
- Failure path: a rejected check shows the error with Try again, and clicking it checks again; a rejected download and install shows the error and Try again restarts install; controls are enabled again in both cases. Verifies **AC-6**.
- Setup script: with a public repository and missing key, setup verifies visibility, generates the keypair, writes the public key and endpoint into `tauri.conf.json`, and the `.pub` file content matches the config; with a private repository, setup fails without writing files. Verifies **AC-7**.
- Publish script pure logic: invalid SemVer, version not greater than current, dirty tree, wrong branch, private repository, missing auth, existing tag, and existing release all fail before any file is written; a valid run produces a manifest whose version, notes, pub_date, signature content, and percent encoded asset URL match a fixture; version bump updates all three files; a failure before push restores files and leaves no local commit or tag; a failure after push removes the draft release and reports the pushed tag and file paths. Verifies **AC-8**, **AC-9**.
- Real upgrade: install a build of the previous version, run publish for the next version, then use Settings in the installed old app to check, download, install, and confirm the new version after relaunch. Verifies **AC-10**.

## Build plan

No build approach is recorded in the repository, so the plan uses Tracer Bullet slices: stand up one real end to end path from a scripted release to the in app check first, then thicken the states and script safeguards.

1. Add `apps/desktop/scripts/release.ts` with the `setup` subcommand and a small testable helper module beside it. Setup checks `gh` authentication and that the origin repository is public, generates the signing keypair at `~/.tauri/pharmacy-backorders.key` when missing, and writes the public key and endpoint into `tauri.conf.json`. Add root and desktop package scripts. Satisfies **AC-7**.
2. Add the updater plugin and configuration: Rust dependency and builder registration in `src-tauri/src/lib.rs`, `updater:default` permission, `createUpdaterArtifacts`, endpoint, passive install mode, public key from setup, and the npm dependency. Satisfies **AC-10**.
3. Add the pure update state module and formatting helpers in `src/lib/app-update.ts` with unit tests, then the hook wiring `check`, `downloadAndInstall`, and `relaunch` through injectable functions. Add a runtime version hook. Wire the Settings app information card to the runtime version and add the Check for updates action with thin states (checking, up to date, update found, error, dev disabled). Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-6**, **AC-10**.
4. Complete the update panel: release notes, Download and install action, download progress with percentage or an indeterminate state, installing state, relaunch after install, disabled repeat actions, and Try again for check and install errors. Add unit tests for state transitions and progress formatting. Satisfies **AC-3**, **AC-4**, **AC-5**, **AC-6**.
5. Add the `publish` subcommand and its helpers with tests: AC-9 preconditions, running `bun run test` and `cargo test --workspace --manifest-path apps/desktop/src-tauri/Cargo.toml`, version bump in the three manifests and `Cargo.lock`, signed `bun run tauri build`, installer discovery, `latest.json` generation, local commit and tag, atomic push of `main` and `v<version>`, draft release upload with all three assets, publish as latest, rollback before push, and cleanup after push. Satisfies **AC-8**, **AC-9**.
6. Run the real end to end upgrade once against a test version and confirm the old build finds, verifies, installs, and relaunches into the new build. Satisfies **AC-10**.

## Consequences

**Positive**:

- Installed copies can update from Settings without a new installer being sent by hand.
- Release work becomes two commands with tests and guards instead of a checklist.
- Update files live on the app's existing GitHub Releases, with no extra repository or host to maintain.
- Without CI, publish still runs the test suites before a build can ship.

**Negative / tradeoffs**:

- Installers, version notes, and manifests are publicly downloadable.
- The update files are only reachable while the app repository stays public.
- Losing the private signing key or its password prevents future updates for already installed copies.
- Releases require the maintainer's machine, GitHub access, and the `gh` CLI.
- Only Windows x64 NSIS installers are published; other targets are unsupported for now.
- Manual checks mean users who never open Settings stay on older versions.
- The updater plugin adds binary size and one more runtime path to maintain.

**Neutral**:

- No database change or data migration.
- The version lives in three files, kept equal by the publish script.
- Development builds show the update action disabled.
- When CI billing returns, the publish script can be replaced by a workflow that produces the same release layout.

## Follow-up

- [ ] Back up the signing private key and password somewhere safe outside the repository.
- [ ] Once CI is available again, replace local publishing with a GitHub Actions workflow producing the same release assets and manifest layout in the app repository.
- [ ] Extend the publish script and manifest if the app later ships macOS or Linux builds.
