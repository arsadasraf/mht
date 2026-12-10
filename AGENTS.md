# Machine House (MH) ERP — Master System Directives & Rules

> **Company Profile:** **Machine House - Winding Technologies** ("House of Innovations.....")  
> **System Scope:** Engineer-to-Order (ETO) Manufacturing Execution & Resource Planning System  
> **Workspace Root:** `f:/mht`  
> **Frontend Directory:** `f:/mht/frontend` (Next.js, Redux Toolkit, RTK Query)  
> **Backend Directory:** `f:/mht/backend` (Express.js, PostgreSQL / Prisma ORM, Zod, AWS S3)

---

## 1. Brand Identity & Modern UI/UX Mandate (100% Pure Tailwind CSS v3 — Zero Dark Mode, Zero Inline Styles)
The entire user interface and user experience across the Landing Page (`/`), ERP Authentication (`/login`), and all 10 Module Dashboards MUST strictly adhere to the official corporate identity of **Machine House - Winding Technologies** in a modern, responsive, high-contrast, clean **Light Theme using pure Tailwind CSS utility classes exclusively**:
* **Mandatory Tailwind CSS Standard:**
  * **100% Tailwind CSS Everywhere:** Every single page, component, modal, drawer, form, card, and table MUST be styled using configured Tailwind CSS utility classes. Strictly NO ad-hoc inline `style={{ ... }}` objects and NO legacy CSS variable overrides.
  * **Modern Industrial UI & UX:** Ultra-modern aesthetic with generous whitespace, subtle slate borders (`border-slate-200`), rounded industrial surfaces (`rounded-xl` / `rounded-2xl`), refined drop shadows (`shadow-xs` / `shadow-sm`), and smooth hover micro-animations (`transition-all duration-150`).
  * **Full Multi-Device Responsiveness:** Pixel-perfect layouts adapted seamlessly for **Mobile Phones** (touch targets ≥ 44px, bottom sticky navigation, collapsible accordions), **Tablets** (fluid 2-column grids), and **Desktop Monitors** (high-density split views and data tables).
  * **Mandatory Button-Type Tabs (Zero Line-Underline Tabs):** Across the ENTIRE application, all module tabs, sub-tabs, filters, and view-switchers MUST be styled as **modern button-type (pill / segmented button) tabs** (`rounded-xl` / `rounded-2xl`). Active tabs MUST use Safety Orange button fill (`bg-orange-500 text-white font-semibold shadow-xs shadow-orange-500/20`) or elevated white card button with subtle slate borders (`bg-white text-orange-600 font-bold border border-slate-200 shadow-xs`). Inactive tabs use soft hover surfaces (`bg-slate-100 text-slate-600 hover:bg-slate-200` or `text-slate-600 hover:text-slate-900 hover:bg-slate-100`). Traditional line-underline tabs (`border-b-2`) are strictly prohibited everywhere.
  * **Standardized Form & Modal Sizing Across Devices (Desktop, Laptop, Tablet, Mobile):**
    Across the ENTIRE application, all modals, dialogs, drawers, and creation/edit forms MUST follow strict standard sizing tokens:
    * **Desktop Monitors (≥ 1280px / `xl:` & `2xl:`):**
      * **Master / Expansive Forms (e.g. Design Drawing & BOM Configurator, Customer Master, Product Master, PO Builder):** Standard width `w-full max-w-6xl xl:max-w-7xl 2xl:max-w-[1560px]` with `max-h-[94vh]`. Spacious multi-column layout (`lg:grid-cols-12` or dual-column), generous whitespace (`p-6` to `p-8`), expansive viewing room, bottom dropdown clearance (`pb-44` to ensure unclipped popovers), and large touch targets.
      * **Standard Action Forms (e.g. Add User, Role Assignment, Gate Entry, Log Inspection):** Standard width `w-full max-w-3xl lg:max-w-4xl` with `max-h-[90vh]` in a clean 2-column grid (`grid-cols-1 sm:grid-cols-2`).
      * **Compact / Quick Action Forms (e.g. Add Category, Quick Note, Status Update):** Standard width `w-full max-w-lg lg:max-w-xl`.
      * **Confirmation & Alert Dialogs:** Compact standard width `w-full max-w-md` (448px).
    * **Laptops (1024px to 1279px / `lg:`):**
      * **Master Forms:** Fluid fit `w-full max-w-5xl lg:max-w-6xl` with `max-h-[90vh]`, internal scrollable body (`overflow-y-auto`), and sticky headers/footers.
      * **Standard Action Forms:** `w-full max-w-2xl lg:max-w-3xl` with `max-h-[88vh]`.
    * **Tablets (768px to 1023px / `md:`):**
      * **All Modals:** Fluid width `w-full max-w-2xl` with `p-4 sm:p-5`, `max-h-[85vh]`, adaptive 1-to-2 column layout (`grid-cols-1 sm:grid-cols-2`), touch targets ≥ 44px, and sticky footers with touch-friendly action buttons.
    * **Mobile Phones (< 768px / Default):**
      * **All Forms & Modals:** Native slide-up bottom sheet or full-width sheet (`w-full inset-x-0 bottom-0 rounded-t-2xl sm:rounded-2xl`), single-column stacked layout (`grid-cols-1`), touch targets ≥ 44px, and sticky bottom action bar pinned above virtual keyboard.
  * **Mandatory Form & Modal Top Header Ribbon Standard (Crisp White Header with Amber/Yellow Top Accent Stripe):**
    Across the ENTIRE application, every modal, drawer, form card, and dialog header ribbon MUST strictly use a **Crisp White Header with an Industrial Amber/Yellow Top Accent Stripe**:
    * **Header Container:** `bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs`.
    * **High-Contrast Dark Slate Typography:** Modal titles use bold/extrabold dark slate text (`text-slate-900 text-base font-extrabold tracking-tight`); subtitles/guidance use crisp slate metadata (`text-[11px] text-slate-500 font-medium`).
    * **Accent Icon Badge:** Prominent icon badge in an energetic amber/orange surface (`w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0`).
    * **Light-Surface Close Button:** Subtle light hover close button (`text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors`).
    * **Zero Dark Mode Headers:** Strictly NO dark/black headers (`bg-slate-900` or `bg-black` are strictly prohibited) across all modals, drawers, and form cards in the application.
  * **Mandatory Compulsory / Required Field Red Asterisk & Visual Highlight Standard (Every Form Across the ERP):**
    Across the ENTIRE application, EVERY form, modal, and drawer MUST clearly distinguish compulsory (required) fields from optional fields:
    * **Red Asterisk (`*`) on Every Required Label:** Every compulsory field label MUST display a bold crimson red asterisk (`<span className="text-red-500 font-bold ml-0.5">*</span>`). Optional fields must NEVER display an asterisk.
    * **Subtle Required Visual Highlight:** Empty compulsory inputs/selects MUST carry a crisp visual cue (`border-l-2 border-l-red-400` or `border-red-200/80`) that transitions cleanly to neutral/focus styling once populated, and on invalid submit MUST highlight in crimson (`border-red-400 bg-red-50/50`) with a friendly inline validation message.
    * **Compact Legend:** Forms with required fields should show a compact `* Required fields` indicator badge in the header/top bar so users can scan mandatory fields instantly.
  * **Unified Informal & Human-Friendly Tone for Messages, Alerts & Confirmations (Single Component Standard):**
    Across the ENTIRE application, all user messages, validation alerts, system toasts, and confirmation dialogs MUST follow a unified, informal, conversational, and direct human tone:
    * **Single Informal & Conversational Voice:** Strictly NO robotic error codes (e.g. *"Error 500: Database insertion failed"*), NO cold legalese (e.g. *"Are you sure you want to execute permanent entity deletion?"*), and NO vague alerts (e.g. *"An error occurred"*). Always use warm, friendly, conversational, and actionable English:
      * *Success:* *"All set! Customer details saved successfully."* / *"Great! Changes updated."*
      * *Helpful Fix / Error:* *"We couldn't save this right now. Please check the required fields and try again."*
      * *Confirmation:* *"Delete this customer? Once removed, you won't be able to recover this record."*
      * *Warning / Heads-Up:* *"Just a heads up: this machine has pending QC snags before dispatch can unlock."*
      * *Info:* *"Copied to clipboard!"*
    * **Zero Native Browser Popups:** Strictly NO raw `window.confirm()` or `window.alert()`. All confirmations MUST use a unified, friendly MH Confirmation Dialog component with conversational phrasing and clear, friendly buttons (*"Keep it"* vs *"Yes, delete"*).
    * **Single Floating Toast Standard:** Fixed bottom-right (`fixed bottom-6 right-6 z-50`), rounded-xl, shadow-2xl, auto-dismiss 4.5s, with 4 standardized color states (Emerald for Success, Crimson for Error, Amber for Notice, Slate for Info).
  * **Mandatory Universal Table Architecture (Dedicated Search Bar on Left, Add New Button on Right, Column-Based Excel Filters on Relevant Columns Only):**
    Every data table across the ENTIRE application MUST strictly follow the standardized table architecture:
    * **Top Dedicated In-Line Table Toolbar:** Every table MUST have its own dedicated toolbar sitting immediately above it:
      * **Left Side:** Dedicated In-Line Search Bar with search icon, instant search filtering, and clear (`X`) button.
      * **Right Side:** Primary "Add New" button (e.g. `Add RM Item`, `Add Customer`, `Add BO Item`) in Safety Orange (`bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl`), alongside a compact "Reset Filters" button (`RotateCcw` icon) that automatically appears whenever any column filter or search term is active.
    * **Column-Based Excel-Style Header Filters (`ExcelColumnFilter`):** Every data column with distinct values or sorting needs (e.g. Item Name, Code, Make, Category, UOM, HSN, Status, Location) MUST feature a header-embedded Excel column filter popover (`ExcelColumnFilter`):
      * **Header-Embedded Funnel Trigger (Zero Clunky Secondary Rows):** The filter trigger button (funnel icon `Filter`) MUST be embedded directly inside each table header cell (`<th className="...">`), sitting inline next to the column title. Strictly NO secondary rows of text inputs (`<input>`) or dropdown selects (`<select>`) below the header that waste vertical screen space.
      * **Floating Excel-Style Popover Dialog:** Clicking the header filter trigger opens a floating popover (`w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50`) containing:
        1. **Sorting Controls:** One-click "Sort A to Z (Ascending)" and "Sort Z to A (Descending)" buttons with active checkmark indicators.
        2. **Live In-Popover Search:** Instant search input (`Search values...`) with clear button to quickly filter down distinct value lists.
        3. **(Select All) Toggle:** Checkbox toggle that selects or deselects all currently visible values.
        4. **Distinct Values Checklist with Counts:** Scrollable checklist displaying every unique value present in the dataset along with its frequency count (e.g. `[✓] Tata Steel (3)`).
        5. **Footer Action Buttons:** Clean `Clear Filter` and Safety Orange `Apply` buttons.
      * **Safety Orange Visual Filter State:** When a column filter is actively applied, its header funnel button illuminates in Safety Orange (`bg-orange-500 text-white shadow-xs`) with a filled icon. When sorting alone is applied, it reflects an active slate state.
    * **Clean Plain Headers for Non-Filter Columns (Zero Unneeded Filter Icons):** Columns where filtering is not needed (such as `#` serial row numbers, row action buttons/icons, or purely decorative columns) MUST have clean, plain headers without any filter funnel icon.
    * **Strictly Zero Duplicate Header Titles (Use `ExcelColumnFilter` Alone — Zero Extra `<span>Title</span>` in Filter Headers):** The `<ExcelColumnFilter title="Column Name" ... />` component already encapsulates and renders both the column title text (`title`) and the filter funnel trigger button internally. Therefore, inside any filterable table header cell (`<th className="...">`), you MUST place `<ExcelColumnFilter ... />` directly by itself. Strictly NEVER wrap or prefix it with an extra `<span>Column Name</span>` or outer `<div>` containing the title again (e.g. NEVER do `<div><span>Project ID</span><ExcelColumnFilter title="Project ID" /></div>`). Doing so causes unsightly duplicate column titles on screen. For non-filter columns (such as `#`, row actions, progress bars), render clean plain text headers (e.g. `<th className="...">#</th>`).
    * **Strictly Zero Clipped or Hidden Filter Popovers (`ExcelColumnFilter` Unclipped Overflow, Right-Edge Alignment & Re-Render Stability):** Across the ENTIRE application, opening any column filter popover MUST NEVER be clipped or hidden by parent table wrappers (`overflow-hidden` or `overflow-x-auto`), even when a table has only 0, 1, or 2 rows. The shared `ExcelColumnFilter` component (`frontend/src/components/ui/ExcelColumnFilter.tsx`) automatically unlocks parent `overflow-hidden` / `overflow-x-auto` containers (or adds bottom clearance when horizontal scrolling is active), auto-detects right-edge viewport proximity (`right-0` / `align="right"` for right-side columns), and locks its draft state initialization to `isOpen` transitions so live parent timers/re-renders never reset or close an open filter popover.
    * **Shared Component Reference:** Always utilize or reference the shared component at `frontend/src/components/ui/ExcelColumnFilter.tsx`.
  * **Mandatory Universal Smart Keyword-Searchable Dropdown Standard (Strictly Zero Native `<select>` Anywhere):**
    Across the ENTIRE application, EVERY dropdown — in toolbars, Kanban boards, Gantt charts, modals, drawers, forms, and tables (including small static lists like Currency, Status, Priority, UOM, or Roles) — MUST strictly be keyword-searchable with **Smart Search**:
    * **Strictly Zero Native HTML `<select>` Elements:** Plain HTML `<select>` tags are strictly prohibited anywhere in `frontend/src/`. Always use `SearchableSelect` (`frontend/src/components/ui/SearchableSelect.tsx`) for toolbar/filter dropdowns or `SmartSelect` (`frontend/src/components/ui/SmartSelect.tsx`) as a drop-in form dropdown.
    * **Universal Smart Search (`smartMatch` in `frontend/src/utils/smartSearch.ts`):** Every dropdown search MUST be:
      1. **Case-insensitive** (`"mht"` matches `"MHT"`).
      2. **Space-removed** (`"mht 2100"` and `"MHT2100"` match `"MHT-2100"` / `"MHT 2100"`).
      3. **Separator-tolerant** (ignores `-`, `_`, `/`, `.`, `:`, `,` so `"wo20261001"` matches `"WO-2026-1001"` and `"rro42001"` matches `"RRO420-01"`).
      4. **Multi-keyword AND matching** (`"tata 40"` matches `"EN8 Bright Round Bar 40mm • Tata Steel"`).
    * **Trigger Pill & Popover Specification:** Standard rounded-xl trigger (`border-slate-200 bg-slate-50 hover:bg-white text-xs font-semibold rounded-xl px-3 py-2`) with Safety Orange active highlight, autofocused search bar, top-80 result cap for 60fps performance, Enter-to-select, and Click-Outside / Escape dismissal.
    * **Shared Component References:** `frontend/src/utils/smartSearch.ts`, `frontend/src/components/ui/SearchableSelect.tsx`, and `frontend/src/components/ui/SmartSelect.tsx`.
  * **Mandatory Customer Code + Customer Name Together Standard (Everywhere Across the ERP):**
    Across the ENTIRE application (CRM, Project Setup, Design, Purchase, Quality, Store, Production, Dispatch, After Sales, and Admin), whenever a customer is displayed, listed, previewed, printed, or selectable:
    * **Always Display Customer Code & Name Together:** Never show only the customer/company name without its `customerCode` (when linked to Customer Master).
    * **Tables, Cards, Previews & Headers (All 10 Modules):** In EVERY module's Projects table, Work Order table, Kanban card, Gantt label, Preview Dossier, and PDF (CRM, Project Setup, Design, Purchase, Quality, Store, Production & Trial, Dispatch, After Sales, Admin), show the `customerCode` in a crisp monospace orange badge (`bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold`) right next to the customer/company name (e.g., `[MHT-CUST-2026-0001] Company Name`), and include `customerCode` in table global search.
    * **Dropdowns (`SmartSelect` / `SearchableSelect`) & Searchable Labels:** Format options as `CUST-1001 — Company Name` using `formatCustomerLabel(customerCode, companyName)` from `frontend/src/utils/customerDisplay.ts` so users can search by either Customer Code or Company Name.
    * **Master-Driven Customer Code Prefix:** Customer Code auto-generation (`generateNextCustomerCode` in `backend/src/modules/crm/controllers/customer.controller.js` and the Add Customer form in `CustomerMasterSubTab.tsx`) MUST always fetch `prefixLockPolicy.customerPrefix` and `customerStartSeq` from CRM Masters (`crm_master_configs`), normalize the prefix to `PREFIX-` (e.g., `MHT-1001`), and enforce all 4 layers of duplicate prevention.
  * **Mandatory Clickable Row Preview & Complete Audit Trail Standard:**
    Across the ENTIRE application, every data table MUST support an interactive **Clickable Row Preview**:
    * **Clickable Row Identifier:** Clicking on the primary entity identifier (e.g. Raw Material Name, Customer Name, Item Code, Work Order ID) or clicking an eye/preview action button (`Eye` icon) MUST open a high-density, informative **Preview Dossier / Modal**.
    * **Standard Modal Sizing & Crisp White Ribbon:** Adheres to standard modal sizing tokens (`max-w-3xl lg:max-w-4xl` for items/records, `max-w-6xl xl:max-w-7xl` for master/expansive records) and strictly uses the **Crisp White Header with Amber/Yellow Top Accent Stripe** (`border-t-4 border-t-amber-400`), high-contrast dark slate typography, accent icon badge, and a direct "Edit" button to seamlessly jump into editing.
    * **Comprehensive Details View:** Clean categorized view of all specifications, technical properties, categories, pricing, units, and active states.
    * **Mandatory Universal Action Tracking / Audit Section:** Every preview dossier MUST feature a prominent dual-card audit trail display:
      1. **Created By & Timestamp:** Creator's full name (`createdByName`), email/role, and exact creation timestamp (`createdAt` formatted in local date and time).
      2. **Last Updated By & Timestamp:** Last updater's full name (`updatedByName`), email/role, and exact last updated timestamp (`updatedAt` formatted in local date and time).
  * **Mandatory Item Attachments & S3 Subfolder Separation Standard (Photos & PDF Technical Documents):**
    Across the ENTIRE application, items and masters that support media attachments (e.g. RM & BO Items, Machine Models, Tooling, QC Inspection Records) MUST adhere to strict S3 file/folder separation and unified preview behavior:
    * **Dedicated S3 Folder Hierarchy:** Strictly NO flat or cluttered root uploads. Every file saved to S3 MUST be organized into dedicated semantic subfolders:
      * **Photos / Images:** `<module>/items/photos/<item-slug>/<timestamp>_<clean-filename>`
      * **Technical Documents / PDFs:** `<module>/items/documents/<item-slug>/<timestamp>_<clean-filename>`
    * **Add/Edit Form Media Handlers:**
      * **Item Photos:** Supports multiple image selection (`image/*`), immediate visual thumbnails for existing/new photos, and individual remove (`X`) buttons.
      * **Technical PDF Datasheet:** Dedicated PDF document uploader with clear file badge, "Replace" option, and "Remove" action.
    * **Clickable Preview Dossier Media Rendering:**
      * **Photo Gallery:** If photos exist, render a clean multi-photo visual gallery with click-to-enlarge fullscreen modal (`ZoomIn`).
      * **Technical PDF Document Card:** If a PDF exists, render a dedicated document card featuring two explicit action buttons:
        1. **"See PDF"** (`<a target="_blank" rel="noopener noreferrer">` with `ExternalLink` icon) to open the document in a new browser tab.
        2. **"Download PDF"** (`<a download="..." >` with `Download` icon) to instantly trigger direct file download.
