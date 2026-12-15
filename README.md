# PakBlood — Twin Cities Blood Stock, Compatibility & 90-Day Donor Cooldown Board

**PakBlood** is an online-first browser coordination board built for **Rawalpindi & Islamabad** hospitals and volunteer blood donors. It combines live blood bank stock tracking, red-cell transfusion compatibility prompts, WHO/international donor eligibility screening, a 90-day donation cooldown lock, a filterable activity history log, and printable/PDF audit reports.

Built for the **AWS x IEEE Hackday**.

---

## Key Features

* **Live Blood Bank Inventory & Stock Controls:** Tracks available units across all 8 ABO/Rh blood groups (`O-`, `O+`, `A-`, `A+`, `B-`, `B+`, `AB-`, `AB+`) and partner locations (`PIMS Hospital (G-8)`, `Holy Family Hospital`, `CMH Rawalpindi`, `Shifa International (H-8)`, `I-12 / NUTECH Area`, `Bahria Town Phase 7`), with low-stock (`<= 2` units) and out-of-stock (`0` units) indicators plus `+1` / `-1` batch adjustments.
* **Blood Compatibility & Fallback Prompts:**
  * `O-` is treated as the universal red-cell donor (compatible across all 8 blood groups).
  * `AB-` can receive from compatible Rh-negative groups (`O-`, `A-`, `B-`, `AB-`), and `AB+` can receive from all 8 groups.
  * When a requested blood group (such as `AB-`) is finished or insufficient, the app highlights available compatible blood stock and prompts whether to fulfill using that compatible type.
* **WHO / International Donor Screening Gate:** Validates donor **age (`18–65` years)**, **weight (`>= 50 kg`)**, recent illnesses/vector-borne exposures (such as **dengue**, malaria, typhoid, recent fever/antibiotics, or recent surgery/tattoo), and serious/chronic medical conditions before registering a donor.
* **90-Day Post-Donation Cooldown Lock:** Automatically locks donors for **90 days** after logging a donation, displays remaining cooldown days and the exact eligible unlock date, and credits `+1` unit to blood bank stock.
* **Filterable Activity History & Printable Report:** Logs donations, appeals, fulfillment blocks/substitutions, and stock updates with category filters (`All`, `Donations`, `Appeals`, `Stock`), **Undo Last Action**, **Reset Demo Data**, and a one-click **Export Printable History** report (`.html` + Print / Save as PDF).

---

## Project Structure

```text
pakblood-donor-board/
├── index.html      # Main application layout, filters, forms, stock/appeal/donor/history sections
├── style.css       # Dark-mode styling, status badges, compatibility prompts, and responsive grid
├── app.js          # State management, compatibility matrix, screening rules, cooldowns, and print report
├── README.md       # Project documentation
├── LICENSE         # MIT License
└── .gitignore      # Ignores OS/editor temporary files
