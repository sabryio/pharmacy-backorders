// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WhatsNewView } from "./WhatsNewView";
import { buildTimeline } from "../lib/changelog";
import type { ReleaseRecord, TimelineEntry } from "../lib/changelog";
import { useAppVersion } from "../hooks/useAppVersion";

const releases: ReleaseRecord[] = [
  {
    version: "0.2.2",
    releasedAt: "2026-12-28T15:10:49Z",
    notes:
      "Fixes app update signature verification and adds an inactive title bar state.",
  },
  {
    version: "0.2.1",
    releasedAt: "2026-12-28T13:52:28Z",
    notes: "Native Windows 11 Snap Layouts on the maximize button.",
  },
  {
    version: "0.2.0",
    releasedAt: "2026-12-28T12:00:37Z",
    notes: "Adds in app update checks and scripted releases.",
  },
];

const entries: TimelineEntry[] = buildTimeline(releases, null);

function render(jsx: React.ReactElement): {
  container: HTMLDivElement;
  root: Root;
} {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(jsx);
  });
  return { container, root };
}

async function cleanup(container: HTMLDivElement, root: Root) {
  await act(async () => {
    root.unmount();
  });
  container.remove();
}

describe("WhatsNewView page header", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    ({ container, root } = render(<WhatsNewView entries={entries} />));
  });

  afterEach(async () => {
    await cleanup(container, root);
  });

  it("shows the page title What's new", () => {
    const h1 = container.querySelector("h1");
    expect(h1?.textContent).toBe("What's new");
  });

  it("shows the subtitle", () => {
    const header = container.querySelector("header");
    expect(header?.textContent).toContain(
      "Release history and notes for every published version.",
    );
  });
});

describe("WhatsNewView timeline content", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    ({ container, root } = render(<WhatsNewView entries={entries} />));
  });

  afterEach(async () => {
    await cleanup(container, root);
  });

  it("renders an ordered list labeled Release history", () => {
    const list = container.querySelector("ol");
    expect(list).not.toBeNull();
    expect(list?.getAttribute("aria-label")).toBe("Release history");
  });

  it("renders all three releases as list items", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items).toHaveLength(3);
  });

  it("renders releases newest first (0.2.2 before 0.2.1 before 0.2.0)", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("v0.2.2");
    expect(items[1].textContent).toContain("v0.2.1");
    expect(items[2].textContent).toContain("v0.2.0");
  });

  it("prefixes each version with v", () => {
    const items = container.querySelectorAll("ol > li");
    for (const item of Array.from(items)) {
      expect(item.textContent).toMatch(/v0\.2\.\d/);
    }
  });

  it("renders each release date inside a time element", () => {
    const timeElements = container.querySelectorAll("ol > li time");
    expect(timeElements).toHaveLength(3);
    expect((timeElements[0] as HTMLElement).getAttribute("dateTime")).toBe(
      "2026-12-28T15:10:49Z",
    );
  });

  it("renders notes for each release", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain(
      "Fixes app update signature verification",
    );
    expect(items[1].textContent).toContain("Snap Layouts");
    expect(items[2].textContent).toContain("in app update checks");
  });
});

describe("WhatsNewView Latest badge", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    ({ container, root } = render(<WhatsNewView entries={entries} />));
  });

  afterEach(async () => {
    await cleanup(container, root);
  });

  it("shows a Latest badge on the first entry only", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("Latest");
    expect(items[1].textContent).not.toContain("Latest");
    expect(items[2].textContent).not.toContain("Latest");
  });

  it("shows no Installed badge because installed version is null", () => {
    const list = container.querySelector("ol");
    expect(list?.textContent).not.toContain("Installed");
  });
});

