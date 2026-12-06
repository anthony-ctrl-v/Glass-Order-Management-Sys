# Agent Log

This file records agent-assisted work and the related user verification for this project.

## Issue #001 — Initial Setup

- Date: 2026-09-21
- Agent: GitHub Copilot
- Work completed: Inspected the repository and created the initial project documentation structure. Updated the root README with the project purpose, problem statement, planned features and technology stack, development status, and basic local setup guidance.
- Application code added: None
- User verification: Verify that the requested files exist, review the documentation for accuracy, and confirm that no application code or fake research citations were added.

## Issue #002 — Paper Setup

- Date: 2026-09-21
- Agent: GitHub Copilot
- Work completed: Added the initial LaTeX paper structure with `paper.tex`, `references.bib`, a `Makefile`, and a `figures/` placeholder. Added target page-count comments for the title page and abstract, each required section, and the bibliography. Added root-level ignore rules for generated LaTeX build products.
- Files changed: `README.md`, `AGENTS.md`, `AGENT-LOG.md`, `.gitignore`, `paper/paper.tex`, `paper/references.bib`, `paper/Makefile`, `paper/figures/.gitkeep`, `sandbox/README.md`, and `docs/README.md`.
- Tests or checks run: Confirmed the requested paper section targets and ran `git diff --check`. Full LaTeX compilation is pending installation of MacTeX or TeX Live.
- User verification: User confirmed the changes should be committed and pushed.
- Follow-up: Install MacTeX or TeX Live and verify `make paper` locally.

## Issue #003 — Paper Build Verification

- Date: 2026-09-21
- Agent: GitHub Copilot
- Work completed: Verified that the initial LaTeX paper builds successfully with the installed MacTeX/TeX Live toolchain using `make paper` with a compatible locale.
- Files changed: `AGENT-LOG.md` only; generated LaTeX build products remain ignored.
- Tests or checks run: `latexmk` completed successfully and generated `paper/paper.pdf` with 2 pages. The build reports the expected empty bibliography warning because `references.bib` has no entries and the paper has no citation commands. The default shell locale in this environment (`C.UTF-8`) is unsupported by Perl, so the build required `LC_ALL=C LANG=C LC_CTYPE=C`.
- User verification: Review `paper/paper.pdf` visually and confirm the MacTeX setup works in the local terminal.
- Follow-up: Add verified bibliography entries and citations as the paper content is developed.

## Issue #004 — Issue Numbering

- Date: 2026-09-21
- Agent: GitHub Copilot
- Work completed: Added sequential issue numbers to existing agent-log entries and established zero-padded numbering for future entries.
- Files changed: `AGENT-LOG.md`.
- Tests or checks run: Reviewed the updated log structure.
- User verification: Review the issue numbering and confirm that future entries continue from Issue #005.
- Follow-up: Record the next agent-assisted task as Issue #005.

## Issue #005 — Remove Local Milestone List

- Date: 2026-09-21
- Agent: GitHub Copilot
- Work completed: Removed the project milestone list from `AGENT-LOG.md` after clarifying that milestones should be managed through GitHub.
- Files changed: `AGENT-LOG.md`.
- Tests or checks run: Reviewed the log structure after removing the milestone section.
- User verification: Confirm that the local log now contains issue history only.
- Follow-up: Create and manage milestones in GitHub when access and project planning details are available.

## Issue #006 — Repository-Based Wiki Template

- Date: 2026-09-21
- Agent: GitHub Copilot
- Work completed: Added a private repository-based wiki template under `docs/` with Home, weekly Log, Design, Results, Reading, and Appendix pages, plus navigation from `docs/README.md`.
- Files changed: `docs/README.md`, `docs/home.md`, `docs/log.md`, `docs/design.md`, `docs/results.md`, `docs/reading.md`, `docs/appendix.md`, and `AGENT-LOG.md`.
- Tests or checks run: Reviewed the page links and template structure; no application code was changed.
- User verification: Review the new documentation pages and confirm that the headings and placeholders fit the intended wiki structure.
- Follow-up: Record future agent-assisted work as Issue #007 or higher.

## Issue #007 — Agent Weekly Log Instruction

- Date: 2026-09-21
- Agent: GitHub Copilot
- Work completed: Updated `AGENTS.md` to require dated weekly updates in `docs/log.md` for material repository work, and added the current week’s documentation entry.
- Files changed: `AGENTS.md`, `docs/log.md`, and `AGENT-LOG.md`.
- Tests or checks run: Reviewed the instruction and confirmed the weekly log follows the existing template.
- User verification: Review the instruction and confirm that future material agent work should be summarized in the current weekly log entry.
- Follow-up: Record future agent-assisted work as Issue #008 or higher and update the current week in `docs/log.md` when appropriate.

## Issue #008 — Remove Local Wiki After GitHub Verification

