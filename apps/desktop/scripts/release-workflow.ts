import { dirname, join } from "node:path";
import {
  APP_PACKAGE_NAME,
  RELEASE_REPOSITORY,
  SIGNING_KEY_NAME,
  UPDATE_ENDPOINT,
  ReleaseError,
  assertNewerVersion,
  createManifest,
  defaultReleaseNotes,
  parsePublishArguments,
  parseReleaseChangelog,
  prependChangelogRelease,
  renderManifest,
  withCargoLockVersion,
  withCargoPackageVersion,
  withJsonVersion,
  withUpdaterConfig,
} from "./release-helpers";

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface CommandOptions {
  cwd?: string;
  env?: Record<string, string | undefined>;
}

export type CommandRunner = (
  command: string,
  args: string[],
  options?: CommandOptions,
) => Promise<CommandResult>;

export interface WorkflowDependencies {
  root: string;
  home: string;
  env: Record<string, string | undefined>;
  now: () => Date;
  run: CommandRunner;
  exists: (path: string) => Promise<boolean>;
  readText: (path: string) => Promise<string>;
  readBytes: (path: string) => Promise<Uint8Array>;
  verifySignature: (
    pubkey: string,
    signature: string,
    data: Uint8Array,
  ) => boolean;
  writeText: (path: string, content: string) => Promise<void>;
  listDirectory: (path: string) => Promise<string[]>;
  mkdirp: (path: string) => Promise<void>;
  remove: (path: string) => Promise<void>;
  log: (message: string) => void;
}

function describeResult(result: CommandResult): string {
  return [result.stderr, result.stdout]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
}

function requireSuccess(result: CommandResult, message: string): void {
  if (result.exitCode === 0) return;
  const detail = describeResult(result);
  throw new ReleaseError(detail ? `${message}\n${detail}` : message);
}

async function checkGhAuthenticated(deps: WorkflowDependencies): Promise<void> {
  const result = await deps.run("gh", ["auth", "status"], { cwd: deps.root });
  if (result.exitCode !== 0) {
    throw new ReleaseError(
      "GitHub CLI is missing or not authenticated. Install `gh` and run `gh auth login`.",
    );
  }
}

async function readVisibility(deps: WorkflowDependencies): Promise<string> {
  const result = await deps.run(
    "gh",
    ["repo", "view", "--json", "visibility"],
    { cwd: deps.root },
  );
  requireSuccess(
    result,
    "Could not read the origin repository visibility with `gh repo view`.",
  );
  try {
    const parsed = JSON.parse(result.stdout) as { visibility?: unknown };
    if (typeof parsed.visibility !== "string") {
      throw new Error("missing visibility");
    }
    return parsed.visibility.toUpperCase();
  } catch {
    throw new ReleaseError(
      "Could not read the origin repository visibility from `gh repo view`.",
    );
  }
}

async function assertPublicRepository(
  deps: WorkflowDependencies,
): Promise<void> {
  const visibility = await readVisibility(deps);
  if (visibility !== "PUBLIC") {
    throw new ReleaseError(
      "The origin repository is not public. GitHub Releases update files need a public repository so installed apps can read them without a token.",
    );
  }
}

export async function runSetup(deps: WorkflowDependencies): Promise<void> {
  await checkGhAuthenticated(deps);
  await assertPublicRepository(deps);

  const keyPath = join(deps.home, ".tauri", SIGNING_KEY_NAME);
  const pubPath = `${keyPath}.pub`;
  if (!(await deps.exists(keyPath))) {
    await deps.mkdirp(dirname(keyPath));
    const args = [
      "run",
      "tauri",
      "signer",
      "generate",
      "-w",
      keyPath,
      "--ci",
    ];
    const password = deps.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD;
    if (password !== undefined && password.length > 0) {
      args.push("--password", password);
    }
    const generated = await deps.run("bun", args, {
      cwd: deps.root,
      env: deps.env,
    });
    requireSuccess(generated, "Could not generate the Tauri signing key.");
  }
  if (!(await deps.exists(pubPath))) {
    throw new ReleaseError(`Signing public key not found at ${pubPath}.`);
  }
  const pubkey = (await deps.readText(pubPath)).trim();
  if (!pubkey) {
    throw new ReleaseError(`Signing public key at ${pubPath} is empty.`);
  }

  const configPath = join(
    deps.root,
    "apps/desktop/src-tauri/tauri.conf.json",
  );
  const configText = await deps.readText(configPath);
  await deps.writeText(
    configPath,
    withUpdaterConfig(configText, pubkey, UPDATE_ENDPOINT),
  );
  deps.log(
    `Updater setup complete. Public key written from ${pubPath} and endpoint set to ${UPDATE_ENDPOINT}.`,
  );
}

