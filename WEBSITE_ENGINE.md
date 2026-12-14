# Multi-Tenant Gym Website Engine (`WEBSITE_ENGINE.md`)

One engine serves **50+ / 500+ gym websites** from the existing database & backend.

## Architecture
- **Public Routes (SSR/ISR)**: `apps/web/src/app/site/[slug]/` (`page.tsx`, `machines/page.tsx`, `gallery/page.tsx`, `about/page.tsx`, `contact/page.tsx`, `sitemap.ts`, `robots.ts`, `not-found.tsx`, `loading.tsx`).
- **Custom Domain Middleware**: `apps/web/src/middleware.ts` maps custom `host` headers via `GET /api/public/resolve-host?host=...` and rewrites to `/site/[slug]/*`.
- **Public API (No Auth, Cached, DTO-Whitelisted)**: `apps/api/src/routes/public-site.routes.ts` (`GET /api/public/gym/:slug`, `POST /api/public/gym/:slug/enquiry` with Zod validation, HTML sanitization, honeypot `_hp`, and 5/hour IP rate limit).
- **Builder API (Tenant-Scoped)**: `apps/api/src/routes/website.routes.ts` (`/api/website/config`, `/draft`, `/publish`, `/revert`, `/verify-domain`, `/machines/*`).
- **Website Builder UI**: `apps/web/src/app/website-builder/page.tsx` (split-screen Wix-lite editor + live Desktop/Tablet/Mobile preview).
- **Super Admin Control**: `websiteBuilder` feature flag in `apps/api/src/lib/superadmin-store.ts` and `GET /api/superadmin/websites`.

## How to Add a New Template (#9, #30, #50...)
1. Create a folder `apps/web/src/templates/<your-template-id>/YourTemplate.tsx` implementing `TemplateProps` (`home`, `machines`, `gallery`, `about`, `contact`) using only CSS variables (`--site-primary`, `--site-accent`, `--site-bg`, `--site-text`, `--site-muted`, `--site-radius`, `--site-font-heading`, `--site-font-body`).
2. Import and add one entry object in `apps/web/src/templates/registry.ts` (`TEMPLATE_REGISTRY`). No other files need changes.

## Environment Variables
- `NEXT_PUBLIC_API_URL`: Backend API URL for SSR & middleware (default `http://127.0.0.1:4000/api`).
- `NEXT_PUBLIC_SITE_URL`: Canonical base URL for sitemaps.
- `NEXT_PUBLIC_PLATFORM_DOMAIN`: Main SaaS hostname (excluded from custom-domain rewrite).

## Manual Demo Seed
```powershell
cd e:\gym\apps\api
npm run seed:websites
```

## Manual QA Checklist
1. Open `/website-builder` as a Gym Owner -> switch templates, edit Hero/Machines/Gallery/About/Timings, check Live Preview in Desktop/Tablet/Mobile.
2. Click **Publish**, copy `/site/<slug>`, and open all 5 pages (`/`, `/machines`, `/gallery`, `/about`, `/contact`).
3. Submit an enquiry on the public site and confirm it appears in the Gym Owner's **Enquiries** tab with `WEBSITE` source.
4. Disable `websiteBuilder` in Super Admin Feature Control -> confirm `/site/<slug>` shows **Coming Soon**.