- Date: 2026-10-17
- Agent: GitHub Copilot
- Work completed: Removed the duplicate repository-based Wiki from `docs/` after the user verified the GitHub Wiki contents. Updated the root README and agent guidance to point to the GitHub Wiki instead.
- Files changed: `README.md`, `AGENTS.md`, `AGENT-LOG.md`, and the former Wiki files under `docs/`.
- Tests or checks run: Verified the exact old Wiki files before deletion and ran `git diff --check` after the updates.
- User verification: User confirmed that the GitHub Wiki contents were correct before requesting deletion of the old local Wiki.
- Follow-up: Use the separate GitHub Wiki repository for future Wiki pages and weekly logs.

## Issue #009 — Order and Production Tracking Requirements

- Date: 2026-10-31
- Agent: GitHub Copilot
- Work completed: Began a two-day requirements-definition effort (October 31–November 1) for a PostgreSQL relational schema covering customers and contacts, orders and order items, glass specifications, and pane/unit production tracking.
- Files changed: `AGENT-LOG.md`; GitHub Wiki `Log.md`.
- Tests or checks run: Reviewed the existing agent log and Wiki log; no application code or schema was changed.
- User verification: Requirements remain under discussion and must be confirmed before implementation.
- Follow-up:
  - See Issue #010 for the consolidated requirements and deferred scope.

## Issue #010 — Relational Schema Requirements Review

- Date: 2026-11-01
- Agent: GitHub Copilot
- Work completed: Completed the two-day requirements-definition effort and recorded the following agreed implementation baseline:
  - **Customer and order:** A business Customer has a legal name, general phone/email, default billing/shipping addresses, and one default contact (name, phone, email, optional role/title and notes). Each Order references the Customer, has an automatically generated order number, creation/due dates, and an order-lifecycle status separate from production. The order snapshots billing/shipping addresses and copies the default contact into editable order-specific shipping-contact fields.
  - **Order Item and pricing:** Each line has a stable line number within its Order, one glass make/specification, quantity of finished units, and a saved unit price. Line total is quantity × unit price; Order total is the sum of its lines.
  - **Glass specifications and catalogs:** One Glass Unit specification belongs to each Order Item and stores overall width/height in inches, construction type (monolithic, insulated, laminated, or laminated-insulated), and optional notes. The form may prefill 12 × 12 inches, but users can change it. Pane specifications are ordered exterior-to-interior and store an editable-catalog glass product, numeric-inch thickness and dimensions (displayed as fractions), heat treatment (none/tempered/heat strengthened), holes yes/no, and edge work (none/flat polish/bevel, with flat polish and bevel selectable together). Glass-product catalog entries have a name, optional manufacturer/description, and active flag.
  - **Surfaces and construction details:** Each pane has Side A facing the unit exterior and Side B facing inward; unit-wide surface numbers are calculated from pane position. A surface can have multiple treatments from an editable catalog; treatment types have active and facility-work-required flags, and every required treatment creates its own checklist step. Laminating Interlayers belong to a Glass Unit specification, reference the two adjacent pane specifications, and allow multiple sequenced sheets per gap with editable material/color, decimal-inch thickness, and optional free-text brand. Each adjacent-pane gap has one Insulating Cavity with editable spacer type/color, numeric-inch width (displayed as a fraction), and gas-filled yes/no. Interlayer and spacer colors use separate catalogs.
  - **Physical tracking and barcodes:** Create one Physical Glass Unit for every unit in the ordered quantity, with barcode `order_number-item_line_number-unit_number`. Create one Physical Pane per pane position for each unit, linked to its unit and pane specification, with barcode `order_number-item_line_number-unit_number-pane_position`. Each physical pane progresses independently. A unit view shows overall readiness and each pane’s current department/status.
  - **Departments, steps, and checklists:** Editable departments are Cutting, Tempering/Heatstrength, Edge Work, Drilling for Holes, Sandblast, Painting, Lamination, and Insulation. Reusable step types have a default department and configurable delay threshold. Checklists are generated from order specifications before production, then preserved if setup defaults change; pane-level requirements generate pane steps, while lamination/insulation generate unit-level steps. There is no separate configurable rule-builder in the initial scope. The standard pane sequence is cutting, heat treatment if specified, holes if required, required non-paint surface treatments, selected edge work, then painting if required. Unit assembly follows pane work; laminated-insulated units laminate before insulating.
  - **Scans, readiness, and audit:** Every checklist step has its own `staged` → `in_progress` → `ready` scan history with timestamp and employee. A ready scan alerts the next department via its work queue; the receiving department marks the item staged when picked up. Delay flags appear on department queues when the latest staged/in-progress status exceeds that step’s threshold, measured in Monday–Friday working days (holidays ignored initially); the timer resets on each status scan. Checklist edits are allowed at any time for authorized users and audited with actor, time, reason, action, affected step, and old/new values. Pane/unit statuses and readiness are derived from checklists and scans. Completing required pane and unit work yields “ready to ship.”
  - **Staff access:** Staff records have display name, unique work login/email, active status, one role (Administrator, Production Staff, or Supervisor), and association with one or more departments. Scans and checklist edits reference the staff record.
  - **Deferred scope:** Actual packing/shipping records and shipped status, order-completion records, backorders, and notification recipients are future work requiring further requirements. Initial scope includes “ready to ship,” department work queues, and delay flags, but does not implement shipment completion or recipient notifications.