* **Primary Brand Accent (Safety Orange):** `#FF6A00` / `#FF7700` (`bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white`, `text-orange-600`, `border-orange-200`) — Used for primary CTAs, active indicators, milestone progress, and interactive highlights.
* **Main Canvas Background:** `#F8FAFC` (`bg-slate-50`) — Crisp, glare-free, executive plant aesthetic. Zero dark mode.
* **Elevated Surface / Cards / Header:** `#FFFFFF` (`bg-white`) with subtle slate borders (`border-slate-200`).
* **High-Contrast Industrial Typography:** `#0F172A` (`text-slate-900`) for headings/data, `#64748B` (`text-slate-500` / `text-slate-600`) for crisp secondary metadata.
* **Component States:**
  * **QC Accepted / Pass:** Industrial Emerald (`#059669` / Surface: `bg-emerald-50` / Border: `border-emerald-200` / Text: `text-emerald-700`)
  * **Quarantine / In-QC / Pending:** Safety Amber (`#D97706` / Surface: `bg-amber-50` / Border: `border-amber-200` / Text: `text-amber-700`)
  * **Defects / Snags / ECO Freeze:** High-Voltage Crimson (`#DC2626` / Surface: `bg-red-50` / Border: `border-red-200` / Text: `text-red-700`)
  * **CAD / Engineering Blue:** Precision Azure (`#0284C7` / Surface: `bg-sky-50` / Border: `border-sky-200` / Text: `text-sky-700`)
