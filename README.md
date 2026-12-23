# VendorVault

**Vendor Management & Procurement Platform**

VendorVault is a web application for organizing supplier records and managing purchase orders through a controlled approval workflow. It brings vendor details, purchasing records, and role-based access into one workspace, helping teams reduce scattered spreadsheets and keep procurement activity traceable.

> Built as a Software Developer Intern technical assessment project for Frigga Cloud Labs.

## Table of Contents

- [Features and Functionality](#features-and-functionality)
- [Technology Stack](#technology-stack)
- [Application Architecture](#application-architecture)
- [Project Structure](#project-structure)
- [Setup and Installation](#setup-and-installation)
- [Running the Application](#running-the-application)
- [Screenshots and Demo](#screenshots-and-demo)
- [AI Development Experience: Code0](#ai-development-experience-code0)
- [Specific Code0 Tasks](#specific-code0-tasks)
- [Testing](#testing)
- [Limitations and Future Improvements](#limitations-and-future-improvements)
- [Author and Repository](#author-and-repository)

## Features and Functionality

### Authentication and roles

- Sign in and sign out using a JWT stored in an HTTP-only cookie.
- CSRF protection for state-changing requests and trusted-origin checks for login.
- Role-based authorization is enforced by the API; the frontend also hides actions that the current role cannot use.
- Three application roles:

| Role | Capabilities |
| --- | --- |
| **Admin** | Manage users and roles, manage vendors and purchase orders, approve or reject submitted orders, and perform permitted workflow actions. |
| **Procurement Manager** | Create and manage vendors and purchase orders, submit orders, and cancel eligible orders they created. Approval and rejection are admin-only. |
| **Viewer** | Read vendor and purchase-order information; cannot perform write actions. |

### Vendor management

- Create, view, edit, search, sort, filter, and paginate vendor records.
- Soft-deactivate and reactivate vendors without deleting their history.
- Prevents new purchase orders from using inactive vendors.

### Purchase-order management

- Create and edit eligible draft or rejected orders with a vendor and multiple line items.
- View purchase-order details, vendor snapshot, totals, and append-only status history.
- Workflow actions: draft → submitted → approved or rejected; rejected orders can be reopened as drafts; approved orders can be marked ordered and then received; eligible orders can be cancelled.
- Uses explicit workflow actions and version checks rather than allowing arbitrary status changes.
- Calculates INR amounts on the server and stores monetary values in paise using integer arithmetic, with bounded inputs and deterministic half-up tax rounding.
- Generates yearly purchase-order numbers based on the order date's UTC year.
- Persists idempotency keys and normalized request hashes on the server, returning the same order for identical retries and rejecting conflicting payloads for a reused key.
- The browser also preserves the pending creation key and payload fingerprint in per-tab `sessionStorage` to recover an identical retry after a reload. Only the key and fingerprint are stored there.
- Vendor selection uses server-side search and pagination rather than loading the full vendor collection.

### Validation and error handling

- Validates request fields, dates, roles, line items, monetary bounds, filters, and workflow transitions.
- Uses centralized API error handling and consistent validation responses.
- Includes a health endpoint that reports application and database connectivity.

### Current implementation scope

Vendor and purchase-order management and admin user management are implemented. The dashboard currently displays placeholder metrics; invoice management and vendor performance are navigation placeholders and are not implemented modules.

## Technology Stack

Versions below are the dependency specifications in `client/package.json` and `server/package.json` (including their declared semver ranges).

| Area | Technologies |
| --- | --- |
| Frontend | React `^19.3.1`, Vite `^8.4.5`, React Router `^7.18.8` |
| Styling and icons | Tailwind CSS `^4.3.5`, `@tailwindcss/vite` `^4.3.5`, Lucide React `^1.94.0` |
| HTTP client | Axios `^1.22.0` |
| Backend | Node.js, Express `^5.3.0` |
| Database | MongoDB with Mongoose `^9.13.6` |
| Authentication and security | `jsonwebtoken` `^9.0.3`, `bcryptjs` `^3.0.3`, Helmet `^9.0.0`, CORS `^2.8.6`, `express-rate-limit` `^8.1.0`, `express-validator` `^7.3.2` |
| Configuration and logging | dotenv `^18.0.10`, Morgan `^1.12.1` |
| Tests | Node.js built-in test runner, Supertest `^7.1.4` |
| Development tools | Nodemon `^3.1.14`, ESLint `^10.17.0` |

## Application Architecture

VendorVault is a **modular monolith**: a React single-page application communicates with one Express REST API, and the API organizes business capabilities into feature modules. Mongoose models persist users, vendors, purchase orders, and yearly PO counters in MongoDB.

```mermaid
flowchart LR
    Browser[Browser]
    UI[React + Vite SPA<br/>Feature pages and auth state]
    APIClient[Axios API client<br/>HTTP-only cookie + CSRF header]
    API[Express REST API<br/>Helmet, CORS, logging, validation]
    Auth[Auth module<br/>JWT session and CSRF]
    Users[Users module<br/>Admin role management]
    Vendors[Vendor module<br/>Directory and status]
    Orders[Purchase-order module<br/>Calculations, idempotency, workflow]
    DB[(MongoDB<br/>Mongoose models)]

    Browser --> UI
    UI --> APIClient
    APIClient --> API
    API --> Auth
    API --> Users
    API --> Vendors
    API --> Orders
    Auth --> DB
    Users --> DB
    Vendors --> DB
    Orders --> DB
```

### API route groups

All API routes are under `/api/v1`.

| Route group | Purpose |
| --- | --- |
| `/health` | Health and MongoDB connectivity status. |
| `/auth` | Login, logout, and current-session lookup. |
| `/users` | Admin-only user creation, listing, profile updates, role changes, and activation status. |
| `/vendors` | Vendor listing and details; authorized create, edit, and status changes. |
| `/purchase-orders` | Searchable/paginated list and details, creation, eligible edits, and explicit workflow actions. |

## Project Structure

```text
VendorVault/
├── client/
│   ├── public/                     # Static assets
│   ├── src/
│   │   ├── app/                    # Shared application layout and placeholders
│   │   ├── auth/                   # Authentication state and protected routes
│   │   ├── features/
│   │   │   ├── auth/               # Login page
│   │   │   ├── dashboard/          # Dashboard page (placeholder metrics)
│   │   │   ├── purchaseOrders/     # PO list, form, details, retry key helper/tests
│   │   │   ├── users/              # Admin user management
│   │   │   └── vendors/            # Vendor list, form, and details
│   │   └── lib/                    # Shared Axios API client
│   ├── .env.example                # Vite API URL variable name/template
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/                 # Database and authentication configuration
│   │   ├── middleware/             # Authentication, authorization, CSRF, errors
│   │   ├── models/                 # Mongoose User, Vendor, PO, and counter models
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── vendors/
│   │   │   └── purchaseOrders/
│   │   ├── routes/                 # Shared routes such as health
│   │   ├── scripts/                # One-time administrator bootstrap
│   │   ├── app.js                  # Express application and middleware mounting
│   │   └── server.js               # Configuration, DB connection, and listener
│   ├── tests/                      # Auth, user, vendor, and PO integration tests
│   ├── .env.example                # Server configuration variable names/template
│   ├── .env.test.example           # Test database variable names/template
│   └── package.json
└── README.md
```

Feature modules follow the same general backend separation: routes apply authentication, authorization, CSRF, and validation; controllers translate HTTP requests and responses; services implement business rules; models define persisted data.

## Setup and Installation

### Prerequisites

- Node.js and npm versions compatible with the Vite version in the client manifest.
- MongoDB configured as a **replica set**. Purchase-order creation and vendor deactivation coordinate through MongoDB transactions; a standalone MongoDB server does not support this transaction flow.
- Git.

### Clone and install dependencies

```powershell
git clone https://github.com/aryannnpatil/VendorVault.git
Set-Location VendorVault
npm --prefix .\server install
npm --prefix .\client install
```

### Configure environment

Create local `server/.env` and `client/.env` files using the variable names below. Supply private values on your machine; do not commit `.env` files or put secrets in source control.

> **Security note:** The server environment example contains placeholders only. Replace each placeholder in your local `server/.env` with private values before running the application. Never commit `.env` files or reuse example credentials.

#### Server variables (`server/.env.example`)

| Variable | Purpose |
| --- | --- |
| `PORT` | Express API port; the local default is `5000`. |
| `MONGODB_URI` | MongoDB connection string for the application database. Configure its target as a replica set for transaction-backed PO operations. |
| `CLIENT_ORIGIN` | Exact browser origin allowed by CORS and trusted-origin checks, e.g. the local Vite origin. |
| `JWT_ACCESS_SECRET` | Private signing secret; the application requires at least 32 characters. |
| `JWT_ACCESS_TTL_SECONDS` | JWT lifetime in seconds; must be an integer of at least 60. |
| `BOOTSTRAP_ADMIN_NAME` | Initial administrator name used only by the one-time bootstrap script. |
| `BOOTSTRAP_ADMIN_EMAIL` | Initial administrator email used only by the one-time bootstrap script. |
| `BOOTSTRAP_ADMIN_PASSWORD` | Initial administrator password used only by bootstrap; the script requires 12–128 characters and hashes it before storage. |

#### Client variable (`client/.env.example`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Base URL for the versioned API, e.g. `http://localhost:5000/api/v1`. |

#### Test variable (`server/.env.test.example`)

| Variable | Purpose |
| --- | --- |
| `MONGODB_TEST_URI` | Separate MongoDB test database used by backend integration tests. It must not identify the same database as `MONGODB_URI` and must support transactions. |

The test setup checks that the application and test database targets differ before connecting and clears test collections between test cases. Keep test data isolated from any database containing important records.

### Configure MongoDB

Start a MongoDB replica set locally or use a replica-set-enabled MongoDB deployment. Set `MONGODB_URI` to the application database on that replica set. Set `MONGODB_TEST_URI` to a different database on a transaction-capable replica set before running integration tests.

### Create the first administrator

Set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, and `MONGODB_URI` in your local `server/.env`. Protect that file and do not share or commit it. From the repository root, run the one-time script:

```powershell
node .\server\src\scripts\bootstrapAdmin.js
```

The script connects to the database selected by `MONGODB_URI`, creates the first active admin, and refuses to replace an existing administrator or create a user with an already-used email. Remove the bootstrap password from the local environment after successful setup.

## Running the Application

Start the backend in development mode:

```powershell
npm --prefix .\server run dev
```

Start the frontend in a second terminal:

```powershell
npm --prefix .\client run dev
```

Local addresses:

| Service | URL |
| --- | --- |
| Frontend | `http://localhost:5173` |
| API base | `http://localhost:5000/api/v1` |
| Health check | `http://localhost:5000/api/v1/health` |

The health endpoint returns the API status and database connection status. Once the bootstrap script reports successful creation, sign in at the frontend URL using the admin email and password configured locally for bootstrap.

## Screenshots and Demo
Landing Page
<img width="1912" height="912" alt="image" src="https://github.com/user-attachments/assets/9e9cb00c-2ad5-48b7-9cf9-fe37f6a1fd6e" />

Add a vendor
<img width="1900" height="900" alt="image" src="https://github.com/user-attachments/assets/a2b6205d-14de-4e48-9d2a-6df63c0d1aca" />

User Management
<img width="1917" height="958" alt="image" src="https://github.com/user-attachments/assets/b09442b5-a981-47ef-a49e-a76385c8ca83" />

Purchase orders
<img width="1917" height="911" alt="image" src="https://github.com/user-attachments/assets/6ec7588d-bb08-4121-8352-b4044a48a07a" />


## AI Development Experience: Code0

Code0 was used as an AI development assistant during project planning, implementation, debugging, test development, code review, and verification. Work was approached in phases rather than generating the full application in one step. Proposed plans and implementation changes were reviewed against the repository and the assessment scope; generated code was not accepted blindly.

Verification included backend integration tests, focused client tests, linting, production builds, and targeted checks of authentication, role enforcement, purchase-order validation, idempotency, and concurrent operations. Human review remained responsible for deciding scope and accepting changes.

## Specific Code0 Tasks

| Task | Work performed | Independent verification |
| --- | --- | --- |
| Project architecture and initial MERN foundation | Planned a modular-monolith layout and established the Vite/React client and Express/Mongoose server foundation, including environment-based configuration, shared middleware, and health reporting. | Inspected the actual app/server entry points and configuration; ran the health check during foundation setup. |
| Authentication, JWT sessions, CSRF protection, and RBAC | Implemented login/logout/session restoration, HTTP-only JWT cookie handling, CSRF and trusted-origin protections, role authorization, and admin user management. | Backend authentication and user-management integration tests exercise valid and invalid sessions, CSRF, and role restrictions. |
| Vendor management module | Implemented vendor records, validation, search, filters, pagination, editing, and soft status changes. | Vendor API integration tests cover validation, permissions, search/pagination, updates, and status behavior. |
| Purchase-order management and approval workflow | Implemented PO creation/list/detail/edit APIs and UI, line items, server-side INR totals, UTC-year numbering, status actions, audit history, and role checks. | Purchase-order integration tests cover calculations, validation, transitions, permissions, edit restrictions, and listing filters. |
| Automated testing, concurrency handling, idempotency, and debugging | Added retry identity handling, transaction coordination for vendor status and PO creation, and targeted regression tests; iterated on failures rather than suppressing them. | Concurrent retry and vendor-deactivation tests run in the backend suite; client tests cover persisted retry-key behavior. Final test, lint, and build results are reported below. |

## Testing

The following commands were run against the current working tree while preparing this README:

```powershell
npm --prefix .\server test
npm --prefix .\client test
npm --prefix .\client run lint
npm --prefix .\client run build
```

| Check | Result |
| --- | --- |
| Backend tests (`node --test --test-concurrency=1`) | Passed: 33 tests, 8 suites |
| Client tests (Node built-in test runner) | Passed: 5 tests |
| Client lint (ESLint) | Passed |
| Client production build (Vite) | Passed |

Backend integration tests require both an application database URI and an isolated test database URI; both need MongoDB transaction support.

## Limitations and Future Improvements

- Dashboard metrics are currently placeholders and are not connected to live analytics.
- Invoice management and vendor-performance pages are placeholders; invoice and payment workflows are not implemented.
- The application has no hosted demo deployment or committed product screenshots.
- Add browser-level end-to-end coverage for the full login, vendor, and PO flows.
- Future improvements could include dashboard analytics, invoice handling, vendor performance metrics, and deployment automation, subject to the project scope.

## Author and Repository

- **Author:** Developed as an individual software developer internship assessment project.
- **Repository:** [aryannnpatil/VendorVault](https://github.com/aryannnpatil/VendorVault) (verified from the configured Git remote).
