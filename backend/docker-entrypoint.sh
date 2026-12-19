#!/bin/sh
set -e

echo "[MH-ERP] Checking PostgreSQL schema synchronization..."

# Idempotent pre-sync SQL for composite unique indexes and additive columns on existing production tables
# Prevents prisma db push from halting on existing production rows without needing --accept-data-loss
npx prisma db execute --url "$DATABASE_URL" --stdin <<'SQL' || true
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'store_inventory_items'
  ) THEN
    ALTER TABLE "store_inventory_items" ADD COLUMN IF NOT EXISTS "revision" TEXT NOT NULL DEFAULT 'Rev 1.0';
    DROP INDEX IF EXISTS "store_inventory_items_itemCode_key";
    CREATE UNIQUE INDEX IF NOT EXISTS "store_inventory_items_itemCode_revision_key"
      ON "store_inventory_items" ("itemCode", "revision");
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'project_boms'
  ) THEN
    ALTER TABLE "project_boms" ADD COLUMN IF NOT EXISTS "discipline" TEXT NOT NULL DEFAULT 'MECHANICAL';
    DROP INDEX IF EXISTS "project_boms_projectId_key";
    CREATE UNIQUE INDEX IF NOT EXISTS "project_boms_projectId_discipline_key"
      ON "project_boms" ("projectId", "discipline");
    CREATE INDEX IF NOT EXISTS "project_boms_discipline_idx"
      ON "project_boms" ("discipline");
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'fg_item_masters'
  ) THEN
    ALTER TABLE "fg_item_masters" ADD COLUMN IF NOT EXISTS "discipline" TEXT NOT NULL DEFAULT 'MECHANICAL';
    ALTER TABLE "fg_item_masters" ADD COLUMN IF NOT EXISTS "series" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
    DROP INDEX IF EXISTS "fg_item_masters_name_revision_key";
    CREATE UNIQUE INDEX IF NOT EXISTS "fg_item_masters_name_revision_discipline_key"
      ON "fg_item_masters" ("name", "revision", "discipline");
    CREATE INDEX IF NOT EXISTS "fg_item_masters_discipline_idx"
      ON "fg_item_masters" ("discipline");
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'design_component_categories'
  ) THEN
    ALTER TABLE "design_component_categories" ADD COLUMN IF NOT EXISTS "discipline" TEXT NOT NULL DEFAULT 'MECHANICAL';
    DROP INDEX IF EXISTS "design_component_categories_name_key";
    CREATE UNIQUE INDEX IF NOT EXISTS "design_component_categories_name_discipline_key"
      ON "design_component_categories" ("name", "discipline");
    CREATE INDEX IF NOT EXISTS "design_component_categories_discipline_idx"
      ON "design_component_categories" ("discipline");
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'crm_leads'
  ) THEN
    ALTER TABLE "crm_leads" ADD COLUMN IF NOT EXISTS "zone" TEXT NOT NULL DEFAULT '';
    CREATE INDEX IF NOT EXISTS "crm_leads_zone_idx"
      ON "crm_leads" ("zone");
  END IF;
END $$;
SQL

if [ -d "./prisma/migrations" ] && [ "$(ls -A ./prisma/migrations 2>/dev/null)" ]; then
  echo "[MH-ERP] Applying pending Prisma migrations (prisma migrate deploy)..."
  npx prisma migrate deploy
else
  echo "[MH-ERP] No migrations folder detected — syncing schema safely (prisma db push --skip-generate)..."
  npx prisma db push --skip-generate
fi

echo "[MH-ERP] Schema sync complete. Starting Express API server..."
exec node server.js
