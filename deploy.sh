#!/bin/bash
set -e

echo "==================================================================="
echo " Machine House (MH) ERP — Safe Production Deployment"
echo "==================================================================="

# 1. Automated PostgreSQL Backup Before Any Schema Change
BACKUP_DIR="./backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
POSTGRES_USER="${POSTGRES_USER:-postgres}"
POSTGRES_DB="${POSTGRES_DB:-mht_erp}"

mkdir -p "$BACKUP_DIR"

if docker ps --format '{{.Names}}' | grep -q "^mht-postgres$"; then
  BACKUP_FILE="$BACKUP_DIR/${POSTGRES_DB}_${TIMESTAMP}.sql"
  echo "[1/4] Backing up PostgreSQL database to $BACKUP_FILE ..."
  docker exec mht-postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > "$BACKUP_FILE"
  echo "      Backup saved ($(du -h "$BACKUP_FILE" | cut -f1))."
else
  echo "[1/4] mht-postgres is not running yet — skipping pre-deploy backup."
fi

# 2. Pull Latest Images (supports IMAGE_TAG=v1.0.2 ./deploy.sh)
echo "[2/4] Pulling Docker images (tag: ${IMAGE_TAG:-v1})..."
docker compose pull

# 3. Restart Services (mht-backend automatically syncs Prisma schema on boot)
echo "[3/4] Starting containers..."
docker compose up -d

# 4. Cleanup Old Dangling Images
echo "[4/4] Pruning dangling Docker images..."
docker image prune -f

echo "==================================================================="
echo " Deployment Complete! Check logs: docker logs -f mht-backend"
echo "==================================================================="
