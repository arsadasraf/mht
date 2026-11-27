#!/bin/sh
set -e

echo "[MH-ERP] Checking PostgreSQL schema synchronization..."

if [ -d "./prisma/migrations" ] && [ "$(ls -A ./prisma/migrations 2>/dev/null)" ]; then
  echo "[MH-ERP] Applying pending Prisma migrations (prisma migrate deploy)..."
  npx prisma migrate deploy
else
  echo "[MH-ERP] No migrations folder detected — syncing schema safely (prisma db push --skip-generate)..."
  npx prisma db push --skip-generate
fi

echo "[MH-ERP] Schema sync complete. Starting Express API server..."
exec node server.js