- Files changed: `AGENT-LOG.md`; GitHub Wiki `Log.md`.
- Tests or checks run: Reviewed the requirements with the user and ran `git diff --check`; no application code or database schema was changed.
- User verification: The user confirmed the summarized table groups and relationships. This is the agreed working baseline for implementation; deferred workflows remain out of scope until separately defined.
- Follow-up:
  - Implement the confirmed baseline in the existing application after inspecting its current architecture and database conventions.
  - Define and implement order completion, backorders, packing/shipping, shipped status, and notification recipients in later work.

## Issue #011 — Milestone 1: Customers and Orders

- Date: 2026-11-01
- Agent: GitHub Copilot
- Work completed: Implemented the first agreed milestone using React/TypeScript, Express/TypeScript, PostgreSQL, and Prisma. Added customer and one-to-one default-contact records, order and order-item records, order-specific billing/shipping address and shipping-contact snapshots, generated order numbers and stable line numbers, saved two-decimal unit prices, and calculated line/order totals. Added customer create/edit, order creation, order status changes, and responsive dashboard screens.
- Files changed: `README.md`, `.gitignore`, root/npm workspace manifests, and `apps/api` and `apps/web` application files including the Prisma schema and initial PostgreSQL migration.
- Tests or checks run: `npm run build`; `npm test` (5 passing tests); Prisma schema validation; initial migration diff reviewed against the schema; `npm audit` (0 vulnerabilities); `git diff --check`; API health and frontend HTTP smoke checks; mocked browser flow for creating an order and displaying its calculated total; later verified the migration and customer/order CRUD against local PostgreSQL.
- User verification: Not yet performed.
- Follow-up:
  - Continue with milestone 2 for glass products and specifications after milestone 1 is merged.
  - Keep physical pane/unit tracking, production workflow, staff access, and deferred fulfillment features in their planned later milestones.

## Issue #012 — Local PostgreSQL Development Setup

- Date: 2026-11-01
- Agent: GitHub Copilot
- Work completed: Installed and started Homebrew PostgreSQL 16 locally, created a dedicated `glass_orders_app` role and `glass_orders` database, and created a dedicated `glass_orders_shadow` database for Prisma migration checks. Configured the API’s local `.env` from the tracked example and updated Prisma config/README setup instructions.
- Files changed: `README.md`, `apps/api/.env.example`, `apps/api/prisma.config.ts`. The local `apps/api/.env` is ignored and not committed.
- Tests or checks run: Applied the initial Prisma migration successfully; created, read, and updated a temporary customer/order through the API; verified order totals, default contact/address snapshots, and that snapshots stay unchanged after customer defaults are edited; removed the temporary test records. `npm run build`, `npm test` (5 passing), `npm audit` (0 vulnerabilities), Prisma validation, and `git diff --check` passed.
- User verification: Local development database setup is complete; review the app at `http://localhost:5173`.
- Follow-up:
  - Keep local PostgreSQL 16 running for development.
  - Use password authentication and a non-publicly accessible database for any shared or deployed environment; the local Homebrew cluster is configured for local development.
  - Continue with milestone 2 after confirming the milestone 1 app workflow.

## Issue #013 — Milestone 2: Glass Products and Specifications

- Date: 2026-11-01
- Agent: GitHub Copilot
- Work completed: Implemented milestone 2 on `milestone/02-glass-specifications`. Added relational models and a PostgreSQL migration for categorized glass catalogs, glass units, ordered pane specifications, Side A/Side B surfaces and treatments, sequenced interlayers, and insulating cavities. Added catalog management and glass-unit specification APIs, request validation for construction/pane-gap relationships, and order-item views/editors that show saved specifications. Pane dimensions, thickness, and cavity width display inch fractions while retaining numeric-inch values. After user UI feedback, moved each shaded gap panel between adjacent panes and changed laminated-insulated construction so each gap is exclusively laminated or insulated; all gaps must be assigned, with at least one of each, before saving. Added a Low-E flag to glass-product catalog entries and require each pane using such a product to select Side A or Side B; the API rejects inconsistent catalog edits and pane selections. The user created and assigned GitHub issues #5–#9 to the “Glass Products and Specifications” milestone.
- Files changed: `README.md`, `AGENT-LOG.md`, `apps/api/prisma/schema.prisma`, the new glass-specification and Low-E migrations, API modules/tests, and `apps/web/src` catalog, order-detail, and editor files. The GitHub Wiki `Log.md` was updated.
- Tests or checks run: Prisma client generation and formatting; API and web production builds; `npm test` (19 passing tests, including Low-E orientation and gap exclusivity/completion requirements); applied the Low-E migration to local PostgreSQL; exercised Low-E product creation and glass-unit create/read through the API against PostgreSQL, confirming missing orientation is rejected and Side B is persisted; removed all temporary test records; inspected the browser catalog form's Low-E checkbox; `git diff --check`.
- User verification: The user reviewed the milestone 2 workflow, created PR #10, assigned the “Glass Products and Specifications” milestone to the PR, merged it, and closed the GitHub milestone. The user then asked to sync local `main`; the fast-forward completed with a clean worktree. No physical production tracking or per-pane checklist behavior was added in milestone 2.
- Follow-up:
  - Milestone 2 is complete and merged. Agree on milestone 3 scope before creating its issues or feature branch.

