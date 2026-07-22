# ERP + CRM Operations Portal

A mini ERP/CRM system for managing customers, product inventory, and sales challans (delivery notes), built with a Node.js/Express/Prisma/PostgreSQL backend and a React/TypeScript frontend.

## Table of Contents
- [Architecture](#architecture)
- [Features](#features)
- [Project Structure](#project-structure)
- [Local Setup](#local-setup)
- [Running with Docker](#running-with-docker)
- [Deployment](#deployment)
- [API Reference](#api-reference)
- [Business Logic Notes](#business-logic-notes)
- [Assumptions & Trade-offs](#assumptions--trade-offs)
- [Test Accounts](#test-accounts)

## Architecture

```
┌─────────────────┐        REST/JSON + JWT        ┌──────────────────────┐        ┌────────────┐
│  React frontend  │ ─────────────────────────────▶ │  Express API server │ ─────▶ │ PostgreSQL │
│  (Vite, React    │ ◀───────────────────────────── │  (TypeScript,        │        │  (Prisma)  │
│   Router, Axios) │                                 │  Prisma ORM)         │        └────────────┘
└──────────────────┘                                 └──────────────────────┘
```

- **Backend**: Node.js + Express + TypeScript + Prisma ORM + PostgreSQL
- **Frontend**: React 18 + TypeScript + Vite + React Router + Axios
- **Auth**: JWT bearer tokens, 4 roles (`ADMIN`, `SALES`, `WAREHOUSE`, `ACCOUNTS`) enforced via middleware
- **Data integrity**: Stock changes and challan status transitions run inside Prisma `$transaction` blocks so partial writes can never happen

## Features

**Customer CRM**
- Create/list/update customers with type (Retail/Wholesale/Distributor) and lifecycle status (Lead/Active/Inactive)
- Search by name, mobile, email, or business name; filter by status/type; paginated
- Follow-up note history per customer

**Product & Inventory**
- Product catalog with SKU, category, unit price, current stock, minimum stock threshold, warehouse location
- Manual stock adjustments (IN/OUT) with a reason, fully audit-logged in `StockMovement`
- Low-stock filter/alert (`currentStock <= minStock`)

**Sales Challans (delivery notes)**
- Multi-line-item challans against a customer
- **Draft → Confirmed → Cancelled** lifecycle
- Confirming a challan validates stock availability for *every* line item first, then deducts stock atomically — if any single item is short, the whole confirmation fails and nothing is deducted
- Cancelling a **confirmed** challan automatically restores the deducted stock (with its own audit trail entries); cancelling a draft is a no-op on inventory
- Each challan line item stores a **snapshot** of product name/SKU/price at the time of the challan, so historical challans remain accurate even if the product is later renamed or repriced
- Auto-generated challan numbers (`CH-<year>-<sequence>`)

**Role-based access**
| Action | Admin | Sales | Warehouse | Accounts |
|---|---|---|---|---|
| View everything | ✅ | ✅ | ✅ | ✅ |
| Create/edit customers | ✅ | ✅ | ❌ | ❌ |
| Create/edit products | ✅ | ❌ | ✅ | ❌ |
| Adjust stock | ✅ | ❌ | ✅ | ❌ |
| Create/confirm/cancel challans | ✅ | ✅ (create/cancel) | ✅ (confirm only) | ❌ |

## Project Structure

```
erp-crm/
├── backend/
│   ├── prisma/schema.prisma       # Data model
│   ├── src/
│   │   ├── routes/                # auth, customer, product, challan routes
│   │   ├── middleware/            # auth (JWT + role guard), error handler, validation
│   │   ├── utils/                 # prisma client singleton, asyncHandler/ApiError
│   │   ├── prisma/seed.ts         # seeds 4 role users + sample customer/product
│   │   ├── app.ts                 # express app wiring
│   │   └── server.ts              # entrypoint
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/                 # Login, Dashboard, Customers, CustomerDetail, Products, Challans
│   │   ├── components/            # Layout, ProtectedRoute
│   │   ├── context/AuthContext.tsx
│   │   └── api/client.ts          # axios instance with JWT interceptor
│   └── .env.example
├── docker-compose.yml              # Postgres + backend for local one-command spin-up
├── postman_collection.json         # Full API collection with auto-token-capture
└── .github/workflows/ci.yml        # Type-check + build on push/PR
```

## Local Setup

### Prerequisites
- Node.js 20+
- PostgreSQL 14+ (local install, or use the Docker option below)

### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env: set DATABASE_URL to your local Postgres, and set a real JWT_SECRET

npm install
npx prisma generate
npx prisma migrate dev --name init   # creates tables
npm run seed                          # creates 4 role logins + sample data
npm run dev                           # starts on http://localhost:4000
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env   # VITE_API_BASE_URL=http://localhost:4000
npm install
npm run dev             # starts on http://localhost:5173
```

Open `http://localhost:5173` and log in with any seeded account (see [Test Accounts](#test-accounts)).

## Running with Docker

A one-command option that spins up Postgres + the backend API:

```bash
docker compose up --build
```

Then, in a separate terminal, run migrations/seed once against the containerized DB:
```bash
cd backend
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/erp_crm" npx prisma migrate deploy
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/erp_crm" npm run seed
```

Run the frontend separately with `npm run dev` inside `/frontend` (it's not containerized, to keep hot-reload fast during review).

## Deployment

This project has no hard dependency on any specific host. A simple free/low-cost path:

- **Database**: [Supabase](https://supabase.com) or [Neon](https://neon.tech) — create a Postgres project, copy the connection string into `DATABASE_URL` (append `?sslmode=require` if needed).
- **Backend**: [Render](https://render.com) or [Railway](https://railway.app) — deploy `backend/` as a Web Service, set `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN` as environment variables, build command `npm install && npx prisma generate && npm run build`, start command `npx prisma migrate deploy && npm start`.
- **Frontend**: [Vercel](https://vercel.com) or [Netlify](https://netlify.com) — deploy `frontend/`, set `VITE_API_BASE_URL` to your deployed backend URL.

## API Reference

Import `postman_collection.json` into Postman. It includes every endpoint below, and the Login request auto-captures the JWT into a collection variable so subsequent requests are pre-authenticated.

| Method | Endpoint | Roles | Description |
|---|---|---|---|
| POST | `/auth/login` | Public | Returns JWT + user object |
| GET | `/auth/me` | Any authenticated | Current user profile |
| GET | `/customers` | Any | List/search/filter customers (paginated) |
| GET | `/customers/:id` | Any | Customer detail incl. follow-ups & challans |
| POST | `/customers` | Admin, Sales | Create customer |
| PUT | `/customers/:id` | Admin, Sales | Update customer |
| POST | `/customers/:id/follow-ups` | Admin, Sales | Add a follow-up note |
| GET | `/products` | Any | List/search/filter products (paginated), `lowStock=true` filter |
| GET | `/products/:id` | Any | Product detail incl. stock movement history |
| POST | `/products` | Admin, Warehouse | Create product |
| PUT | `/products/:id` | Admin, Warehouse | Update product |
| POST | `/products/:id/stock-movements` | Admin, Warehouse | Manual stock IN/OUT adjustment |
| GET | `/challans` | Any | List/filter challans (paginated) |
| GET | `/challans/:id` | Any | Challan detail with line items |
| POST | `/challans` | Admin, Sales | Create draft challan |
| POST | `/challans/:id/confirm` | Admin, Sales, Warehouse | Confirm → deduct stock atomically |
| POST | `/challans/:id/cancel` | Admin, Sales | Cancel → restore stock if was confirmed |
| GET | `/health` | Public | Health check |

All non-auth, non-health endpoints require `Authorization: Bearer <token>`.

## Business Logic Notes

**Why snapshots on challan line items?**
`ChallanItem` stores `productNameSnapshot`, `skuSnapshot`, and `unitPriceSnapshot` in addition to the `productId` foreign key. This means a challan issued today always shows the price/name that was true *at the time*, even if the product catalog changes later — the same principle used on real invoices/delivery notes.

**Why validate all line items before deducting any stock?**
`POST /challans/:id/confirm` first loops through every item checking `currentStock >= quantity`. Only if every item passes does it proceed to the second loop that actually decrements stock and logs movements — and the whole thing runs inside one `prisma.$transaction`. This guarantees a challan is never partially fulfilled (e.g. 2 of 3 products deducted, then the third fails).

**Why does cancelling restore stock only conditionally?**
A `DRAFT` challan never touched inventory, so cancelling it has no stock effect. A `CONFIRMED` challan already deducted stock, so cancelling it must reverse that deduction — otherwise the goods would be "lost" from the books. Both paths log to `StockMovement` for a full audit trail either way.

## Assumptions & Trade-offs

- **Single warehouse/location field is a free-text string**, not a separate warehouse entity with per-location stock levels — a real multi-warehouse system would need a `Warehouse` model and stock split per location. Kept simple given scope.
- **No partial/backorder fulfillment** — a challan confirms fully or not at all; there's no "ship what's available, backorder the rest" flow.
- **No pricing/discount/tax engine** — `unitPriceSnapshot` is a flat number; GST/tax calculation, discounts, and invoicing/payment tracking are out of scope for this case study.
- **Challan numbering uses a simple count-based sequence** (`CH-<year>-<count+1>`), not a gap-proof database sequence — under high concurrency two challans created in the same millisecond could theoretically race. Acceptable for this scope; a production system would use a DB sequence or advisory lock.
- **Roles are coarse-grained** (4 fixed roles) rather than a granular permission system — matches the brief's stated roles.
- **No refresh tokens** — JWTs expire after 12h and require re-login; acceptable for an internal operations tool.
- **Frontend has no automated tests** — given the scope/time, testing effort went into backend business logic (transactional stock/challan handling) which is where correctness matters most; manual QA via the Postman collection covers the API surface.

## Test Accounts

Seeded by `npm run seed` (password for all: `Password123!`):

| Email | Role |
|---|---|
| admin@erp.test | ADMIN |
| sales@erp.test | SALES |
| warehouse@erp.test | WAREHOUSE |
| accounts@erp.test | ACCOUNTS |