describe("WhatsNewView semantic markup and logical layout", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    ({ container, root } = render(<WhatsNewView entries={entries} />));
  });

  afterEach(async () => {
    await cleanup(container, root);
  });

  it("hides the rail segments from assistive technology", () => {
    const rails = container.querySelectorAll(
      'ol > li > span[data-timeline-part="rail"]',
    );
    expect(rails).toHaveLength(2);
    for (const rail of Array.from(rails)) {
      expect(rail.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("hides each marker span from assistive technology", () => {
    const markers = container.querySelectorAll(
      'ol > li > span[data-timeline-part="marker"]',
    );
    expect(markers).toHaveLength(3);
    for (const marker of Array.from(markers)) {
      expect(marker.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("uses logical inline classes for the list indentation", () => {
    const list = container.querySelector("ol");
    expect(list?.className).toContain("ps-");
  });

  it("aligns rail segments from marker center to marker center", () => {
    const rails = container.querySelectorAll(
      'ol > li > span[data-timeline-part="rail"]',
    );
    expect(rails).toHaveLength(2);
    for (const rail of Array.from(rails)) {
      expect(rail.className).toContain("top-3.5");
      expect(rail.className).toContain("-bottom-3.5");
      expect(rail.className).toContain("start-[calc(-1.5rem_-_0.5px)]");
      expect(rail.className).toContain("w-px");
      expect(rail.className).not.toMatch(/\b(left|right)-/);
    }
  });

  it("centers every marker on the rail", () => {
    const markers = container.querySelectorAll(
      'ol > li > span[data-timeline-part="marker"]',
    );
    for (const marker of Array.from(markers)) {
      expect(marker.className).toContain("top-3.5");
      expect(marker.className).toContain("start-[-1.875rem]");
      expect(marker.className).toContain("size-3");
      expect(marker.className).not.toMatch(/\b(left|right)-/);
    }
  });

  it("ends the rail at the last marker", () => {
    const lastItem = container.querySelector("ol > li:last-child");
    expect(
      lastItem?.querySelector('span[data-timeline-part="rail"]'),
    ).toBeNull();
  });

  it("sets automatic text direction on release notes", () => {
    const notes = container.querySelectorAll("ol > li p");
    expect(notes).toHaveLength(3);
    for (const note of Array.from(notes)) {
      expect(note.getAttribute("dir")).toBe("auto");
    }
  });
});

describe("WhatsNewView invalid history notice", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    ({ container, root } = render(<WhatsNewView entries={null} />));
  });

  afterEach(async () => {
    await cleanup(container, root);
  });

  it("keeps the page header visible", () => {
    const h1 = container.querySelector("h1");
    expect(h1?.textContent).toBe("What's new");
  });

  it("shows the danger notice with the exact required text", () => {
    const alert = container.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain("Release history is unavailable.");
  });

  it("does not render a timeline list", () => {
    const list = container.querySelector("ol");
    expect(list).toBeNull();
  });
});

describe("WhatsNewView installed badge — newest release installed", () => {
  let container: HTMLDivElement;
  let root: Root;
  const newestInstalledEntries = buildTimeline(releases, "0.2.2");

  beforeEach(() => {
    ({ container, root } = render(
      <WhatsNewView entries={newestInstalledEntries} />,
    ));
  });

  afterEach(async () => {
    await cleanup(container, root);
  });

  it("shows the Installed badge on the first entry", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("Installed");
  });

  it("shows both Latest and Installed badges on the first entry", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("Latest");
    expect(items[0].textContent).toContain("Installed");
  });

  it("shows no Installed badge on any other entry", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[1].textContent).not.toContain("Installed");
    expect(items[2].textContent).not.toContain("Installed");
  });

  it("matches version with leading v prefix", () => {
    const prefixedEntries = buildTimeline(releases, "v0.2.2");
    const { container: c, root: r } = render(
      <WhatsNewView entries={prefixedEntries} />,
    );
    const items = c.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("Installed");
    act(() => r.unmount());
    c.remove();
  });

  it("matches version with leading V prefix and surrounding whitespace", () => {
    const prefixedEntries = buildTimeline(releases, "  V0.2.2  ");
    const { container: c, root: r } = render(
      <WhatsNewView entries={prefixedEntries} />,
    );
    const items = c.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("Installed");
    act(() => r.unmount());
    c.remove();
  });

  it("uses the stronger accent marker on the installed entry", () => {
    const markers = container.querySelectorAll('ol > li > span[data-timeline-part="marker"]');
    expect(markers[0].className).toContain("bg-accent");
  });

  it("uses the default marker on non-installed entries", () => {
    const markers = container.querySelectorAll('ol > li > span[data-timeline-part="marker"]');
    expect(markers[1].className).not.toContain("bg-accent");
    expect(markers[2].className).not.toContain("bg-accent");
  });

  it("keeps the installed marker hidden from assistive technology", () => {
    const markers = container.querySelectorAll('ol > li > span[data-timeline-part="marker"]');
    expect(markers[0].getAttribute("aria-hidden")).toBe("true");
  });
});

