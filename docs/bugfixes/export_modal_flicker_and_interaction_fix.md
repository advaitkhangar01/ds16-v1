# DS16 — Export Modal Flicker, Remount & Interaction Fix

**Document ID:** `docs/bugfixes/export_modal_flicker_and_interaction_fix.md`  
**Date:** 2026-12-01  
**Affected Modules:**
1. `Project Details → Project Timeline → Export`
2. `Project Details → Area & Financial Feasibility → Export`

---

## 1. Confirmed Root Cause

Inspection of both modules in `client/src/pages/ProjectDetail.jsx` revealed **separate export architectures** with distinct root causes:

1. **Project Timeline (`GanttExportModal.jsx` + `TimelineGanttChart.jsx` + `index.css`):**
   - **Conditional React Hooks violation (`react-hooks/rules-of-hooks`):** `TimelineGanttChart.jsx` always mounted `<GanttExportModal isOpen={isExportModalOpen} ... />`, while `GanttExportModal.jsx` returned `null` at line 23 (`if (!isOpen) return null;`) **before** declaring 13 `useState` hooks and 3 `useMemo` hooks. Opening the modal changed the hook count from `0` to `16`, throwing `Rendered more hooks than during the previous render` (16 ESLint `react-hooks/rules-of-hooks` errors).
   - **CSS `transform` containing-block & stacking-context trap:** `GanttExportModal` rendered its `fixed inset-0 z-50` backdrop directly inside `TimelineGanttChart`'s `<div className="card ...">` container. In `client/src/index.css`, `.card` defines `transition-all duration-300 ease-out` and `.card:hover` applies `-translate-y-0.5` (`transform: translateY(-0.125rem)`). Any non-`none` `transform` on an ancestor establishes a new containing block for `position: fixed` descendants and traps `z-50` inside `.card`'s stacking context, causing the modal to shift, clip, and lose reliable pointer hit-testing whenever `.card` gained or lost hover.
   - **Unwired Print handler & destructive `@media print` CSS:** `GanttExportModal.jsx` defined `handlePrintSchedule = () => { window.print(); }` and imported `Printer`, but never rendered a Print button. In addition, `client/src/index.css` `@media print` globally forced `.flex, .grid { display: block !important; }` and did not isolate the modal sheet from the underlying `ProjectDetail` page.
   - **Unstable render-time timestamps & missing lifecycle/responsive guards:** `buildSinglePageScheduleMatrix` (`a3GanttPdfEngine.js`) generated `new Date()` on recalculation, `GanttPrintPreview.jsx` called `Date.now()` / `new Date()` during render, `ProjectTimelineTab.jsx` passed inline `{}` fallbacks, and `GanttExportModal.jsx` lacked `Escape` key handling, backdrop-click closing, body scroll locking, duplicate-action ref locks, and a responsive layout for `320px–430px` viewports (where the `w-80` sidebar crushed the preview pane and clipped header controls).

2. **Area & Financial Feasibility (`AreaFeasibilityTab.jsx` + `FeasibilityDocumentPreview.jsx`):**
   - Per the prior Scope Correction (`docs/feasibility-rebuild/22_scope_correction_architecture_and_field_register.md`, commit `a09b7ad`), `FeasibilityDocumentPreview.jsx` was retired (`return null;`) and `AreaFeasibilityTab.jsx` uses **strictly 2 tabs** (`Area Statement` and `Financial Viability`) with direct backend export buttons (`Excel (.xlsx)` and `PDF` calling `/api/projects/:id/feasibility/export/excel` and `/api/projects/:id/feasibility/export/pdf`), rather than an export modal.
   - However, clicking `Excel (.xlsx)` or `PDF` while `isDirty && canEdit` invoked `handleSaveAll({ silent: true })` → `await fetchData()`, which called `setLoading(true)` and **unmounted the entire `AreaFeasibilityTab` UI** (`if (loading) return ...`), causing a full-tab flash/remount and losing scroll position. It also set `exportingType` *after* `handleSaveAll` (allowing duplicate clicks during save) and revoked the blob URL synchronously after `link.click()`. Its two inline modals (`overrideModal` and `showEditPlotModal`) also lacked a portal, `Escape` handler, backdrop click-to-close, and body scroll lock.

---

## 2. Affected Components and Files

- **Created:**
  - `client/src/components/ui/ModalPortal.jsx` — Shared accessible portal wrapper (`createPortal(..., document.body)`), ref-counted body scroll lock, `Escape` key handling, and safe backdrop-click handling.
