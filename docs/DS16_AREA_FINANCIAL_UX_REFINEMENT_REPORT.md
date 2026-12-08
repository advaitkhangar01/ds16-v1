# DS16 Area & Financial Viability UX Refinement Report

Date: 2026-12-08

## Verdict

**CONDITIONALLY READY FOR STAGING**

The client lint, production build, and focused backend calculation tests pass. Interactive permission, persistence, export parity, mobile layout, and isolated-database workflows were not exercised in this environment, so this is not a production-readiness claim.

## Reference

The requested path `docs/DS16_AREA_FINANCIAL_VIABILITY_UI_UX_AUDIT.md` is absent. The repository contains `docs/DS16_AREA_FINANCIAL_UI_UX_AUDIT.md`, which was used as the available audit reference.

## Changes and observed behavior

- `client/src/components/projects/feasibility/AreaStatementForm.jsx`
  - Added an in-page section index for plot, master factors, permissible areas, proposed areas, ancillary areas, and floors.
  - Added a floor-table lobby basis column identifying whether the value follows the global percentage or a per-floor override. The table remains horizontally scrollable and has a sticky header.
  - Made floor inputs expose accessible names, labelled as calculated or overridden where applicable. Reset controls now have descriptive accessible names; the P-Line override also has visible text.
  - Added focusable section links and visible focus styles on the section index.
  - Existing ancillary editing remains authoritative in its existing editor; the duplicate area statement values remain summaries of the same fields.

- `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`
  - Added client-side checks against backend-provided permissible residential and commercial ancillary caps, in addition to the existing non-negative checks. No cap is recomputed from a separate frontend master mapping.
  - Added an assertive, semantic validation alert.
  - Reports dirty state to the parent and registers a browser `beforeunload` warning while changes are pending.
  - Existing subtab switching keeps the shared draft mounted, so switching between Area Statement and Financial Viability retains the draft.

- `client/src/pages/ProjectDetail.jsx`
  - Project-level tab navigation now asks before leaving the Feasibility section when that section has unsaved edits. No prompt is issued when it is clean.

- `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`
  - Added a sticky in-page section index for overview, rates, statutory charges, expenses, development, inventory, and viability.
  - Added a direct “Edit Area Statement” action and explicit backend-provided Plot Classification and Road Width Category context in the Area Overview Strip. No second classification/road-width mapping was added.
  - Expanded statutory table headings to describe inclusion, basis/rate, calculated charge, applied charge, and value source.
  - Expanded inventory rows to show loading mode and loading amount alongside the base and Super Built-up areas. Linked floor area is labelled inherited; Super Built-up area is labelled calculated or manual according to the existing calculation path. The inventory table remains horizontally scrollable with a sticky header.
  - Override reset buttons now have descriptive accessible names. Read-only users see a text label instead of a color-only dash in the shared override control.

- `server/services/feasibilityEngine.js`
  - Exposes `is_super_buildup_area_overridden` as derived evaluation metadata so the inventory can label the existing explicit Super Built-up fallback. It does not change the loading or pricing formula or database schema.

## Before and after behavior

| Area | Before | After |
|---|---|---|
| Long forms | Users had to scroll without a local index | Sticky section links jump to named areas |
| Financial area context | Classification and road width were combined in one chip | Both are named explicitly using the backend metrics |
| Lobby basis | Lobby value appeared without identifying global vs per-floor basis | Each floor shows its basis, with manual override status visible |
| Inventory loading | Base and Super Built-up values were shown without loading details | Loading mode and amount are shown with the area values |
| Leaving the form | Project tabs could discard the mounted draft without a prompt | Project-tab and browser-unload warnings are wired to dirty state |
| Ancillary caps | Client-side checks rejected negatives but did not compare against the current permissible caps | The proposed values are checked against the latest available backend metrics before accepting the draft |

## Verification

- `client`: `npm run lint` — passed with 0 errors and 20 existing warnings outside these changes.
- `client`: `npm run build` — passed.
- `server`: `npx jest tests/targetedAreaFinancialCorrections.test.js tests/formulaRobustnessAndInvariants.test.js --runInBand` — 2 suites passed, 20 tests passed.
- No schema migration, database write, production access, or deployment was performed.

## Not tested / remaining limitations

- Browser interaction and desktop/mobile visual checks: **NOT TESTED**. The local application and an authenticated test session were not available for this verification pass.
- Editable/read-only role behavior, ancillary save/reload, advocate fee persistence and Section C/Total Project Cost reconciliation, linked-floor synchronization, and PDF/Excel parity were not exercised end to end. The focused tests cover calculation invariants, not the complete UI/API workflows.
- No isolated local test database was available for integration checks; no database-backed test was run.
- Accessibility improvements cover the new navigation, floor inputs, override reset actions, and validation alert. A complete form-wide accessibility audit for every pre-existing input remains outstanding.
- The parent tab guard covers navigation through Project Details tabs. Browser reload/close is covered by `beforeunload`; other application-wide navigation paths were not browser-tested.
- Saved-project discrepancy investigation was not possible without a safely available isolated project dataset. Existing user overrides and approved formulas were not reset or remapped.