describe("WhatsNewView installed badge — older release installed", () => {
  let container: HTMLDivElement;
  let root: Root;
  const olderInstalledEntries = buildTimeline(releases, "0.2.1");

  beforeEach(() => {
    ({ container, root } = render(
      <WhatsNewView entries={olderInstalledEntries} />,
    ));
  });

  afterEach(async () => {
    await cleanup(container, root);
  });

  it("shows the Installed badge only on the matching older entry", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).not.toContain("Installed");
    expect(items[1].textContent).toContain("Installed");
    expect(items[2].textContent).not.toContain("Installed");
  });

  it("keeps the Latest badge on the first entry", () => {
    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("Latest");
  });

  it("uses the stronger accent marker only on the installed entry", () => {
    const markers = container.querySelectorAll('ol > li > span[data-timeline-part="marker"]');
    expect(markers[0].className).not.toContain("bg-accent");
    expect(markers[1].className).toContain("bg-accent");
    expect(markers[2].className).not.toContain("bg-accent");
  });
});

describe("WhatsNewView installed badge — missing or unknown runtime version", () => {
  it("shows no Installed badge when version is null", () => {
    const { container, root } = render(
      <WhatsNewView entries={buildTimeline(releases, null)} />,
    );
    const list = container.querySelector("ol");
    expect(list?.textContent).not.toContain("Installed");
    act(() => root.unmount());
    container.remove();
  });

  it("shows no Installed badge when version is blank", () => {
    const { container, root } = render(
      <WhatsNewView entries={buildTimeline(releases, "   ")} />,
    );
    const list = container.querySelector("ol");
    expect(list?.textContent).not.toContain("Installed");
    act(() => root.unmount());
    container.remove();
  });

  it("shows no Installed badge when version is absent from history", () => {
    const { container, root } = render(
      <WhatsNewView entries={buildTimeline(releases, "9.9.9")} />,
    );
    const list = container.querySelector("ol");
    expect(list?.textContent).not.toContain("Installed");
    act(() => root.unmount());
    container.remove();
  });

  it("renders all releases even when no version matches", () => {
    const { container, root } = render(
      <WhatsNewView entries={buildTimeline(releases, "9.9.9")} />,
    );
    const items = container.querySelectorAll("ol > li");
    expect(items).toHaveLength(3);
    act(() => root.unmount());
    container.remove();
  });

  it("uses the default marker on all entries when no version matches", () => {
    const { container, root } = render(
      <WhatsNewView entries={buildTimeline(releases, null)} />,
    );
    const markers = container.querySelectorAll('ol > li > span[data-timeline-part="marker"]');
    for (const marker of Array.from(markers)) {
      expect(marker.className).not.toContain("bg-accent");
    }
    act(() => root.unmount());
    container.remove();
  });
});

describe("WhatsNewView installed badge — asynchronous version resolution", () => {
  it("renders timeline with no Installed badge while version is loading, then shows badge once it resolves", async () => {
    let resolveVersion!: (v: string) => void;
    const deferredVersion = new Promise<string>((resolve) => {
      resolveVersion = resolve;
    });

    function VersionResolveTestView() {
      const runtimeVersion = useAppVersion(() => deferredVersion);
      const entriesWithVersion = buildTimeline(releases, runtimeVersion);
      return <WhatsNewView entries={entriesWithVersion} />;
    }

    const { container, root } = render(<VersionResolveTestView />);

    const listBefore = container.querySelector("ol");
    expect(listBefore?.textContent).not.toContain("Installed");

    await act(async () => {
      resolveVersion("0.2.2");
    });

    const items = container.querySelectorAll("ol > li");
    expect(items[0].textContent).toContain("Installed");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("keeps the page usable when the version read fails", async () => {
    function FailingVersionView() {
      const runtimeVersion = useAppVersion(() =>
        Promise.reject(new Error("version unavailable")),
      );
      const entriesWithVersion = buildTimeline(releases, runtimeVersion);
      return <WhatsNewView entries={entriesWithVersion} />;
    }

    const { container, root } = render(<FailingVersionView />);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const items = container.querySelectorAll("ol > li");
    expect(items).toHaveLength(3);
    const list = container.querySelector("ol");
    expect(list?.textContent).not.toContain("Installed");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
