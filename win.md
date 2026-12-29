# Windows 11 Polish Tasks

Verified against `apps/desktop` at commit `ef7b58b` on 2026-12-28. This file replaces the earlier brainstorm. Work from this list instead of the original prose.

## How to use

* Check off a task only when every acceptance criterion passes and the listed checks have been run.
* Keep related context, Bugs rows, and tests in the same change. If a change fixes a `BUGS.md` row, fill in the commit column.
* Run `bun run typecheck`, `bun run test`, `bun run build`, and `bunx fallow` before closing a task.
* Verify every UI task in light and dark themes, and in Arabic RTL as required by `AGENTS.md`.
* Do not reopen rejected items below unless the product direction changes.

## Already done

Do not rebuild these. They exist in the codebase and are already aligned with Windows 11 or intentionally custom.

* [x] Native window material and chrome: `tauri.conf.json` sets `mica`, `transparent`, `decorations: false`, and `noRedirectionBitmap`; `window_chrome.rs` sets `DWMWA_WINDOW_CORNER_PREFERENCE` to `DWMWCP_ROUND` and removes the DWM border color.
* [x] Segoe UI Variable typography tokens: `--font-sans` and `--font-display` in `styles.css`.
* [x] Display headings: `PageHeader.tsx` and section headings already use `font-display` with tight tracking.
* [x] Tabular figures: stat values, counts, quantities, phone numbers, and most date and time labels already use `tabular-nums`.
* [x] Page transition and reduced motion: `routes/_workspace/route.tsx` already animates the outlet and respects `MotionConfig reducedMotion="user"`.
* [x] Flyout surface treatment: dialogs, selects, and toasts already use `surface-flyout`, `shadow-flyout`, and `border-line-card`.
* [x] Sidebar blur and saturation: the sidebar already has `backdrop-blur-[30px] backdrop-saturate-140`.
* [x] Close button hover transition: `TitleBar.tsx` already transitions colors over 150ms with the Windows close red and active shade.

## Do not implement

These items from the brainstorm are incorrect, non-native, or explicitly discouraged by Microsoft guidance.

* No custom HTML snap layout popup and no `window.setResizable` trick. Use native Snap Layouts through `WM_NCHITTEST` and `HTMAXBUTTON`.
* No whole window, content, or sidebar dimming on blur. Only title bar elements, caption controls, and the Mica backdrop change for inactive windows.
* No 11px caption standard. The Windows 11 minimum is 12px regular and 14px semibold.
* No `scale(0.98)` on button press. WinUI 3 changes button brushes, not geometry.
* No accent colored focus ring with a white shadow. WinUI uses a contrasting double border.
* No fixed 25ms list stagger or invented spring constants.
* No fake keyboard shortcut hints before a real shortcut system exists.
* No sidebar noise layer as a required Win11 fix. Microsoft recommends opaque backgrounds for vertical panes, and native Mica already supplies the backdrop.
* No CSS `border-radius` or nonexistent `roundedCorners` Tauri setting for window corners.

## Tasks

### [x] T1: Support native Windows 11 Snap Layouts from the maximize button

Priority: P0. Depends on: none.

The custom title bar has no Windows snap layout support. Hovering the maximize button must open the real native Snap Layouts picker.

* Keep one source of truth for the maximize button bounds across the frontend layout and the Rust hit test. Account for DPI scaling and window resize.
* In the Rust window procedure, return `HTMAXBUTTON` when the pointer is over the maximize or restore button, and let Windows handle the rest of the title bar hit testing.
* Do not block dragging, double click maximize, minimize, close, or client area clicks.
* Do not implement a fake HTML popup.

Files: `apps/desktop/src-tauri/src/window_chrome.rs` or a new Windows only module, `apps/desktop/src/components/TitleBar.tsx` only if button geometry must be reported.

Acceptance:

