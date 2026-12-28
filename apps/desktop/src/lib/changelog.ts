import { z } from "zod";

const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const changelogReleaseSchema = z.object({
  version: z.string().regex(SEMVER_PATTERN),
  releasedAt: z.iso.datetime({ offset: true }),
  notes: z.string().refine((value) => value.trim().length > 0),
});

const changelogFileSchema = z.object({
  releases: z.array(changelogReleaseSchema).min(1),
});

export type ChangelogRelease = z.infer<typeof changelogReleaseSchema>;
export type ReleaseRecord = ChangelogRelease;

export interface TimelineEntry {
  release: ChangelogRelease;
  latest: boolean;
  installed: boolean;
}

export type ChangelogParseResult =
  | { ok: true; releases: ChangelogRelease[] }
  | { ok: false };

function compareSemVer(left: string, right: string): number {
  const [leftMajor = 0, leftMinor = 0, leftPatch = 0] = left
    .split(".")
    .map(Number);
  const [rightMajor = 0, rightMinor = 0, rightPatch = 0] = right
    .split(".")
    .map(Number);
  return (
    leftMajor - rightMajor ||
    leftMinor - rightMinor ||
    leftPatch - rightPatch
  );
}

function hasValidOrder(releases: readonly ChangelogRelease[]): boolean {
  const seen = new Set<string>();
  for (let index = 0; index < releases.length; index += 1) {
    const release = releases[index];
    if (seen.has(release.version)) return false;
    seen.add(release.version);
    if (index > 0) {
      const previous = releases[index - 1];
      if (compareSemVer(previous.version, release.version) <= 0) return false;
    }
  }
  return true;
}

// SRP: owns changelog validation and timeline derivation for both the page and publish script.
export function parseChangelog(raw: unknown): ChangelogParseResult {
  const parsed = changelogFileSchema.safeParse(raw);
  if (!parsed.success || !hasValidOrder(parsed.data.releases)) {
    return { ok: false };
  }
  return { ok: true, releases: parsed.data.releases };
}

export function normalizeVersion(value: string): string {
  const trimmed = value.trim();
  return /^[vV]/.test(trimmed) ? trimmed.slice(1) : trimmed;
}

export function buildTimeline(
  releases: readonly ChangelogRelease[],
  installedVersion: string | null,
): TimelineEntry[] {
  const installed =
    installedVersion === null ? "" : normalizeVersion(installedVersion);
  return releases.map((release, index) => ({
    release,
    latest: index === 0,
    installed:
      installed.length > 0 && normalizeVersion(release.version) === installed,
  }));
}
