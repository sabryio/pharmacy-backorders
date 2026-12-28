import { createHash, createPublicKey, verify } from "node:crypto";
import {
  parseChangelog,
  type ChangelogRelease,
} from "../src/lib/changelog";

export const RELEASE_REPOSITORY = "sabryio/pharmacy-backorders";
export const UPDATE_ENDPOINT = `https://github.com/${RELEASE_REPOSITORY}/releases/latest/download/latest.json`;
export const SIGNING_KEY_NAME = "pharmacy-backorders.key";
export const APP_PACKAGE_NAME = "pharmacy-backorders";

const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export class ReleaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReleaseError";
  }
}

export interface UpdateManifest {
  version: string;
  notes: string;
  pub_date: string;
  platforms: {
    "windows-x86_64": {
      signature: string;
      url: string;
    };
  };
}

export interface PublishArguments {
  version: string;
  notes: string | null;
}

export function isStrictSemVer(value: string): boolean {
  return SEMVER_PATTERN.test(value);
}

function compareSemVer(left: string, right: string): number {
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function assertNewerVersion(version: string, current: string): void {
  if (!isStrictSemVer(version)) {
    throw new ReleaseError(
      `Version "${version}" is not a strict SemVer value (major.minor.patch).`,
    );
  }
  if (!isStrictSemVer(current)) {
    throw new ReleaseError(
      `Current app version "${current}" is not a strict SemVer value.`,
    );
  }
  if (compareSemVer(version, current) <= 0) {
    throw new ReleaseError(
      `Version ${version} must be greater than the current version ${current}.`,
    );
  }
}

export function parsePublishArguments(args: string[]): PublishArguments {
  let version: string | null = null;
  let notes: string | null = null;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === undefined) continue;
    if (argument === "--" && version === null) continue;
    if (argument === "--notes") {
      const value = args[index + 1];
      if (value === undefined) {
        throw new ReleaseError("--notes needs a value.");
      }
      notes = value;
      index += 1;
      continue;
    }
    if (argument.startsWith("--notes=")) {
      notes = argument.slice("--notes=".length);
      continue;
    }
    if (argument.startsWith("-")) {
      throw new ReleaseError(`Unknown option ${argument}.`);
    }
    if (version !== null) {
      throw new ReleaseError("Pass exactly one version argument.");
    }
    version = argument;
  }

  if (version === null) {
    throw new ReleaseError(
      "Usage: bun run release:publish -- <version> [--notes <text>]",
    );
  }
  if (!isStrictSemVer(version)) {
    throw new ReleaseError(
      `Version "${version}" is not a strict SemVer value (major.minor.patch).`,
    );
  }
  if (notes !== null && notes.trim().length === 0) {
    throw new ReleaseError("--notes needs a non-empty value.");
  }
  return { version, notes };
}

export function defaultReleaseNotes(version: string): string {
  return `Pharmacy Backorders ${version}`;
}

export function parseReleaseChangelog(
  text: string,
  currentVersion: string,
): ChangelogRelease[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ReleaseError("Bundled changelog is invalid JSON.");
  }
  const parsed = parseChangelog(raw);
  if (!parsed.ok) {
    throw new ReleaseError("Bundled changelog is invalid.");
  }
  const newest = parsed.releases[0];
  if (newest?.version !== currentVersion) {
    throw new ReleaseError(
      `Bundled changelog newest version ${newest?.version ?? "unknown"} does not match current app version ${currentVersion}.`,
    );
  }
  return parsed.releases;
}

export function prependChangelogRelease(
  releases: readonly ChangelogRelease[],
  release: ChangelogRelease,
): string {
  const parsed = parseChangelog({ releases: [release, ...releases] });
  if (!parsed.ok) {
    throw new ReleaseError(
      "New changelog release would make the bundled history invalid.",
    );
  }
  return `${JSON.stringify({ releases: parsed.releases }, null, 2)}\n`;
}

export function withJsonVersion(text: string, version: string): string {
  const parsed = JSON.parse(text) as Record<string, unknown>;
  return `${JSON.stringify({ ...parsed, version }, null, 2)}\n`;
}

export function withCargoPackageVersion(text: string, version: string): string {
  const lineEnding = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  let inPackageSection = false;
  let replaced = false;
  const next = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      inPackageSection = trimmed === "[package]";
      return line;
    }
    if (
      inPackageSection &&
      !replaced &&
      /^\s*version\s*=\s*"[^"]*"\s*$/.test(line)
    ) {
      replaced = true;
      return line.replace(/version\s*=\s*"[^"]*"/, `version = "${version}"`);
    }
    return line;
  });
  if (!replaced) {
    throw new ReleaseError("Could not find version in Cargo.toml [package].");
  }
  return next.join(lineEnding);
}

