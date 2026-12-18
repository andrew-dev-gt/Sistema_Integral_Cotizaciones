import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { db, initDatabase } from './db.js';
import {
  authenticate,
  logAudit,
  parsePermissions,
  requireRole,
  signToken,
  type AuthRequest,
  type UserRole,
} from './auth.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// ==================== AUTH & SETTINGS ====================
app.get('/api/public/branding', (_req, res) => {
  const settings = db
    .prepare('SELECT company_name, company_subtitle, logo_data_url, currency_symbol FROM settings WHERE id = 1')
    .get();
  res.json(settings);
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: 'Ingrese usuario y contraseña.' });
    return;
  }

  const user = db
    .prepare('SELECT id, username, password_hash, full_name, email, phone, role, active, permissions_json FROM users WHERE username = ?')
    .get(username.trim()) as
    | {
        id: number;
        username: string;
        password_hash: string;
        full_name: string;
        email: string;
        phone: string;
        role: UserRole;
        active: number;
        permissions_json: string;
      }
    | undefined;

  if (!user || !user.active || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo.' });
    return;
  }

  const authUser = {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    permissions: parsePermissions(user.role, user.permissions_json),
  };
  const token = signToken({
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
  });
  logAudit(authUser, 'Inicio de sesión', 'Autenticación', `Usuario ${user.username} ingresó al portal`);
  res.json({ token, user: authUser });
});

app.get('/api/auth/me', authenticate, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

app.get('/api/settings', authenticate, (_req, res) => {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json(settings);
});

app.put('/api/settings', authenticate, requireRole('super_admin'), (req: AuthRequest, res) => {
  const {
    company_name,
    company_subtitle,
    company_phone,
    company_email,
    company_address,
    company_nit,
    currency_symbol,
    tax_rate,
    default_margin,
    logo_data_url,
  } = req.body;

  db.prepare(`
    UPDATE settings SET
      company_name = ?,
      company_subtitle = ?,
      company_phone = ?,
      company_email = ?,
      company_address = ?,
      company_nit = ?,
      currency_symbol = ?,
      tax_rate = ?,
      default_margin = ?,
      logo_data_url = ?
    WHERE id = 1
  `).run(
    company_name,
    company_subtitle,
    company_phone,
    company_email,
    company_address,
    company_nit,
    currency_symbol || 'Q',
    Number(tax_rate ?? 12),
    Number(default_margin ?? 30),
    logo_data_url || ''
  );

  logAudit(req.user, 'Actualizó configuración global', 'Configuración', company_name);
  res.json(db.prepare('SELECT * FROM settings WHERE id = 1').get());
});

// ==================== CATALOGS (COLORS & SUBCATEGORIES) ====================
app.get('/api/catalogs', authenticate, (_req, res) => {
  const colors = db.prepare('SELECT * FROM colors ORDER BY name ASC').all();
  const subcategories = db.prepare('SELECT * FROM subcategories ORDER BY category ASC, name ASC').all();
  res.json({ colors, subcategories });
});

app.post('/api/colors', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const { name, hex_code } = req.body as { name: string; hex_code?: string };
  if (!name || !name.trim()) {
    res.status(400).json({ error: 'Ingrese el nombre del color.' });
    return;
  }
  try {
    const result = db.prepare('INSERT INTO colors (name, hex_code) VALUES (?, ?)').run(name.trim(), hex_code || '#64748b');
    logAudit(req.user, 'Agregó color', 'Catálogos', name.trim());
    res.status(201).json(db.prepare('SELECT * FROM colors WHERE id = ?').get(result.lastInsertRowid));
  } catch {
    res.status(409).json({ error: 'Ese color ya existe.' });
  }
});

app.post('/api/subcategories', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const { category, name } = req.body as { category: string; name: string };
  if (!category || !name || !name.trim()) {
    res.status(400).json({ error: 'Categoría y subcategoría son obligatorias.' });
    return;
  }
  try {
    const result = db.prepare('INSERT INTO subcategories (category, name) VALUES (?, ?)').run(category, name.trim());
    logAudit(req.user, 'Agregó subcategoría', 'Catálogos', `${category} -> ${name.trim()}`);
    res.status(201).json(db.prepare('SELECT * FROM subcategories WHERE id = ?').get(result.lastInsertRowid));
  } catch {
    res.status(409).json({ error: 'Esa subcategoría ya existe en la categoría.' });
  }
});

// ==================== USERS & GRANULAR PERMISSIONS ====================
app.get('/api/users', authenticate, (req: AuthRequest, res) => {
  if (req.user?.role === 'super_admin' || req.user?.role === 'admin') {
    const users = db
      .prepare(
        'SELECT id, username, full_name, email, phone, role, active, remuneration_type, base_salary, next_payment_date, permissions_json, created_at FROM users ORDER BY id ASC'
      )
      .all() as Array<{
      id: number;
      username: string;
      full_name: string;
      email: string;
      phone: string;
      role: UserRole;
      active: number;
      remuneration_type: string;
      base_salary: number;
      next_payment_date: string;
      permissions_json: string;
      created_at: string;
    }>;
    res.json(
      users.map((u) => ({
        ...u,
        permissions: parsePermissions(u.role, u.permissions_json),
      }))
    );
    return;
  }
  const basicUsers = db
    .prepare('SELECT id, full_name, role, phone FROM users WHERE active = 1 ORDER BY full_name ASC')
    .all();
  res.json(basicUsers);
});

