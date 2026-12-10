/**
 * Machine House (MH) ERP — Frontend Error Sanitizer (Defense-in-Depth)
 *
 * Ensures that even if a network fault, proxy HTML error page, or unexpected backend 500
 * occurs, ZERO database, Prisma, SQL, stack trace, or internal JS error strings are ever
 * displayed to end users.
 */

const TECHNICAL_PATTERNS =
  /(prisma|p20\d{2}|postgres|postgresql|sequelize|\bsql\b|select\s+.+\s+from|insert\s+into|update\s+.+\s+set|delete\s+from|relation\s+"|column\s+"|constraint\s+"|unique constraint|foreign key|null value in column|invalid input syntax|econnrefused|etimedout|enotfound|typeerror|referenceerror|syntaxerror|rangeerror|cannot read propert|is not a function|is not defined|undefined is not|unexpected token|failed to fetch|networkerror|load failed|abort|json\.parse|http:\/\/localhost|https?:\/\/127\.0\.0\.1|<!doctype|<html|node_modules|\.js:\d+|at\s+\w+\s+\()/i;

export const DEFAULT_FRIENDLY_ERROR =
  "We couldn't complete this action right now. Please try again.";

export const NETWORK_FRIENDLY_ERROR =
  "We couldn't reach the server. Please check your connection and try again.";

export const isSafeDisplayMessage = (msg: unknown): msg is string => {
  if (typeof msg !== 'string') return false;
  const trimmed = msg.trim();
  if (!trimmed || trimmed.length > 350) return false;
  if (trimmed.includes('\n')) return false;
  return !TECHNICAL_PATTERNS.test(trimmed);
};

/**
 * Extracts a safe, human-friendly message from any RTK Query error, fetch error, or JS Error.
 */
export const getSafeErrorMessage = (
  err: any,
  fallback: string = DEFAULT_FRIENDLY_ERROR
): string => {
  if (!err) return fallback;

  // Network / fetch / timeout errors
  const status = err?.status ?? err?.originalStatus;
  if (status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR') {
    return NETWORK_FRIENDLY_ERROR;
  }
  if (status === 'PARSING_ERROR') {
    return fallback;
  }

  const candidate =
    typeof err === 'string'
      ? err
      : err?.data?.message || err?.message || '';

  if (typeof status === 'number' && status >= 500) {
    // Only allow clean, non-technical server messages on 5xx
    return isSafeDisplayMessage(candidate) ? candidate.trim() : fallback;
  }

  if (isSafeDisplayMessage(candidate)) {
    return candidate.trim();
  }

  if (
    typeof candidate === 'string' &&
    /(failed to fetch|networkerror|load failed|econnrefused|timeout)/i.test(candidate)
  ) {
    return NETWORK_FRIENDLY_ERROR;
  }

  return fallback;
};
