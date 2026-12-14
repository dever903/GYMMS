# GYM OS — Locked Stack & Product Decisions

This file is the single source of truth for all technology, architecture, and business-model decisions so there is zero confusion across phases.

## 1. Core Tech Stack
- **Frontend**: Next.js 14 (App Router), React, TypeScript, Tailwind CSS, Lucide Icons, Recharts.
- **Backend**: Node.js, Express.js, TypeScript, Zod validation, REST APIs.
- **Database & ORM**: PostgreSQL + Prisma ORM (`gym_id` tenant isolation on all tenant tables).
- **Auth & Security**: `scrypt` (`salt:hash`), JWT access + refresh-token family rotation, Email OTP, 7-role RBAC (`SUPER_ADMIN`, `GYM_OWNER`, `BRANCH_MANAGER`, `RECEPTIONIST`, `TRAINER`, `ACCOUNTANT`, `MEMBER`), Helmet, CORS, rate-limiting, `prisma.$transaction` for financial/membership ops.
- **Integrations (Env-Gated)**:
  - **Payments**: Razorpay (HMAC-SHA256 webhook verification; UPI AutoPay in Phase 4).
  - **Messaging**: Meta WhatsApp Business Cloud API (Phase 2; prepaid/wallet model).
  - **Storage**: Cloudinary / Cloudflare R2 (Phase 2+).
  - **Queues**: Redis + BullMQ (Phase 2+ scheduled reminders).
  - **Email**: SMTP / Brevo / Resend (logs OTP to console in dev when SMTP is unset).

## 2. SaaS Product & Plan Model (1 Codebase, 1 Database)
- **Plan 1 — `DASHBOARD_ONLY`**: Gym uses `app.<domain>` (Owner Dashboard, Members, Plans, QR Attendance, Billing, Member Portal). Public website disabled.
- **Plan 2 — `WEBSITE_AND_DASHBOARD`**: Everything in Plan 1 + Gym's own public website (`/g/[slug]` via host-based Next.js middleware for `<slug>.<domain>` or gym's custom domain).
- **Multi-Theme Website Engine (Planned)**: 4 distinct built-in themes (`Powerhouse`, `Studio`, `Club`, `Luxury`) + Website Settings (logo, accent color, hero, timings, section toggles), auto-synced with DB Plans, Trainers, and Lead CRM.

## 3. Hosting & Deployment Target
- **Target Scale**: 20–30+ local gyms (~1,500 members/gym, 30–40 concurrent/gym).
- **Production Hosting**: Single VPS (`4 vCPU, 8 GB RAM`) running Next.js + Express + PostgreSQL + Redis + Caddy (free auto-SSL for master domain & gym custom domains).
- **Pricing Strategy**: 1-Year Upfront or One-Time + Yearly AMC; WhatsApp messages always prepaid/wallet-based.

## 4. Local Test Mode Rule
- **Active Now (`apps/api/.env`)**: `NODE_ENV=development` and `DEV_IN_MEMORY_DB=true` (`apps/api/src/lib/dev-memory-db.ts`) for testing without PostgreSQL or external API keys.
- **Admin Test Credentials**: `pk@gmail.com` / `pk123` (`SUPER_ADMIN`), `owner@ironpulse.local` / `Demo@1234` (`GYM_OWNER`).
- **Production Rule**: `DEV_IN_MEMORY_DB` MUST NEVER run in `production`. When real keys/PostgreSQL are ready, set `DEV_IN_MEMORY_DB=false` and `NODE_ENV=production`, then run `npm run db:generate && npm run db:migrate && npm run db:seed`.