app.post('/api/users', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const { username, password, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date, permissions } = req.body;
  if (!username || !password || !full_name || !email || !role) {
    res.status(400).json({ error: 'Complete los campos obligatorios del usuario.' });
    return;
  }
  if (role === 'super_admin' && req.user?.role !== 'super_admin') {
    res.status(403).json({ error: 'Solo Super Admin puede crear otro Super Admin.' });
    return;
  }
  try {
    const hash = bcrypt.hashSync(password, 10);
    const permJson = permissions ? JSON.stringify(permissions) : '';
    const result = db
      .prepare(
        `INSERT INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date, permissions_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        username.trim(),
        hash,
        full_name.trim(),
        email.trim(),
        phone || '',
        role,
        remuneration_type || 'mensual',
        Number(base_salary || 0),
        next_payment_date || '',
        permJson
      );
    logAudit(req.user, 'Creó usuario', 'Usuarios', `${full_name} (${role})`);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'El nombre de usuario ya existe.' });
      return;
    }
    res.status(500).json({ error: 'Error al crear usuario.' });
  }
});

app.put('/api/users/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { full_name, email, phone, role, active, password, remuneration_type, base_salary, next_payment_date, permissions } = req.body;
  const existing = db.prepare('SELECT role FROM users WHERE id = ?').get(id) as { role: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  if (existing.role === 'super_admin' && req.user?.role !== 'super_admin') {
    res.status(403).json({ error: 'No puede modificar un Super Admin.' });
    return;
  }

  const permJson = permissions ? JSON.stringify(permissions) : '';
  db.prepare(
    `UPDATE users SET full_name = ?, email = ?, phone = ?, role = ?, active = ?, remuneration_type = ?, base_salary = ?, next_payment_date = ?, permissions_json = ?
     WHERE id = ?`
  ).run(
    full_name,
    email,
    phone || '',
    role,
    active ? 1 : 0,
    remuneration_type || 'mensual',
    Number(base_salary || 0),
    next_payment_date || '',
    permJson,
    id
  );

  if (password && String(password).trim().length >= 4) {
    const hash = bcrypt.hashSync(String(password), 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);
  }

  logAudit(req.user, 'Actualizó usuario/permisos', 'Usuarios', `ID ${id} - ${full_name}`);
  res.json({ ok: true });
});

// ==================== CLIENTS ====================
app.get('/api/clients', authenticate, (_req, res) => {
  const clients = db.prepare('SELECT * FROM clients ORDER BY id DESC').all();
  res.json(clients);
});

app.post('/api/clients', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const { first_name, last_name, address, phone, whatsapp, email, nit, location_ref, notes } = req.body;
  if (!first_name || !last_name || !address || !phone || !whatsapp || !email) {
    res.status(400).json({ error: 'Complete todos los campos obligatorios del cliente.' });
    return;
  }
  const result = db
    .prepare(
      `INSERT INTO clients (first_name, last_name, address, phone, whatsapp, email, nit, location_ref, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(first_name.trim(), last_name.trim(), address.trim(), phone.trim(), whatsapp.trim(), email.trim(), nit || '', location_ref || '', notes || '', req.user!.id);

  logAudit(req.user, 'Registró cliente', 'Clientes', `${first_name} ${last_name}`);
  res.status(201).json(db.prepare('SELECT * FROM clients WHERE id = ?').get(result.lastInsertRowid));
});

app.put('/api/clients/:id', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { first_name, last_name, address, phone, whatsapp, email, nit, location_ref, notes } = req.body;
  db.prepare(
    `UPDATE clients SET first_name = ?, last_name = ?, address = ?, phone = ?, whatsapp = ?, email = ?, nit = ?, location_ref = ?, notes = ?
     WHERE id = ?`
  ).run(first_name, last_name, address, phone, whatsapp, email, nit || '', location_ref || '', notes || '', id);
  logAudit(req.user, 'Actualizó cliente', 'Clientes', `${first_name} ${last_name}`);
  res.json(db.prepare('SELECT * FROM clients WHERE id = ?').get(id));
});

app.delete('/api/clients/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM clients WHERE id = ?').run(id);
  logAudit(req.user, 'Eliminó cliente', 'Clientes', `ID ${id}`);
  res.json({ ok: true });
});

// ==================== QUOTES & MEASUREMENTS ====================
interface IncomingQuoteItem {
  category: string;
  subcategory?: string;
  floor_level?: string;
  code: string;
  name: string;
  measure_mode: 'area' | 'lineal';
  width: number;
  height: number;
  linear_meters: number;
  price_per_meter?: number;
  color_finish: string;
  material_spec: string;
  quantity: number;
  material_cost: number;
  labor_cost: number;
  margin_pct: number;
}

function computeQuoteFinancials(
  items: IncomingQuoteItem[],
  discountType: 'amount' | 'percent',
  discountValue: number,
  applyTax: boolean,
  taxRate: number
) {
  let subtotal = 0;
  const computedItems = items.map((item) => {
    const qty = Math.max(1, Number(item.quantity || 1));
    const totalMeters =
      item.measure_mode === 'lineal'
        ? Math.max(0.01, Number(item.linear_meters || 0))
        : Math.max(0.01, Number((Number(item.width || 0) * Number(item.height || 0)).toFixed(4)));

    const mat = Number(item.material_cost || 0);
    const lab = Number(item.labor_cost || 0);
    const margin = Number(item.margin_pct ?? 30);
    const ppmInput = Number(item.price_per_meter || 0);

    // Standardized per-meter pricing:
    // If material_cost + labor_cost > 0, unit_price = (mat + lab) * (1 + margin/100) and price_per_meter = unit_price / totalMeters.
    // If price_per_meter is provided directly (and costs are 0), unit_price = totalMeters * price_per_meter.
    let unitPrice = 0;
    let pricePerMeter = ppmInput;
    const baseCost = mat + lab;
    if (baseCost > 0) {
      unitPrice = Number((baseCost * (1 + margin / 100)).toFixed(2));
      pricePerMeter = Number((unitPrice / totalMeters).toFixed(2));
    } else {
      unitPrice = Number((totalMeters * ppmInput).toFixed(2));
    }

    const lineTotal = Number((unitPrice * qty).toFixed(2));
    subtotal += lineTotal;
    return {
      ...item,
      quantity: qty,
      total_meters: totalMeters,
      price_per_meter: pricePerMeter,
      material_cost: mat,
      labor_cost: lab,
      margin_pct: margin,
      unit_price: unitPrice,
      line_total: lineTotal,
    };
  });

  const dVal = Math.max(0, Number(discountValue || 0));
  const discountAmount =
    discountType === 'percent' ? Number(((subtotal * Math.min(100, dVal)) / 100).toFixed(2)) : Math.min(subtotal, dVal);
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = applyTax ? Number(((taxable * taxRate) / 100).toFixed(2)) : 0;
  const total = Number((taxable + taxAmount).toFixed(2));

  return { computedItems, subtotal, discountAmount, taxAmount, total };
}