## Issue #014 — Milestone 2 Review, Merge, and Milestone 3 Handoff

- Date: 2026-11-01
- Agent: GitHub Copilot
- Work completed: Recorded the completion of milestone 2 and today's workflow handoff. The user independently created PR #10 from `milestone/02-glass-specifications` into `main`, assigned the “Glass Products and Specifications” milestone to that pull request, merged it, and closed the milestone. At the user's request, fetched GitHub refs, confirmed local `main` could fast-forward cleanly, switched to `main`, and pulled the merge commit `b734077`; the local worktree is clean and matches `origin/main`. Updated the README and existing weekly Wiki log so they describe the merged state rather than a pending pull request.
- User participation: The user actively steered the work throughout the milestone: clarified the relational schema and the placement of interlayers beside cavities under a glass unit; created and assigned issues #5–#9 to the milestone; reviewed the UI and specified exclusive laminated-versus-insulating pane gaps, gap placement, and Low-E product/orientation behavior; entered catalog data and tested the app in their own browser; created and assigned the PR milestone; merged the PR; closed the milestone; and asked to synchronize local `main`. They also caught the sample-order mismatch during hands-on testing and verified that customer creation worked in their local browser. Milestone 3 implementation has not started: its scope is still to be agreed collaboratively.
- Current relational tables: `Customer` stores company identity, phone/email, and default billing/shipping addresses; `CustomerContact` stores that customer's default contact; `Order` stores customer relationship, generated order number, due date/status, and per-order address/contact snapshots; `OrderItem` stores each order line's description, quantity, unit price, and line number; `GlassCatalogEntry` stores categorized glass products, surface treatments, interlayer materials/colors, and spacer types/colors (including Low-E and facility-work flags); `GlassUnit` stores an order item's overall dimensions, construction, and notes; `PaneSpecification` stores each ordered pane's product, position, dimensions, thickness, Low-E side, heat treatment, holes, and edge work; `PaneSurface` stores Side A or B per pane; `PaneSurfaceTreatment` links catalog treatments to a surface in sequence; `GlassInterlayer` stores sequenced interlayer sheets and their material/color/thickness/brand for a pane gap; `InsulatingCavity` stores spacer/color, width, gas-filled status, and adjacent panes for a pane gap. Production tracking tables (physical units/panes, departments, checklist steps/scans/audits, and staff) do not exist yet; they are part of future scope.
- Tests or checks run: Verified PR #10 is merged and issues #5–#9 are closed in GitHub; fetched and fast-forwarded local `main` to `b734077`; confirmed `git status` is clean and `main` matches `origin/main`.
- Follow-up:
  - Resolved 2026-11-26: The user agreed on Physical Tracking scope and created issues #18–#20 in that milestone. Implementation began with issue #18.

## Issue #015 — Customer and Order Workflow Follow-ups

- Date: 2026-11-26
- Agent: GitHub Copilot
- Work completed: Recorded feature requests from the user's hands-on website testing for follow-up implementation, to be handled one at a time:
  - **Orders and customer-data snapshots:** Require glass specifications as part of initial order creation instead of requiring the user to create an order and later find it under recent orders to add specifications.
  - **Order items and pricing:** Add controls to manage item pricing and number of units.
- User question: Asked whether deleting a customer would affect existing orders.
- Finding: The current Prisma relation uses `Order.customerId` with `onDelete: Restrict`, and the default contact relation uses `onDelete: Cascade`. No customer-delete API is implemented. Existing orders contain snapshots of their addresses and shipping contact, but retain their required customer relation.
- Decision: The user decided not to add a customer-delete button. Keep existing customer/order associations and order history intact; no deletion behavior needs implementation.
- User asked for help creating/assigning issues to the Customers and Orders milestone and marking completed work. User chose to expand the issue criteria: record customer/default-contact management as a completed issue (customer deletion is not requested); keep order creation with required initial glass specifications and order-item quantity/pricing management as open issues until implemented.
- Follow-up:
  - Review which existing Customers and Orders functionality can be documented and closed as completed.
  - Implement and verify order-item pricing and quantity editing after order creation.

## Issue #016 — Require Glass Specifications During Order Creation

- Date: 2026-11-26
- Agent: GitHub Copilot
- Work completed: Started the next requested enhancement on `feature/order-create-requires-glass-spec`. Added the existing glass-unit editor to each order-item draft so the user must apply a valid specification before submitting an order. The create-order API now requires a glass-unit specification on every item and persists all order items and specifications in one transaction. Extracted shared glass-unit persistence/catalog validation so the existing post-creation specification editor and new order-creation flow use the same logic.
- Tests or checks run: API suite passed (20 tests), API TypeScript build passed, web TypeScript/production build passed, and `git diff --check` passed.
- User verification: The user created GitHub issue #14 and confirmed the website flow worked. PR #15 was merged into `main`, and GitHub closed issue #14.
- Related Work:
  - Issue: #14 — created by the user
  - Commit or tag: `bb61ef4` — require glass specifications during order creation
  - Pull request: #15 — Require glass specifications during order creation (merged)

