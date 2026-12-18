const secret = (value) => String(value || '').trim();

const roleSecrets = () => [
  ['owner', process.env.ADMIN_OWNER_KEY || process.env.ADMIN_KEY],
  ['manager', process.env.ADMIN_MANAGER_KEY],
  ['editor', process.env.ADMIN_EDITOR_KEY],
].filter(([, value]) => secret(value));

const roleForKey = (key) => roleSecrets().find(([, value]) => secret(value) === secret(key))?.[0] || null;

const canAccess = (role, method, path) => {
  if (role === 'owner') return true;
  const route = String(path || '');
  const verb = String(method || 'GET').toUpperCase();
  if (role === 'manager') {
    if (verb === 'DELETE') return false;
    if (/\/settings(?:\/|$)/.test(route) && verb !== 'GET') return false;
    if (/\/history(?:\/|$)/.test(route) && verb !== 'GET') return false;
    return true;
  }
  if (role === 'editor') {
    return route.includes('/session') || (route.includes('/pages') && ['GET', 'POST', 'PATCH'].includes(verb));
  }
  return false;
};

export const requireAdminKey = (req, res, next) => {
  const key = req.headers['x-admin-key'] || req.query.adminKey || req.body?.adminKey;
  const role = roleForKey(key);
  if (!role) return res.status(403).json({ success: false, message: 'Admin key required' });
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
