# Customer Register System Backend

Role-based REST API built with **Node.js**, **Express**, **MongoDB (Mongoose)**, **JWT**, and **Swagger UI**.

## Roles & Access Rules

1. **Admin (`admin`)**
   - Registers via `POST /api/auth/register` and logs in via `POST /api/auth/login`.
   - Full CRUD on Admins (`/api/admins`).
   - Full CRUD on Employees (`/api/employees`).
   - Can add, view, filter, update, and delete **all** Customer entries across all employees (`/api/customers`).
   - Can view customer statistics grouped by status and employee (`/api/customers/stats`).

2. **Employee (`employee`)**
   - Created by an Admin via `POST /api/employees`.
   - Logs in via `POST /api/auth/login`.
   - Can add Customer entries via `POST /api/customers`.
   - Can view, update, and delete **only their own** Customer entries.

## Setup & Run

```bash
npm install
npm start
# or for auto-reload:
npm run dev
```

- **Server URL:** `http://localhost:5000`
- **Swagger UI:** `http://localhost:5000/api-docs`
- **OpenAPI JSON:** `http://localhost:5000/api-docs.json`
- **Health Check:** `http://localhost:5000/health`
