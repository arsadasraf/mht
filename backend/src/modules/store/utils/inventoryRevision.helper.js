export const normalizeRevision = (rev) => {
  const cleaned = String(rev || '').trim();
  return cleaned || 'Rev 1.0';
};

export const normalizeItemCode = (code) => String(code || '').trim().toUpperCase();

export const buildInventoryKey = (itemCode, revision) => {
  return `${normalizeItemCode(itemCode)}__${normalizeRevision(revision).toUpperCase()}`;
};

/**
 * Revision-aware InventoryItem lookup:
 * - If `revision` is explicitly provided, tries exact `(itemCode, revision)` match first.
 * - If `revision` is NOT provided (legacy callers), falls back to first matching `itemCode`.
 */
export const findInventoryItem = async (db, itemCode, revision = null) => {
  const cleanCode = normalizeItemCode(itemCode);
  if (!cleanCode) return null;

  if (revision !== null && revision !== undefined && String(revision).trim() !== '') {
    const cleanRev = normalizeRevision(revision);
    const exact = await db.inventoryItem.findUnique({
      where: {
        itemCode_revision: {
          itemCode: cleanCode,
          revision: cleanRev
        }
      }
    });
    if (exact) return exact;

    // Case-insensitive revision match fallback (e.g. "REV 1.0" vs "Rev 1.0")
    const ciMatch = await db.inventoryItem.findFirst({
      where: {
        itemCode: cleanCode,
        revision: { equals: cleanRev, mode: 'insensitive' }
      }
    });
    return ciMatch;
  }

  return db.inventoryItem.findFirst({
    where: { itemCode: cleanCode },
    orderBy: { updatedAt: 'desc' }
  });
};
