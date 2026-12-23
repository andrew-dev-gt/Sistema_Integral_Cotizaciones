import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { execute, queryOne } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'sic-super-secret-key-change-in-production-2026';

export type UserRole = 'super_admin' | 'admin' | 'vendedor' | 'lector' | 'taller';

export interface CrudPermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export interface UserPermissions {
  modules: string[];
  kpis: string[];
  actions: Record<string, CrudPermission>;
}

export const ALL_KPI_KEYS = ['kpi_sales', 'kpi_conversion', 'kpi_visits_stock', 'kpi_categories', 'kpi_sellers', 'kpi_finance'];
export const ALL_CRUD_MODULES = ['quotes', 'sales', 'clients', 'visits', 'inventory', 'payroll', 'credits', 'reports', 'admin'];

function buildActions(role: UserRole): Record<string, CrudPermission> {
  const full = { view: true, create: true, edit: true, delete: true };
  const readOnly = { view: true, create: false, edit: false, delete: false };
  const none = { view: false, create: false, edit: false, delete: false };

  if (role === 'super_admin' || role === 'admin') {
    return Object.fromEntries(ALL_CRUD_MODULES.map((m) => [m, { ...full }]));
  }
  if (role === 'vendedor') {
    return {
      quotes: { view: true, create: true, edit: true, delete: false },
      sales: { view: true, create: true, edit: false, delete: false },
      clients: { view: true, create: true, edit: true, delete: false },
      visits: { view: true, create: true, edit: true, delete: false },
      inventory: { view: true, create: false, edit: false, delete: false },
      payroll: { view: true, create: false, edit: false, delete: false },
      credits: { ...none },
      reports: { ...readOnly },
      admin: { ...none },
    };
  }
  if (role === 'taller') {
    return {
      quotes: { ...readOnly },
      sales: { ...none },
      clients: { ...none },
      visits: { ...readOnly },
      inventory: { ...none },
      payroll: { ...none },
      credits: { ...none },
      reports: { ...none },
      admin: { ...none },
    };
  }
  // lector
  return {
    quotes: { ...readOnly },
    sales: { ...none },
    clients: { ...readOnly },
    visits: { ...readOnly },
    inventory: { ...readOnly },
    payroll: { ...none },
    credits: { ...none },
    reports: { ...readOnly },
    admin: { ...none },
  };
}

export function defaultPermissionsForRole(role: UserRole): UserPermissions {
  switch (role) {
    case 'super_admin':
    case 'admin':
      return {
        modules: ['dashboard', 'quotes', 'sales', 'visits', 'inventory', 'payroll', 'credits', 'reports', 'admin'],
        kpis: [...ALL_KPI_KEYS],
        actions: buildActions(role),
      };
    case 'vendedor':
      return {
        modules: ['dashboard', 'quotes', 'sales', 'visits', 'inventory', 'payroll', 'reports'],
        kpis: ['kpi_sales', 'kpi_conversion', 'kpi_visits_stock', 'kpi_categories', 'kpi_sellers'],
        actions: buildActions(role),
      };
    case 'taller':
      return {
        modules: ['quotes', 'visits'],
        kpis: [],
        actions: buildActions(role),
      };
    case 'lector':
      return {
        modules: ['dashboard', 'quotes', 'visits', 'inventory', 'reports'],
        kpis: ['kpi_visits_stock', 'kpi_categories'],
        actions: buildActions(role),
      };
  }
}

export function parsePermissions(role: UserRole, jsonStr?: string | null): UserPermissions {
  const def = defaultPermissionsForRole(role);
  if (!jsonStr || !jsonStr.trim()) {
    return def;
  }
  try {
    const parsed = JSON.parse(jsonStr) as Partial<UserPermissions>;
    return {
      modules: Array.isArray(parsed.modules) ? parsed.modules : def.modules,
      kpis: Array.isArray(parsed.kpis) ? parsed.kpis : def.kpis,
      actions: parsed.actions && typeof parsed.actions === 'object' ? { ...def.actions, ...parsed.actions } : def.actions,
    };
  } catch {
    return def;
  }
}

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  permissions: UserPermissions;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export function signToken(
  user: { id: number; username: string; full_name: string; email: string; role: UserRole },
  expiresIn: '12h' | '7d' = '12h'
): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn });
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autorizado. Inicie sesión.' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: number };
    const dbUser = await queryOne<{
      id: number;
      username: string;
      full_name: string;
      email: string;
      role: UserRole;
      active: number;
      permissions_json: string;
    }>('SELECT id, username, full_name, email, role, active, permissions_json FROM users WHERE id = ?', [decoded.id]);

    if (!dbUser || !dbUser.active) {
      res.status(401).json({ error: 'Usuario inactivo o no encontrado.' });
      return;
    }
    req.user = {
      id: dbUser.id,
      username: dbUser.username,
      full_name: dbUser.full_name,
      email: dbUser.email,
      role: dbUser.role,
      permissions: parsePermissions(dbUser.role, dbUser.permissions_json),
    };
    next();
  } catch {
    res.status(401).json({ error: 'Sesión expirada o token inválido.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'No autenticado.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'No tiene permisos para realizar esta acción.' });
      return;
    }
    next();
  };
}

export async function logAudit(user: AuthUser | undefined, action: string, module: string, details = '') {
  try {
    await execute('INSERT INTO audit_logs (user_id, user_name, action, module, details) VALUES (?, ?, ?, ?, ?)', [
      user?.id ?? null,
      user?.full_name ?? 'Sistema',
      action,
      module,
      details,
    ]);
  } catch {
    // Non-blocking
  }
}
