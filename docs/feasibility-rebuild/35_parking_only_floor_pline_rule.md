# DS16 — Parking-Only Floor P-Line Exclusion Business Rule
## Master Implementation, Regulatory Traceability & Calculation Specification

**Document Reference:** `docs/feasibility-rebuild/35_parking_only_floor_pline_rule.md`  
**Execution Type:** Targeted business-rule implementation  
**Module:** Project Details → Area & Financial Feasibility → Area Statement  
**Status:** Approved, Implemented, Independently Tested & Verified (83/83 Tests Passing)  
**Authoritative Backend Engine:** [feasibilityEngine.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js)  
**Frontend Mirror & Controls:** [AreaStatementForm.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx), [AreaFeasibilityTab.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx), [feasibilityCalculations.js](file:///d:/Freelance/ds16-v1/client/src/utils/feasibilityCalculations.js)  
**Test Suite:** [parkingOnlyFloorPlineExclusion.test.js](file:///d:/Freelance/ds16-v1/server/tests/parkingOnlyFloorPlineExclusion.test.js)

---

## 1. Executive Summary & Approved Rule Definition

### 1.1 The Approved Business Rule
> **"Floors configured exclusively for parking must have P-Line Area = 0.00 sqm and must be excluded from the Proposed P-Line total."**

This rule applies universally across:
1. **Basement floors** configured exclusively for parking (e.g. Basement 1, Basement 2).
2. **Ground floors** configured exclusively for parking (e.g. Stilt Parking).
3. **Upper parking floors** configured exclusively for parking (e.g. Upper Parking 1, Podium Parking).

### 1.2 Distinction Between Physical Existence and Habitable P-Line
In architectural project feasibility, parking floors physically exist and require structural modeling, construction costing, and height accounting. However, under municipal building regulations (UDCPR) and developer feasibility norms:
- Dedicated parking floors consume **zero Primary FSI** and **zero Ancillary Area**.
- Dedicated parking floors do not have habitable perimeters or residential/commercial saleable envelopes.
- Therefore, parking-only floors must have **`P-Line Area = 0.00 sqm`** and **must NOT contribute to `Total Proposed P-Line`**.

---

## 2. Floor Classification Engine

The system uses the centralised Building Configuration as the authoritative source of floor definitions:

```
+---------------------------------------------------------------------------------------+
|                              BUILDING CONFIGURATION                                   |
+---------------------------------------------------------------------------------------+
|  Basement Levels      -> floor_type: 'parking', usage_type: 'Parking', H = 0.00 m     |
|  Ground / Stilt Level -> isGroundHabitable ? ('habitable', Res/Comm) : ('parking', H)|
|  Upper Parking Levels -> floor_type: 'parking', usage_type: 'Parking', H = 3.00 m     |
|  Habitable Floors     -> floor_type: 'habitable', Res/Comm, H = 3.00/3.30 m           |
|  Terrace Level        -> floor_type: 'terrace', usage_type: 'Services', H = 0.00 m   |
+---------------------------------------------------------------------------------------+
```

### 2.1 Authoritative Classification Logic (`isParkingOnlyFloor`)
Implemented identically in backend [feasibilityEngine.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) and frontend [feasibilityCalculations.js](file:///d:/Freelance/ds16-v1/client/src/utils/feasibilityCalculations.js):

```javascript
function isParkingOnlyFloor(floor = {}) {
  const ftype = String(floor.floor_type || '').toLowerCase().trim();
  const utype = String(floor.usage_type || '').toLowerCase().trim();
  const fname = String(floor.floor_name || '').toLowerCase().trim();
  const fkey = String(floor.floor_key || '').toLowerCase().trim();

  // 1. Explicit parking in floor_type or usage_type
  if (ftype === 'parking' || utype === 'parking') {
    return true;
  }

  // 2. Explicit habitable or commercial/residential/mixed override
  if (ftype === 'habitable' || utype === 'commercial' || utype === 'residential' || utype === 'mixed') {
    return false;
  }

  // 3. Terrace or service floor types are separate non-habitable categories
  if (ftype === 'terrace' || ftype === 'service' || utype === 'services' || utype === 'terrace' || fkey === 'terrace') {
    return false;
  }

  // 4. Stilt / Upper parking designations where not explicitly configured as habitable
  if (fname.includes('parking') && !fname.includes('room') && !fname.includes('flat') && !fname.includes('comm') && !fname.includes('shop')) {
    return true;
  }

  if (fkey.startsWith('upper_parking') || fkey.startsWith('basement') || fname.includes('basement')) {
    return true;
  }

  return false;
}
```

### 2.2 Classification Rules Summary
| Floor Scenario | `floor_type` | `usage_type` | Classification | P-Line Allocation | Contributes to H (Margin H/5) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Basement 1** | `'parking'` | `'Parking'` | Parking-only | **0.00 m²** | **No** (Subterranean = 0m) |
| **Stilt Parking** | `'parking'` | `'Parking'` | Parking-only | **0.00 m²** | **Yes** (Vertical 3.0m) |
| **Ground Floor (Residential)** | `'habitable'` | `'Residential'` | Habitable | **Equal Share m²** | **Yes** (Vertical 3.0m) |
| **Ground Floor (Commercial)** | `'habitable'` | `'Commercial'` | Habitable | **Equal Share m²** | **Yes** (Vertical 3.6m) |
| **Upper Parking 1 & 2** | `'parking'` | `'Parking'` | Parking-only | **0.00 m²** | **Yes** (Vertical 3.0m) |
| **Upper Habitable Floors** | `'habitable'` | `'Residential'` | Habitable | **Equal Share m²** | **Yes** (Vertical 3.0m) |
| **Terrace Floor** | `'terrace'` | `'Services'` | Terrace | **0.00 m²** | **No** (Tank slab = 0m) |

---

## 3. Mathematical Distribution & P-Line Allocation

### 3.1 Distribution Algorithm
The floor-wise Proposed P-Line allocation algorithm excludes parking-only floors from the eligible distribution set from the **outset** (it does not distribute across all floors and then subtract):

$$\text{EligibleFloors} = \{ f \in \text{ActiveFloors} \mid \neg\text{isParkingOnlyFloor}(f) \land f.\text{floor\_type} \notin \{\text{'terrace'}, \text{'service'}\} \}$$

1. **Target FSI & Ancillary Distribution:**
   - Distributed **strictly** among $\text{EligibleFloors}$.
   - Parking floors receive $0.00 \text{ m²}$ FSI and $0.00 \text{ m²}$ Ancillary.
2. **Floor Row Values for Parking-Only Floors:**
   - $\text{P-Line Area} = 0.00 \text{ m²}$
   - $\text{Lobby Area} = 0.00 \text{ m²}$
   - $\text{No. of Units} = 0$
   - $\text{Built-up for Sale} = 0.00 \text{ m²}$
   - $\text{Built-up for Sale (1 Unit)} = \text{null}$ (rendered as `—`)

### 3.2 Totals Row Arithmetic & Weighted Average
The summary total row aggregates values **exclusively across eligible habitable floors**:

$$\text{Total Proposed P-Line} = \sum_{f \in \text{Habitable}} \text{P-Line}_f$$

$$\text{Total Lobby Area} = \sum_{f \in \text{Habitable}} \text{Lobby}_f$$

$$\text{Total Units Count} = \sum_{f \in \text{Habitable}} \text{Units}_f$$

$$\text{Total Saleable Area} = \text{Total Proposed P-Line} - \text{Total Lobby Area}$$

$$\text{Weighted Average Area Per Unit} = \frac{\text{Total Proposed P-Line} - \text{Total Lobby Area}}{\text{Total Units Count}} = \frac{\text{Total Saleable Area}}{\text{Total Units Count}}$$

---

## 4. API Safeguards, Data Integrity & Historical Overrides

### 4.1 Strict Route Level Validation
In [server/routes/feasibility.js](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js):
- **`POST /area/floors`**: If floor is parking-only and `pline_area_sqm > 0`, rejects with `HTTP 400`:
  `"<Floor Name>: Parking-only floors cannot have a non-zero P-Line Area."`
  If `is_pline_overridden = true`, rejects with `HTTP 400`:
  `"<Floor Name>: P-Line overrides cannot be assigned to parking-only floors."`
- **`PUT /area/floors/:floorId`**: Same HTTP 400 guard prevents assigning non-zero P-Line or manual overrides to parking floors.
- **`PUT /area/floors/batch`**: Pre-fetches floor records, identifies parking floors, and rejects any batch update containing non-zero P-Line for parking floors with `HTTP 400`. Non-area attributes (e.g. `height_meters`, `remarks`) update smoothly while enforcing `pline = 0.00`.

### 4.2 Non-Destructive Legacy Override Deactivation
For existing project databases containing legacy overrides on parking floors:
- The backend calculation engine treats active P-Line as `0.00 m²`, deactivating the calculation impact.
- Historical values are retained in database records and surfaced in diagnostic fields:
  `historical_pline_override_sqm: rawPline`
  `is_historical_override_deactivated: true`
- This ensures historical audit trails and cost estimate records remain accessible without corrupting active viability figures.

---

## 5. UI Presentation & Disabled Control States

In [AreaStatementForm.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx):
1. **Visual Row Identification:**
   - Dedicated parking-only rows are styled with `bg-slate-50/70` and a neat blue badge: `Parking`.
2. **Disabled Input Fields:**
   - **P-Line Area Column:** Renders read-only `0.00` in `text-slate-400`. Override button is hidden.
   - **Lobby Area Column:** Renders read-only `0.00` in `text-slate-400`. Override button is hidden.
   - **No. of Units Column:** Renders non-editable `—`.
   - **Built-up for Sale (1 Unit) Column:** Renders non-editable `—`.
   - **Height Column:** Remains fully editable (e.g. 3.00 m for Stilt or Upper Parking) and continues to contribute to total height $H$ and Margin $H/5$.

---

## 6. Export Parity (Excel & PDF)

1. **Formula-Driven Excel (.xlsx):**
   - In [feasibilityExportService.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js), parking rows output `0` for P-Line (Col D), `0` for Lobby (Col E), `0` for Units (Col F), and `'—'` for Area/Unit (Col G).
   - Total row formula `=SUM(D23:D...)` sums across all rows and **strictly matches** the backend `totalProposedPlineSqm` without manual adjustments.
2. **Vector PDF (.pdf):**
   - Table 2 prints `0.00` for parking P-Line and Lobby, `0` for units, and `'—'` for Unit Area.
   - Header summary and totals row display exact habitable totals.

---

## 7. Verification & Automated Test Results

The dedicated test suite [server/tests/parkingOnlyFloorPlineExclusion.test.js](file:///d:/Freelance/ds16-v1/server/tests/parkingOnlyFloorPlineExclusion.test.js) was executed alongside the full feasibility regression suite:

```
PASS server/tests/parkingOnlyFloorPlineExclusion.test.js (15 tests)
  ✓ Floor classification correctly identifies Basement, Stilt, Upper Parking
  ✓ Ground floor with residential or commercial use is NOT parking-only
  ✓ Habitable basement is NOT parking-only
  ✓ Roof Terrace is non-habitable terrace, NOT parking-only
  ✓ Parking-only floors receive 0.00 P-Line, 0.00 Lobby, 0 Units, and null per-unit raw
  ✓ Total Proposed P-Line strictly equals sum of habitable floors (parking excluded)
  ✓ Totals row weighted average reconciles: (Total P-Line - Total Lobby) / Total Habitable Units
  ✓ Building height H correctly includes Stilt & Upper Parking but excludes subterranean Basement & Terrace
  ✓ Deactivates legacy P-Line overrides on parking floors while preserving historical value
  ✓ POST /area/floors rejects non-zero P-Line on parking-only floor with HTTP 400
  ✓ PUT /area/floors/:floorId rejects non-zero P-Line override on parking floor with HTTP 400
  ✓ PUT /area/floors/batch rejects non-zero P-Line on parking floor with HTTP 400
  ✓ PUT /area/floors/batch successfully updates height on parking floor while preserving P-Line = 0
  ✓ Excel export outputs 0.00 P-Line for parking floors and total row SUM matches exactly
  ✓ PDF export outputs structured vector table with 0.00 P-Line and — for parking unit area

FULL FEASIBILITY REGRESSION SUITE:
  Test Suites: 6 passed, 6 total
  Tests:       83 passed, 83 total
  Snapshots:   0 total
  Duration:    7.418 s
```