* On Windows 11, hovering maximize opens the native Snap Layouts picker and choosing a zone snaps the window.
* Maximize, restore, drag, and double click still work.
* Layout is correct at 100%, 125%, and 150% display scaling.

Verify: manual Windows 11 check plus a Rust unit test for the client point to hit test result mapping.

### [x] T2: Add active and inactive title bar states

Priority: P0. Depends on: none.

Title bar guidance expects title bar elements to become semi-transparent when the window is inactive, and caption buttons to have active and inactive states.

* Subscribe with `getCurrentWindow().onFocusChanged` and clean up the listener.
* Toggle a state such as `data-focused` and style the title bar title, status pill, and caption buttons for inactive state.
* Do not dim main content, cards, or the sidebar.
* Keep hover and pressed states from appearing on inactive caption buttons where Windows suppresses them.

Files: `apps/desktop/src/components/TitleBar.tsx`, `apps/desktop/src/components/ui/button.tsx` if shared state classes are needed.

Acceptance:

* Switching focus to another window visibly changes title bar and caption button state.
* Returning focus restores active colors.
* Native Mica inactive fallback remains visible and is not overridden by opaque CSS layers.

Verify: component test with a mocked focus event plus a manual focus change in the packaged app.

### [x] T3: Fix tooltip theming and remove stale tokens

Priority: P1. Depends on: none.

Tooltips currently use inverted theme colors, have no border, and hardcode values that do not match the unused `--color-tooltip-*` tokens in `styles.css`.

* Make light theme tooltips light with dark primary text and dark theme tooltips dark with light primary text.
* Use the flyout stroke, 4px corner radius, 12px text, and a single source of theme tokens. Remove unused or mismatched tokens instead of leaving both.
* Preserve the existing enter and exit motion and reduced motion behavior.

Files: `apps/desktop/src/components/ui/tooltip.tsx`, `apps/desktop/src/styles.css`.

Acceptance:

* Both themes use matching surface, text, and border tokens with no raw hex values in `tooltipVariants`.
* Both themes pass text contrast checks.
* `rg "color-tooltip" apps/desktop/src` shows every token is used.

Verify: unit test asserting the tooltip variant classes use tokens rather than hex values, plus visual check in light, dark, and RTL.

### [x] T4: Resolve the scrollbar CSS conflict

Priority: P1. Depends on: none.

`scrollArea` in `lib/cn.ts` sets standard `scrollbar-width` and `scrollbar-color` alongside `::-webkit-scrollbar` rules. Chromium 121 and later, including WebView2, disables the WebKit styling when the standard properties are present, so the intended 10px track and 4px thumb rules never render.

* Choose one styling path that actually renders in the current WebView2 runtime.
* Prefer a thin rounded thumb with a visible hover state that stays consistent in light and dark themes.
* Do not keep dead rules for the other path.
* Preserve scroll behavior and avoid layout shifts.

Files: `apps/desktop/src/lib/cn.ts` and `apps/desktop/src/styles.css` only if shared tokens are needed.

Acceptance:

* Only one scrollbar styling mechanism is present in `scrollArea`.
* Running the app in WebView2 shows the intended scrollbar in light and dark themes.
* No overflow area loses scrolling or keyboard scroll.

Verify: add a unit test asserting `scrollArea` does not mix `scrollbar-width` with `::-webkit-scrollbar`, plus a manual WebView2 check.

### [x] T5: Raise text below the Windows minimum to the type ramp

Priority: P1. Depends on: none.

The app uses 10px, 11px, and 11.5px text across labels, badges, pills, and metadata. Windows 11 minimum values are 12px regular and 14px semibold.

* Replace sub minimum sizes with at least 12px regular or 14px semibold for emphasized text.
* Move body text to the Windows Text style of 14px with 20px line height where layout allows.
* Keep the existing display and heading roles.
* Check compact layouts at the minimum window size and Arabic RTL for wrapping.

Files: `apps/desktop/src/styles.css`, `apps/desktop/src/App.tsx`, and components with `text-[10px]`, `text-[11px]`, or `text-[11.5px]`.