async function assertCleanMainBranch(
  deps: WorkflowDependencies,
): Promise<string> {
  const branch = await deps.run(
    "git",
    ["rev-parse", "--abbrev-ref", "HEAD"],
    { cwd: deps.root },
  );
  requireSuccess(branch, "Could not read the current git branch.");
  if (branch.stdout.trim() !== "main") {
    throw new ReleaseError(
      `Publish must run from the main branch (current branch: ${branch.stdout.trim() || "unknown"}).`,
    );
  }

  const status = await deps.run("git", ["status", "--porcelain"], {
    cwd: deps.root,
  });
  requireSuccess(status, "Could not read the git working tree status.");
  if (status.stdout.trim().length > 0) {
    throw new ReleaseError(
      "The git working tree is not clean. Commit or stash changes before publishing.",
    );
  }

  const head = await deps.run("git", ["rev-parse", "HEAD"], {
    cwd: deps.root,
  });
  requireSuccess(head, "Could not read the current git commit.");
  const sha = head.stdout.trim();
  if (!sha) throw new ReleaseError("Could not read the current git commit.");
  return sha;
}

async function assertTagAndReleaseFree(
  deps: WorkflowDependencies,
  tag: string,
): Promise<void> {
  const tagResult = await deps.run("git", ["tag", "--list", tag], {
    cwd: deps.root,
  });
  requireSuccess(tagResult, "Could not list git tags.");
  if (tagResult.stdout.trim().length > 0) {
    throw new ReleaseError(`Git tag ${tag} already exists.`);
  }

  const releaseResult = await deps.run(
    "gh",
    ["release", "view", tag, "--repo", RELEASE_REPOSITORY],
    { cwd: deps.root },
  );
  if (releaseResult.exitCode === 0) {
    throw new ReleaseError(`GitHub release ${tag} already exists.`);
  }
}

function installerPathOf(root: string, fileName: string): string {
  return join(root, "apps/desktop/src-tauri/target/release/bundle/nsis", fileName);
}

function installerDirectoryOf(root: string): string {
  return join(root, "apps/desktop/src-tauri/target/release/bundle/nsis");
}

const INSTALLER_FILE_PATTERN = /_x64-setup\.exe(\.sig)?$/;

async function removeOldInstallers(
  deps: WorkflowDependencies,
  directory: string,
): Promise<void> {
  if (!(await deps.exists(directory))) return;
  for (const name of await deps.listDirectory(directory)) {
    if (!INSTALLER_FILE_PATTERN.test(name)) continue;
    await deps.remove(join(directory, name));
  }
}

function manifestPathOf(root: string): string {
  return join(
    root,
    "apps/desktop/src-tauri/target/release/bundle/latest.json",
  );
}