app.get('/api/quotes', authenticate, (req: AuthRequest, res) => {
  const isLector = req.user?.role === 'lector';
  const quotes = db
    .prepare(
      `SELECT q.*, c.first_name, c.last_name, c.phone as client_phone, c.whatsapp as client_whatsapp, c.email as client_email, c.nit as client_nit,
              u.full_name as creator_name, u2.full_name as updater_name
       FROM quotes q
       JOIN clients c ON c.id = q.client_id
       LEFT JOIN users u ON u.id = q.created_by
       LEFT JOIN users u2 ON u2.id = q.updated_by
       ${isLector ? "WHERE q.status IN ('aprobada', 'en_taller', 'finalizada')" : ''}
       ORDER BY q.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const getItems = db.prepare('SELECT * FROM quote_items WHERE quote_id = ? ORDER BY floor_level ASC, id ASC');
  const getHistory = db.prepare('SELECT * FROM quote_history WHERE quote_id = ? ORDER BY id DESC');
  const enriched = quotes.map((q) => ({
    ...q,
    items: getItems.all(q.id as number),
    history: getHistory.all(q.id as number),
  }));
  res.json(enriched);
});

app.post('/api/quotes', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const {
    client_id,
    project_name,
    project_address,
    total_levels,
    status,
    discount_type,
    discount_value,
    apply_tax,
    notes,
    valid_until,
    items,
  } = req.body;

  if (!client_id || !project_name || !items || items.length === 0) {
    res.status(400).json({ error: 'Seleccione un cliente, nombre de proyecto y al menos un elemento.' });
    return;
  }

  const settings = db.prepare('SELECT tax_rate FROM settings WHERE id = 1').get() as { tax_rate: number };
  const taxRate = Number(settings?.tax_rate ?? 12);
  const dType = discount_type === 'percent' ? 'percent' : 'amount';
  const useTax = apply_tax !== false && apply_tax !== 0;

  const { computedItems, subtotal, discountAmount, taxAmount, total } = computeQuoteFinancials(
    items,
    dType,
    Number(discount_value || 0),
    useTax,
    taxRate
  );

  const countRow = db.prepare('SELECT COUNT(*) as c FROM quotes').get() as { c: number };
  const quoteNumber = `COT-${new Date().getFullYear()}-${String(countRow.c + 1).padStart(3, '0')}`;

  const qResult = db
    .prepare(
      `INSERT INTO quotes (quote_number, client_id, project_name, project_address, total_levels, status, subtotal, discount_type, discount_value, discount, apply_tax, tax_amount, total, notes, valid_until, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      quoteNumber,
      client_id,
      project_name,
      project_address || '',
      Math.max(1, Number(total_levels || 1)),
      status || 'borrador',
      subtotal,
      dType,
      Number(discount_value || 0),
      discountAmount,
      useTax ? 1 : 0,
      taxAmount,
      total,
      notes || '',
      valid_until || '',
      req.user!.id,
      req.user!.id
    );

  const quoteId = Number(qResult.lastInsertRowid);
  const insertItem = db.prepare(
    `INSERT INTO quote_items (quote_id, category, subcategory, floor_level, code, name, measure_mode, width, height, linear_meters, total_meters, price_per_meter, color_finish, material_spec, quantity, material_cost, labor_cost, margin_pct, unit_price, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const it of computedItems) {
    insertItem.run(
      quoteId,
      it.category,
      it.subcategory || '',
      it.floor_level || 'Nivel 1',
      it.code || 'EL-01',
      it.name,
      it.measure_mode || 'area',
      Number(it.width || 0),
      Number(it.height || 0),
      Number(it.linear_meters || 0),
      it.total_meters,
      it.price_per_meter,
      it.color_finish || '',
      it.material_spec || '',
      it.quantity,
      it.material_cost,
      it.labor_cost,
      it.margin_pct,
      it.unit_price,
      it.line_total
    );
  }

  db.prepare('INSERT INTO quote_history (quote_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)').run(
    quoteId,
    req.user!.id,
    req.user!.full_name,
    `Creación inicial (${computedItems.length} elemento(s), ${total_levels || 1} nivel(es))`
  );

  logAudit(req.user, 'Creó cotización', 'Cotizaciones', `${quoteNumber} - ${project_name}`);
  res.status(201).json({ id: quoteId, quote_number: quoteNumber });
});

app.put('/api/quotes/:id', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const quoteId = Number(req.params.id);
  const existing = db.prepare('SELECT quote_number FROM quotes WHERE id = ?').get(quoteId) as { quote_number: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Cotización no encontrada.' });
    return;
  }

  const {
    client_id,
    project_name,
    project_address,
    total_levels,
    status,
    discount_type,
    discount_value,
    apply_tax,
    notes,
    valid_until,
    items,
    change_note,
  } = req.body;

  const settings = db.prepare('SELECT tax_rate FROM settings WHERE id = 1').get() as { tax_rate: number };
  const taxRate = Number(settings?.tax_rate ?? 12);
  const dType = discount_type === 'percent' ? 'percent' : 'amount';
  const useTax = apply_tax !== false && apply_tax !== 0;

  const { computedItems, subtotal, discountAmount, taxAmount, total } = computeQuoteFinancials(
    items || [],
    dType,
    Number(discount_value || 0),
    useTax,
    taxRate
  );

  db.prepare(
    `UPDATE quotes SET
       client_id = ?, project_name = ?, project_address = ?, total_levels = ?, status = ?,
       subtotal = ?, discount_type = ?, discount_value = ?, discount = ?, apply_tax = ?, tax_amount = ?, total = ?,
       notes = ?, valid_until = ?, updated_by = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    client_id,
    project_name,
    project_address || '',
    Math.max(1, Number(total_levels || 1)),
    status || 'borrador',
    subtotal,
    dType,
    Number(discount_value || 0),
    discountAmount,
    useTax ? 1 : 0,
    taxAmount,
    total,
    notes || '',
    valid_until || '',
    req.user!.id,
    quoteId
  );

  db.prepare('DELETE FROM quote_items WHERE quote_id = ?').run(quoteId);
  const insertItem = db.prepare(
    `INSERT INTO quote_items (quote_id, category, subcategory, floor_level, code, name, measure_mode, width, height, linear_meters, total_meters, price_per_meter, color_finish, material_spec, quantity, material_cost, labor_cost, margin_pct, unit_price, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const it of computedItems) {
    insertItem.run(
      quoteId,
      it.category,
      it.subcategory || '',
      it.floor_level || 'Nivel 1',
      it.code || 'EL-01',
      it.name,
      it.measure_mode || 'area',
      Number(it.width || 0),
      Number(it.height || 0),
      Number(it.linear_meters || 0),
      it.total_meters,
      it.price_per_meter,
      it.color_finish || '',
      it.material_spec || '',
      it.quantity,
      it.material_cost,
      it.labor_cost,
      it.margin_pct,
      it.unit_price,
      it.line_total
    );
  }

  const summary = change_note?.trim()
    ? change_note.trim()
    : `Actualización de cotización (${computedItems.length} elemento(s), Total: ${total})`;
  db.prepare('INSERT INTO quote_history (quote_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)').run(
    quoteId,
    req.user!.id,
    req.user!.full_name,
    summary
  );

  logAudit(req.user, 'Editó cotización', 'Cotizaciones', `${existing.quote_number} - ${summary}`);
  res.json({ ok: true });
});

app.patch('/api/quotes/:id/status', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body as { status: string };
  db.prepare("UPDATE quotes SET status = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?").run(status, req.user!.id, id);
  db.prepare('INSERT INTO quote_history (quote_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)').run(
    id,
    req.user!.id,
    req.user!.full_name,
    `Cambió estado a: ${status.toUpperCase()}`
  );
  logAudit(req.user, 'Cambió estado de cotización', 'Cotizaciones', `ID ${id} -> ${status}`);
  res.json({ ok: true });
});

app.delete('/api/quotes/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM quotes WHERE id = ?').run(id);
  logAudit(req.user, 'Eliminó cotización', 'Cotizaciones', `ID ${id}`);
  res.json({ ok: true });
});

// ==================== VISITS & CALENDAR ====================
app.get('/api/visits', authenticate, (_req, res) => {
  const visits = db
    .prepare(
      `SELECT v.*, c.first_name, c.last_name, c.phone as client_phone, c.whatsapp as client_whatsapp
       FROM visits v
       JOIN clients c ON c.id = v.client_id
       ORDER BY v.scheduled_date ASC, v.scheduled_time ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const getAssignees = db.prepare(
    `SELECT u.id, u.full_name, u.phone, u.role
     FROM visit_assignees va
     JOIN users u ON u.id = va.user_id
     WHERE va.visit_id = ?`
  );

  const enriched = visits.map((v) => ({
    ...v,
    assignees: getAssignees.all(v.id as number),
  }));
  res.json(enriched);
});

app.post('/api/visits', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const { client_id, visit_type, title, scheduled_date, scheduled_time, address, notes, assignee_ids } = req.body as {
    client_id: number;
    visit_type: string;
    title: string;
    scheduled_date: string;
    scheduled_time: string;
    address: string;
    notes?: string;
    assignee_ids: number[];
  };

  if (!client_id || !title || !scheduled_date || !scheduled_time || !address) {
    res.status(400).json({ error: 'Complete los datos de la visita.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO visits (client_id, visit_type, title, scheduled_date, scheduled_time, address, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(client_id, visit_type || 'toma_medidas', title, scheduled_date, scheduled_time, address, notes || '', req.user!.id);

  const visitId = Number(result.lastInsertRowid);
  const insertAssignee = db.prepare('INSERT OR IGNORE INTO visit_assignees (visit_id, user_id) VALUES (?, ?)');
  for (const uid of assignee_ids || []) {
    insertAssignee.run(visitId, uid);
  }

  logAudit(req.user, 'Programó visita', 'Agenda', `${title} (${scheduled_date} ${scheduled_time})`);
  res.status(201).json({ id: visitId });
});

app.patch('/api/visits/:id/reschedule', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { scheduled_date, scheduled_time, notes } = req.body;
  db.prepare("UPDATE visits SET scheduled_date = ?, scheduled_time = ?, status = 'reprogramada', notes = COALESCE(?, notes) WHERE id = ?").run(
    scheduled_date,
    scheduled_time,
    notes ?? null,
    id
  );
  logAudit(req.user, 'Reprogramó visita', 'Agenda', `Visita ID ${id} -> ${scheduled_date} ${scheduled_time}`);
  res.json({ ok: true });
});

app.patch('/api/visits/:id/complete', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { field_observations, field_measurements } = req.body;
  db.prepare(
    "UPDATE visits SET status = 'realizada', field_observations = ?, field_measurements = ?, completed_at = datetime('now') WHERE id = ?"
  ).run(field_observations || '', field_measurements || '', id);
  logAudit(req.user, 'Completó visita en campo', 'Agenda', `Visita ID ${id}`);
  res.json({ ok: true });
});

app.delete('/api/visits/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM visits WHERE id = ?').run(id);
  logAudit(req.user, 'Eliminó visita', 'Agenda', `Visita ID ${id}`);
  res.json({ ok: true });
});