export function withCargoLockVersion(
  text: string,
  packageName: string,
  version: string,
): string {
  const escaped = packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(\\[\\[package\\]\\]\\r?\\nname = "${escaped}"\\r?\\nversion = ")[^"]*(")`,
  );
  if (!pattern.test(text)) {
    throw new ReleaseError(
      `Could not find ${packageName} in Cargo.lock.`,
    );
  }
  return text.replace(pattern, `$1${version}$2`);
}

function releaseAssetName(installerFileName: string): string {
  return installerFileName.replaceAll(" ", ".");
}

export function installerUrl(
  version: string,
  installerFileName: string,
): string {
  return `https://github.com/${RELEASE_REPOSITORY}/releases/download/v${version}/${encodeURIComponent(releaseAssetName(installerFileName))}`;
}

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const TRUSTED_COMMENT_PREFIX = "trusted comment: ";

function decodeMinisignLines(value: string): string[] | null {
  try {
    const decoded = Buffer.from(value.trim(), "base64").toString("utf8");
    const lines = decoded
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    return lines.length >= 2 ? lines : null;
  } catch {
    return null;
  }
}

function decodeMinisignBlob(line: string | undefined): Buffer | null {
  if (line === undefined) return null;
  const blob = Buffer.from(line, "base64");
  return blob.length > 0 ? blob : null;
}

export function verifyMinisignSignature(
  pubkey: string,
  signature: string,
  data: Uint8Array,
): boolean {
  try {
    const publicLines = decodeMinisignLines(pubkey);
    const signatureLines = decodeMinisignLines(signature);
    if (publicLines === null || signatureLines === null) return false;

    const publicBlob = decodeMinisignBlob(publicLines[1]);
    const signatureBlob = decodeMinisignBlob(signatureLines[1]);
    if (
      publicBlob === null ||
      signatureBlob === null ||
      publicBlob.length !== 42 ||
      signatureBlob.length !== 74
    ) {
      return false;
    }
    if (publicBlob[0] !== 0x45 || publicBlob[1] !== 0x64) return false;
    if (signatureBlob[0] !== 0x45 || signatureBlob[1] !== 0x44) return false;
    if (!publicBlob.subarray(2, 10).equals(signatureBlob.subarray(2, 10))) {
      return false;
    }

    const trustedLine = signatureLines[2];
    if (
      trustedLine === undefined ||
      !trustedLine.startsWith(TRUSTED_COMMENT_PREFIX)
    ) {
      return false;
    }
    const globalSignature = decodeMinisignBlob(signatureLines[3]);
    if (globalSignature === null || globalSignature.length !== 64) {
      return false;
    }

    const key = createPublicKey({
      key: Buffer.concat([
        ED25519_SPKI_PREFIX,
        publicBlob.subarray(10, 42),
      ]),
      format: "der",
      type: "spki",
    });
    const digest = createHash("blake2b512").update(data).digest();
    const signatureBytes = signatureBlob.subarray(10, 74);
    if (!verify(null, digest, key, signatureBytes)) return false;
    const trustedComment = Buffer.from(
      trustedLine.slice(TRUSTED_COMMENT_PREFIX.length),
      "utf8",
    );
    return verify(
      null,
      Buffer.concat([signatureBytes, trustedComment]),
      key,
      globalSignature,
    );
  } catch {
    return false;
  }
}

export function createManifest(input: {
  version: string;
  notes: string;
  pubDate: Date;
  signature: string;
  installerFileName: string;
}): UpdateManifest {
  return {
    version: input.version,
    notes: input.notes,
    pub_date: input.pubDate.toISOString(),
    platforms: {
      "windows-x86_64": {
        signature: input.signature.trim(),
        url: installerUrl(input.version, input.installerFileName),
      },
    },
  };
}

export function renderManifest(manifest: UpdateManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function withUpdaterConfig(
  text: string,
  pubkey: string,
  endpoint: string,
): string {
  const config = JSON.parse(text) as {
    plugins?: Record<string, unknown>;
    [key: string]: unknown;
  };
  const plugins = config.plugins ?? {};
  const updater =
    typeof plugins.updater === "object" && plugins.updater !== null
      ? (plugins.updater as Record<string, unknown>)
      : {};
  const next = {
    ...config,
    plugins: {
      ...plugins,
      updater: {
        ...updater,
        endpoints: [endpoint],
        pubkey,
      },
    },
  };
  return `${JSON.stringify(next, null, 2)}\n`;
}