* **Brand Assets:**
  * Circular Icon: `assets/branding/mh_icon.png` (or `/branding/mh_icon.png` in frontend with `className="object-contain"`)
  * Corporate Nameplate: `assets/branding/mh_logo_plate.png` (or `/branding/mh_logo_plate.png` in frontend with `className="object-contain"`)

---

## 2. Core Architecture & Tech Stack Rules
1. **Frontend Architecture & Mirrored Modular Structure:**
   * **Framework:** Next.js (App Router, React 19 / 18).
   * **Styling Framework:** **Tailwind CSS v3 (v3.4.x)** + PostCSS with configured brand colors, clean light surfaces, and utility classes.
   * **State & Data Fetching:** Redux Toolkit (`@reduxjs/toolkit`) + **RTK Query** for all server API endpoints, optimistic updates, and cache invalidation.
   * **Mirrored Modular Sub-Folder Rule & Mandatory Dedicated URL Route for Every Tab & Sub-Tab:**
     * Structured under `frontend/src/modules/<module-slug>/` with dedicated `components/`, `api/` (RTK Query), and `hooks/` sub-folders.
     * Route pages map 1-to-1 in `src/app/(dashboard)/<module-slug>/<tab-slug>/page.tsx` (and `src/app/(dashboard)/<module-slug>/<tab-slug>/<sub-tab-slug>/page.tsx` for nested sub-tabs).
     * **Strictly Zero State-Only Tabs or Sub-Tabs (Especially in Masters):** Whenever any tab or sub-tab is created anywhere in the application—especially inside Master configurations across CRM, Project Setup, Design, Purchase, Store, Quality, Production, Dispatch, After Sales, and Admin—it MUST have its own dedicated URL route (e.g. `/crm/masters/products`, `/crm/masters/customers`, `/project-setup/masters/stages`, `/design/bom/masters`, `/purchase/masters/vendors`) using Next.js `<Link href="...">` navigation and conditional RTK Query `skip` flags so each sub-tab loads independently and fast, supports direct deep-linking, and integrates with URL route-based RBAC.
     * Each tab has its own separate UI component and separate RTK Query endpoint file, preventing UI file bloat and maximizing human readability.
   * **Strictly Zero Default Text-Based Information & Zero Dummy Data Everywhere:** All pages, tabs, modals, dialogs, cards, and forms must eliminate unnecessary explanatory prose, filler descriptions, and subtitles under headers. Page/modal headers contain ONLY the title and icon. KPI chips display ONLY the label and value (strictly zero filler commentary or subtext). Form inputs use concise labels and minimal placeholders. Strictly ZERO hardcoded dummy data (no fallback IDs like `'PRJ-2026-001'`). All data is loaded strictly from the API.
   * **Strictly Zero In-Code Data Creation & Zero Auto-Seeding (Never Create Data From Code):**
     * Backend controllers, routes, and services MUST NEVER automatically create, seed, or inject mock, sample, or "default" records into the database (strictly NO `if (count === 0) create(...)` and NO hardcoded `DEFAULT_*` data arrays in controllers).
     * If a table is empty, the API must return an empty array `[]` with `count: 0`. The frontend must present a clean, minimal empty state with an actionable "Add New" button.
     * All database records must originate exclusively from genuine user action in the UI, real API transactions, or official migrations—never fabricated or auto-inserted on the fly by application code.
   * **Desktop Sidebar Navigation (Un-numbered Lifecycle Order):** Modules follow the exact operational lifecycle sequence (Project Setup, CRM, Design, Purchase, Quality, Store, Production & Trial, Dispatch, After Sales, Admin), strictly without serial numbers (`1.`, `2.`, etc.).
   * **Mobile & Tablet Native UI (Sticky Bottom Tab Bar):** On mobile phones and portrait tablets, desktop horizontal tabs transform into a **sticky bottom icon navigation bar** (4 tabs + 'More (⋯)' slide-up sheet); top hamburger drawer switches between the 10 overarching modules; forms use slide-up bottom sheets; wide tables transform into touch cards.