// ==================== INVENTORY (FULL CRUD) ====================
app.get('/api/inventory', authenticate, (_req, res) => {
  const items = db.prepare('SELECT * FROM inventory_items ORDER BY (current_stock <= min_stock) DESC, name ASC').all();
  const movements = db
    .prepare(
      `SELECT m.*, i.name as item_name, i.sku, u.full_name as user_name
       FROM inventory_movements m
       JOIN inventory_items i ON i.id = m.item_id
       LEFT JOIN users u ON u.id = m.user_id
       ORDER BY m.id DESC LIMIT 50`
    )
    .all();
  res.json({ items, movements });
});

app.post('/api/inventory', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const { sku, name, category, subcategory, material, unit, current_stock, min_stock, unit_cost, supplier, location } = req.body;
  if (!sku || !name || !category) {
    res.status(400).json({ error: 'SKU, nombre y categoría son obligatorios.' });
    return;
  }
  try {
    const result = db
      .prepare(
        `INSERT INTO inventory_items (sku, name, category, subcategory, material, unit, current_stock, min_stock, unit_cost, supplier, location)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sku.trim(),
        name.trim(),
        category,
        subcategory || '',
        material || '',
        unit || 'unidad',
        Number(current_stock || 0),
        Number(min_stock || 5),
        Number(unit_cost || 0),
        supplier || '',
        location || ''
      );
    logAudit(req.user, 'Agregó material a bodega', 'Inventario', `${sku} - ${name}`);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'El SKU ya existe en inventario.' });
  }
});

app.put('/api/inventory/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { sku, name, category, subcategory, material, unit, current_stock, min_stock, unit_cost, supplier, location } = req.body;
  db.prepare(
    `UPDATE inventory_items SET sku = ?, name = ?, category = ?, subcategory = ?, material = ?, unit = ?, current_stock = ?, min_stock = ?, unit_cost = ?, supplier = ?, location = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    sku.trim(),
    name.trim(),
    category,
    subcategory || '',
    material || '',
    unit || 'unidad',
    Number(current_stock || 0),
    Number(min_stock || 5),
    Number(unit_cost || 0),
    supplier || '',
    location || '',
    id
  );
  logAudit(req.user, 'Editó material en bodega', 'Inventario', `${sku} - ${name}`);
  res.json({ ok: true });
});

