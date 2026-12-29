import { describe, expect, it } from "vitest";
import bundledChangelog from "../data/changelog.json";
import {
  buildTimeline,
  normalizeVersion,
  parseChangelog,
  type ChangelogRelease,
} from "./changelog";

const expectedReleases: ChangelogRelease[] = [
  {
    version: "0.2.2",
    releasedAt: "2026-12-28T15:10:49Z",
    notes:
      "Fixes app update signature verification and adds an inactive title bar state.",
  },
  {
    version: "0.2.1",
    releasedAt: "2026-12-28T13:52:28Z",
    notes:
      "Native Windows 11 Snap Layouts on the maximize button, with a smaller minimum window size so snap zones stay available.",
  },
  {
    version: "0.2.0",
    releasedAt: "2026-12-28T12:00:37Z",
    notes: "Adds in app update checks and scripted releases.",
  },
];

const publishedReleases: ChangelogRelease[] = [
  {
    version: "0.2.3",
    releasedAt: "2026-12-28T20:37:39.534Z",
    notes:
      "Adds the What's new release timeline, faster bulk updates, clearer typography, updated tooltips, and a fixed scrollbar.",
  },
  ...expectedReleases,
];

function release(overrides: Partial<ChangelogRelease> = {}): ChangelogRelease {
  return {
    version: "0.2.2",
    releasedAt: "2026-12-28T15:10:49Z",
    notes: "Release notes.",
    ...overrides,
  };
}

function expectInvalid(raw: unknown): void {
  expect(() => parseChangelog(raw)).not.toThrow();
  expect(parseChangelog(raw)).toEqual({ ok: false });
}

describe("bundled changelog", () => {
  it("contains the published releases newest first", () => {
    expect(bundledChangelog.releases).toEqual(
      expect.arrayContaining(publishedReleases),
    );
    expect(bundledChangelog.releases.slice(-publishedReleases.length)).toEqual(
      publishedReleases,
    );
  });

  it("parses the bundled history", () => {
    const parsed = parseChangelog(bundledChangelog);
    expect(parsed).toEqual({
      ok: true,
      releases: bundledChangelog.releases,
    });
  });
});

describe("parseChangelog", () => {
  it("accepts valid history with timezone offsets and multiline notes", () => {
    const releases = [
      release({
        releasedAt: "2026-12-28T17:10:49+02:00",
        notes: "First line.\nSecond line.",
      }),
    ];
    expect(parseChangelog({ releases })).toEqual({ ok: true, releases });
  });

  it("rejects non object inputs", () => {
    for (const raw of [null, undefined, "text", 42, true, []]) {
      expectInvalid(raw);
    }
  });

  it("rejects missing fields", () => {
    expectInvalid({});
    expectInvalid({ releases: "not a list" });
    expectInvalid({ releases: [{}] });
    expectInvalid({ releases: [{ version: "0.2.2" }] });
    expectInvalid({
      releases: [
        { version: "0.2.2", releasedAt: "2026-12-28T15:10:49Z" },
      ],
    });
    expectInvalid({
      releases: [{ version: "0.2.2", notes: "Missing timestamp." }],
    });
  });

  it("rejects an empty release list", () => {
    expectInvalid({ releases: [] });
  });

  it("rejects versions that are not strict SemVer", () => {
    for (const version of ["v0.2.2", "0.2", "0.2.2.1", "01.2.3", "1.2.3-beta"]) {
      expectInvalid({ releases: [release({ version })] });
    }
  });

  it("rejects timestamps that are invalid or lack a timezone", () => {
    for (const releasedAt of [
      "2026-12-28T15:10:49",
      "2026-12-28",
      "2026-13-01T15:10:49Z",
      "2026-02-30T15:10:49Z",
      "not a date",
    ]) {
      expectInvalid({ releases: [release({ releasedAt })] });
    }
  });

  it("rejects empty or whitespace only notes", () => {
    for (const notes of ["", "   ", "\n\t "]) {
      expectInvalid({ releases: [release({ notes })] });
    }
  });

  it("rejects duplicate versions", () => {
    expectInvalid({
      releases: [release(), release({ notes: "Duplicate version." })],
    });
  });

  it("rejects versions that are not in strictly descending order", () => {
    expectInvalid({
      releases: [
        release({ version: "0.2.1" }),
        release({ version: "0.2.2" }),
      ],
    });
    expectInvalid({
      releases: [
        release({ version: "0.2.2" }),
        release({ version: "0.2.0" }),
        release({ version: "0.2.1" }),
      ],
    });
  });
});

describe("normalizeVersion", () => {
  it("trims whitespace and removes one optional leading v", () => {
    expect(normalizeVersion("0.2.2")).toBe("0.2.2");
    expect(normalizeVersion(" 0.2.2 ")).toBe("0.2.2");
    expect(normalizeVersion("v0.2.2")).toBe("0.2.2");
    expect(normalizeVersion("V0.2.2")).toBe("0.2.2");
    expect(normalizeVersion(" v0.2.2 ")).toBe("0.2.2");
    expect(normalizeVersion("vv0.2.2")).toBe("v0.2.2");
  });

  it("returns an empty string for blank input", () => {
    expect(normalizeVersion("   ")).toBe("");
  });
});

describe("buildTimeline", () => {
  it("marks only the first release as latest and none as installed by default", () => {
    expect(buildTimeline(expectedReleases, null)).toEqual([
      { release: expectedReleases[0], latest: true, installed: false },
      { release: expectedReleases[1], latest: false, installed: false },
      { release: expectedReleases[2], latest: false, installed: false },
    ]);
  });

  it("marks both latest and installed when the newest release is running", () => {
    expect(buildTimeline(expectedReleases, "0.2.2")).toEqual([
      { release: expectedReleases[0], latest: true, installed: true },
      { release: expectedReleases[1], latest: false, installed: false },
      { release: expectedReleases[2], latest: false, installed: false },
    ]);
  });

  it("matches installed versions after normalization", () => {
    expect(buildTimeline(expectedReleases, " v0.2.2 ")).toEqual(
      buildTimeline(expectedReleases, "0.2.2"),
    );
  });

  it("marks only the older running release as installed", () => {
    expect(buildTimeline(expectedReleases, "v0.2.1")).toEqual([
      { release: expectedReleases[0], latest: true, installed: false },
      { release: expectedReleases[1], latest: false, installed: true },
      { release: expectedReleases[2], latest: false, installed: false },
    ]);
  });

  it("marks no release as installed for blank or unknown versions", () => {
    for (const installedVersion of [null, "", "   ", "9.9.9"]) {
      expect(
        buildTimeline(expectedReleases, installedVersion).map(
          (entry) => entry.installed,
        ),
      ).toEqual([false, false, false]);
    }
  });
});