2. **Backend Architecture & Modular Sub-Folder Structure:**
   * **Runtime & Framework:** Node.js + Express.js.
   * **Database & Validation:** PostgreSQL via Prisma ORM (`backend/prisma/schema/<module-slug>/<entity>.prisma` — strict **One Schema, One File** per module folder) + **Zod** schema validation (`backend/src/modules/<module-slug>/validators/`).
   * **Object Storage:** AWS S3 via AWS SDK v3 using secure, short-lived **Presigned URLs** for CAD drawings, QC photos, and dispatch documents (with local development mock fallback).
   * **Authentication:** **Universal Dual Mode** supporting Google OAuth 2.0 and Corporate Email/Password credentials with JWT HttpOnly cookies + Refresh token rotation.
   * **Strict Separation of Concerns & Clean File Structure Rule:**
     * Organized under `backend/src/modules/<module-slug>/` with dedicated `controllers/`, `routes/`, and `validators/` sub-folders, and `backend/prisma/schema/<module-slug>/` for Prisma schemas.
     * Each distinct feature, sub-domain, or tab within a module MUST have its own separate, dedicated controller file (e.g. `user.controller.js`, `role.controller.js`), route file (e.g. `user.routes.js`, `role.routes.js`), validator file (e.g. `customer.validator.js`), and Prisma schema file (e.g. `customer.prisma`).
     * Prevents monolithic file bloat; guarantees high human readability, isolated testing, and effortless maintenance.