app.delete('/api/inventory/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM inventory_items WHERE id = ?').run(id);
  logAudit(req.user, 'Eliminó material de bodega', 'Inventario', `ID ${id}`);
  res.json({ ok: true });
});

app.post('/api/inventory/:id/movements', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const itemId = Number(req.params.id);
  const { movement_type, quantity, reason } = req.body as { movement_type: 'entrada' | 'salida' | 'ajuste'; quantity: number; reason?: string };
  const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(itemId) as { id: number; current_stock: number; name: string } | undefined;
  if (!item) {
    res.status(404).json({ error: 'Material no encontrado.' });
    return;
  }

  const qty = Number(quantity || 0);
  let newStock = item.current_stock;
  if (movement_type === 'entrada') newStock += qty;
  else if (movement_type === 'salida') newStock = Math.max(0, newStock - qty);
  else if (movement_type === 'ajuste') newStock = Math.max(0, qty);

  db.prepare("UPDATE inventory_items SET current_stock = ?, updated_at = datetime('now') WHERE id = ?").run(newStock, itemId);
  db.prepare('INSERT INTO inventory_movements (item_id, movement_type, quantity, reason, user_id) VALUES (?, ?, ?, ?, ?)').run(
    itemId,
    movement_type,
    qty,
    reason || '',
    req.user!.id
  );
  logAudit(req.user, `Movimiento inventario (${movement_type})`, 'Inventario', `${item.name}: ${qty}`);
  res.json({ current_stock: newStock });
});

// ==================== PAYROLL (FULL CRUD + DEDUCTIONS/JUSTIFICATION) ====================
app.get('/api/payroll/summary', authenticate, (req: AuthRequest, res) => {
  const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
  if (req.user?.role === 'lector') {
    res.status(403).json({ error: 'El rol Lector no tiene acceso a planillas.' });
    return;
  }

  if (isAdmin) {
    const employees = db
      .prepare(
        'SELECT id, full_name, role, phone, remuneration_type, base_salary, next_payment_date, active FROM users ORDER BY full_name ASC'
      )
      .all();
    const payments = db
      .prepare(
        `SELECT p.*, u.full_name as employee_name, u.role as employee_role
         FROM payroll_payments p
         JOIN users u ON u.id = p.user_id
         ORDER BY p.payment_date DESC, p.id DESC`
      )
      .all();
    res.json({ isAdmin: true, employees, payments });
    return;
  }

  const employee = db
    .prepare('SELECT id, full_name, role, remuneration_type, base_salary, next_payment_date FROM users WHERE id = ?')
    .get(req.user!.id);
  const payments = db
    .prepare('SELECT * FROM payroll_payments WHERE user_id = ? ORDER BY payment_date DESC, id DESC')
    .all(req.user!.id);
  res.json({ isAdmin: false, employees: employee ? [employee] : [], payments });
});

