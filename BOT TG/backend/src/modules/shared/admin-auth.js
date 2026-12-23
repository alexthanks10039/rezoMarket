import { timingSafeEqual } from 'node:crypto';

const secret = (value) => String(value || '').trim();

const roleSecrets = () => [
  ['owner', process.env.ADMIN_OWNER_KEY || process.env.ADMIN_KEY],
  ['manager', process.env.ADMIN_MANAGER_KEY],
  ['editor', process.env.ADMIN_EDITOR_KEY],
].filter(([, value]) => secret(value));

const constantTimeEquals = (left, right) => {
  const a = Buffer.from(secret(left));
  const b = Buffer.from(secret(right));
  return a.length === b.length && timingSafeEqual(a, b);
};

const roleForKey = (key) => roleSecrets().find(([, value]) => constantTimeEquals(value, key))?.[0] || null;

const isRead = (method) => String(method || 'GET').toUpperCase() === 'GET';
const isMethod = (method, allowed) => allowed.includes(String(method || 'GET').toUpperCase());

/**
 * Role policy is deliberately allow-list based. Admin routes are mounted in
 * several routers, so a broad "manager can do anything except DELETE" rule
 * would silently grant access to newly-added sensitive endpoints.
 */
export const canAccess = (role, method, path) => {
  const route = String(path || '').split('?')[0].replace(/\/+$/, '') || '/';
  const verb = String(method || 'GET').toUpperCase();

  if (role === 'owner') return true;

  if (role === 'manager') {
    // Owner-only configuration, channel credentials, imports and audit history.
    if (/^\/api\/admin\/shop\/(?:settings|channels|imports|history)(?:\/|$)/.test(route)) return false;
    if (verb === 'DELETE') return false;

    // Manager work areas. Unknown/new routes are denied until explicitly added.
    const allowedRoute =
      /^\/api\/admin\/shop\/(?:session|orders|products|categories|selection-requests|pages|media|analytics|customers|automation|notifications)(?:\/|$)/.test(route);
    return allowedRoute && isMethod(verb, ['GET', 'POST', 'PUT', 'PATCH']);
  }

  if (role === 'editor') {
    if (route === '/api/admin/shop/session') return isRead(verb);
    if (route === '/api/admin/shop/pages') return isMethod(verb, ['GET', 'POST']);
    if (/^\/api\/admin\/shop\/pages\/[^/]+$/.test(route)) return isMethod(verb, ['GET', 'PATCH']);
    if (route === '/api/admin/shop/media') return verb === 'POST';
    return false;
  }

  return false;
};

const isDevModeAllowed = (req) => {
  const host = String(req.headers.host || '').toLowerCase();
  const isLocalHost = /^(localhost|127\\.0\\.0\\.1)(:\\d+)?$/.test(host);
  return isLocalHost && process.env.REZO_DEV_MODE === 'true' &&
    ['development', 'test', 'preview'].includes(String(process.env.REZO_ENVIRONMENT || '').toLowerCase());
};

export const requireAdminKey = (req, res, next) => {
  // Temporary developer bypass. It is fail-closed unless BOTH explicit
  // environment flags are set; production is never an allowed environment.
  if (req.headers['x-admin-dev-mode'] === 'true' && isDevModeAllowed(req)) {
    req.adminRole = 'owner';
    req.adminDevMode = true;
    return next();
  }
  const key = req.headers['x-admin-key'];
  const role = roleForKey(key);
  if (!role) return res.status(403).json({ success: false, message: 'Admin key required or Dev Mode is disabled for this environment' });
  if (!canAccess(role, req.method, req.originalUrl || req.path)) {
    return res.status(403).json({ success: false, message: 'Недостаточно прав для этой операции', role });
  }
  req.adminRole = role;
  return next();
};

export const requireAdminRole = (...roles) => (req, res, next) => {
  if (!req.adminRole || !roles.includes(req.adminRole)) {
    return res.status(403).json({ success: false, message: 'Недостаточно прав для этой операции' });
  }
  return next();
};

export const getAdminPermissions = (role) => ({
  role,
  canManageCatalog: ['owner', 'manager'].includes(role),
  canManageOrders: ['owner', 'manager'].includes(role),
  canManageSettings: role === 'owner',
  canManageContent: ['owner', 'manager', 'editor'].includes(role),
  canViewHistory: ['owner', 'manager'].includes(role),
});