3. **Security, Governance & OWASP Top 10 Standards:**
   * **OWASP Top 10 Compliance:**
     > *"The OWASP Top 10 is the reference standard for the most critical web application security risks. Adopting the OWASP Top 10 is perhaps the most effective first step towards changing your software development culture focused on producing secure code."*
     The entire architecture implements controls for all 10 categories (Broken Access Control, Cryptographic Failures, Injection, Insecure Design, Security Misconfiguration, Vulnerable Components, Auth Failures, Software/Data Integrity, Logging Failures, SSRF).
   * **Pre-Registered Accounts Only:** Admins must first provision user profiles; unregistered Google accounts cannot sign up or access the system.
   * **URL Route-Based RBAC:** Every module and tab has a dedicated URL route. The Admin Panel grants and revokes access per role and per user down to the module and tab route level.
   * **IP & Location Restrictions:** Admin-configurable IP whitelisting and geo-fencing toggles per user/department.
   * **CAD Intellectual Property Protection:** View-only in-browser rendering with dynamic watermarking (User ID, Project ID, Timestamp); raw CAD downloads restricted to authorized Design Engineers.
   * **Strict User Deactivation Only:** Once created, a user account can NEVER be deleted from the database. Admins may only toggle active/deactivated status (`isActive: false`), instantly revoking access and preserving historical data integrity.
   * **Universal Action Tracking (Mandatory in Schema & Backend by Default):** Every operational database schema and backend create/update transaction across all 10 modules MUST automatically capture and persist `createdAt`, `updatedAt`, `createdById` / `createdBy`, `createdByName`, `updatedById` / `updatedBy`, and `updatedByName` (recording both the relational user reference, the user's full name snapshot, and exact timestamps by default). On the frontend, these fields are available on every API payload and displayed selectively where decided (such as Preview Dossiers, Audit panels, or detail drawers).
   * **Account Lockout & Rate Limiting:** 15-minute account lockout after 5 consecutive failed login attempts; authentication endpoints capped at 10 requests/min per IP.
   * **Admin-Controlled Refresh Token Expiry:** Configured per-user during creation/editing in the Admin Panel (`/admin/users`), dynamically governing that user's session refresh lifespan (e.g. 8h for plant kiosks, 7d/30d for office staff).
   * **Immutable Audit Trail:** Append-only logging of all stage transitions, approvals, ECOs, stock movements, and access changes (tamper-proof for ISO compliance).
   * **Strict File Sanitation:** MIME-type & extension whitelisting (.step, .dwg, .dxf, .pdf, .xlsx, images) with strict rejection of executable/script extensions.
   * **Dual Currency & Locked Exchange Rates:** Base operating currency is INR (₹) with Indian numbering format (`en-IN`: Lakhs/Crores). CRM quotes and POs support foreign currencies (USD, EUR, GBP, JPY), storing `{ currency, amount, exchangeRate, baseAmountINR }` with the conversion rate permanently locked upon record creation.
   * **Dual Unit (Alternate UOM) Mathematical Normalization:** Materials supporting secondary units (e.g. Kg vs Meters, Boxes vs Pcs) store `{ baseQty, baseUom, altQty, altUom, conversionRatio }`. Inventory ledgers and BOM net purchase demand calculations normalize strictly to `baseUom`, while discrete units enforce integer constraints.
   * **Mandatory 4-Layer Duplicate Prevention & Auto-Generated Editable Sequence Standard:**
     Every auto-generated or editable code, number, or identifier across the entire ERP (including Work Order Numbers `WO-YYYY-XXXX`, Stage Codes `STG-XXX`, Lead/Quotation/PO/OA Numbers, BOM/ECO Numbers, Vendor PO/RFQ Numbers, Gate Entry/GRN/QC/MR/DC Numbers, Trial/Dispatch/Gate Pass/Ticket Numbers, and all Master Item/Customer/Vendor/Category Codes) MUST strictly implement all 4 layers of duplicate prevention:
     1. **Layer 1 — Collision-Free Max-Sequence Auto-Generation (Zero `count() + 1` Allowed):**
        * Backend controllers MUST NEVER use `prisma.<model>.count() + 1` to generate sequential numbers (because deleting any earlier record shifts `count` downward and causes duplicate key collisions).
        * Always use the shared utility `generateUniqueSequenceCode({ model, field, prefix, startSeq, padLength })` in `backend/src/utils/sequenceGenerator.js` (or equivalent max-suffix scanner), which extracts the highest existing numeric suffix (`maxSeq`), computes `Math.max(startSeq, maxSeq + 1)`, and loops `while (existingSet.has(candidate))` until a guaranteed unused code is found.
        * Prefixes and starting sequences must be sourced from the module's Master Prefix & Numbering Policy while remaining editable by the user in the form.
     2. **Layer 2 — Explicit Pre-Save Duplicate Validation on Both Create (`POST`) and Edit (`PUT`/`PATCH`):**
        * Every create and update controller MUST normalize the submitted code (`.trim().toUpperCase()`) and explicitly query the database before saving to verify no other record holds that code (using `id: { not: currentId }` on update).
        * Never use `.upsert()` in `create*` endpoints where a duplicate code would silently overwrite an existing record; always check for existence first and return a friendly `400` validation message if taken.
     3. **Layer 3 — Real-Time Live Frontend Duplicate Detection & Submit Lock:**
        * In frontend creation/edit modals with editable codes/numbers, auto-suggest the next collision-free sequence using a `Set` check loop against loaded records.
        * As the user types or edits the code field, perform real-time case-insensitive duplicate detection (`useMemo`) against existing records (excluding the current record ID in `EDIT` mode).
        * When a duplicate is detected, immediately highlight the input border in crimson (`border-red-400 bg-red-50/60`), display a conversational inline warning message below the field naming the conflicting record, and disable the submit button (`disabled={... || Boolean(duplicateRecord)}`).
     4. **Layer 4 — Database `@unique` Constraint & Friendly `P2002` Error Interceptor:**
        * Every unique identifier field in `backend/prisma/schema/<module>/<entity>.prisma` MUST carry a PostgreSQL `@unique` constraint.
        * Register the field's human-readable label in `FRIENDLY_FIELD_NAMES` inside `backend/src/middleware/error.middleware.js` so any concurrent race condition caught by PostgreSQL `P2002` returns a clean, conversational `400` message instead of a raw database error.

---

## 3. The 10 Core Modules & URL Route-Based Tab Architecture

All 10 modules reside in the primary sidebar navigation. Each module contains multiple sub-tabs, with **every module and tab bound to a dedicated URL route** (`/<module-slug>/<tab-slug>`), enabling direct deep-linking, browser history, and granular permission assignment from the Admin Panel.

1. **Module 1: Admin (`/admin`)**
   * Central control center for user management, role assignments, route/tab permissions matrix, plant IP whitelists, system audit logs, and global masters.
2. **Module 2: CRM & Enquiry (`/crm`)**
   * Customer enquiry management, lead sheets, standardized bulk Excel import with dry-run validation preview, quotations, and 1-click transition to confirmed project.
3. **Module 3: Project Setup (`/project-setup`) [Central Spine]**
   * **Core Rule:** Creates the **Unique Master Work Order Number** (`WO-YYYY-XXXX`, configurable via Prefix & Numbering Policy in Masters).
   * This Work Order Number serves as the single uninterrupted reference spine across the entire machine lifecycle (strictly no separate Project ID). All subsequent progress across Design, Purchase, Quality, Store, Production & Testing, Trials/Inspection & Dispatch, and After Sales is tracked and linked to this Work Order Number.
   * Department stage masters (with configurable `STG-XXX` prefix and sequence), milestone schedule baselines, and revision change logs.
4. **Module 4: Design (`/design`)**
   * 3-Level Hierarchical BOM (Machine $\rightarrow$ Sub-Assembly $\rightarrow$ Part Components) cloned per project.
   * AWS S3-backed controlled CAD/drawing distribution.
   * **Automated ECO Freeze Rule:** Approving an Engineering Change Order automatically freezes affected active PO lines and reserved stores stock.
5. **Module 5: Purchase (`/purchase`)**
   * BOM-driven net purchase demand calculation (Gross BOM Demand minus Available Unreserved Inventory).
   * Multi-level PO approval hierarchy, vendor follow-up tracking, and overdue delivery alerts.
6. **Module 6: Quality (`/quality`)**
   * Incoming Inspection (Inward quarantine gate entry holding, Goods Receipt QC inspections, Accepted/Rejected/Rework tracking).
   * Process Inspection (In-process assembly stage inspections, tolerance checks, in-line snag clearance).
   * PDI (Pre-Delivery Inspection, zero-snag verification, and final trial inspection sign-off).
   * Quality Master (Standard inspection checklists, defect codes, tolerance standards, and instrument calibration).
7. **Module 7: Store (`/store`)**
   * 4-Bucket inventory states: `Ordered`, `In-QC`, `Accepted`, `Issued`.
   * **Strict Hard Allocation Locking:** QC-accepted materials are hard-locked to the target Work Order Number; unauthorized diversion to other machines is strictly blocked without Managerial Transfer Approval.
8. **Module 8: Production & Testing (`/production-trial`)**
   * Configurable assembly workflows (parallel/sequential sub-assemblies).
   * Stage Gate Checks with mandatory role sign-offs.
   * Dry/wet run machine trials, test logs, and snag tracking.
9. **Module 9: Trials/Inspection & Dispatch (`/dispatch`)**
   * **Absolute Zero-Snag Block:** 100% of snags (regardless of severity) must be resolved and QC re-inspected before pre-dispatch gate pass can unlock.
   * Packing list generation, shipping dossier, and project closure.
10. **Module 10: After Sales (`/after-sales`)**
    * Post-commissioning support, client warranty tracking, spare parts dispatch, preventive maintenance schedules, and field service snags.

*(Note: Specific sub-tabs for each module will be added and configured one by one as defined in subsequent development steps).*

---

## 4. Strict Agent Operating Constraints & Workflow Rules
* **Mandatory Pre-Execution Planning:** The AI agent must ALWAYS create, present, and align on a clear, structured implementation plan BEFORE modifying code or executing feature implementations.
* **Strictly Zero Git Commits by Agent:** Under NO circumstances should any AI agent run `git commit`, stage-and-commit scripts, or create automated git commits. All git commits and repository pushes are reserved exclusively for the human developer.
* **Strictly Zero Agent Browser Access:** Under NO circumstances should any AI agent invoke browser subagents or automated browser interaction tools (`browser_subagent`). Visual inspections and web browsing by the agent are disabled; verification must be conducted via direct code inspection, terminal CLI tests, or by asking the user for review.
* **Frontend Build Only On Explicit User Request:** Do NOT run the frontend production build command (`npm run build` / `next build`) automatically after every task. Only run the frontend build command when the user explicitly asks for it.

---

## 5. Production Deployment, Docker & Prisma Schema Evolution Standards
To ensure continuous development never breaks live production Docker deployments (`postgres` + `backend` + `frontend`):
* **Zero-Touch Automatic Prisma Sync on Container Boot:**
  * `backend/Dockerfile` keeps `prisma` in `dependencies` (not pruned in production) and launches via `backend/docker-entrypoint.sh` under `dumb-init`.
  * On every container startup, `docker-entrypoint.sh` automatically runs `npx prisma migrate deploy` (when `backend/prisma/migrations/` exists) or safe `npx prisma db push --skip-generate` (strictly without `--accept-data-loss`) before `exec node server.js`.
  * `docker-compose.yml` enforces a `/api/v1/health` healthcheck on `backend` so `frontend` only starts after PostgreSQL schema sync and Express boot succeed.
* **Safe Schema Evolution Rules (Expand & Contract):**
  * **Always make new Prisma columns optional (`?`) or provide a `@default(...)`** so existing production rows never fail during automatic schema sync.
  * Never rename or drop an existing production column in the same release where code stops reading it; add the new column first, migrate data, and remove the old column in a later release.
  * Keep `backend/package-lock.json` synced whenever `backend/package.json` dependencies change so `npm ci` inside `backend/Dockerfile` always succeeds.
* **Safe Production Releases & Rollbacks:**
  * Use `deploy.sh` on the production server to automatically run a timestamped `pg_dump` backup (`./backups/`), pull images (`IMAGE_TAG`, defaulting to `v1`), restart containers, and prune dangling images.

---

## 6. Code & Implementation Standards
* No placeholder text or broken mock states.
* Clickable file links must always use GitHub markdown format: `[filename](file:///path/to/file)`.
* Comprehensive error handling on both client and server with descriptive toast/banner notifications.
* Complete industrial seed script provisioning realistic machine orders (*Automated Bottling Line* and *5-Axis CNC Gantry*) with active multi-level BOMs, CAD files, POs, and test accounts.

---

## 7. Mandatory Unified PDF Generation, Excel (`.xlsx`) Export & `MH_*` File Naming Standard
Across the ENTIRE application (all 10 modules, both frontend and backend), every PDF document and every Excel export MUST follow one unified corporate standard:
* **Uniform Export File Naming (`MH_*` Prefix Everywhere):**
  * **Excel Exports (`.xlsx` ONLY — Zero Raw `.csv` Downloads):** Every Excel export (frontend or backend) MUST download a genuine `.xlsx` workbook named strictly as `MH_<Document_Name>_<RefOrYYYY-MM-DD>.xlsx` (e.g. `MH_Leads_Register_2026-12-10.xlsx`, `MH_Customer_PO_Register_2026-12-10.xlsx`, `MH_Customers_Master_2026-12-10.xlsx`, `MH_WO_WO-2026-0001.xlsx`, `MH_BOM_<Code>_2026-12-10.xlsx`, `MH_IQC_Report_<GRN>.xlsx`, `MH_SCN_<SCN>.xlsx`, `MH_GRN_History_2026-12-10.xlsx`, `MH_Inventory_RM_BO_2026-12-10.xlsx`, `MH_Inspection_Report_<WO>.xlsx`, `MH_Packing_List_<WO>_<PL>.xlsx`). Never mix `MHT_`, unprefixed names, or `.csv` extensions on "Export Excel" buttons.
  * **PDF Document Titles:** Every generated PDF MUST set its document title as `MH_<Document_Name>_<Ref>` (e.g. `MH_Quotation_<No>`, `MH_Order_Acceptance_<No>`, `MH_Work_Order_<WO>`, `MH_ECN_<No>`, `MH_BOM_<Code>`, `MH_IQC_Report_<GRN>`, `MH_SCN_<No>`).
* **Single Shared Engines (Zero Duplicated Helpers):**
  * **Frontend PDFs:** Always use `frontend/src/utils/mhPdfEngine.ts` (`printMhHtmlDocument`, `buildMhPdfHeaderHtml`, `buildMhPdfFooterHtml`, `normalizeCompanyPdfProfile`, `sanitizeUploadedAssetUrl`). Strictly NO popup `window.open()` print windows and NO raw `window.print()` chrome dumps. Wait for all S3 images to load before printing, keep layouts concise/short, and render Company Logo / Icon **ONLY when uploaded in S3 Company Info** (strictly zero `/branding/mh_logo_plate.png` or `/branding/mh_icon.png` fallbacks when deleted).
  * **Frontend Excel (`.xlsx`):** Always use `frontend/src/utils/mhExcelExport.ts` (`exportMhExcelWorkbook`) with compact corporate title header, auto-sized columns, AutoFilter, and concise non-bloated columns (split secondary data onto Sheet 2 if wide).
  * **Backend ExcelJS (`.xlsx`):** Always use `backend/src/utils/mhExcelBuilder.js` (`loadCompanyLogoFromS3`, `applyMhExcelLetterhead`, `styleMhTableHeaderRow`, `styleMhDataRow`, `buildMhExcelFilename`). Strictly NO duplicated `loadLogoBuffer` helpers and NO local `/branding/` logo fallbacks. Always display Customer Code + Name together (`[CODE] Name`).

---

## 8. Mandatory Zero Database / Internal Error Leakage & OWASP Error Sanitization Standard (Security)
Across the ENTIRE application (backend + frontend), **ZERO** raw database, Prisma, PostgreSQL, SQL, stack trace, third-party SDK (AWS S3 / Google OAuth), or internal JS (`TypeError`, `ReferenceError`, `SyntaxError`) errors may EVER reach the browser or end user:
* **Backend Central Sanitizer (`backend/src/middleware/error.middleware.js`):**
  * All backend errors MUST flow through `errorHandler` (or `sanitizeDbOrInternalError(err)` for per-row bulk-import catches).
  * **Never Send Raw `err.message` by Default:** Controllers, middleware, and `errorHandler` MUST NEVER send `err.message` / `error.message` directly in HTTP responses unless the error was explicitly created by our own code with `isOperational = true` (e.g. via `createAppError(message, statusCode)`) AND passes `isSafeUserMessage(...)`.
  * **Complete Prisma & PostgreSQL Mapping:** Every Prisma code (`P2000`–`P2034`), Prisma error class (`PrismaClientValidationError`, `PrismaClientInitializationError`, `PrismaClientUnknownRequestError`, `PrismaClientRustPanicError`), and PostgreSQL SQLSTATE (`23505`, `23503`, `23502`, `22P02`, `40P01`, `57P01`) MUST be translated into a warm, human-friendly message. Every new `@unique` field added to Prisma schemas MUST be mapped in `FRIENDLY_FIELD_NAMES` (and unmapped constraints MUST fall back to `"details"`, NEVER the raw DB column/constraint name).
  * **Server-Side Diagnostics Only:** Log full error details server-side with an opaque `referenceId` (`ERR-XXXXXX`); never return `err.stack`, ORM/DB fingerprints, or Express HTML 404 pages (always return clean JSON 404).
* **Frontend Defense-in-Depth (`frontend/src/utils/sanitizeErrorMessage.ts` & `frontend/src/store/apiSlice.ts`):**
  * `baseQueryWithReauth` in `apiSlice.ts` centrally sanitizes every RTK Query error (`>= 500`, `FETCH_ERROR`, `PARSING_ERROR`, `TIMEOUT_ERROR`, or technical strings) via `getSafeErrorMessage(...)`.
  * Never render raw `err?.data?.error`, `err?.stack`, or unfiltered `err?.message` in toasts/banners; use `getSafeErrorMessage(err, fallback)` for direct `fetch()` catches, and keep `frontend/src/app/error.tsx` active as the graceful App Router error boundary.

