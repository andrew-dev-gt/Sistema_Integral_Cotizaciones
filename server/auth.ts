import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'sic-super-secret-key-change-in-production-2026';

export type UserRole = 'super_admin' | 'admin' | 'vendedor' | 'lector';

export interface UserPermissions {
  modules: string[];
  kpis: string[];
}

export const ALL_KPI_KEYS = ['kpi_sales', 'kpi_conversion', 'kpi_visits_stock', 'kpi_categories', 'kpi_sellers', 'kpi_finance'];

export function defaultPermissionsForRole(role: UserRole): UserPermissions {
  switch (role) {
    case 'super_admin':
      return {
        modules: ['dashboard', 'quotes', 'sales', 'visits', 'inventory', 'payroll', 'credits', 'reports', 'admin'],
        kpis: [...ALL_KPI_KEYS],
      };
    case 'admin':
      return {
        modules: ['dashboard', 'quotes', 'sales', 'visits', 'inventory', 'payroll', 'credits', 'reports', 'admin'],
        kpis: [...ALL_KPI_KEYS],
      };
    case 'vendedor':
      return {
        modules: ['dashboard', 'quotes', 'sales', 'visits', 'inventory', 'payroll', 'reports'],
        kpis: ['kpi_sales', 'kpi_conversion', 'kpi_visits_stock', 'kpi_categories', 'kpi_sellers'],
      };
    case 'lector':
      return {
        modules: ['dashboard', 'quotes', 'visits', 'inventory', 'reports'],
        kpis: ['kpi_visits_stock', 'kpi_categories'],
      };
  }
}

export function parsePermissions(role: UserRole, jsonStr?: string | null): UserPermissions {
  if (!jsonStr || !jsonStr.trim()) {
    return defaultPermissionsForRole(role);
  }
  try {
    const parsed = JSON.parse(jsonStr) as Partial<UserPermissions>;
    const def = defaultPermissionsForRole(role);
    return {
      modules: Array.isArray(parsed.modules) ? parsed.modules : def.modules,
      kpis: Array.isArray(parsed.kpis) ? parsed.kpis : def.kpis,
    };
  } catch {
    return defaultPermissionsForRole(role);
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

export function signToken(user: { id: number; username: string; full_name: string; email: string; role: UserRole }): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '12h' });
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autorizado. Inicie sesión.' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: number };
    const dbUser = db
      .prepare('SELECT id, username, full_name, email, role, active, permissions_json FROM users WHERE id = ?')
      .get(decoded.id) as
      | {
          id: number;
          username: string;
          full_name: string;
          email: string;
          role: UserRole;
          active: number;
          permissions_json: string;
        }
      | undefined;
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

export function logAudit(user: AuthUser | undefined, action: string, module: string, details = '') {
  try {
    db.prepare('INSERT INTO audit_logs (user_id, user_name, action, module, details) VALUES (?, ?, ?, ?, ?)').run(
      user?.id ?? null,
      user?.full_name ?? 'Sistema',
      action,
      module,
      details
    );
  } catch {
    // Non-blocking audit logging
  }
}
