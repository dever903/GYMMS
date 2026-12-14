# GYM OS — System Architecture & Phase 1 API Contract

## 1. Multi-Tenant Isolation Model

GYM OS is a **shared-database, shared-schema multi-tenant SaaS** platform powered by PostgreSQL and Prisma.

### Hard Isolation Rules
1. Every business table (`branches`, `members`, `membership_plans`, `member_memberships`, `attendances`, `invoices`, `payments`) has a non-nullable `gym_id` (`gymId` in Prisma) foreign key with B-tree indexes.
2. **JWT-Derived Tenant Context**: `requireAuth` verifies the JWT access token and attaches `req.user = { userId, gymId, branchId, role }`. `requireTenant` rejects any request where `gymId` is missing (except `SUPER_ADMIN` on `/api/dashboard/admin` or `/api/admin/*`).
3. **Never Trust Client `gymId`**: Route handlers MUST NOT read `gymId` from `req.body`, `req.query`, or `req.params` for tenant users. Every Prisma `findMany`, `findFirst`, `update`, and `delete` MUST include `gymId: req.user.gymId` in the `where` clause.
4. **Branch Scoping**: When `req.user.branchId` is set for branch-locked staff (`BRANCH_MANAGER`, `RECEPTIONIST`, `TRAINER`), queries default to `branchId: req.user.branchId` unless the user is `GYM_OWNER` or `ACCOUNTANT` (who can view all branches of their `gymId` and filter by `branchId`).

---

## 2. 7-Role RBAC Matrix

| Capability | SUPER_ADMIN | GYM_OWNER | BRANCH_MANAGER | RECEPTIONIST | TRAINER | ACCOUNTANT | MEMBER |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Platform / Multi-Gym Overview | Yes | - | - | - | - | - | - |
| Gym & Branch Settings | - | Yes | Read | - | - | - | - |
| Owner Analytics Dashboard | - | Yes | Yes (branch) | - | - | Revenue | - |
| Staff Dashboard | - | Yes | Yes | Yes | Yes | Yes | - |
| Member Portal (`/portal`) | - | - | - | - | - | - | Yes (self) |
| Members: Read / Search | - | Yes | Yes | Yes | Yes | Read | Self |
| Members: Create / Edit | - | Yes | Yes | Yes | - | - | - |
| Members: Archive (Soft Delete) | - | Yes | Yes | - | - | - | - |
| Membership: Assign / Renew / Freeze / Extend / Transfer | - | Yes | Yes | Yes | - | - | - |
| Plans: Create / Edit / Deactivate | - | Yes | Yes | Read | Read | Read | Read |
| Attendance: QR / Manual Check-in & Out | - | Yes | Yes | Yes | Yes | - | Self QR view |
| Billing: Invoices & Record Payments | - | Yes | Yes | Yes | - | Yes | Self view |
| Billing: Refunds | - | Yes | - | - | - | Yes | - |

---

## 3. Authentication & Security Model

### Password Hashing
- Uses Node's built-in `crypto.scryptSync(password, salt, 64)` with a 16-byte random hex salt stored as `${salt}:${hash}`.
- Verified using `crypto.timingSafeEqual` to prevent timing attacks.

### JWT Access + Refresh Token Rotation
- **Access Token**: Signed HS256 JWT (`JWT_ACCESS_SECRET`), short-lived (`15m`), payload `{ sub, gymId, branchId, role }`.
- **Refresh Token**: Opaque random 48-byte hex token, stored as SHA-256 hash (`tokenHash`) in `refresh_tokens` with a `familyId`.
- **Rotation & Reuse Detection**: Calling `POST /api/auth/refresh` revokes the current token (`revokedAt`, `replacedByTokenId`) and issues a new token in the same `familyId`. If a previously revoked token is replayed, the entire `familyId` is revoked immediately.

### Email OTP Verification
- Registration creates `Gym` + main `Branch` + `GYM_OWNER` `User` (`isEmailVerified: false`) + `EmailOtp` record inside a Prisma `$transaction`.
- 6-digit numeric OTP is hashed with SHA-256 (`otpHash`), expires in `OTP_EXPIRES_MINUTES` (default 10m), max 5 verification attempts.
- When `SMTP_HOST` is not configured (e.g. local dev), the OTP is logged to the API server console so local verification works without external credentials.

### Financial & Membership Integrity
- All invoice generation, payment recording, refunds, and membership renewals/freezes/transfers run inside `prisma.$transaction`.
- Razorpay webhook (`POST /api/billing/razorpay/webhook`) verifies `x-razorpay-signature` using HMAC-SHA256 (`RAZORPAY_WEBHOOK_SECRET`) against the raw request body. Invoices are never marked paid from client-side callbacks alone.

---

## 4. Phase 1 REST API Contract

Base URL: `/api` (JSON request/response; standard error shape: `{ error: string, details?: unknown }`).

### Health
- `GET /api/health` -> `{ status: "ok", timestamp }`