app.post('/api/payroll/payments', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const { user_id, payment_type, remuneration_scheme, amount, payment_date, next_scheduled_date, project_ref, status, notes } = req.body;
  if (!user_id || amount === undefined || !payment_date) {
    res.status(400).json({ error: 'Complete colaborador, monto y fecha.' });
    return;
  }
  const result = db
    .prepare(
      `INSERT INTO payroll_payments (user_id, payment_type, remuneration_scheme, amount, payment_date, next_scheduled_date, project_ref, status, notes, registered_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      user_id,
      payment_type || 'egreso_sueldo',
      remuneration_scheme || 'mensual',
      Number(amount),
      payment_date,
      next_scheduled_date || '',
      project_ref || '',
      status || 'pagado',
      notes || '',
      req.user!.id
    );

  if (next_scheduled_date) {
    db.prepare('UPDATE users SET next_payment_date = ? WHERE id = ?').run(next_scheduled_date, user_id);
  }
  logAudit(req.user, 'Registró pago de planilla', 'Planillas', `Colaborador ID ${user_id}, monto ${amount}`);
  res.status(201).json({ id: result.lastInsertRowid });
});

app.put('/api/payroll/payments/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { payment_type, remuneration_scheme, amount, payment_date, next_scheduled_date, project_ref, status, notes } = req.body;
  db.prepare(
    `UPDATE payroll_payments SET payment_type = ?, remuneration_scheme = ?, amount = ?, payment_date = ?, next_scheduled_date = ?, project_ref = ?, status = ?, notes = ?
     WHERE id = ?`
  ).run(payment_type, remuneration_scheme, Number(amount), payment_date, next_scheduled_date || '', project_ref || '', status, notes || '', id);
  logAudit(req.user, 'Editó pago de planilla', 'Planillas', `Pago ID ${id}`);
  res.json({ ok: true });
});

app.patch('/api/payroll/payments/:id/adjust', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { action_type, deduction_amount, justification } = req.body as {
    action_type: 'descontado' | 'anulado';
    deduction_amount?: number;
    justification: string;
  };
  if (!justification || !justification.trim()) {
    res.status(400).json({ error: 'Debe ingresar una justificación obligatoria.' });
    return;
  }
  const existing = db.prepare('SELECT amount FROM payroll_payments WHERE id = ?').get(id) as { amount: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Registro no encontrado.' });
    return;
  }

  const ded = action_type === 'anulado' ? existing.amount : Math.min(existing.amount, Math.max(0, Number(deduction_amount || 0)));
  const newAmount = Math.max(0, Number((existing.amount - ded).toFixed(2)));
  db.prepare('UPDATE payroll_payments SET amount = ?, deduction_amount = deduction_amount + ?, status = ?, justification = ? WHERE id = ?').run(
    newAmount,
    ded,
    action_type,
    justification.trim(),
    id
  );
  logAudit(req.user, `Planilla (${action_type})`, 'Planillas', `ID ${id} - Descuento: ${ded} - ${justification.trim()}`);
  res.json({ ok: true, newAmount });
});

app.delete('/api/payroll/payments/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM payroll_payments WHERE id = ?').run(id);
  logAudit(req.user, 'Eliminó registro de planilla', 'Planillas', `ID ${id}`);
  res.json({ ok: true });
});

// ==================== CREDITS & ACCOUNTS PAYABLE (FULL CRUD + EXTENSIONS) ====================
app.get('/api/credits', authenticate, requireRole('super_admin', 'admin'), (_req, res) => {
  const credits = db.prepare('SELECT * FROM credits ORDER BY id DESC').all() as Array<Record<string, unknown>>;
  const getPayments = db.prepare('SELECT * FROM credit_payments WHERE credit_id = ? ORDER BY payment_date DESC, id DESC');
  const getExtensions = db.prepare('SELECT * FROM credit_extensions WHERE credit_id = ? ORDER BY id DESC');

  const enriched = credits.map((c) => {
    const payments = getPayments.all(c.id as number) as Array<{ amount: number }>;
    const extensions = getExtensions.all(c.id as number);
    const paidTotal = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const pendingBalance = Math.max(0, Number(c.total_amount) - paidTotal);
    return {
      ...c,
      paid_total: paidTotal,
      pending_balance: pendingBalance,
      payments,
      extensions,
    };
  });
  res.json(enriched);
});

app.post('/api/credits', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const { lender_name, concept, total_amount, start_date, due_date, notes } = req.body;
  if (!lender_name || !concept || !total_amount || !start_date) {
    res.status(400).json({ error: 'Complete empresa otorgante, concepto, monto y fecha.' });
    return;
  }
  const result = db
    .prepare(
      `INSERT INTO credits (lender_name, concept, total_amount, start_date, due_date, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(lender_name.trim(), concept.trim(), Number(total_amount), start_date, due_date || '', notes || '', req.user!.id);
  logAudit(req.user, 'Registró línea de crédito', 'Finanzas', `${lender_name} - ${total_amount}`);
  res.status(201).json({ id: result.lastInsertRowid });
});

app.put('/api/credits/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { lender_name, concept, total_amount, start_date, due_date, notes } = req.body;
  db.prepare(
    `UPDATE credits SET lender_name = ?, concept = ?, total_amount = ?, start_date = ?, due_date = ?, notes = ? WHERE id = ?`
  ).run(lender_name.trim(), concept.trim(), Number(total_amount), start_date, due_date || '', notes || '', id);
  logAudit(req.user, 'Editó crédito', 'Finanzas', `${lender_name} (ID ${id})`);
  res.json({ ok: true });
});

app.patch('/api/credits/:id/extend', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { added_amount, reason } = req.body as { added_amount: number; reason: string };
  if (!added_amount || added_amount <= 0 || !reason?.trim()) {
    res.status(400).json({ error: 'Ingrese un monto válido y el motivo de la ampliación.' });
    return;
  }
  db.prepare("UPDATE credits SET total_amount = total_amount + ?, status = 'activo' WHERE id = ?").run(Number(added_amount), id);
  db.prepare('INSERT INTO credit_extensions (credit_id, added_amount, reason, user_id, user_name) VALUES (?, ?, ?, ?, ?)').run(
    id,
    Number(added_amount),
    reason.trim(),
    req.user!.id,
    req.user!.full_name
  );
  logAudit(req.user, 'Amplió línea de crédito', 'Finanzas', `Crédito ID ${id} +${added_amount} (${reason.trim()})`);
  res.json({ ok: true });
});

app.delete('/api/credits/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM credits WHERE id = ?').run(id);
  logAudit(req.user, 'Eliminó crédito', 'Finanzas', `ID ${id}`);
  res.json({ ok: true });
});

