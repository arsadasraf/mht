/**
 * Shared helpers to ensure Customer Code and Customer / Company Name
 * are always displayed together consistently across all ERP modules.
 */

export function formatCustomerLabel(
  customerCode?: string | null,
  companyName?: string | null,
  fallback = '—'
): string {
  const code = String(customerCode || '').trim();
  const name = String(companyName || '').trim();
  if (code && name) return `${code} — ${name}`;
  if (name) return name;
  if (code) return code;
  return fallback;
}

export function normalizeCustomerPrefix(rawPrefix?: string | null, includeYear = false): string {
  const clean = String(rawPrefix || 'CUST')
    .trim()
    .toUpperCase()
    .replace(/-+$/, '');
  const base = clean || 'CUST';
  return includeYear ? `${base}-${new Date().getFullYear()}-` : `${base}-`;
}

export function computeNextCustomerCode(
  existingCodes: Array<string | null | undefined>,
  rawPrefix?: string | null,
  startSeq?: number | null,
  options?: { includeYear?: boolean; padLength?: number }
): string {
  const includeYear = Boolean(options?.includeYear);
  const padLength = Math.max(1, Number(options?.padLength) || 4);
  const prefix = normalizeCustomerPrefix(rawPrefix, includeYear);
  const start = Math.max(1, Number(startSeq) || 1);
  const existingSet = new Set(
    existingCodes
      .map((c) => String(c || '').trim().toUpperCase())
      .filter(Boolean)
  );

  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped}(\\d+)$`, 'i');

  let maxSeq = start - 1;
  Array.from(existingSet).forEach((code) => {
    const match = code.match(regex);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
    }
  });

  let nextNum = Math.max(start, maxSeq + 1);
  let candidate = `${prefix}${String(nextNum).padStart(padLength, '0')}`;
  while (existingSet.has(candidate)) {
    nextNum += 1;
    candidate = `${prefix}${String(nextNum).padStart(padLength, '0')}`;
  }
  return candidate;
}