### Auth (`/api/auth`)
- `POST /api/auth/register` — `{ gymName, fullName, email, password, phone? }` -> `201 { user, gym, branch, requiresOtpVerification: true }`
- `POST /api/auth/login` — `{ email, password }` -> `200 { accessToken, refreshToken, user }`
- `POST /api/auth/refresh` — `{ refreshToken }` -> `200 { accessToken, refreshToken }`
- `POST /api/auth/logout` — `{ refreshToken? }` -> `200 { success: true }`
- `GET /api/auth/me` (Auth) -> `200 { user, gym, branch, member? }`
- `POST /api/auth/verify-otp` — `{ email, otp }` -> `200 { verified: true }`
- `POST /api/auth/resend-otp` — `{ email }` -> `200 { sent: true }`

### Dashboard (`/api/dashboard`)
- `GET /api/dashboard/owner?range=30d&from=&to=&branchId=` (GYM_OWNER, BRANCH_MANAGER, ACCOUNTANT)
  - Returns: `{ kpis: { totalMembers, activeMembers, expiredMembers, expiringSoonMembers, todayAttendance, periodRevenue, monthlyRevenue, pendingPaymentsCount, pendingPaymentsAmount }, revenueSeries: [{ date, amount }], attendanceSeries: [{ date, count }], expiringSoonList, recentTransactions, recentRegistrations }`
- `GET /api/dashboard/admin` (SUPER_ADMIN) — platform gym count, total members, recent gyms.
- `GET /api/dashboard/staff` (Staff roles) — today's check-ins, active floor count, expiring soon count.
- `GET /api/dashboard/member` (MEMBER) — member profile, `qrToken`, active membership, recent attendance, recent invoices.

### Members (`/api/members`)
- `GET /api/members?search=&status=&branchId=&sortBy=&sortOrder=&page=1&limit=20` -> `{ data, meta: { total, page, limit, totalPages } }`
- `POST /api/members` — `{ fullName, phone, email?, branchId?, gender?, dateOfBirth?, address?, emergencyContactName?, emergencyContactPhone?, notes?, planId?, paymentMethod?, paidAmount? }` -> `201 { member, membership?, invoice? }`
- `GET /api/members/export` -> `text/csv` download
- `GET /api/members/:id` -> `200 { member, memberships, invoices, payments, attendances, auditLogs }`
- `PATCH /api/members/:id` -> `200 { member }`
- `DELETE /api/members/:id` — Soft archive (`status = ARCHIVED`, `archivedAt = now()`, writes `AuditLog`) -> `200 { member }`
- `POST /api/members/:id/memberships` — Assign or renew `{ planId, startDate?, discount?, paidAmount?, paymentMethod? }`
- `POST /api/members/:id/memberships/:membershipId/freeze` — Sets `status = FROZEN`, `frozenAt = now()`
- `POST /api/members/:id/memberships/:membershipId/unfreeze` — Calculates frozen days, extends `endDate`, increments `freezeDaysUsed`, sets `status = ACTIVE`
- `POST /api/members/:id/memberships/:membershipId/extend` — `{ extraDays, reason? }`
- `POST /api/members/:id/memberships/:membershipId/transfer` — `{ targetMemberId, reason? }`

### Plans (`/api/plans`)
- `GET /api/plans?includeInactive=false` -> `{ data }`
- `POST /api/plans` -> `201 { plan }`
- `PATCH /api/plans/:id` -> `200 { plan }`
- `DELETE /api/plans/:id` — Deactivates plan (`isActive = false`) -> `200 { plan }`

### Attendance (`/api/attendance`)
- `GET /api/attendance?date=&from=&to=&branchId=&memberId=&page=1&limit=50` -> `{ data, meta }`
- `POST /api/attendance/check-in` — `{ qrToken?, memberId?, method?: "QR"|"MANUAL", branchId?, notes? }`
  - Rejects invalid QR (`404`), archived/frozen/expired membership (`422`), or duplicate active check-in on the same day (`409`).
- `POST /api/attendance/check-out` — `{ attendanceId?, memberId? }` -> `200 { attendance }`

### Billing (`/api/billing`)
- `GET /api/billing/invoices?status=&memberId=&page=1&limit=20` -> `{ data, summary: { totalInvoiced, totalCollected, totalDue }, meta }`
- `POST /api/billing/invoices` — `{ memberId, membershipId?, subtotal, discount?, gstRate?, dueDate?, notes? }` -> `201 { invoice }`
- `GET /api/billing/invoices/:id` -> `200 { invoice }`
- `POST /api/billing/payments` — `{ invoiceId, amount, method, isAdvance?, referenceNumber?, notes? }` -> `201 { payment, invoice }`
- `POST /api/billing/payments/:id/refund` — `{ amount, reason? }` -> `200 { payment, invoice }`
- `POST /api/billing/razorpay/order` — `{ invoiceId }` (returns order scaffold if keys configured, or `501` clear config-gated status)
- `POST /api/billing/razorpay/webhook` — Raw-body HMAC-SHA256 verified webhook handler.

---

## 5. Modular Phase 2+ Architecture

- **Biometric / Access Hardware**: `AttendanceMethod.BIOMETRIC` is already in the schema. Phase 3 will add a `DeviceAdapter` interface (`ZKTeco`, `eSSL`, `RFID`) posting normalized check-in events to the same attendance validation pipeline.
- **WhatsApp Cloud API & BullMQ**: Scheduled renewal reminders (`T-7`, `T-3`, `T-0`) and payment receipts will enqueue jobs in Redis/BullMQ workers without blocking API request threads.
- **Cloudinary Media**: `Member.photoUrl` is ready for signed upload URLs in Phase 2.
