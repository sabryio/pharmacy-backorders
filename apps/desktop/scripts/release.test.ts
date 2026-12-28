import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseChangelog } from "../src/lib/changelog";
import {
  RELEASE_REPOSITORY,
  UPDATE_ENDPOINT,
  assertNewerVersion,
  createManifest,
  defaultReleaseNotes,
  installerUrl,
  isStrictSemVer,
  parsePublishArguments,
  parseReleaseChangelog,
  prependChangelogRelease,
  renderManifest,
  verifyMinisignSignature,
  withCargoLockVersion,
  withCargoPackageVersion,
  withJsonVersion,
  withUpdaterConfig,
} from "./release-helpers";
import {
  runPublish,
  runSetup,
  type CommandOptions,
  type CommandResult,
  type CommandRunner,
  type WorkflowDependencies,
} from "./release-workflow";

interface RecordedCommand {
  command: string;
  args: string[];
  options?: CommandOptions;
}

type CommandOverride = (
  command: string,
  args: string[],
  options?: CommandOptions,
) => CommandResult | undefined;

function ok(stdout = ""): CommandResult {
  return { exitCode: 0, stdout, stderr: "" };
}

function fail(stderr = "failed"): CommandResult {
  return { exitCode: 1, stdout: "", stderr };
}

const INSTALLER_NAME = "Pharmacy Backorders_1.2.3_x64-setup.exe";
const INSTALLER_BYTES = "INSTALLER-BYTES";
const TEST_MINISIGN_PUBLIC_KEY =
  "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDRCNURBNkQxMThGMEIzRUUKUldUdXMvQVkwYVpkU3dlY1hQQ1JPNE0rTEtiaHhraENabXlEdTdSci9jYmxjcXBuczFSSXlIVnIK";
const TEST_MINISIGN_SIGNATURE =
  "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVUdXMvQVkwYVpkUyt3VkJEMXhHT3VYK2dRMnNtZ0NJc3U1cXRRSk85eW51T3haQ3ZFQUpFdlZnWGMrZEtuMkIzZUVwcXdxZHVUZGJCdjc1THpqQy9hd3FjTFZ4U0xLb2dvPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk4NDcwMTEzCWZpbGU6bWluaXNpZ24tdGVzdC1wYXlsb2FkLnR4dApZc1dGZ2VhdDZwUHF3TmtEa0E3cm9QcXc4SlY2MnY1U1ZVdGpBa2twRXJBa3V3YlVvTEJVd0F0eG5NN0V1RUhvc252NGQ0a1lCQisyY3BQcmcyN3ZDQT09Cg==";

interface SignatureCheck {
  pubkey: string;
  signature: string;
  data: Uint8Array;
}

interface FakeWorld {
  deps: WorkflowDependencies;
  files: Map<string, string>;
  writes: Array<{ path: string; content: string }>;
  removed: string[];
  commands: RecordedCommand[];
  logs: string[];
  signatureChecks: SignatureCheck[];
  setFile: (path: string, content: string) => void;
  setOverride: (override: CommandOverride) => void;
  setVerifySignature: (verifier: (data: Uint8Array) => boolean) => void;
  setInstallerFiles: (names: string[]) => void;
  setDirectories: (directories: Map<string, string[]>) => void;
}