- **Modified:**
  - `client/src/components/projects/timeline/GanttExportModal.jsx`
  - `client/src/components/projects/timeline/GanttPrintPreview.jsx`
  - `client/src/components/projects/timeline/TimelineGanttChart.jsx`
  - `client/src/components/projects/timeline/ProjectTimelineTab.jsx`
  - `client/src/utils/a3GanttPdfEngine.js`
  - `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`
  - `client/src/index.css`

---

## 3. Why the Modal Was Flickering

1. **Hook-order crash & ErrorBoundary / remounting** in `GanttExportModal.jsx` caused by calling `useState` and `useMemo` conditionally after `if (!isOpen) return null;`.
2. **Ancestor `.card:hover` transform transition** (`transform: translateY(-0.125rem)` over `300ms`) in `TimelineGanttChart.jsx` + `index.css` repeatedly switching the containing block and stacking context of the `fixed inset-0` modal on pointer movement.
3. **Full-sheet CSS `transition-all`** on `GanttPrintPreview.jsx` combined with render-time `new Date()` / `Date.now()` calls and unstable `{}` / inline callback props from `ProjectTimelineTab.jsx` and `TimelineGanttChart.jsx`.
4. **In `AreaFeasibilityTab.jsx`**, `handleDownloadExport` → `handleSaveAll` → `fetchData()` set `loading = true`, unmounting and remounting the entire Feasibility tab UI when exporting with unsaved edits.

---

## 4. Why Print and Close Were Not Clickable

- **Print (`GanttExportModal.jsx`):** `handlePrintSchedule` was defined in code but **not wired to any button** in the modal UI; and `window.print()` was not isolated from `ProjectDetail` or protected by `index.css` `@media print` rules.
- **Close (`GanttExportModal.jsx`):**
  1. The conditional-hooks crash prevented stable interactive rendering.
  2. Rendering inside `.card` trapped `z-50` and shifted pointer hit-targets during `.card:hover` transitions.
  3. On narrow viewports (`320px–430px`), the non-wrapping header and fixed `w-80` sidebar pushed the `X` close button out of the visible area.
  4. No `Escape` key handler or backdrop-click handler existed.

---

## 5. Exact Code Corrections

1. **`client/src/components/ui/ModalPortal.jsx`:**
   - Portals modal content to `document.body` to bypass ancestor `transform`, `overflow`, and `z-index` traps.
   - Implements ref-counted `document.body.style.overflow = 'hidden'` locking/restoration, `role="dialog"` / `aria-modal="true"`, single stable `Escape` key listener, one-time initial focus without stealing focus on re-renders, and `mousedown` + `click` target verification so clicking/dragging inside the modal never closes it.
2. **`client/src/components/projects/timeline/GanttExportModal.jsx`:**
   - Split into `GanttExportModal` (`ModalPortal` wrapper) + `GanttExportModalBody` (mounted only when `isOpen` is true) so all hooks are unconditional (0 ESLint errors).
   - Captures a stable `exportTimestamp` once per open session and keys `projectMetadata` by primitive fields so parent re-renders do not regenerate `scheduleMatrix`.
   - Wraps `buildSinglePageScheduleMatrix` in `try/catch` with explicit `Preparing` / `Ready` / `Error` handling.
   - Wires a visible **Print** button (in both header and sidebar) to `handlePrintSchedule` with synchronous `printLockRef` + `isPrinting` guard, `ds16-print-modal-only` body class, and `afterprint` + unmount cleanup so the modal remains open and stable after printing or cancelling.
   - Keeps **Close** (`X` and `Cancel & Return`) always clickable, using `isMountedRef` to ignore stale async work after close.
   - Makes header and body responsive across `320px–1920px` (`flex-wrap`, `flex-col lg:flex-row`, bounded mobile sidebar height) and fixes the hardcoded `"283 activities"` text to `{tasks.length}`.
3. **`client/src/components/projects/timeline/GanttPrintPreview.jsx` & `client/src/utils/a3GanttPdfEngine.js`:**
   - Wrapped `GanttPrintPreview` in `React.memo`, removed `transition-all` from `.ds16-print-sheet`, and replaced render-time `Date.now()` / `new Date()` with stable `project.exportDate` / initial `fallbackNowMs`.
4. **`client/src/components/projects/timeline/TimelineGanttChart.jsx` & `ProjectTimelineTab.jsx`:**
   - Memoized `exportTasks`, `handleOpenExportModal`, `handleCloseExportModal`, and replaced inline `{}` fallbacks with module-level `EMPTY_PROJECT` / `EMPTY_CONFIG` constants; stabilized `fetchData` via `propProjectRef`.