app.post('/api/credits/:id/payments', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const creditId = Number(req.params.id);
  const { amount, payment_date, payment_method, reference, notes } = req.body;
  const credit = db.prepare('SELECT * FROM credits WHERE id = ?').get(creditId) as { id: number; total_amount: number; lender_name: string } | undefined;
  if (!credit) {
    res.status(404).json({ error: 'Crédito no encontrado.' });
    return;
  }

  db.prepare(
    `INSERT INTO credit_payments (credit_id, amount, payment_date, payment_method, reference, notes, registered_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(creditId, Number(amount), payment_date, payment_method || 'transferencia', reference || '', notes || '', req.user!.id);

  const paidRow = db.prepare('SELECT COALESCE(SUM(amount), 0) as paid FROM credit_payments WHERE credit_id = ?').get(creditId) as { paid: number };
  const liquidated = paidRow.paid >= credit.total_amount;
  if (liquidated) {
    db.prepare("UPDATE credits SET status = 'liquidado' WHERE id = ?").run(creditId);
  }

  logAudit(req.user, 'Registró abono a crédito', 'Finanzas', `${credit.lender_name}: ${amount}`);
  res.status(201).json({ ok: true, paid_total: paidRow.paid, liquidated });
});

// ==================== SALES MODULE (CATALOG & ORDERS) ====================
app.get('/api/sales/products', authenticate, (_req, res) => {
  const products = db.prepare('SELECT * FROM sales_products ORDER BY id DESC').all();
  res.json(products);
});

app.post('/api/sales/products', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const { sku, name, category, subcategory, color_finish, price, unit, stock, description } = req.body;
  if (!sku || !name || !category) {
    res.status(400).json({ error: 'SKU, nombre y categoría son obligatorios.' });
    return;
  }
  try {
    const result = db
      .prepare(
        `INSERT INTO sales_products (sku, name, category, subcategory, color_finish, price, unit, stock, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sku.trim(),
        name.trim(),
        category,
        subcategory || '',
        color_finish || '',
        Number(price || 0),
        unit || 'unidad',
        Number(stock || 0),
        description || ''
      );
    logAudit(req.user, 'Creó producto de venta', 'Ventas', `${sku} - ${name}`);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'El SKU ya existe en el catálogo de ventas.' });
  }
});

app.put('/api/sales/products/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { sku, name, category, subcategory, color_finish, price, unit, stock, description, active } = req.body;
  db.prepare(
    `UPDATE sales_products SET sku = ?, name = ?, category = ?, subcategory = ?, color_finish = ?, price = ?, unit = ?, stock = ?, description = ?, active = ?
     WHERE id = ?`
  ).run(
    sku.trim(),
    name.trim(),
    category,
    subcategory || '',
    color_finish || '',
    Number(price || 0),
    unit || 'unidad',
    Number(stock || 0),
    description || '',
    active ? 1 : 0,
    id
  );
  logAudit(req.user, 'Editó producto de venta', 'Ventas', `${sku} - ${name}`);
  res.json({ ok: true });
});

app.delete('/api/sales/products/:id', authenticate, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM sales_products WHERE id = ?').run(id);
  logAudit(req.user, 'Eliminó producto de venta', 'Ventas', `ID ${id}`);
  res.json({ ok: true });
});

app.get('/api/sales/orders', authenticate, (_req, res) => {
  const orders = db
    .prepare(
      `SELECT s.*, c.first_name, c.last_name, u.full_name as seller_name
       FROM sales_orders s
       LEFT JOIN clients c ON c.id = s.client_id
       LEFT JOIN users u ON u.id = s.seller_id
       ORDER BY s.id DESC`
    )
    .all() as Array<Record<string, unknown>>;
  const getItems = db.prepare('SELECT * FROM sales_order_items WHERE sale_id = ?');
  res.json(orders.map((o) => ({ ...o, items: getItems.all(o.id as number) })));
});