Acceptance:

* No UI label uses a hardcoded size below 12px.
* Emphasized labels use 14px semibold.
* Text does not clip or overlap at minimum window size or in RTL.

Verify: `rg -n "text-\[(10|11|11\.5)px\]" apps/desktop/src` returns no label usage, plus visual check of every view in both themes and RTL.

### [x] T6: Replace scattered focus outlines with WinUI style focus visuals

Priority: P1. Depends on: none.

Focus styling is scattered across components as single 2px accent outlines with mixed offsets. WinUI high visibility focus visuals use a 2px primary outer border and a 1px secondary inner border in contrasting colors, with a default 1px margin.

* Add shared focus visual tokens or a utility in `styles.css`.
* Replace scattered `focus-visible:outline-*` classes across buttons, links, navigation rows, switches, inputs, selects, and window controls.
* Ensure focus visuals are visible in both themes and are not clipped by `overflow-hidden` containers.
* Do not use the accent color as the focus ring.

Files: `apps/desktop/src/styles.css`, `apps/desktop/src/components/ui/button.tsx`, `apps/desktop/src/components/ui/control.ts`, `apps/desktop/src/components/ui/select.tsx`, `apps/desktop/src/components/TitleBar.tsx`, and other components with `focus-visible:outline`.

Acceptance:

* Keyboard traversal shows the same double border focus visual on every interactive control.
* `rg -n "focus-visible:outline" apps/desktop/src` has no stale per component outlines.
* Focus is visible in light, dark, and RTL without clipping.

Verify: manual keyboard pass through all views plus added unit coverage for any exported focus utility string.

### [x] T7: Match the ContentDialog smoke overlay

Priority: P2. Depends on: none.

The app uses a blurred 35% black backdrop in light mode and 55% black in dark mode. WinUI `ContentDialog` uses a flat `SmokeFillColorDefault` of about 30% black in both themes with no blur.

* Use a flat 30% black scrim in both light and dark themes.
* Remove backdrop blur from the dialog overlay.
* Keep existing enter and exit opacity transitions and reduced motion behavior.

Files: `apps/desktop/src/components/ui/dialog.tsx`.

Acceptance:

* Backdrop is `bg-black/30` in both themes with no blur.
* Reduced motion still disables transition.
* Modal focus and click behavior are unchanged.

Verify: visual check of dialogs in both themes and existing dialog interaction tests.

### [ ] T8: Plan menus and keyboard shortcuts as a real feature

Priority: Deferred. Depends on: product decision.

The app has no menus, context menus, or keyboard shortcut system. `@ui-sdk/react` exports `MenuItemIcon` and `MenuShortcut`, but adding hint labels without working accelerators would be misleading.

Only start this after deciding which commands need menus or shortcuts. Then implement the command registry, keyboard accelerators, and menu surfaces together, including shortcut hints from the SDK.

Acceptance: every displayed shortcut works from the keyboard, menus are reachable from the keyboard, and Arabic RTL layout is checked.

## Verification sources

* Windows typography: https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/typography
* Mica: https://learn.microsoft.com/en-us/windows/apps/design/style/mica
* Acrylic: https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic
* Layering and elevation: https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/layering
* Timing and easing: https://learn.microsoft.com/en-us/windows/apps/design/motion/timing-and-easing
* Page transitions: https://learn.microsoft.com/en-us/windows/apps/develop/motion/page-transitions
* Focus visuals: https://learn.microsoft.com/en-us/windows/apps/develop/input/guidelines-for-visualfeedback
* Title bar design: https://learn.microsoft.com/en-us/windows/apps/design/basics/titlebar-design
* Snap layouts: https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/ui/apply-snap-layout-menu
* WinUI 3 styles: https://github.com/microsoft/microsoft-ui-xaml/tree/7a33ad772d77d908aa6b316ec24e6d2eb3ebf571/dev/CommonStyles