5. **`client/src/index.css`:**
   - Added scoped `@media print` rules under `body.ds16-print-modal-only` to hide `#root`, keep `.ds16-print-sheet` `.flex`/`.grid` layouts intact, and print only the prepared schedule sheet.
6. **`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`:**
   - Added `background` mode to `fetchData({ background = false })` and called `fetchData({ background: true })` from `handleSaveAll` so save-before-export no longer sets `loading = true` or unmounts the tab.
   - Added `exportLockRef` + `isMountedRef` guards to `handleDownloadExport` and `executePreview`, and deferred `window.URL.revokeObjectURL(url)` by `1500ms`.
   - Wrapped `overrideModal` and `showEditPlotModal` in `ModalPortal` with `Escape`, backdrop-click, scroll-lock, and top-right `X` close support.

---

## 6. Whether a Shared Component Was Involved

- **Before the fix:** No shared export modal existed. Project Timeline used `GanttExportModal.jsx` while Area & Financial Feasibility used direct backend `.xlsx`/`.pdf` downloads in `AreaFeasibilityTab.jsx` (with `FeasibilityDocumentPreview.jsx` retired).
- **After the fix:** Both modules retain their respective export mechanisms without creating duplicate export modals, while all modals across both modules (`GanttExportModal`, `overrideModal`, `showEditPlotModal`) now share `client/src/components/ui/ModalPortal.jsx` for portal mounting, scroll locking, and keyboard/backdrop lifecycle.

---

## 7. Tests Performed

- **ESLint (`cd client && npx eslint src/components/ui/ModalPortal.jsx src/components/projects/timeline/ src/components/projects/feasibility/ src/pages/ProjectDetail.jsx src/utils/a3GanttPdfEngine.js`):** Passed with **0 errors and 0 warnings** (previously 16 `react-hooks/rules-of-hooks` errors in `GanttExportModal.jsx` and 1 warning in `ProjectTimelineTab.jsx`).
- **Production Build (`cd client && npm run build`):** Passed cleanly (`vite build`, 2973 modules transformed).
- **Gantt Engine Verification (`node scripts/test_a3_gantt_engine.mjs`):** Passed all assertions (single-page 283-activity composition, continuous timeline, custom & A3 PDF generation).
- **Backend Feasibility & Timeline Jest Suites (`cd server && npx jest tests/scopeCorrectionRebuild.test.js tests/timelineAndFeasibility.test.js tests/criticalAreaCorrection.test.js tests/finalCalculationLogicVerification.test.js --runInBand`):** **4/4 suites, 83/83 tests passed**, including `GET /feasibility/export/excel` (200) and `GET /feasibility/export/pdf` (200).
- **Live Browser Verification:** Not completed in-session (the automated browser verification run was canceled before completion); interactive 30-second visual/print-dialog and multi-viewport browser checks remain recommended for manual QA.

---

## 8. Before / After Behaviour

| Area | Before | After |
|---|---|---|
| **Timeline Export Modal mount** | Conditional hooks after `if (!isOpen) return null` crashed on open; rendered inside `.card:hover` transform. | Unconditional hooks inside `GanttExportModalBody`; portaled to `document.body` via `ModalPortal`. |
| **Timeline Print button** | `handlePrintSchedule` unwired; `@media print` broke flex/grid and printed background page. | Print button wired in header & sidebar; `ds16-print-modal-only` isolates schedule sheet cleanly. |
| **Timeline Close / Escape / Mobile** | No `Escape`/backdrop close or scroll lock; `X` clipped on `320px–430px` screens. | `X`, `Cancel & Return`, `Escape`, and backdrop click close reliably; responsive layout `320px–1920px`. |
| **Feasibility Export & Modals** | Save-before-export triggered `setLoading(true)` unmounting the whole tab; inline modals lacked Portal/`Escape`/scroll lock. | Background refresh preserves tab mount & scroll; `exportLockRef` blocks duplicate clicks; modals use `ModalPortal`. |

---

## 9. Remaining Limitations

- `Area & Financial Feasibility` intentionally uses direct backend `.xlsx` and `.pdf` downloads per the Scope Correction (`docs/feasibility-rebuild/22_scope_correction_architecture_and_field_register.md`); it does not include an in-app PDF preview modal or `window.print()` button.
- Live browser interactive verification (30-second soak, physical browser print-dialog cancel, and visual inspection across `320px–1920px` viewports) was not executed after the browser subagent was canceled and should be confirmed in a live browser session.