## Issue #017 — Edit Saved Order-Item Quantity and Pricing

- Date: 2026-11-26
- Agent: GitHub Copilot
- Work completed: Added saved order-item editing for quantity and unit price. The order detail view exposes an edit form, shows the line total, and refreshes the calculated order total after saving. Added a `PATCH /orders/:id/items/:itemId` endpoint that verifies the item belongs to the order and validates quantity and price. Per the user's decision, cancelled orders reject edits with a conflict response and the UI disables editing.
- Tests or checks run: API suite passed (22 tests), API TypeScript build passed, web TypeScript/production build passed, and `git diff --check` passed.
- User verification: The user confirmed in the browser that saved order-item quantity and pricing edits work as expected.
- Follow-up:
  - PR #16 was merged into `main`; GitHub closed issue #13. The user confirmed the Customers and Orders milestone is now at 100%.
  - The user selected Physical Tracking as the next milestone, followed by Production Workflow.
- Related Work:
  - Issue: #13 — Manage order items and calculating pricing (Customers and Orders milestone)
  - Commit or tag: `feac237` — edit saved order-item quantity and pricing
  - Pull request: #16 — feat: edit saved order item pricing (merged)

## Issue #018 — Add Physical Unit and Pane Tracking Records

- Date: 2026-11-26
- Agent: GitHub Copilot
- Work completed: Added Prisma models for physical glass units and physical panes. Units belong to order items and have unique per-item unit numbers; physical panes link to a unit and a saved pane specification/position, with uniqueness constraints per unit. Generated and applied the additive PostgreSQL migration locally.
- Tests or checks run: Prisma schema validation and client generation passed; migration `20261127035553_physical_tracking_records` applied locally; API tests (22) passed; API and web builds passed; `git diff --check` passed.
- User verification: Not yet performed; this issue adds data structures and a migration rather than a user-visible workflow.
- Follow-up:
  - PR #21 was merged into `main`, closing issue #18. Release-triggered generation and editing locks are tracked separately in issue #19.
- Related Work:
  - Issue: #18 — Add physical unit and pane records (Physical Tracking milestone)
  - Commit or tag: `b4ba2f6` — physical unit and pane tracking records
  - Pull request: #21 — Add physical unit and pane tracking records (merged)

## Issue #019 — Release Orders and Generate Physical Tracking Records

- Date: 2026-11-26
- Agent: GitHub Copilot
- Work completed: Added explicit release for unreleased OPEN orders. Release validates that each item has a pane specification, then atomically stores `releasedAt` and generates one physical unit per ordered quantity and one physical pane per specified pane. Generated identifiers use `{orderNumber}-{lineNumber}-{unitNumber}` for units and append `{panePosition}` for panes. Order, item, and specification edits are locked after release; cancellation remains allowed and retains tracking records. Released orders cannot be reopened.
- Tests or checks run: Prisma schema validation and client generation passed; migration `20261127040700_order_release` applied locally; API tests (26) passed; API and web builds passed; `git diff --check` passed. A direct local API/database check verified release, generated identifiers, duplicate-release rejection, post-release edit rejection, cancellation, and retained physical units; its temporary data and runner were removed.
- User verification: The user confirmed the release control is visible in the website and merged PR #22, closing issue #19. The local API/database check exercised release and cancellation; no existing order was changed during browser verification.
- Follow-up:
  - Unit/pane detail display is tracked in issue #20.
- Related Work:
  - Issue: #19 — Release orders and generate physical units/panes (Physical Tracking milestone)
  - Commit or tag: `ca06048` — release orders and generate physical tracking records
  - Pull request: #22 — Release orders and generate physical tracking records (merged)

## Issue #020 — View Physical Tracking from Order Details

- Date: 2026-11-26
- Agent: GitHub Copilot
- Work completed: Added a per-order tracking endpoint and lazy-loaded the tracking data when a released order is expanded. Order details now show physical units grouped under their order item, with unit identifiers and each pane's position and identifier. The details remain accessible for cancelled released orders. Tracking is fetched only for the expanded order; scanning, labels, production history, checklists, and readiness remain out of scope.
- Tests or checks run: API tests (26) passed; API and web builds passed; `git diff --check` passed. A direct local API/database check verified unit/pane identifiers remain available after cancellation, and browser verification confirmed grouped details render for both a cancelled test order and an existing released order. Temporary test records and runner were removed.
- User verification: The user confirmed the tracking appears in the website and merged PR #23, closing issue #20.
- Follow-up:
  - PR #23 was merged into `main`; the Physical Tracking milestone is complete.
- Related Work:
  - Issue: #20 — View physical tracking from order details (Physical Tracking milestone)
  - Commit or tag: None
  - Pull request: #23 — View physical tracking from order details (merged)

