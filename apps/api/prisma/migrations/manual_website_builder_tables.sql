-- Manual additive migration for Part B Phase 1: Multi-Tenant Gym Website Engine
-- Review before running against PostgreSQL (never auto-run on startup).

ALTER TABLE "gyms"
  ADD COLUMN IF NOT EXISTS "custom_domain" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "gyms_custom_domain_key" ON "gyms"("custom_domain");

CREATE TABLE IF NOT EXISTS "gym_website_configs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "gym_id" TEXT NOT NULL UNIQUE,
  "template_id" TEXT NOT NULL DEFAULT 'dark-athletic',
  "custom_domain" TEXT UNIQUE,
  "theme" JSONB NOT NULL DEFAULT '{}',
  "pages" JSONB NOT NULL DEFAULT '{}',
  "home_sections" JSONB NOT NULL DEFAULT '[]',
  "hero" JSONB NOT NULL DEFAULT '{}',
  "about" JSONB NOT NULL DEFAULT '{}',
  "testimonials" JSONB NOT NULL DEFAULT '[]',
  "gallery_items" JSONB NOT NULL DEFAULT '[]',
  "timings" JSONB NOT NULL DEFAULT '[]',
  "social_links" JSONB NOT NULL DEFAULT '{}',
  "contact" JSONB NOT NULL DEFAULT '{}',
  "branding" JSONB NOT NULL DEFAULT '{}',
  "seo" JSONB NOT NULL DEFAULT '{}',
  "is_published" BOOLEAN NOT NULL DEFAULT FALSE,
  "draft_config" JSONB,
  "published_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "gym_machines" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "gym_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "muscle_group" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "image" TEXT,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "gym_machines_gym_id_sort_order_idx" ON "gym_machines"("gym_id", "sort_order");
