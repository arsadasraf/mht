/**
 * Universal Smart Search Utility for Machine House (MH) ERP
 * - Case-insensitive
 * - Space-removed matching ("mht 2100" === "MHT2100")
 * - Separator-tolerant ("wo20261001" matches "WO-2026-1001", "rro42001" matches "RRO420-01")
 * - Multi-keyword AND matching ("tata 40" matches "EN8 Bright Round Bar 40mm • Tata Steel")
 */

const SEPARATORS_REGEX = /[\s\-_/.:,()]+/g;

export const normalizeCompact = (val?: string | number | null): string => {
  if (val === null || val === undefined) return '';
  return String(val).toLowerCase().replace(SEPARATORS_REGEX, '');
};

export const normalizeSpacesOnly = (val?: string | number | null): string => {
  if (val === null || val === undefined) return '';
  return String(val).toLowerCase().replace(/\s+/g, '');
};

/**
 * Returns true if `query` smart-matches across any combination of the provided `fields`.
 */
export function smartMatch(
  query: string,
  ...fields: Array<string | number | null | undefined>
): boolean {
  const rawQuery = (query || '').trim();
  if (!rawQuery) return true;

  const combinedRaw = fields
    .filter((f) => f !== null && f !== undefined && String(f).length > 0)
    .map((f) => String(f))
    .join(' ');

  if (!combinedRaw) return false;

  // 1. Direct space-removed match (case-insensitive)
  const compactQuerySpaces = normalizeSpacesOnly(rawQuery);
  const compactHaystackSpaces = normalizeSpacesOnly(combinedRaw);
  if (compactQuerySpaces && compactHaystackSpaces.includes(compactQuerySpaces)) {
    return true;
  }

  // 2. Separator-tolerant compact match (ignores spaces, -, _, /, ., :, ,)
  const compactQueryAll = normalizeCompact(rawQuery);
  const compactHaystackAll = normalizeCompact(combinedRaw);
  if (compactQueryAll && compactHaystackAll.includes(compactQueryAll)) {
    return true;
  }

  // 3. Multi-keyword AND match (each word/token must match anywhere in haystack)
  const tokens = rawQuery
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length > 1) {
    const lowerRaw = combinedRaw.toLowerCase();
    return tokens.every((tok) => {
      const compactTok = normalizeCompact(tok);
      return lowerRaw.includes(tok) || (compactTok.length > 0 && compactHaystackAll.includes(compactTok));
    });
  }

  return false;
}
