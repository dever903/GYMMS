# GYM OS

Multi-tenant Gym Management SaaS platform built with Node.js, Express, TypeScript, Prisma, PostgreSQL, and Next.js App Router.

## Documentation
- [System Architecture & Phase 1 API Contract](docs/ARCHITECTURE.md)
- [Implementation Roadmap (Phases 1–5)](docs/ROADMAP.md)

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   ```
   Update `DATABASE_URL` and JWT secrets in `.env`.

3. **Run database migrations and demo seed**
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```

4. **Start development servers**
   ```bash
   npm run dev
   ```
   - API: `http://localhost:4000`
   - Web: `http://localhost:3000`

5. **Run checks**
   ```bash
   npm run typecheck
   npm run test
   npm run build
   ```

## Safe Update Checklist

Follow these steps whenever updating code or deploying changes — pushing or changing code never touches live data:

1. **Manual backup**: Run `npm run backup --workspace=apps/api` (or click **Create backup now** in **Settings**). Daily read-only backups are also stored in `/backups` with a 10-day FIFO rolling loop.
2. **Pull / change code**: Pull or apply code updates (`git pull`). Never overwrite `.env` or `docker-compose.yml` volumes.
3. **Run migration manually (dry-run first)**: Run `npm run migrate --workspace=apps/api`. It creates a mandatory pre-migration backup, previews pending migrations, and waits for `YES` confirmation before applying additive changes.
4. **Restart**: Restart the API and Web processes. Startup only verifies DB connection and schema without auto-migrating or auto-seeding.
5. **Verify data**: Confirm existing members, payments, staff permissions, and settings are intact.

## Super Admin Bootstrap & Disaster Recovery Runbook

1. **Create Super Admin (one-time, empty super_admins only)**:
   - Set `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`, `SUPERADMIN_JWT_SECRET`, `GYM_CODE_ENCRYPTION_KEY`, and `GYM_CODE_HMAC_KEY` in `apps/api/.env`.
   - Run `npm run create-superadmin --workspace=apps/api`.
   - Sign in at `/superadmin`, set a permanent 12+ character password, and enable TOTP 2FA.
2. **Disaster Recovery**:
   - Provision a new PostgreSQL database and set `DATABASE_URL`.
   - Run `npm run migrate --workspace=apps/api` (creates backup + dry-run + `YES` confirmation).
   - Verify backup integrity: `npm run verify:backup --workspace=apps/api -- --file <backup.json>`.
   - Preview restore: `npm run restore:platform --workspace=apps/api -- --file <backup.json> --dry-run`.