function createFakeWorld(options?: {
  configVersion?: string;
  root?: string;
  home?: string;
}): FakeWorld {
  const root = options?.root ?? join("workspace");
  const home = options?.home ?? join("home");
  const version = options?.configVersion ?? "0.1.0";
  const tauriConfigPath = join(root, "apps/desktop/src-tauri/tauri.conf.json");
  const cargoTomlPath = join(root, "apps/desktop/src-tauri/Cargo.toml");
  const packagePath = join(root, "apps/desktop/package.json");
  const cargoLockPath = join(root, "apps/desktop/src-tauri/Cargo.lock");
  const changelogPath = join(root, "apps/desktop/src/data/changelog.json");
  const keyPath = join(home, ".tauri", "pharmacy-backorders.key");
  const nsisDir = join(
    root,
    "apps/desktop/src-tauri/target/release/bundle/nsis",
  );
  const installerPath = join(nsisDir, INSTALLER_NAME);
  const manifestPath = join(
    root,
    "apps/desktop/src-tauri/target/release/bundle/latest.json",
  );

  const files = new Map<string, string>([
    [
      tauriConfigPath,
      `${JSON.stringify(
        {
          productName: "Pharmacy Backorders",
          version,
          plugins: {
            updater: {
              endpoints: [UPDATE_ENDPOINT],
              pubkey: "PUBKEY",
              windows: { installMode: "passive" },
            },
          },
        },
        null,
        2,
      )}\n`,
    ],
    [
      cargoTomlPath,
      `[package]\nname = "pharmacy-backorders"\nversion = "${version}"\nedition = "2024"\n`,
    ],
    [packagePath, `${JSON.stringify({ name: "pharmacy-backorders", version }, null, 2)}\n`],
    [
      cargoLockPath,
      `[[package]]\nname = "pharmacy-backorders"\nversion = "${version}"\n\n[[package]]\nname = "tauri"\nversion = "2.0.0"\n`,
    ],
    [
      changelogPath,
      `${JSON.stringify(
        {
          releases: [
            {
              version,
              releasedAt: "2026-12-28T09:00:00Z",
              notes: "Previous release.",
            },
          ],
        },
        null,
        2,
      )}\n`,
    ],
    [keyPath, "PRIVATE-KEY-CONTENT"],
    [`${installerPath}.sig`, " SIGNATURE-CONTENT \n"],
  ]);

  const directories = new Map<string, string[]>([
    [nsisDir, [INSTALLER_NAME]],
  ]);
  const writes: Array<{ path: string; content: string }> = [];
  const removed: string[] = [];
  const commands: RecordedCommand[] = [];
  const logs: string[] = [];
  const signatureChecks: SignatureCheck[] = [];
  let override: CommandOverride = () => undefined;
  let signatureVerifier = (_data: Uint8Array): boolean => true;

  const defaultCommand = (
    command: string,
    args: string[],
  ): CommandResult | undefined => {
    const joined = args.join(" ");
    if (command === "gh" && joined === "auth status") return ok("Logged in");
    if (command === "gh" && joined === "repo view --json visibility") {
      return ok(JSON.stringify({ visibility: "PUBLIC" }));
    }
    if (command === "gh" && args[0] === "release" && args[1] === "view") {
      return fail("release not found");
    }
    if (command === "git" && joined === "rev-parse --abbrev-ref HEAD") {
      return ok("main\n");
    }
    if (command === "git" && joined === "status --porcelain") return ok("");
    if (command === "git" && joined === "rev-parse HEAD") return ok("abc123\n");
    if (command === "git" && args[0] === "tag" && args[1] === "--list") {
      return ok("");
    }
    if (command === "bun" && joined === "run test") return ok();
    if (command === "cargo" && args[0] === "test") return ok();
    if (command === "bun" && joined === "run tauri build") {
      const config = JSON.parse(files.get(tauriConfigPath) ?? "{}") as {
        version?: string;
      };
      const installerName = `Pharmacy Backorders_${config.version ?? version}_x64-setup.exe`;
      const builtInstallerPath = join(nsisDir, installerName);
      directories.set(nsisDir, [installerName, `${installerName}.sig`]);
      files.set(builtInstallerPath, INSTALLER_BYTES);
      files.set(`${builtInstallerPath}.sig`, " SIGNATURE-CONTENT \n");
      return ok();
    }
    if (command === "git") return ok();
    if (command === "gh") return ok();
    return undefined;
  };

  const run: CommandRunner = async (command, args, opts) => {
    commands.push({ command, args, options: opts });
    const custom = override(command, args, opts);
    if (custom !== undefined) return custom;
    return defaultCommand(command, args) ?? ok("COMMAND_NOT_STUBBED");
  };

  const deps: WorkflowDependencies = {
    root,
    home,
    env: {},
    now: () => new Date("2026-12-28T10:00:00Z"),
    run,
    exists: async (path) => files.has(path) || directories.has(path),
    readText: async (path) => {
      const content = files.get(path);
      if (content === undefined) throw new Error(`Missing fake file ${path}`);
      return content;
    },
    readBytes: async (path) => {
      const content = files.get(path);
      if (content === undefined) throw new Error(`Missing fake file ${path}`);
      return new TextEncoder().encode(content);
    },
    verifySignature: (pubkey, signature, data) => {
      signatureChecks.push({ pubkey, signature, data });
      return signatureVerifier(data);
    },
    writeText: async (path, content) => {
      files.set(path, content);
      writes.push({ path, content });
    },
    listDirectory: async (path) => directories.get(path) ?? [],
    mkdirp: async () => undefined,
    remove: async (path) => {
      removed.push(path);
      files.delete(path);
      for (const [directory, names] of directories) {
        directories.set(
          directory,
          names.filter((name) => join(directory, name) !== path),
        );
      }
    },
    log: (message) => {
      logs.push(message);
    },
  };

  return {
    deps,
    files,
    writes,
    removed,
    commands,
    logs,
    signatureChecks,
    setFile: (path, content) => {
      files.set(path, content);
    },
    setOverride: (next) => {
      override = next;
    },
    setVerifySignature: (verifier) => {
      signatureVerifier = verifier;
    },
    setInstallerFiles: (names) => {
      directories.set(nsisDir, names);
    },
    setDirectories: (next) => {
      for (const [path, names] of next) directories.set(path, names);
    },
  };
}

const ROOT = join("workspace");
const HOME = join("home");
const TAURI_CONFIG = join(ROOT, "apps/desktop/src-tauri/tauri.conf.json");
const CARGO_TOML = join(ROOT, "apps/desktop/src-tauri/Cargo.toml");
const PACKAGE_JSON = join(ROOT, "apps/desktop/package.json");
const CARGO_LOCK = join(ROOT, "apps/desktop/src-tauri/Cargo.lock");
const CHANGELOG_PATH = join(ROOT, "apps/desktop/src/data/changelog.json");
const KEY_PATH = join(HOME, ".tauri", "pharmacy-backorders.key");
const PUB_PATH = `${KEY_PATH}.pub`;
const NSIS_DIR = join(
  ROOT,
  "apps/desktop/src-tauri/target/release/bundle/nsis",
);
const INSTALLER_PATH = join(NSIS_DIR, INSTALLER_NAME);
const SIGNATURE_PATH = `${INSTALLER_PATH}.sig`;
const MANIFEST_PATH = join(
  ROOT,
  "apps/desktop/src-tauri/target/release/bundle/latest.json",
);

