import { createHmac, timingSafeEqual } from 'node:crypto';

const clean = (value) => String(value || '').trim();
const credentials = () => [
  ['owner', process.env.ADMIN_OWNER_USERNAME || process.env.ADMIN_USERNAME, process.env.ADMIN_OWNER_PASSWORD || process.env.ADMIN_PASSWORD],
  ['manager', process.env.ADMIN_MANAGER_USERNAME, process.env.ADMIN_MANAGER_PASSWORD],
  ['editor', process.env.ADMIN_EDITOR_USERNAME, process.env.ADMIN_EDITOR_PASSWORD],
].filter(([, username, password]) => clean(username) && clean(password));
const equal = (left, right) => { const a=Buffer.from(clean(left)); const b=Buffer.from(clean(right)); return a.length===b.length && timingSafeEqual(a,b); };
const sessionSecret = () => clean(process.env.ADMIN_SESSION_SECRET);
const signature = (payload) => createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
export const authenticateAdminCredentials = (username, password) => credentials().find(([, u, p]) => equal(u, username) && equal(p, password))?.[0] || null;
export const createAdminSessionToken = (role) => {
  if (!sessionSecret()) throw new Error('ADMIN_SESSION_SECRET is not configured');
  const payload=Buffer.from(JSON.stringify({role,exp:Math.floor(Date.now()/1000)+28800})).toString('base64url');
  return payload+'.'+signature(payload);
};
const roleForSession = (token) => {
  if (!sessionSecret()) return null;
  const parts=String(token||'').split('.'); if(parts.length!==2||!parts[0]||!parts[1]) return null;
  const expected=Buffer.from(signature(parts[0])); const supplied=Buffer.from(parts[1]);
  if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied)) return null;
  try { const data=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8')); return ['owner','manager','editor'].includes(data.role)&&Number.isInteger(data.exp)&&data.exp>Math.floor(Date.now()/1000)?data.role:null; } catch { return null; }
};
const isRead=(method)=>String(method||'GET').toUpperCase()==='GET';
const isMethod=(method,allowed)=>allowed.includes(String(method||'GET').toUpperCase());
export const canAccess=(role,method,path)=>{
  const route=String(path||'').split('?')[0].replace(/\/+$/,'')||'/'; const verb=String(method||'GET').toUpperCase();
  if(role==='owner') return true;
  if(role==='manager'){ if(/^\/api\/admin\/shop\/(?:settings|channels|imports|history)(?:\/|$)/.test(route)||verb==='DELETE') return false; const allowed=/^\/api\/admin\/shop\/(?:session|orders|products|categories|selection-requests|pages|media|analytics|customers|automation|notifications)(?:\/|$)/.test(route); return allowed&&isMethod(verb,['GET','POST','PUT','PATCH']); }
  if(role==='editor'){ if(route==='/api/admin/shop/session') return isRead(verb); if(route==='/api/admin/shop/pages') return isMethod(verb,['GET','POST']); if(/^\\/api\\/admin\\/shop\\/pages\\/[^/]+(?:\\/versions)?$/.test(route)) return isMethod(verb,['GET','PATCH']); if(route==='/api/admin/shop/media') return verb==='POST'; }
  return false;
};
const isDevModeAllowed=()=>process.env.REZO_DEV_MODE==='true'&&['development','test','preview'].includes(String(process.env.REZO_ENVIRONMENT||'').toLowerCase());
export const requireAdminKey=(req,res,next)=>{
  if(req.headers['x-admin-dev-mode']==='true'&&isDevModeAllowed()){req.adminRole='owner';req.adminDevMode=true;return next();}
  const role=roleForSession(req.headers['x-admin-session']);
  if(!role) return res.status(401).json({success:false,message:'Войдите в админ-панель по логину и паролю'});
  if(!canAccess(role,req.method,req.originalUrl||req.path)) return res.status(403).json({success:false,message:'Недостаточно прав для этой операции',role});
  req.adminRole=role; return next();
};
export const requireAdminRole=(...roles)=>(req,res,next)=>{if(!req.adminRole||!roles.includes(req.adminRole)) return res.status(403).json({success:false,message:'Недостаточно прав для этой операции'}); next();};
export const getAdminPermissions=(role)=>({role,canManageCatalog:['owner','manager'].includes(role),canManageOrders:['owner','manager'].includes(role),canManageSettings:role==='owner',canManageContent:['owner','manager','editor'].includes(role),canViewHistory:['owner','manager'].includes(role)});