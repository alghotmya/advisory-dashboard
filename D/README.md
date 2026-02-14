# Advisory Command Tower – System of Record

Canonical **System of Record** starter pack for an **Advisory / Customer Success Command Tower** focused on EP (Engagement Platform) tenants at the **Program Area / LoB** level.

## What this tool does

1. **Normalizes your world into a clean hierarchy** – One row per LoB (Program Area), no duplicates or conflicting names.
2. **Defines reference vocabularies** – Ministry/owner, cluster/ITS, EP status, intake categories (1–9), capability library, document types. Use them for database seed, UI dropdowns, and validation.
3. **Sets up data structures** – So you can continuously assess, recommend, and report in a customer success/advisory operating model.

**Atomic unit:** Each **LoB (Program Area)** is the real “customer unit” – contact centre operations, EP tenant capabilities, pain points, intakes, and adoption/outcomes are measured at this level.

**Hierarchy:** Ministry → LoB (Program Area) → EP Tenant Adoption + Capabilities + Intakes + Artifacts.

**Advisory loop:** Discover → Assess → Recommend → Roadmap → Track delivery → Measure outcomes → Repeat. Reportable up (cluster/ministry/board) and usable down (per LoB).

## Documentation (in this repo)

| Document | Description |
|----------|-------------|
| [**Design Doc**](/design.html) | Detailed design: requirements, core entities, API & Lambda, high-level design, deep dive (DB + logic), SIPOC, user journeys, MVP scope. |
| [**User Guide**](/user-guide.html) | README-style guide + **data dictionary** (definition of each field) and **abbreviations legend**. Sourced from the canonical Excel workbook. |
| [**Entity Diagram**](/entity-diagram.html) | **Database entity-relationship diagram** – entities and relationships for the System of Record. |

**Canonical Excel reference:** `EP_Canonical_Definitions_For_Cursor_v2_with_Legend.xlsx` – LoBs_Canonical, Clusters_and_ITS, PortfolioOwners, EP_Intake_Categories_1to9, EP_Capability_Library, LoB_Capability_Seed, Document_Types, EP_State_Mapping, DATA_DICTIONARY, ABBREVIATIONS_LEGEND.

## Run the app locally

```bash
# From project root (D)
npm install
npm run dev
```

Then open the URL shown (e.g. `http://localhost:5173`). Use the sidebar to open **Design Doc**, **User Guide**, or **Entity Diagram**.

## AWS (optional)

- **Credentials:** Copy `.env.example` to `.env` and add your AWS Access Key ID, Secret Access Key, and Region. Never commit `.env` (it’s in `.gitignore`).
- **Use AWS CLI with env:** `source load-aws-env.sh` then run `aws` commands; or `./load-aws-env.sh sts get-caller-identity` to test.

See [README-AWS.md](README-AWS.md) for full AWS setup.