describe("release helpers", () => {
  it("accepts only strict major.minor.patch versions", () => {
    expect(isStrictSemVer("0.1.0")).toBe(true);
    expect(isStrictSemVer("1.2.3")).toBe(true);
    expect(isStrictSemVer("01.2.3")).toBe(false);
    expect(isStrictSemVer("1.2")).toBe(false);
    expect(isStrictSemVer("v1.2.3")).toBe(false);
    expect(isStrictSemVer("1.2.3-beta")).toBe(false);
  });

  it("compares versions numerically", () => {
    expect(() => assertNewerVersion("0.10.0", "0.9.0")).not.toThrow();
    expect(() => assertNewerVersion("0.1.0", "0.1.0")).toThrow(/greater/);
    expect(() => assertNewerVersion("0.0.9", "0.1.0")).toThrow(/greater/);
    expect(() => assertNewerVersion("1.0", "0.1.0")).toThrow(/SemVer/);
  });

  it("verifies minisign signatures against the configured public key", () => {
    const payload = new TextEncoder().encode("minisign test payload");
    expect(
      verifyMinisignSignature(
        TEST_MINISIGN_PUBLIC_KEY,
        TEST_MINISIGN_SIGNATURE,
        payload,
      ),
    ).toBe(true);
    expect(
      verifyMinisignSignature(
        TEST_MINISIGN_PUBLIC_KEY,
        TEST_MINISIGN_SIGNATURE,
        new TextEncoder().encode("minisign test payload!"),
      ),
    ).toBe(false);
    expect(
      verifyMinisignSignature(
        TEST_MINISIGN_SIGNATURE,
        TEST_MINISIGN_SIGNATURE,
        payload,
      ),
    ).toBe(false);
    expect(verifyMinisignSignature("not-a-key", "not-a-signature", payload)).toBe(
      false,
    );
  });

  it("parses publish arguments", () => {
    expect(parsePublishArguments(["1.2.3"])).toEqual({
      version: "1.2.3",
      notes: null,
    });
    expect(parsePublishArguments(["--", "1.2.3", "--notes", "Fixes"])).toEqual({
      version: "1.2.3",
      notes: "Fixes",
    });
    expect(parsePublishArguments(["1.2.3", "--notes=Spaced notes"])).toEqual({
      version: "1.2.3",
      notes: "Spaced notes",
    });
    expect(() => parsePublishArguments(["v1.2.3"])).toThrow(/SemVer/);
    expect(() => parsePublishArguments(["1.2.3", "1.2.4"])).toThrow(/one version/);
    expect(() => parsePublishArguments([])).toThrow(/Usage/);
    expect(() => parsePublishArguments(["1.2.3", "--notes"])).toThrow(/value/);
    expect(() => parsePublishArguments(["1.2.3", "--unknown"])).toThrow(/Unknown/);
  });

  it("updates versions in manifests and lockfile only in the right places", () => {
    const config = '{\n  "version": "0.1.0",\n  "bundle": { "active": true }\n}\n';
    expect(JSON.parse(withJsonVersion(config, "1.2.3")).version).toBe("1.2.3");

    const toml =
      '[package]\nname = "pharmacy-backorders"\nversion = "0.1.0"\n\n[dependencies]\nfoo = { version = "1.0.0" }\n';
    const updatedToml = withCargoPackageVersion(toml, "1.2.3");
    expect(updatedToml).toContain('version = "1.2.3"');
    expect(updatedToml).toContain('foo = { version = "1.0.0" }');

    const lock =
      '[[package]]\nname = "pharmacy-backorders"\nversion = "0.1.0"\n\n[[package]]\nname = "other"\nversion = "9.9.9"\n';
    const updatedLock = withCargoLockVersion(lock, "pharmacy-backorders", "1.2.3");
    expect(updatedLock).toContain(
      'name = "pharmacy-backorders"\nversion = "1.2.3"',
    );
    expect(updatedLock).toContain('name = "other"\nversion = "9.9.9"');
  });

  it("builds the update manifest fixture with a percent encoded asset URL", () => {
    const manifest = createManifest({
      version: "1.2.3",
      notes: "Fixes",
      pubDate: new Date("2026-12-28T10:00:00Z"),
      signature: "  SIGNATURE-CONTENT \n",
      installerFileName: INSTALLER_NAME,
    });
    expect(manifest).toEqual({
      version: "1.2.3",
      notes: "Fixes",
      pub_date: "2026-12-28T10:00:00.000Z",
      platforms: {
        "windows-x86_64": {
          signature: "SIGNATURE-CONTENT",
          url: "https://github.com/sabryio/pharmacy-backorders/releases/download/v1.2.3/Pharmacy.Backorders_1.2.3_x64-setup.exe",
        },
      },
    });
    expect(JSON.parse(renderManifest(manifest))).toEqual(manifest);
    expect(installerUrl("1.2.3", "Pharmacy Backorders_setup.exe")).toBe(
      `https://github.com/${RELEASE_REPOSITORY}/releases/download/v1.2.3/Pharmacy.Backorders_setup.exe`,
    );
    expect(defaultReleaseNotes("1.2.3")).toBe("Pharmacy Backorders 1.2.3");
  });

  it("validates changelog text and prepends a release with stable formatting", () => {
    const existingText = `${JSON.stringify(
      {
        releases: [
          {
            version: "0.1.0",
            releasedAt: "2026-12-28T09:00:00Z",
            notes: "Previous release.",
          },
        ],
      },
      null,
      2,
    )}\n`;
    const releases = parseReleaseChangelog(existingText, "0.1.0");
    const updated = prependChangelogRelease(releases, {
      version: "1.2.3",
      releasedAt: "2026-12-28T10:00:00.000Z",
      notes: "Fixes the update flow",
    });
    expect(updated).toBe(
      `${JSON.stringify(
        {
          releases: [
            {
              version: "1.2.3",
              releasedAt: "2026-12-28T10:00:00.000Z",
              notes: "Fixes the update flow",
            },
            {
              version: "0.1.0",
              releasedAt: "2026-12-28T09:00:00Z",
              notes: "Previous release.",
            },
          ],
        },
        null,
        2,
      )}\n`,
    );
    expect(parseChangelog(JSON.parse(updated))).toEqual({
      ok: true,
      releases: [
        {
          version: "1.2.3",
          releasedAt: "2026-12-28T10:00:00.000Z",
          notes: "Fixes the update flow",
        },
        {
          version: "0.1.0",
          releasedAt: "2026-12-28T09:00:00Z",
          notes: "Previous release.",
        },
      ],
    });
  });

  it("rejects missing, invalid, or mismatched changelog text", () => {
    expect(() => parseReleaseChangelog("{", "0.1.0")).toThrow(
      /changelog is invalid JSON/i,
    );
    expect(() =>
      parseReleaseChangelog(JSON.stringify({ releases: [] }), "0.1.0"),
    ).toThrow(/changelog is invalid/i);
    const existing = JSON.stringify({
      releases: [
        {
          version: "0.1.0",
          releasedAt: "2026-12-28T09:00:00Z",
          notes: "Previous release.",
        },
      ],
    });
    expect(() => parseReleaseChangelog(existing, "0.2.0")).toThrow(
      /newest version 0\.1\.0 does not match current app version 0\.2\.0/i,
    );
  });

  it("writes updater endpoint and public key while keeping existing plugin settings", () => {
    const config = `${JSON.stringify(
      {
        version: "0.1.0",
        plugins: { updater: { windows: { installMode: "passive" } } },
      },
      null,
      2,
    )}\n`;
    const next = JSON.parse(
      withUpdaterConfig(config, "PUBKEY", UPDATE_ENDPOINT),
    ) as {
      plugins: {
        updater: {
          endpoints: string[];
          pubkey: string;
          windows: { installMode: string };
        };
      };
    };
    expect(next.plugins.updater).toEqual({
      endpoints: [UPDATE_ENDPOINT],
      pubkey: "PUBKEY",
      windows: { installMode: "passive" },
    });
  });
});

