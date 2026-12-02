# Frontend Performance Audit — DS16

## 1. Baseline Findings

- Route-level lazy loading (`React.lazy` + `Suspense`) was already implemented in `client/src/App.jsx`.
- However, `client/vite.config.js` grouped `jspdf`, `html2canvas`, and `xlsx` into a single `export_tools` chunk (`878.67 kB` minified / `272.43 kB` gzip), triggering Vite's >500 kB chunk warning.
- Several pages (`ReportsPage.jsx`, `StaffDetailPage.jsx`, `AccountingPage.jsx`, `TimelineTaskList.jsx`, `TasksPage.jsx`, `a3GanttPdfEngine.js`) imported these libraries statically at module load time, and `InvoicePage.jsx` had unused static imports of `jsPDF` and `html2canvas`.

## 2. Optimizations Implemented

1. **Granular Chunk Splitting (`client/vite.config.js`):**
   - Split `export_tools` into `pdf_tools` (`jspdf`), `canvas_tools` (`html2canvas`), and `excel_tools` (`xlsx`).
2. **On-Demand Dynamic Imports:**
   - Converted `xlsx` and `jspdf` imports to `await import(...)` inside export handlers in `ReportsPage.jsx`, `StaffDetailPage.jsx`, `AccountingPage.jsx`, `TimelineTaskList.jsx`, `TasksPage.jsx`, and `a3GanttPdfEngine.js`.
   - Removed unused `jsPDF` and `html2canvas` static imports from `InvoicePage.jsx`.
3. **Image Loading Optimization:**
   - Added `loading="lazy"` and `decoding="async"` to gallery images in `SitePhotographsTab.jsx`.

## 3. Measured Build Comparison

| Metric | Before | After |
|---|---|---|
| Largest export chunk | `export_tools` (`878.67 kB` / `272.43 kB` gzip) | Split on-demand: `excel_tools` (`429.03 kB`), `pdf_tools` (`391.21 kB`), `canvas_tools` (`201.42 kB`) |
| Vite >500 kB chunk warnings | 1 warning | 0 warnings |
| Initial app entry (`index.js`) | `234.67 kB` (`76.76 kB` gzip) | `234.67 kB` (`76.76 kB` gzip) |
| Build time | `14.41s` | `8.39s` |