## Issue #021 — Staff Accounts and Sign-In (GitHub #24)

- Date: 2026-11-29
- Agent: GitHub Copilot
- Work completed: Added `Staff` and `StaffSession` persistence and an additive migration, password hashing with scrypt, opaque hashed session tokens, eight-hour HttpOnly/SameSite cookies, login/logout/session APIs, and authentication middleware for all business APIs. Added `npm run staff:create-admin`, which creates the first Administrator only and reads the password twice without echoing it. Added the sign-in screen and staff-management UI for account creation, disabling/reactivation, and password resets; password hashes are never returned or displayed. Added self-service password changes for signed-in staff; the current password is verified, the current session remains active, and other sessions are revoked. The password form is available from the top-right account menu, and new-account creation is an optional action in the Staff directory.
- Role decisions confirmed by the user: Administrators can manage orders, customers, and catalogs. Administrators and Supervisors can manage non-Administrator accounts; only Administrators can create or manage Administrator accounts. Supervisors and Production Staff cannot write to orders, customers, catalogs, or specifications. Production Staff can sign in and view records. Production Workflow editing and scanning will arrive in later issues.
- Tests or checks run: Staff password/role/validation unit tests and the full API suite (33 tests) passed; API and web builds passed; migration `20261129063110_staff_accounts` was applied locally. Live API checks covered login, cookie flags, authentication, role denials, account creation, reset/session revocation, and disabled-account rejection. Browser checks covered Administrator, Supervisor, and Production Staff navigation and account management. The bootstrap CLI was exercised in a pseudo-terminal; completion output appeared and the password was not echoed. Self-service password change was integration-tested: incorrect current passwords were rejected, the current session remained active, other sessions were revoked, and the new password was accepted. All temporary staff accounts were removed. After the user asked to remove password length requirements, updated account creation, password reset, and bootstrap to accept any non-empty password up to 128 characters and added boundary validation tests; the updated API suite, API/web builds, and whitespace checks passed. The user chose not to add a separate online-presence tracker to the staff directory.
- User verification: The user confirmed the permission defaults before implementation. Hands-on verification with the user's own Administrator account is pending; no permanent account was created during tests.
- Follow-up:
  - The local database needs its initial Administrator created with `npm run staff:create-admin` before the website can be used after this migration.
  - Commit, push, PR, and merge are pending.
- Related Work:
  - Issue: #24 — Staff accounts and sign-in (Production Workflow milestone)
  - Branch: `feature/issue-24-staff-accounts`
  - Migration: `20261129063110_staff_accounts`
  - Commit or tag: None
  - Pull request: None

## Issue #022 — Departments and Production Steps (GitHub #25)

- Date: 2026-11-29; updated 2026-12-03
- Agent: GitHub Copilot
- Work completed: Added Department, multi-department Staff assignments, and eight initial standard ProductionStepType records. The migrations seed Cutting, Tempering/Heatstrength, Edge Work, Drilling for Holes, Sandblast, Painting, Lamination, and Insulation, with each initial step targeting one working day. Administrators and Supervisors can create, rename, and delete unused departments, update step names/default departments/delay targets, assign staff to multiple departments, and create custom step types with a selected position in the standard sequence. Custom steps are included in future orders. Added role-protected APIs, validation, staff-directory assignment controls, and the Production setup view/navigation.
- Scope decisions: Initial step codes remain stable; custom steps receive generated stable codes and a sortable position. New custom steps are part of the standard workflow for all future orders, not optional per order. The order-specific workflow edit planned for issue #26 allows reordering generated steps before production starts; per-order add/remove is not planned. Scanning, audits, queues, and readiness remain later issues.
- Tests or checks run: API suite (35 tests) and API/web production builds passed. Migrations `20261129114007_departments_production_setup` and `20261204001645_add_custom_production_steps` were applied locally; Prisma reported the schema up to date. Database queries confirmed eight initial steps in the standard order and no leftover verification data. Live API integration checks covered department CRUD, staff assignment, step updates, reference guards, custom-step creation and insertion at the start/after another step, maintained contiguous order, and Production Staff role denial. Temporary accounts and custom steps were removed and initial step ordering restored. `git diff --check` passed.
- User verification: The user merged PR #32, confirming acceptance of issue #25.
- Follow-up:
  - Issue #25 is complete; continue with issue #26 for checklist generation.
- Related Work:
  - Issue: #25 — Departments and production steps (Production Workflow milestone)
  - Branch: `feature/issue-25-departments-production-steps`
  - Migration: `20261129114007_departments_production_setup`
  - Commit or tag: `d6ae35c`
  - Pull request: #32 (merged)

## Issue #023 — Automatically Create Checklists (GitHub #26)