describe("release setup", () => {
  it("verifies visibility, generates the keypair, and writes the public key and endpoint", async () => {
    const world = createFakeWorld();
    world.files.delete(KEY_PATH);
    world.setOverride((command, args) => {
      if (
        command === "bun" &&
        args[0] === "run" &&
        args[1] === "tauri" &&
        args[2] === "signer" &&
        args[3] === "generate"
      ) {
        const keyIndex = args.indexOf("-w");
        const generatedKeyPath = args[keyIndex + 1];
        if (!generatedKeyPath) throw new Error("missing key path");
        world.files.set(generatedKeyPath, "GENERATED-PRIVATE");
        world.files.set(`${generatedKeyPath}.pub`, "GENERATED-PUBLIC\n");
        return ok();
      }
      return undefined;
    });

    await runSetup(world.deps);

    const signerCommand = world.commands.find(
      (entry) => entry.command === "bun" && entry.args.includes("generate"),
    );
    expect(signerCommand?.args).toContain(KEY_PATH);
    const config = JSON.parse(world.files.get(TAURI_CONFIG) ?? "{}") as {
      plugins: { updater: { endpoints: string[]; pubkey: string } };
    };
    expect(config.plugins.updater.pubkey).toBe("GENERATED-PUBLIC");
    expect(config.plugins.updater.endpoints).toEqual([UPDATE_ENDPOINT]);
    expect(world.files.get(PUB_PATH)).toBe("GENERATED-PUBLIC\n");
    expect(world.files.get(TAURI_CONFIG)).not.toContain("GENERATED-PRIVATE");
  });

  it("fails without writing files when the repository is private", async () => {
    const world = createFakeWorld();
    world.files.delete(KEY_PATH);
    world.setOverride((command, args) =>
      command === "gh" && args[0] === "repo"
        ? ok(JSON.stringify({ visibility: "PRIVATE" }))
        : undefined,
    );

    await expect(runSetup(world.deps)).rejects.toThrow(/not public/);
    expect(world.writes).toHaveLength(0);
    expect(
      world.commands.some((entry) => entry.args.includes("generate")),
    ).toBe(false);
  });

  it("fails without writing files when gh is not authenticated", async () => {
    const world = createFakeWorld();
    world.setOverride((command, args) =>
      command === "gh" && args[0] === "auth" ? fail("not logged in") : undefined,
    );

    await expect(runSetup(world.deps)).rejects.toThrow(/not authenticated/);
    expect(world.writes).toHaveLength(0);
  });

  it("passes the signing key password to the generator without writing it", async () => {
    const world = createFakeWorld();
    world.deps.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "very-secret";
    world.files.delete(KEY_PATH);
    world.setOverride((command, args) => {
      if (command === "bun" && args.includes("generate")) {
        world.files.set(KEY_PATH, "GENERATED-PRIVATE");
        world.files.set(PUB_PATH, "EXISTING-PUBLIC\n");
        return ok();
      }
      return undefined;
    });

    await runSetup(world.deps);

    const signerCommand = world.commands.find(
      (entry) => entry.command === "bun" && entry.args.includes("generate"),
    );
    expect(signerCommand?.args).toEqual(
      expect.arrayContaining(["--password", "very-secret"]),
    );
    expect(world.files.get(TAURI_CONFIG)).toContain("EXISTING-PUBLIC");
    expect(world.files.get(TAURI_CONFIG)).not.toContain("very-secret");
  });

  it("does not regenerate when the key already exists", async () => {
    const world = createFakeWorld();
    world.files.set(PUB_PATH, "EXISTING-PUBLIC\n");

    await runSetup(world.deps);

    expect(
      world.commands.some((entry) => entry.args.includes("generate")),
    ).toBe(false);
    expect(world.files.get(TAURI_CONFIG)).toContain("EXISTING-PUBLIC");
  });
});

