# UX Design System & Flows — Medical Analysis Tracking Prototype (T-001)

## 1. Visual Identity & Healthcare Palette
- **Primary Brand Blue**: `#1D4ED8` (hover `#1E40AF`, soft tint `#EFF6FF`)
- **Healthcare Teal/Green Accent**: `#0D9488` / `#10B981` (Normal status `#059669`, soft `#ECFDF5`)
- **Status Colors (Consistent everywhere)**:
  - **Normal**: Emerald `#059669` on `#ECFDF5` (`bi-check-circle-fill`)
  - **Low**: Amber `#D97706` on `#FFFBEB` (`bi-arrow-down-circle-fill`)
  - **High**: Rose/Red `#DC2626` on `#FEF2F2` (`bi-arrow-up-circle-fill`)
- **Surfaces**: App background `#F4F7FB`, Card surface `#FFFFFF`, Border `#E2E8F0`, Text primary `#0F172A`, Text muted `#64748B`.
- **Typography**: System UI / Inter-style clean sans-serif, `tabular-nums` on all numeric lab values and reference ranges.

## 2. Layout & Navigation (Responsive SaaS Shell)
- **Desktop**: Fixed left sidebar (`260px`) + sticky topbar (`64px`) + scrollable main content area.
- **Tablet / Mobile**: Off-canvas collapsible sidebar via Bootstrap offcanvas/drawer toggle.
- **Sidebar Nav Items**:
  1. Dashboard (`#dashboard`)
  2. Medical Analyses (`#analyses`)
  3. Historical Trends (`#history`)
  4. Reference Ranges (`#reference-ranges`)
  5. Reports & Export (`#reports`)
- **Topbar**:
  - Active Profile Selector (e.g., fictional profiles showing age/sex so reference ranges adapt visibly)
  - Fictional Sample Data badge (`FICTIONAL SAMPLE DATA`)
  - Quick CTA: `+ New Analysis`

## 3. Medical Safety & Disclaimer UI
- Persistent, dismissible-resistant **Medical Disclaimer Banner** at top of workspace + footer in Reports/Printouts:
  > "Informational Tracking Only — This prototype does not diagnose medical conditions, prescribe treatments, or interpret isolated values. Always review abnormal results and original laboratory reference ranges with a qualified healthcare professional."
- Every result row always displays the **original laboratory reference range** (`min - max unit`).

## 4. Key Views & States
- **Dashboard**: 4 KPI cards (Total Analyses, Latest Analysis Date, Normal Results, Outside Normal Range), Chart.js status distribution & recent trend mini-chart, "Indicators Requiring Attention" table (Low/High results with delta), "Recent Analyses" list.
- **Analyses**: Search + Lab filter + Date range filter + sortable table + Create/Edit modal + Delete confirmation + Attachment badge.
- **Analysis Details**: Header card (Lab, Date, Title, Notes), Action bar (Add Result, Upload PDF/Image, Print), Parameters table with Normal/Low/High pill, original ref range, and **Previous Value Comparison** column (delta + arrow), Attachments gallery/preview, Notes timeline.
- **Historical Trends**: Parameter selector, Date range presets (6M, 12M, All), Custom date range, Trend summary card (Increasing / Decreasing / Stable + min/max/avg), Interactive Chart.js line chart with shaded reference range band (`ref_min` / `ref_max`).
- **Reference Ranges**: Filterable table showing Parameter, Lab (or Generic), Sex, Age Min–Max, Condition/Factor, Min–Max, Unit, plus Add/Edit/Delete modal.
- **Reports**: Date range filter, Summary KPIs, Embedded Chart.js trend chart, Full results table, `Print / Save as PDF` (`window.print()` with dedicated `@media print` stylesheet) and JSON/CSV summary export.
- **States**: Loading spinners, helpful empty states with primary CTA, inline form validation, and non-intrusive toast notifications.
