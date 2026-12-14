# GYM OS — Implementation Roadmap (Phases 1–5)

Status Legend:
- **Implemented (Phase 1)**: Built and verified in this repository.
- **Scaffolded / Credential-Gated**: Code/interface present; requires external API keys (SMTP, Razorpay, WhatsApp, Cloudinary, Redis) to activate in production.
- **Pending**: Planned for upcoming phases.

---

## Phase 1: Core Multi-Tenant Platform & Gym Operations (Current)
- **Database & Tenant Isolation**: PostgreSQL + Prisma schema (`Gym`, `Branch`, `User`, `RefreshToken`, `EmailOtp`, `AuditLog`, `Member`, `MembershipPlan`, `MemberMembership`, `Attendance`, `Invoice`, `Payment`) with strict `gym_id` scoping and B-tree indexes. — **Implemented**
- **Auth & RBAC**: Scrypt password hashing, JWT access + refresh-token rotation with reuse detection, Email OTP verification (console fallback in dev, SMTP-ready), 7-role RBAC matrix. — **Implemented**
- **Gym Owner Analytics Dashboard**: Real DB aggregates, date range filters (`today`, `yesterday`, `7d`, `30d`, `this_month`, `last_month`, `custom`), Recharts revenue & attendance series, expiring memberships, pending dues. — **Implemented**
- **Member CRM**: Search/filter/sort/pagination, CSV export, soft archive + audit log, 10-tab member profile UI, freeze/unfreeze/extend/renew/transfer membership operations. — **Implemented**
- **Membership Plans**: Monthly, quarterly, half-yearly, annual, PT, group, day pass, session-based, custom plans. — **Implemented**
- **Attendance**: QR token check-in, manual reception check-in, check-out, duplicate check-in prevention, expired/frozen membership rejection. — **Implemented**
- **Billing & GST**: Invoices with GST calculation, Cash/UPI/Card/Bank/Online payments, partial & advance payments, pending dues, refunds. — **Implemented**
- **Razorpay Checkout & Webhook**: Order creation & HMAC-SHA256 webhook signature verification. — **Scaffolded / Credential-Gated** (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`)

## Phase 2: Trainer Operations, Member Self-Service & Automation
- **Workout & Diet Plan Builder**: Assignable templates, exercise library, macro targets (tabs scaffolded in Member Profile). — **Pending**
- **Progress Tracking & Body Measurements**: Weight, body fat %, progress photos via Cloudinary. — **Pending** (`CLOUDINARY_*`)
- **Automated Reminders (BullMQ + Redis)**: Expiry alerts (`T-7`, `T-3`, `T-0`), payment receipts, birthday wishes via Email & WhatsApp Cloud API. — **Pending** (`REDIS_URL`, `WHATSAPP_*`)

## Phase 3: Hardware & Multi-Branch Scale
- **Biometric / RFID / Turnstile Integration**: Webhook & local bridge agent for ZKTeco / eSSL devices. — **Pending**
- **Cross-Branch Roaming & Inter-Branch Settlement**: Revenue attribution when a member checks in at another branch. — **Pending**
- **Staff Attendance & Trainer Commission Payroll**: Shift tracking and PT session payout calculation. — **Pending**

## Phase 4: SaaS Billing & Super Admin Platform
- **GYM OS SaaS Subscriptions**: Plan tiers for gym tenants, trial management, automated tenant suspension on non-payment. — **Pending**
- **Super Admin Analytics**: MRR, churn, tenant health, impersonation audit trail. — **Shell Implemented / Metrics Pending**

## Phase 5: Mobile Apps & White-Label
- **Member Mobile App (React Native / PWA)**: Offline QR pass, workout logging, class booking. — **Pending**
- **Custom Domain & White-Label Branding**: Per-tenant logos, colors, and custom receipt templates. — **Pending**