describe("release publish", () => {
  it("runs tests, bumps all manifests, builds, pushes, and publishes the release", async () => {
    const world = createFakeWorld();
    const notes = "Fixes the update flow";
    let changelogAtBuild = "";

    world.setOverride((command, args) => {
      if (command === "bun" && args.join(" ") === "run tauri build") {
        changelogAtBuild = world.files.get(CHANGELOG_PATH) ?? "";
      }
      return undefined;
    });

    await runPublish(["1.2.3", "--notes", notes], world.deps);

    const tauriConfig = JSON.parse(
      world.files.get(TAURI_CONFIG) ?? "{}",
    ) as { version: string };
    const packageJson = JSON.parse(
      world.files.get(PACKAGE_JSON) ?? "{}",
    ) as { version: string };
    expect(tauriConfig.version).toBe("1.2.3");
    expect(packageJson.version).toBe("1.2.3");
    expect(world.files.get(CARGO_TOML)).toContain('version = "1.2.3"');
    expect(world.files.get(CARGO_LOCK)).toContain(
      'name = "pharmacy-backorders"\nversion = "1.2.3"',
    );

    const manifest = JSON.parse(
      world.files.get(MANIFEST_PATH) ?? "{}",
    ) as {
      version: string;
      notes: string;
      pub_date: string;
      platforms: Record<string, { signature: string; url: string }>;
    };
    expect(manifest).toEqual({
      version: "1.2.3",
      notes,
      pub_date: "2026-12-28T10:00:00.000Z",
      platforms: {
        "windows-x86_64": {
          signature: "SIGNATURE-CONTENT",
          url: "https://github.com/sabryio/pharmacy-backorders/releases/download/v1.2.3/Pharmacy.Backorders_1.2.3_x64-setup.exe",
        },
      },
    });

    const changelog = JSON.parse(
      world.files.get(CHANGELOG_PATH) ?? "{}",
    ) as {
      releases: Array<{
        version: string;
        releasedAt: string;
        notes: string;
      }>;
    };
    expect(changelog.releases).toEqual([
      {
        version: "1.2.3",
        releasedAt: manifest.pub_date,
        notes,
      },
      {
        version: "0.1.0",
        releasedAt: "2026-12-28T09:00:00Z",
        notes: "Previous release.",
      },
    ]);
    expect(changelogAtBuild).toBe(world.files.get(CHANGELOG_PATH));

    const stageCommand = world.commands.find(
      (entry) => entry.command === "git" && entry.args[0] === "add",
    );
    expect(stageCommand?.args).toEqual(
      expect.arrayContaining([
        "--",
        "apps/desktop/src-tauri/tauri.conf.json",
        "apps/desktop/src-tauri/Cargo.toml",
        "apps/desktop/package.json",
        "apps/desktop/src-tauri/Cargo.lock",
        "apps/desktop/src/data/changelog.json",
      ]),
    );

    const flatCommands = world.commands.map(
      (entry) => `${entry.command} ${entry.args.join(" ")}`,
    );
    const testIndex = flatCommands.indexOf("bun run test");
    const rustTestIndex = flatCommands.findIndex((line) =>
      line.startsWith("cargo test --workspace"),
    );
    const buildIndex = flatCommands.indexOf("bun run tauri build");
    const commitIndex = flatCommands.indexOf("git commit -m release: v1.2.3");
    const tagIndex = flatCommands.indexOf("git tag v1.2.3");
    const pushIndex = flatCommands.indexOf(
      "git push --atomic origin main v1.2.3",
    );
    const createIndex = flatCommands.findIndex((line) =>
      line.startsWith("gh release create v1.2.3"),
    );
    const uploadIndex = flatCommands.findIndex((line) =>
      line.startsWith("gh release upload v1.2.3"),
    );
    const publishIndex = flatCommands.findIndex((line) =>
      line.startsWith("gh release edit v1.2.3"),
    );

    expect(testIndex).toBeGreaterThanOrEqual(0);
    expect(rustTestIndex).toBeGreaterThan(testIndex);
    expect(buildIndex).toBeGreaterThan(rustTestIndex);
    expect(commitIndex).toBeGreaterThan(buildIndex);
    expect(tagIndex).toBeGreaterThan(commitIndex);
    expect(pushIndex).toBeGreaterThan(tagIndex);
    expect(createIndex).toBeGreaterThan(pushIndex);
    expect(uploadIndex).toBeGreaterThan(createIndex);
    expect(publishIndex).toBeGreaterThan(uploadIndex);

    const createCommand = world.commands[createIndex];
    expect(createCommand?.args).toEqual(
      expect.arrayContaining([
        "release",
        "create",
        "v1.2.3",
        "--draft",
        "--title",
        "v1.2.3",
        "--notes",
        notes,
      ]),
    );
    const uploadCommand = world.commands[uploadIndex];
    expect(uploadCommand?.args).toEqual(
      expect.arrayContaining([
        INSTALLER_PATH,
        SIGNATURE_PATH,
        MANIFEST_PATH,
        "--clobber",
      ]),
    );
    const publishCommand = world.commands[publishIndex];
    expect(publishCommand?.args).toEqual(
      expect.arrayContaining(["--draft=false", "--latest"]),
    );

    const buildCommand = world.commands[buildIndex];
    expect(buildCommand?.options?.env?.TAURI_SIGNING_PRIVATE_KEY).toBe(
      KEY_PATH,
    );
  });

  it.each([
    {
      name: "version is not greater than current",
      args: ["0.1.0"],
      override: undefined,
      message: /greater/,
    },
    {
      name: "version is not strict SemVer",
      args: ["v1.2.3"],
      override: undefined,
      message: /SemVer/,
    },
    {
      name: "working tree is dirty",
      args: ["1.2.3"],
      override: (command: string, args: string[]) =>
        command === "git" && args.join(" ") === "status --porcelain"
          ? ok(" M apps/desktop/package.json\n")
          : undefined,
      message: /not clean/,
    },
    {
      name: "branch is not main",
      args: ["1.2.3"],
      override: (command: string, args: string[]) =>
        command === "git" && args.join(" ") === "rev-parse --abbrev-ref HEAD"
          ? ok("feature\n")
          : undefined,
      message: /main branch/,
    },
    {
      name: "repository is private",
      args: ["1.2.3"],
      override: (command: string, args: string[]) =>
        command === "gh" && args[0] === "repo"
          ? ok(JSON.stringify({ visibility: "PRIVATE" }))
          : undefined,
      message: /not public/,
    },
    {
      name: "gh is not authenticated",
      args: ["1.2.3"],
      override: (command: string, args: string[]) =>
        command === "gh" && args[0] === "auth" ? fail("not logged in") : undefined,
      message: /not authenticated/,
    },
    {
      name: "tag already exists",
      args: ["1.2.3"],
      override: (command: string, args: string[]) =>
        command === "git" && args[0] === "tag" && args[1] === "--list"
          ? ok("v1.2.3\n")
          : undefined,
      message: /tag v1\.2\.3 already exists/,
    },
    {
      name: "release already exists",
      args: ["1.2.3"],
      override: (command: string, args: string[]) =>
        command === "gh" && args[0] === "release" && args[1] === "view"
          ? ok("{}")
          : undefined,
      message: /release v1\.2\.3 already exists/,
    },
    {
      name: "signing key is missing",
      args: ["1.2.3"],
      override: (command: string, args: string[]) =>
        command === "gh" && args[0] === "repo"
          ? ok(JSON.stringify({ visibility: "PUBLIC" }))
          : undefined,
      message: /Signing key not found/,
      deleteKey: true,
    },
  ])(
    "fails before writing anything when $name",
    async ({ args, override, message, deleteKey }) => {
      const world = createFakeWorld();
      if (deleteKey) world.files.delete(KEY_PATH);
      if (override) world.setOverride(override);

      await expect(runPublish(args, world.deps)).rejects.toThrow(message);
      expect(world.writes).toHaveLength(0);
      const mutating = world.commands.filter(
        (entry) =>
          (entry.command === "bun" &&
            (entry.args.includes("build") || entry.args.join(" ") === "run test")) ||
          (entry.command === "cargo" && entry.args[0] === "test") ||
          (entry.command === "git" &&
            (["add", "commit", "push", "reset"].includes(entry.args[0] ?? "") ||
              (entry.args[0] === "tag" && entry.args[1] !== "--list"))) ||
          (entry.command === "gh" &&
            entry.args[0] === "release" &&
            entry.args[1] !== "view"),
      );
      expect(mutating).toEqual([]);
      expect(world.files.get(TAURI_CONFIG)).toContain('"version": "0.1.0"');
      expect(world.files.get(PACKAGE_JSON)).toContain('"version": "0.1.0"');
    },
  );

  it.each([
    {
      name: "missing",
      setup: (world: FakeWorld) => {
        world.files.delete(CHANGELOG_PATH);
      },
      message: /bundled changelog not found/i,
    },
    {
      name: "invalid",
      setup: (world: FakeWorld) => {
        world.setFile(CHANGELOG_PATH, JSON.stringify({ releases: [] }));
      },
      message: /bundled changelog is invalid/i,
    },
    {
      name: "mismatched",
      setup: (world: FakeWorld) => {
        world.setFile(
          CHANGELOG_PATH,
          `${JSON.stringify(
            {
              releases: [
                {
                  version: "0.0.9",
                  releasedAt: "2026-12-28T09:00:00Z",
                  notes: "Older release.",
                },
              ],
            },
            null,
            2,
          )}\n`,
        );
      },
      message: /newest version 0\.0\.9 does not match current app version 0\.1\.0/i,
    },
  ])(
    "fails before writing anything when bundled changelog is $name",
    async ({ setup, message }) => {
      const world = createFakeWorld();
      setup(world);

      await expect(runPublish(["1.2.3"], world.deps)).rejects.toThrow(message);
      expect(world.writes).toHaveLength(0);
      expect(
        world.commands.some(
          (entry) =>
            (entry.command === "bun" &&
              entry.args.join(" ") === "run test") ||
            (entry.command === "cargo" && entry.args[0] === "test") ||
            (entry.command === "bun" && entry.args.includes("build")),
        ),
      ).toBe(false);
      expect(world.files.get(TAURI_CONFIG)).toContain('"version": "0.1.0"');
      expect(world.files.get(PACKAGE_JSON)).toContain('"version": "0.1.0"');
    },
  );

  it("verifies the installer signature against the configured updater public key", async () => {
    const world = createFakeWorld();

    await runPublish(["1.2.3"], world.deps);

    expect(world.signatureChecks).toHaveLength(1);
    expect(world.signatureChecks[0]?.pubkey).toBe("PUBKEY");
    expect(world.signatureChecks[0]?.signature).toBe("SIGNATURE-CONTENT");
    expect(
      new TextDecoder().decode(world.signatureChecks[0]?.data),
    ).toBe(INSTALLER_BYTES);
  });

  it("uses the local project signing key even when a stale env key is set", async () => {
    const world = createFakeWorld();
    world.deps.env.TAURI_SIGNING_PRIVATE_KEY = "STALE-ENV-KEY";

    await runPublish(["1.2.3"], world.deps);

    const buildCommand = world.commands.find(
      (entry) => entry.command === "bun" && entry.args.join(" ") === "run tauri build",
    );
    expect(buildCommand?.options?.env?.TAURI_SIGNING_PRIVATE_KEY).toBe(KEY_PATH);
  });

  it("falls back to the env signing key when the local key file is absent", async () => {
    const world = createFakeWorld();
    world.files.delete(KEY_PATH);
    world.deps.env.TAURI_SIGNING_PRIVATE_KEY = "ENV-KEY";

    await runPublish(["1.2.3"], world.deps);

    const buildCommand = world.commands.find(
      (entry) => entry.command === "bun" && entry.args.join(" ") === "run tauri build",
    );
    expect(buildCommand?.options?.env?.TAURI_SIGNING_PRIVATE_KEY).toBe("ENV-KEY");
  });

  it("rejects a mismatched installer signature before committing or publishing", async () => {
    const world = createFakeWorld();
    world.setVerifySignature(() => false);

    await expect(runPublish(["1.2.3"], world.deps)).rejects.toThrow(
      /does not match the updater public key/,
    );

    const flatCommands = world.commands.map(
      (entry) => `${entry.command} ${entry.args.join(" ")}`,
    );
    expect(
      flatCommands.some(
        (line) =>
          line.startsWith("git commit") ||
          line.startsWith("git tag v") ||
          line.startsWith("git push") ||
          line.startsWith("gh release create"),
      ),
    ).toBe(false);
    expect(world.files.get(TAURI_CONFIG)).toContain('"version": "0.1.0"');
    expect(world.files.get(PACKAGE_JSON)).toContain('"version": "0.1.0"');
    expect(world.files.has(MANIFEST_PATH)).toBe(false);
  });

  it("stops when tests fail before changing any file", async () => {
    const world = createFakeWorld();
    world.setOverride((command, args) =>
      command === "bun" && args.join(" ") === "run test"
        ? fail("test failure")
        : undefined,
    );

    await expect(runPublish(["1.2.3"], world.deps)).rejects.toThrow(
      /Desktop tests failed/,
    );
    expect(world.writes).toHaveLength(0);
    expect(
      world.commands.some((entry) => entry.args.includes("build")),
    ).toBe(false);
  });

  it("stops on Rust test failure before changing any file", async () => {
    const world = createFakeWorld();
    world.setOverride((command, args) =>
      command === "cargo" && args[0] === "test" ? fail("rust failure") : undefined,
    );

    await expect(runPublish(["1.2.3"], world.deps)).rejects.toThrow(
      /Rust tests failed/,
    );
    expect(world.writes).toHaveLength(0);
  });

  it("restores manifests and removes commit and tag when a failure happens before push", async () => {
    const world = createFakeWorld();
    const originalConfig = world.files.get(TAURI_CONFIG);
    const originalToml = world.files.get(CARGO_TOML);
    const originalPackage = world.files.get(PACKAGE_JSON);
    const originalLock = world.files.get(CARGO_LOCK);
    const originalChangelog = world.files.get(CHANGELOG_PATH);
    world.setOverride((command, args) =>
      command === "git" && args[0] === "push" ? fail("push failed") : undefined,
    );

    await expect(runPublish(["1.2.3"], world.deps)).rejects.toThrow(/push/i);

    expect(world.files.get(TAURI_CONFIG)).toBe(originalConfig);
    expect(world.files.get(CARGO_TOML)).toBe(originalToml);
    expect(world.files.get(PACKAGE_JSON)).toBe(originalPackage);
    expect(world.files.get(CARGO_LOCK)).toBe(originalLock);
    expect(world.files.get(CHANGELOG_PATH)).toBe(originalChangelog);
    const flatCommands = world.commands.map(
      (entry) => `${entry.command} ${entry.args.join(" ")}`,
    );
    expect(flatCommands).toContain("git reset --hard abc123");
    expect(flatCommands).toContain("git tag -d v1.2.3");
    expect(
      world.commands.some(
        (entry) =>
          entry.command === "gh" &&
          entry.args[0] === "release" &&
          entry.args[1] === "create",
      ),
    ).toBe(false);
  });

  it("restores manifests when the build fails", async () => {
    const world = createFakeWorld();
    const originalConfig = world.files.get(TAURI_CONFIG);
    const originalChangelog = world.files.get(CHANGELOG_PATH);
    world.setOverride((command, args) =>
      command === "bun" && args.includes("build") ? fail("build failed") : undefined,
    );

    await expect(runPublish(["1.2.3"], world.deps)).rejects.toThrow(
      /Signed Tauri build failed/,
    );
    expect(world.files.get(TAURI_CONFIG)).toBe(originalConfig);
    expect(world.files.get(CHANGELOG_PATH)).toBe(originalChangelog);
    const flatCommands = world.commands.map(
      (entry) => `${entry.command} ${entry.args.join(" ")}`,
    );
    expect(flatCommands).toContain("git reset --hard abc123");
    expect(flatCommands).not.toContain("git tag -d v1.2.3");
  });

  it("removes the draft release and reports the tag and built paths when a failure happens after push", async () => {
    const world = createFakeWorld();
    world.setOverride((command, args) =>
      command === "gh" && args[1] === "upload" ? fail("upload failed") : undefined,
    );

    let message = "";
    try {
      await runPublish(["1.2.3"], world.deps);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("v1.2.3");
    expect(message).toContain(INSTALLER_PATH);
    expect(message).toContain(SIGNATURE_PATH);
    expect(message).toContain(MANIFEST_PATH);
    const flatCommands = world.commands.map(
      (entry) => `${entry.command} ${entry.args.join(" ")}`,
    );
    expect(flatCommands).toContain(
      "gh release delete v1.2.3 --repo sabryio/pharmacy-backorders --yes",
    );
    expect(flatCommands).not.toContain("git reset --hard abc123");
    expect(flatCommands).not.toContain("git tag -d v1.2.3");
    expect(world.files.get(TAURI_CONFIG)).toContain('"version": "1.2.3"');
    expect(world.files.get(PACKAGE_JSON)).toContain('"version": "1.2.3"');
    const changelog = JSON.parse(
      world.files.get(CHANGELOG_PATH) ?? "{}",
    ) as { releases: Array<{ version: string }> };
    expect(changelog.releases[0]?.version).toBe("1.2.3");
  });

  it("removes old NSIS installers and signatures before building", async () => {
    const world = createFakeWorld();
    const oldInstaller = "Pharmacy Backorders_0.2.0_x64-setup.exe";
    const oldSignature = `${oldInstaller}.sig`;
    world.setInstallerFiles([
      oldInstaller,
      oldSignature,
      "notes.txt",
      INSTALLER_NAME,
      `${INSTALLER_NAME}.sig`,
    ]);

    await runPublish(["1.2.3"], world.deps);

    expect(world.removed).toEqual(
      expect.arrayContaining([
        join(NSIS_DIR, oldInstaller),
        join(NSIS_DIR, oldSignature),
        INSTALLER_PATH,
        SIGNATURE_PATH,
      ]),
    );
    expect(world.removed).not.toContain(join(NSIS_DIR, "notes.txt"));
    expect(world.files.get(MANIFEST_PATH)).toContain(
      "Pharmacy.Backorders_1.2.3_x64-setup.exe",
    );
  });

  it("uses the default release notes when --notes is omitted", async () => {
    const world = createFakeWorld();
    await runPublish(["2.0.0"], world.deps);
    const manifest = JSON.parse(
      world.files.get(MANIFEST_PATH) ?? "{}",
    ) as { notes: string };
    expect(manifest.notes).toBe("Pharmacy Backorders 2.0.0");
    const changelog = JSON.parse(
      world.files.get(CHANGELOG_PATH) ?? "{}",
    ) as { releases: Array<{ notes: string }> };
    expect(changelog.releases[0]?.notes).toBe("Pharmacy Backorders 2.0.0");
    const createCommand = world.commands.find(
      (entry) => entry.command === "gh" && entry.args[1] === "create",
    );
    expect(createCommand?.args).toEqual(
      expect.arrayContaining(["--notes", "Pharmacy Backorders 2.0.0"]),
    );
  });
});