- Date: 2026-12-03; updated 2026-12-03
- Agent: GitHub Copilot
- Work completed: Added atomic generation of pane-level and unit-level production checklist tasks during order release. Generated order steps snapshot the configured step code/name, pane or unit scope, department name/reference, delay target, and sequence so later production-setup changes do not rewrite existing orders. Pane work covers cutting, selected heat treatment, drilling, facility-required non-paint treatments, each selected edge operation, and explicitly flagged painting treatments; paint task details identify the treatment name and Side A/Side B. Each physical unit gets one Lamination and/or Insulation task when applicable, with all associated gap numbers in the task details. Custom steps apply to all future orders and inherit pane/unit scope from their position in the standard sequence. Added order-level sequence editing before production starts, without add/remove capability, while preserving pane-before-unit and lamination-before-insulation dependencies. Displayed generated workflows and pane/unit tasks in order details. Added an explicit administrator-only Edit workflow mode; reordering controls and Save appear only after editing begins and changes are made, with Cancel to discard.
- Tests or checks run: API build and 44 API tests passed; web production build passed, including after the edit-mode follow-up; Prisma schema validation and all nine local migrations passed. A live local API/database check verified release generation for a laminated-insulated order, pane/unit task targeting, side-specific paint labels, unchanged order snapshots after editing the global Cutting default, valid order-specific reordering, rejection of add/remove and dependency-breaking sequences, and locking after a task is marked started. Temporary account, customer, catalogs, order, and tasks were removed, and the default step was restored. `git diff --check` passed.
- User decisions: The user chose an explicit paint-treatment flag so painting tasks can be distinguished without name matching, and confirmed that paint task details should identify the selected surface. The user also chose to preserve pane-before-unit and lamination-before-insulation dependencies during order-specific reordering.
- User verification: Pending.
- Follow-up:
  - Review generated checklist display, painting-side details, and pre-production reordering in the browser.
  - Issue #27 should set a task’s `startedAt` when its first production scan is recorded so checklist reordering locks at production start.
  - Commit, push, and open a PR when requested.
- Related Work:
  - Issue: #26 — Automatically create checklists (Production Workflow milestone)
  - Branch: `feature/issue-26-automatically-create-checklists`
  - Migration: `20261204004407_automatically_create_checklists`
  - Commit or tag: None
  - Pull request: None

## Issue #024 — Record Scans and Handoffs (GitHub #27)

- Date: 2026-12-04
- Agent: GitHub Copilot
- Work completed: Added persisted production task statuses and append-only scan history with staff-name snapshots, scanned identifiers, actions, and timestamps. Added authenticated lookup and scan APIs, department-based update permissions, and sequential handoffs. The previous department can optionally stage the next task after all prior applicable work is Ready; the receiving department then confirms Received before continuing work. The previous receive-first flow remains available. The first scan sets `startedAt`, locking checklist reordering. Added a production scanning workspace and authenticated Server-Sent Events (SSE) that notify connected clients by order ID so they can reload authoritative tracking data; reconnects also refresh loaded views. Added migrations `20261204014217_record_production_scans` and `20261204020534_add_outgoing_handoff_staging`.
- Tests or checks run: All 54 API tests passed; API and web production builds passed. Temporary live API/database integration checks verified authenticated lookup, available actions, staff attribution, status persistence, first-scan `startedAt`, department restrictions, sender-side staging, receiving confirmation, checklist reorder locking, and one scan notifying two separately authenticated SSE clients. Temporary database records and accounts were removed. Prisma schema validation passed, all 11 migrations are applied, and `git diff --check` passed. The local browser app loaded successfully; signed-in browser UI testing remains pending.
- User decisions: The user chose to include SSE for live updates across signed-in tabs/accounts. Scans use existing pane or unit identifiers. The previous department may stage work at the next department after finishing; the receiving department confirms receipt when ready to work.
- User verification: The user confirmed they are satisfied with issue #27 and ready to open a PR.
- Follow-up:
  - Open a PR for the pushed branch and close issue #27.
  - Signed-in browser UI testing remains available as an additional verification.
- Related Work:
  - Issue: #27 — Record scans and handoffs (Production Workflow milestone)
  - Branch: `feature/issue-27-record-scans-and-handoffs`
  - Migrations: `20261204014217_record_production_scans`, `20261204020534_add_outgoing_handoff_staging`
  - Commit: `5ec985e`
  - Pull request: Pending user creation

  ## Issue #025 — Audited Checklist Changes (GitHub #28)

  - Date: 2026-12-06
  - Agent: GitHub Copilot
  - Work completed: Added checklist content editing for Administrators and Supervisors. Managers can update pending task details, change a workflow step's department, and add or remove tasks with a required reason. Existing Administrator-only workflow reordering remains locked after production starts and now also requires a reason. Every edit records the actor ID/name snapshot, timestamp, reason, action, target, and before/after snapshots; scan status events remain separate. Tasks with production activity cannot be edited or removed, and a step's department cannot change once any task in that step has started. Added a collapsed order-list summary of the existing line-item glass description.
  - Tests or checks run: All 59 API tests passed; API and web production builds passed; Prisma schema validation passed; both additive migrations (`20261206104846_checklist_content_audit` and `20261206112200_audit_checklist_reordering`) were applied locally and Prisma reports 13 migrations up to date; `git diff --check` passed. Authenticated browser click-through testing remains pending.
  - User verification: Pending.
  - Follow-up:
    - Review checklist edit controls and the collapsed glass-description summary in the browser.
    - Commit, push, and open a PR when requested.
  - Related Work:
    - Issue: #28 — Allow authorized checklist changes with reasons and audit history
    - Branch: `feature/issue-28-edit-checklists`
    - Migrations: `20261206104846_checklist_content_audit`, `20261206112200_audit_checklist_reordering`
    - Commit or tag: None
    - Pull request: None

