/**
 * Machine House (MH) ERP — Server-Side RBAC & Module Governance Middleware
 * Enforces module-wise and route-level authorization while ensuring assigned tabs,
 * sibling sub-tabs, route aliases, and cross-module read-only dropdown lookups never
 * trigger false 403 errors.
 */

const MODULE_ALIAS_MAP = {
  '/quality': '/incoming-quality',
  '/incoming-quality': '/incoming-quality',
  '/production': '/production-trial',
  '/production-trial': '/production-trial'
};

/**
 * Normalizes a route path so legacy/alias module prefixes (e.g. /quality vs /incoming-quality)
 * and trailing slashes match consistently.
 */
const normalizeRoute = (raw = '') => {
  let clean = String(raw || '').trim().split('?')[0];
  if (!clean) return '/';
  if (!clean.startsWith('/')) clean = `/${clean}`;
  clean = clean.replace(/\/+$/, '') || '/';

  const parts = clean.split('/').filter(Boolean);
  if (parts.length > 0) {
    const modPrefix = `/${parts[0]}`;
    if (MODULE_ALIAS_MAP[modPrefix]) {
      parts[0] = MODULE_ALIAS_MAP[modPrefix].slice(1);
    }
  }
  return `/${parts.join('/')}`;
};

const getModuleRoot = (normalizedRoute) => {
  const parts = normalizedRoute.split('/').filter(Boolean);
  return parts.length > 0 ? `/${parts[0]}` : '/';
};

const getTabRoot = (normalizedRoute) => {
  const parts = normalizedRoute.split('/').filter(Boolean);
  if (parts.length >= 2) return `/${parts[0]}/${parts[1]}`;
  return parts.length === 1 ? `/${parts[0]}` : '/';
};

const getCombinedAllowedRoutes = (user) => {
  const raw = [
    ...(user?.role?.allowedRoutes || []),
    ...(user?.allowedRoutes || [])
  ];
  return Array.from(new Set(raw.filter(Boolean)));
};

const hasRootWildcard = (user, allowedRoutes) => {
  if (user?.isSuperAdmin || user?.role?.slug === 'super-admin') return true;
  return allowedRoutes.some((r) => r === '*' || r === '/*');
};

/**
 * Shared read-only (GET) reference endpoints used across modules for dropdowns,
 * customer/vendor codes, linked Work Orders, Master Items, and company letterheads.
 * Write methods (POST/PUT/PATCH/DELETE) are NEVER whitelisted here.
 */
const CROSS_MODULE_READ_PREFIXES = [
  '/project-setup/projects',
  '/project-setup/masters',
  '/crm/customers',
  '/crm/customer-pos',
  '/crm/deals',
  '/crm/masters',
  '/design/fg-items',
  '/design/bom',
  '/design/masters',
  '/design/drawings',
  '/electrical-design/fg-items',
  '/electrical-design/bom',
  '/electrical-design/masters',
  '/electrical-design/drawings',
  '/automation-design/fg-items',
  '/automation-design/bom',
  '/automation-design/masters',
  '/automation-design/drawings',
  '/purchase/vendors',
  '/purchase/orders',
  '/purchase/rfq',
  '/purchase/quotations',
  '/purchase/bills',
  '/store/inventory',
  '/store/grn',
  '/store/config',
  '/dispatch/masters',
  '/admin/users',
  '/admin/governance'
];

const isCrossModuleReadLookup = (req) => {
  if (String(req.method || '').toUpperCase() !== 'GET') return false;
  const fullPath = normalizeRoute((req.originalUrl || req.baseUrl || '').replace(/^\/api\/v1/, ''));
  return CROSS_MODULE_READ_PREFIXES.some(
    (prefix) => fullPath === prefix || fullPath.startsWith(`${prefix}/`)
  );
};

const isCrossModuleBomAck = (req) => {
  if (String(req.method || '').toUpperCase() !== 'POST') return false;
  const fullPath = normalizeRoute((req.originalUrl || req.baseUrl || '').replace(/^\/api\/v1/, ''));
  return /^\/(design|electrical-design|automation-design)\/bom\/project\/[^/]+\/revisions\/[^/]+\/acknowledge$/i.test(
    fullPath
  );
};

