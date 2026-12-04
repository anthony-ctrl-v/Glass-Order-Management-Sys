# Glass Order Management System

## Project Purpose

This senior-design project will explore and build a web-based system for managing glass-manufacturing orders from intake through production and fulfillment.

## Problem Being Addressed

Glass-manufacturing orders can require many specifications, production steps, deadlines, and status updates. When this information is scattered across manual records or disconnected tools, it can be difficult to track order progress, communicate changes, and maintain an accurate view of work. This project aims to provide a centralized workflow for organizing that information.

## Core Features

- Customer and contact management
- Order entry with structured glass-unit specifications and measurements
- Editable glass-product, treatment, interlayer, and spacer catalogs
- Ordered pane specifications, optional Low-E surface orientation per pane, two treated surfaces per pane, and a distinct lamination or insulating-cavity selection for each pane gap
- Specification-generated pane and unit production checklists, with order-specific sequence adjustments before production starts
- Order status and production-stage tracking
- Scheduling and assignment of production work
- Searchable order history
- Notifications or status updates for relevant users
- Role-based access for system users
- Reports or dashboard views for operational status

Implementation is being delivered in four milestones. Milestone 1 covers customers, their default contact, orders, and order items. Milestone 2 adds editable glass specification catalogs and structured glass-unit specifications on order items. Milestone 3 (Physical Tracking) adds individual physical units and panes with identifiers generated when an OPEN order is released; released order contents are locked. Milestone 4 (Production Workflow) will add departments, checklists, scans, audits, and readiness.

## Technology Stack

- Frontend: React with TypeScript
- Backend: Node.js with Express and TypeScript
- Database: PostgreSQL
- Database toolkit: Prisma ORM and migrations
- API: RESTful HTTP API
- Version control: Git and GitHub

## Development Status

Milestones 1 (customers and orders), 2 (glass products and specifications), and 3 (Physical Tracking) are merged into `main`. Production Workflow issues #24–#30 are defined. Issues #24 (staff accounts and sign-in), #25 (departments and production steps), and #26 (automatically create checklists) are merged. Issue #27 (record scans and handoffs, including live updates via Server-Sent Events) is being implemented on `feature/issue-27-record-scans-and-handoffs`.

## Basic Local Setup

1. Clone the repository.
2. Install Node.js 20.19+ and PostgreSQL 16+.
3. Run `npm install`.
4. Create the development database role and database (Homebrew PostgreSQL on macOS):
   ```sh
   createuser --login glass_orders_app
   createdb --owner=glass_orders_app glass_orders
   createdb --owner=glass_orders_app glass_orders_shadow
   ```
   The shadow database is used by Prisma to safely check migrations. The Homebrew development cluster uses local trust authentication by default. Keep the server bound to localhost; use password authentication and a non-publicly accessible database for any shared or deployed environment.
5. Copy `apps/api/.env.example` to `apps/api/.env`.
6. Run `npm run db:migrate` to create the database tables.
7. Run `npm run staff:create-admin` once to create the first Administrator account. The command prompts for a username and display name, then asks for a password twice without echoing it. Any non-empty password up to 128 characters is accepted.
8. Run `npm run dev`, then open the frontend at <http://localhost:5173> and sign in.

The API runs at <http://localhost:3001>; Vite proxies `/api` requests to it during development.
Do not commit `.env` files or credentials.

All business APIs require an active staff session; health checks and authentication/session endpoints are public. Administrators can manage orders, customers, and glass catalogs. Administrators and Supervisors can create, disable, and reset non-Administrator staff accounts; only Administrators can create or manage Administrator accounts. Administrators and Supervisors can configure departments, production-step defaults, and the standard order of steps; newly created custom steps are included in future orders. When an order is released, its pane and unit tasks are generated from its glass specifications and snapshot the then-current step, department, and delay defaults. An order’s workflow may be reordered before production starts, but steps cannot be added or removed; pane work remains before unit assembly and lamination remains before insulation. Paint treatments are explicitly marked in the treatment catalog and generated tasks identify Side A or Side B. Production Staff can record scans only for departments assigned to them; Administrators and Supervisors can update tasks across departments. Each scan records the action, scanned identifier, staff-name snapshot, and timestamp. Once the previous applicable work is Ready, its department may optionally stage the item at the next department. The receiving department confirms Received before continuing work; it can also record Received directly without a sender-side staging action.

Authenticated Server-Sent Events (SSE) notify open sessions when a production scan is recorded. Notifications contain the affected order ID; clients fetch the authoritative updated tracking data from the API. This supports live refresh across tabs and accounts connected to the same API process. A multi-instance API deployment will need shared event pub/sub for notifications to reach clients connected to different instances. Audits, queues, and readiness are being delivered in the remaining milestone issues.
Staff can change their own password from the top-right account menu by confirming their current password. Changing it signs out their other active sessions. New staff accounts are created from the Staff directory when needed.

For current project activity and verification notes, see `AGENT-LOG.md`.