## Issue #026 — Heat-Treatment Workflow Alternatives

- Date: 2026-12-06
- Agent: GitHub Copilot
- Work completed: Added a treatment applicability setting for pane-level production steps. Tempering and Heat Strength can now be configured as alternatives: each task is assigned only to the matching pane treatment, and mixed-treatment orders receive both named steps. Generic Heat Treatment steps continue to handle treatments that do not have a dedicated step. Updated Production Setup to edit this applicability and added migration `20261206120000_heat_treatment_step_alternatives`, which classified the existing custom “Tempering” and standard “Heat Strength” steps.
- User decision: When every treated pane has the same treatment, show only that treatment's step with one task per applicable pane. When panes have different treatments, show separate Tempering and Heat Strength steps, each containing only matching panes. The two steps may use the same department.
- Tests or checks run: All 61 API tests passed; API and web production builds passed; Prisma validation passed; migration `20261206120000_heat_treatment_step_alternatives` was applied locally and Prisma reports 14 migrations up to date; a read-only database check confirmed the existing Tempering step is marked `TEMPERED` and Heat Strength is marked `HEAT_STRENGTHENED`; `git diff --check` passed.
- User verification: Pending.
- Follow-up:
  - Verify future checklists with all-tempered, all-heat-strengthened, and mixed-treatment orders.
  - Existing released order checklists remain unchanged because workflow snapshots are preserved.
- Related Work:
  - Branch: `feature/issue-28-edit-checklists`
  - Migration: `20261206120000_heat_treatment_step_alternatives`
  - Commit or tag: None
  - Pull request: None

### Issue #28 UI follow-up — Full-width Orders register

- Date: 2026-12-06
- Work completed: Made the Orders register span the workspace width for Administrators, Supervisors, and Production Staff. The Administrator-only Create an order and Add a customer forms are collapsed, expandable panels below the register. Selecting a saved customer to edit automatically expands the customer form.
- Tests or checks run: Web production build and `git diff --check` passed.
- User verification: Pending.

## Issue #027 — Department Queues (GitHub #29)

- Date: 2026-12-06
- Agent: GitHub Copilot
- Work completed: Added an authenticated department queue API and workspace. Queues reuse production scan eligibility rules, show Production Staff only their assigned departments, and show all departments to Administrators and Supervisors. Queue items include order, glass description, physical identifier, step, status, due date, and weekday-based delay details. Staged and in-progress work is marked late only after its configured target is exceeded; each scan resets the delay clock. Orders past their due calendar date are also flagged and sorted ahead of other work, with the oldest due orders first; department summaries count unique late orders. Added clipboard buttons beside queue barcodes. The workspace refreshes on scan events, SSE reconnection, manual requests, and every 60 seconds. Adjusted spacing to prevent queue guidance and production-scan task guidance from overlapping, and moved the queue date into the page title.
- Tests or checks run: All 66 API tests passed; API and web production builds passed; `git diff --check` passed. Web production builds and whitespace checks also passed after the UI follow-ups. Live role-based browser and database integration checks remain pending.
- User verification: Pending.
- Follow-up:
  - Verify assigned-department visibility, available work, and late-work display with signed-in test accounts and production data.
  - Commit, push, and open a PR when requested.
- Related Work:
  - Issue: #29 — Show departments queues and delays (Production Workflow milestone)
  - Branch: `feature/issue-29-department-queues`
  - Migration: None
  - Commit or tag: None
  - Pull request: None

## Issue #028 — Overall Production Readiness (GitHub #30)

- Date: 2026-12-06
- Agent: GitHub Copilot
- Work completed: Added a derived production-readiness summary to order API responses and the order register. An order is marked Ready to ship only when it is released, has a generated checklist, and every pane/unit production task is READY. Incomplete work shows completed/total task counts; unreleased, cancelled, and released orders with no checklist are clearly distinguished. Readiness refreshes after production scans, SSE reconnection, and checklist task additions/removals.
- User decision: Production readiness is complete before packing begins; packing/shipping remains outside issue #30.
- Tests or checks run: All 69 API tests passed; API and web production builds passed; `git diff --check` passed. A read-only local database query verified the checklist aggregation and serialized readiness output.
- User verification: Pending.
- Follow-up:
  - Verify readiness badges and live updates with signed-in users and completed/incomplete checklists.
  - Commit, push, and open a PR when requested.
- Related Work:
  - Issue: #30 — Show overall readiness (Production Workflow milestone)
  - Branch: `feature/issue-30-overall-readiness`
  - Migration: None
  - Commit or tag: None
  - Pull request: None