/**
 * Checks if requesting user has access to a specific module prefix (e.g. '/crm', '/design', '/admin')
 * or any tab/sub-tab within that module.
 */
export const requireModulePermission = (modulePrefix) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in to access this workspace.'
      });
    }

    const allowedRoutes = getCombinedAllowedRoutes(req.user);
    if (hasRootWildcard(req.user, allowedRoutes)) {
      return next();
    }

    // Allow shared read-only GET reference lookups & cross-module BOM revision acknowledgements
    if (allowedRoutes.length > 0 && (isCrossModuleReadLookup(req) || isCrossModuleBomAck(req))) {
      return next();
    }

    const normalizedModule = getModuleRoot(normalizeRoute(modulePrefix));

    const hasAccess = allowedRoutes.some((route) => {
      const norm = normalizeRoute(route);
      if (norm === '/*') return true;
      return getModuleRoot(norm) === normalizedModule;
    });

    if (!hasAccess) {
      const roleName = req.user.role?.name || 'Standard Personnel';
      return res.status(403).json({
        success: false,
        code: 'MODULE_ACCESS_DENIED',
        message: `Access Restricted: Your assigned role (${roleName}) does not have permission to access the '${normalizedModule.slice(1)}' module.`,
        fixHint: 'Contact your Machine House ERP System Administrator to adjust your role permissions in Admin & Governance.'
      });
    }

    next();
  };
};

/**
 * Specific Route-Based RBAC Middleware
 * - Grants full access when the user has the target tab, a parent route, or a sibling sub-tab
 *   under the same /<module>/<tab> root.
 * - Allows read-only GET requests within the same module (if the user has access to that module)
 *   and shared cross-module GET reference lookups so dropdowns/tables never fail with 403.
 */
export const authorizeRouteAccess = (requiredRoute) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in.'
      });
    }

    const allowedRoutes = getCombinedAllowedRoutes(req.user);
    if (hasRootWildcard(req.user, allowedRoutes)) {
      return next();
    }

    // Allow shared read-only GET reference lookups across modules
    if (allowedRoutes.length > 0 && isCrossModuleReadLookup(req)) {
      return next();
    }

    const targetNorm = normalizeRoute(requiredRoute || req.baseUrl.replace(/^\/api\/v1/, ''));
    const targetModule = getModuleRoot(targetNorm);
    const targetTab = getTabRoot(targetNorm);
    const isReadOnly = String(req.method || '').toUpperCase() === 'GET';

    const hasPermission = allowedRoutes.some((rawAllowed) => {
      if (rawAllowed === '*' || rawAllowed === '/*') return true;
      const cleanRaw = rawAllowed.endsWith('/*') ? rawAllowed.slice(0, -2) : rawAllowed;
      const allowedNorm = normalizeRoute(cleanRaw);
      const allowedModule = getModuleRoot(allowedNorm);
      const allowedTab = getTabRoot(allowedNorm);

      // Exact, parent, or child route match
      if (
        targetNorm === allowedNorm ||
        targetNorm.startsWith(`${allowedNorm}/`) ||
        allowedNorm.startsWith(`${targetNorm}/`)
      ) {
        return true;
      }

      // Sibling sub-tab match within the same /<module>/<tab> (e.g. /purchase/bills/grn-queue <-> /purchase/bills/register)
      if (targetTab !== targetModule && allowedTab === targetTab) {
        return true;
      }

      // Intra-module read-only GET access (e.g. Purchase Orders reading Purchase Vendors, Store GRN reading Store Inventory)
      if (isReadOnly && allowedModule === targetModule) {
        return true;
      }

      // If the required route is module-level (e.g. '/design'), any tab in that module satisfies it
      if (targetNorm === targetModule && allowedModule === targetModule) {
        return true;
      }

      // For operational modules (everything outside /admin), having any assigned tab in that module
      // grants full operational task permissions within that module (while /admin/* stays strictly per-tab)
      if (targetModule !== '/admin' && allowedModule === targetModule) {
        return true;
      }

      return false;
    });

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: `Access Restricted: You do not have permission to access route '${targetNorm}'.`
      });
    }

    next();
  };
};