app.post('/api/sales/orders', authenticate, requireRole('super_admin', 'admin', 'vendedor'), (req: AuthRequest, res) => {
  const { client_id, discount_type, discount_value, apply_tax, payment_method, notes, items } = req.body as {
    client_id?: number;
    discount_type?: 'amount' | 'percent';
    discount_value?: number;
    apply_tax?: boolean;
    payment_method?: string;
    notes?: string;
    items: Array<{ product_id: number; quantity: number }>;
  };

  if (!items || items.length === 0) {
    res.status(400).json({ error: 'Agregue al menos un producto a la venta.' });
    return;
  }

  const settings = db.prepare('SELECT tax_rate FROM settings WHERE id = 1').get() as { tax_rate: number };
  const taxRate = Number(settings?.tax_rate ?? 12);

  let subtotal = 0;
  const resolvedItems: Array<{
    product_id: number;
    product_name: string;
    category: string;
    subcategory: string;
    color_finish: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }> = [];

  for (const it of items) {
    const prod = db.prepare('SELECT * FROM sales_products WHERE id = ?').get(it.product_id) as
      | { id: number; name: string; category: string; subcategory: string; color_finish: string; price: number; stock: number }
      | undefined;
    if (!prod) continue;
    const qty = Math.max(1, Number(it.quantity || 1));
    const lineTotal = Number((prod.price * qty).toFixed(2));
    subtotal += lineTotal;
    resolvedItems.push({
      product_id: prod.id,
      product_name: prod.name,
      category: prod.category,
      subcategory: prod.subcategory,
      color_finish: prod.color_finish,
      quantity: qty,
      unit_price: prod.price,
      line_total: lineTotal,
    });
  }

  const dType = discount_type === 'percent' ? 'percent' : 'amount';
  const dVal = Math.max(0, Number(discount_value || 0));
  const discountAmount = dType === 'percent' ? Number(((subtotal * Math.min(100, dVal)) / 100).toFixed(2)) : Math.min(subtotal, dVal);
  const taxable = Math.max(0, subtotal - discountAmount);
  const useTax = apply_tax !== false;
  const taxAmount = useTax ? Number(((taxable * taxRate) / 100).toFixed(2)) : 0;
  const total = Number((taxable + taxAmount).toFixed(2));

  const countRow = db.prepare('SELECT COUNT(*) as c FROM sales_orders').get() as { c: number };
  const saleNumber = `VTA-${new Date().getFullYear()}-${String(countRow.c + 1).padStart(4, '0')}`;

  const sResult = db
    .prepare(
      `INSERT INTO sales_orders (sale_number, client_id, seller_id, subtotal, discount_type, discount_value, discount_amount, apply_tax, tax_amount, total, payment_method, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      saleNumber,
      client_id || null,
      req.user!.id,
      subtotal,
      dType,
      dVal,
      discountAmount,
      useTax ? 1 : 0,
      taxAmount,
      total,
      payment_method || 'efectivo',
      notes || ''
    );

  const saleId = Number(sResult.lastInsertRowid);
  const insItem = db.prepare(
    `INSERT INTO sales_order_items (sale_id, product_id, product_name, category, subcategory, color_finish, quantity, unit_price, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const decStock = db.prepare('UPDATE sales_products SET stock = MAX(0, stock - ?) WHERE id = ?');

  for (const ri of resolvedItems) {
    insItem.run(saleId, ri.product_id, ri.product_name, ri.category, ri.subcategory, ri.color_finish, ri.quantity, ri.unit_price, ri.line_total);
    decStock.run(ri.quantity, ri.product_id);
  }

  logAudit(req.user, 'Registró venta directa', 'Ventas', `${saleNumber} - Total: ${total}`);
  res.status(201).json({ id: saleId, sale_number: saleNumber, total });
});

// ==================== DASHBOARD, NOTIFICATIONS & AUDIT ====================
app.get('/api/notifications', authenticate, (_req: AuthRequest, res) => {
  const lowStock = db
    .prepare('SELECT id, sku, name, current_stock, min_stock, unit FROM inventory_items WHERE current_stock <= min_stock')
    .all();

  const upcomingVisits = db
    .prepare(
      `SELECT v.id, v.title, v.scheduled_date, v.scheduled_time, v.visit_type, c.first_name, c.last_name
       FROM visits v
       JOIN clients c ON c.id = v.client_id
       WHERE v.status IN ('programada', 'reprogramada')
         AND date(v.scheduled_date) >= date('now', '-1 day')
         AND date(v.scheduled_date) <= date('now', '+5 day')
       ORDER BY v.scheduled_date ASC, v.scheduled_time ASC`
    )
    .all();

  res.json({ lowStock, upcomingVisits });
});

app.get('/api/dashboard', authenticate, (_req, res) => {
  const quoteStats = db
    .prepare(
      `SELECT
        COUNT(*) as total_quotes,
        SUM(CASE WHEN status = 'enviada' THEN 1 ELSE 0 END) as sent_count,
        SUM(CASE WHEN status IN ('aprobada', 'en_taller', 'finalizada') THEN 1 ELSE 0 END) as approved_count,
        COALESCE(SUM(CASE WHEN status IN ('aprobada', 'en_taller', 'finalizada') THEN total ELSE 0 END), 0) as approved_amount,
        COALESCE(SUM(total), 0) as pipeline_amount
       FROM quotes`
    )
    .get();

  const salesStats = db
    .prepare('SELECT COUNT(*) as direct_sales_count, COALESCE(SUM(total), 0) as direct_sales_amount FROM sales_orders')
    .get();

  const categoryBreakdown = db
    .prepare(
      `SELECT category, COUNT(*) as items_count, COALESCE(SUM(line_total), 0) as total_amount
       FROM quote_items
       GROUP BY category
       ORDER BY total_amount DESC`
    )
    .all();

  const sellerPerformance = db
    .prepare(
      `SELECT u.full_name, u.role,
              COUNT(DISTINCT q.id) as quotes_count,
              SUM(CASE WHEN q.status IN ('aprobada', 'en_taller', 'finalizada') THEN 1 ELSE 0 END) as approved_count,
              COALESCE(SUM(CASE WHEN q.status IN ('aprobada', 'en_taller', 'finalizada') THEN q.total ELSE 0 END), 0) as total_sales,
              (SELECT COALESCE(SUM(s.total), 0) FROM sales_orders s WHERE s.seller_id = u.id) as direct_sales
       FROM users u
       LEFT JOIN quotes q ON q.created_by = u.id
       WHERE u.role IN ('vendedor', 'admin', 'super_admin')
       GROUP BY u.id
       ORDER BY (total_sales + direct_sales) DESC`
    )
    .all();

  const lowStockCount = (db.prepare('SELECT COUNT(*) as c FROM inventory_items WHERE current_stock <= min_stock').get() as { c: number }).c;
  const upcomingVisitsCount = (
    db.prepare("SELECT COUNT(*) as c FROM visits WHERE status IN ('programada', 'reprogramada')").get() as { c: number }
  ).c;
  const payrollOutflow = (
    db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payroll_payments WHERE status = 'pagado'").get() as { total: number }
  ).total;
  const creditsTotal = (db.prepare('SELECT COALESCE(SUM(total_amount), 0) as total FROM credits').get() as { total: number }).total;
  const creditsPaid = (db.prepare('SELECT COALESCE(SUM(amount), 0) as total FROM credit_payments').get() as { total: number }).total;

  res.json({
    quoteStats,
    salesStats,
    categoryBreakdown,
    sellerPerformance,
    lowStockCount,
    upcomingVisitsCount,
    payrollOutflow,
    creditsPending: Math.max(0, creditsTotal - creditsPaid),
  });
});

app.get('/api/audit', authenticate, requireRole('super_admin'), (_req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150').all();
  res.json(logs);
});

// ==================== SERVE FRONTEND IN PRODUCTION ====================
const distPath = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Sistema Integral de Cotizaciones API corriendo en http://localhost:${PORT}`);
});
