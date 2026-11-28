#!/bin/sh
set -e

echo "[MH-ERP] Checking PostgreSQL schema synchronization..."

# Idempotent pre-sync SQL for composite unique index on store_inventory_items(itemCode, revision)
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