export async function runPublish(
  args: string[],
  deps: WorkflowDependencies,
): Promise<void> {
  const { version, notes: notesArgument } = parsePublishArguments(args);
  const tag = `v${version}`;

  await checkGhAuthenticated(deps);
  const originalHead = await assertCleanMainBranch(deps);
  await assertPublicRepository(deps);

  const tauriConfigPath = join(
    deps.root,
    "apps/desktop/src-tauri/tauri.conf.json",
  );
  const tauriConfigText = await deps.readText(tauriConfigPath);
  const tauriConfig = JSON.parse(tauriConfigText) as { version?: unknown };
  const currentVersion =
    typeof tauriConfig.version === "string" ? tauriConfig.version : "";
  assertNewerVersion(version, currentVersion);

  const changelogPath = join(
    deps.root,
    "apps/desktop/src/data/changelog.json",
  );
  if (!(await deps.exists(changelogPath))) {
    throw new ReleaseError(`Bundled changelog not found at ${changelogPath}.`);
  }
  const originalChangelog = await deps.readText(changelogPath);
  const changelogReleases = parseReleaseChangelog(
    originalChangelog,
    currentVersion,
  );

  await assertTagAndReleaseFree(deps, tag);

  const keyPath = join(deps.home, ".tauri", SIGNING_KEY_NAME);
  const envKey = deps.env.TAURI_SIGNING_PRIVATE_KEY;
  let signingKey: string | null = null;
  if (await deps.exists(keyPath)) {
    signingKey = keyPath;
  } else if (envKey !== undefined && envKey.length > 0) {
    signingKey = envKey;
  }
  if (signingKey === null) {
    throw new ReleaseError(
      `Signing key not found. Set TAURI_SIGNING_PRIVATE_KEY or create ${keyPath} with \`bun run release:setup\`.`,
    );
  }

  deps.log("Running desktop tests...");
  requireSuccess(
    await deps.run("bun", ["run", "test"], {
      cwd: deps.root,
      env: deps.env,
    }),
    "Desktop tests failed. Nothing was changed.",
  );

  deps.log("Running Rust tests...");
  requireSuccess(
    await deps.run(
      "cargo",
      [
        "test",
        "--workspace",
        "--manifest-path",
        "apps/desktop/src-tauri/Cargo.toml",
      ],
      { cwd: deps.root, env: deps.env },
    ),
    "Rust tests failed. Nothing was changed.",
  );

  const cargoTomlPath = join(
    deps.root,
    "apps/desktop/src-tauri/Cargo.toml",
  );
  const desktopPackagePath = join(deps.root, "apps/desktop/package.json");
  const cargoLockPath = join(
    deps.root,
    "apps/desktop/src-tauri/Cargo.lock",
  );

  const originals = new Map<string, string>([
    [tauriConfigPath, tauriConfigText],
    [cargoTomlPath, await deps.readText(cargoTomlPath)],
    [desktopPackagePath, await deps.readText(desktopPackagePath)],
    [cargoLockPath, await deps.readText(cargoLockPath)],
    [changelogPath, originalChangelog],
  ]);

  const notes = notesArgument ?? defaultReleaseNotes(version);
  const releaseTimestamp = deps.now();

  let tagged = false;
  let pushed = false;
  let draftExists = false;
  let installerPath = "";
  let signaturePath = "";
  const installerDir = installerDirectoryOf(deps.root);
  const manifestPath = manifestPathOf(deps.root);

  const restoreBeforePush = async (): Promise<void> => {
    for (const [path, content] of originals) {
      await deps.writeText(path, content);
    }
    await deps.run("git", ["reset", "--hard", originalHead], {
      cwd: deps.root,
    });
    if (tagged) {
      await deps.run("git", ["tag", "-d", tag], { cwd: deps.root });
    }
  };

  try {
    await deps.writeText(
      tauriConfigPath,
      withJsonVersion(originals.get(tauriConfigPath) ?? "", version),
    );
    await deps.writeText(
      cargoTomlPath,
      withCargoPackageVersion(originals.get(cargoTomlPath) ?? "", version),
    );
    await deps.writeText(
      desktopPackagePath,
      withJsonVersion(originals.get(desktopPackagePath) ?? "", version),
    );
    await deps.writeText(
      cargoLockPath,
      withCargoLockVersion(
        originals.get(cargoLockPath) ?? "",
        APP_PACKAGE_NAME,
        version,
      ),
    );
    await deps.writeText(
      changelogPath,
      prependChangelogRelease(changelogReleases, {
        version,
        releasedAt: releaseTimestamp.toISOString(),
        notes,
      }),
    );

    await removeOldInstallers(deps, installerDir);

    deps.log(`Building signed Windows installer for ${version}...`);
    const buildEnv: Record<string, string | undefined> = {
      ...deps.env,
      TAURI_SIGNING_PRIVATE_KEY: signingKey,
    };
    const build = await deps.run("bun", ["run", "tauri", "build"], {
      cwd: deps.root,
      env: buildEnv,
    });
    requireSuccess(build, "Signed Tauri build failed. Local changes were restored.");

    const installerFiles = (await deps.listDirectory(installerDir)).filter(
      (name) => /_x64-setup\.exe$/.test(name),
    );
    if (installerFiles.length !== 1) {
      throw new ReleaseError(
        `Expected exactly one NSIS installer in ${installerDir}, found ${installerFiles.length}.`,
      );
    }
    const installerFile = installerFiles[0];
    if (installerFile === undefined) {
      throw new ReleaseError(`No installer found in ${installerDir}.`);
    }
    installerPath = installerPathOf(deps.root, installerFile);
    signaturePath = `${installerPath}.sig`;
    if (!(await deps.exists(signaturePath))) {
      throw new ReleaseError(`Installer signature not found at ${signaturePath}.`);
    }
    const signature = (await deps.readText(signaturePath)).trim();
    if (!signature) {
      throw new ReleaseError(`Installer signature at ${signaturePath} is empty.`);
    }
    const updaterConfig = JSON.parse(tauriConfigText) as {
      plugins?: { updater?: { pubkey?: unknown } };
    };
    const pubkey = updaterConfig.plugins?.updater?.pubkey;
    if (typeof pubkey !== "string" || pubkey.length === 0) {
      throw new ReleaseError(
        "Updater public key is missing from tauri.conf.json. Run `bun run release:setup`.",
      );
    }
    if (
      !deps.verifySignature(
        pubkey,
        signature,
        await deps.readBytes(installerPath),
      )
    ) {
      throw new ReleaseError(
        "Installer signature does not match the updater public key in tauri.conf.json. Use the matching signing key and retry.",
      );
    }

    const manifest = createManifest({
      version,
      notes,
      pubDate: releaseTimestamp,
      signature,
      installerFileName: installerFile,
    });
    await deps.writeText(manifestPath, renderManifest(manifest));

    requireSuccess(
      await deps.run(
        "git",
        [
          "add",
          "--",
          "apps/desktop/src-tauri/tauri.conf.json",
          "apps/desktop/src-tauri/Cargo.toml",
          "apps/desktop/package.json",
          "apps/desktop/src-tauri/Cargo.lock",
          "apps/desktop/src/data/changelog.json",
        ],
        { cwd: deps.root },
      ),
      "Could not stage the version bump. Local changes were restored.",
    );
    requireSuccess(
      await deps.run("git", ["commit", "-m", `release: ${tag}`], {
        cwd: deps.root,
      }),
      "Could not commit the version bump. Local changes were restored.",
    );
    requireSuccess(
      await deps.run("git", ["tag", tag], { cwd: deps.root }),
      "Could not create the release tag. Local changes were restored.",
    );
    tagged = true;

    deps.log(`Pushing main and ${tag} atomically...`);
    const push = await deps.run(
      "git",
      ["push", "--atomic", "origin", "main", tag],
      { cwd: deps.root },
    );
    if (push.exitCode !== 0) {
      throw new ReleaseError(
        "Could not push the release commit and tag. Local changes were restored.",
      );
    }
    pushed = true;

    deps.log(`Creating draft GitHub release ${tag}...`);
    const create = await deps.run(
      "gh",
      [
        "release",
        "create",
        tag,
        "--repo",
        RELEASE_REPOSITORY,
        "--draft",
        "--title",
        tag,
        "--notes",
        notes,
      ],
      { cwd: deps.root },
    );
    requireSuccess(create, "Could not create the draft GitHub release.");
    draftExists = true;

    const upload = await deps.run(
      "gh",
      [
        "release",
        "upload",
        tag,
        installerPath,
        signaturePath,
        manifestPath,
        "--repo",
        RELEASE_REPOSITORY,
        "--clobber",
      ],
      { cwd: deps.root },
    );
    requireSuccess(
      upload,
      "Could not upload the installer, signature, and latest.json to the GitHub release.",
    );

    const publish = await deps.run(
      "gh",
      [
        "release",
        "edit",
        tag,
        "--repo",
        RELEASE_REPOSITORY,
        "--draft=false",
        "--latest",
      ],
      { cwd: deps.root },
    );
    requireSuccess(
      publish,
      "Could not publish the GitHub release as latest.",
    );
    draftExists = false;

    deps.log(
      `Published ${tag}. Assets: ${installerPath}, ${signaturePath}, ${manifestPath}`,
    );
  } catch (error) {
    if (!pushed) {
      await restoreBeforePush();
      throw error;
    }
    if (draftExists) {
      const cleanup = await deps.run(
        "gh",
        [
          "release",
          "delete",
          tag,
          "--repo",
          RELEASE_REPOSITORY,
          "--yes",
        ],
        { cwd: deps.root },
      );
      if (cleanup.exitCode !== 0) {
        deps.log(
          `Could not remove the draft GitHub release ${tag}: ${describeResult(cleanup)}`,
        );
      }
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new ReleaseError(
      `${detail}\nThe version commit and tag ${tag} are pushed. Built files: ${installerPath}, ${signaturePath}, ${manifestPath}.`,
    );
  }
}
