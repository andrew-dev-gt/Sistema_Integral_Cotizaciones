import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { execute, initDatabase, query, queryOne } from './db.js';
import {
  authenticate,
  logAudit,
  parsePermissions,
  requireRole,
  signToken,
  type AuthRequest,
  type UserRole,
} from './auth.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

const uploadsDir = path.resolve(process.cwd(), 'uploads', 'products');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos fallidos. Por seguridad, intente nuevamente en 15 minutos.' },
});

app.get('/api/health', async (_req, res) => {
  try {
    await queryOne('SELECT 1 as ok');
    res.json({ ok: true, db: 'mysql', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'DB error' });
  }
});

// ==================== PRODUCT IMAGE UPLOAD ====================
app.post('/api/upload/product-image', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { filename, dataUrl } = req.body as { filename?: string; dataUrl?: string };
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'Formato de imagen inválido.' });
    return;
  }
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
  if (!match) {
    res.status(400).json({ error: 'Solo se permiten imágenes PNG, JPG, WEBP o GIF.' });
    return;
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const base64Data = match[2];
  const safeBase = (filename || 'producto').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || 'producto';
  const finalName = `${Date.now()}-${safeBase}.${ext}`;
  const fullPath = path.join(uploadsDir, finalName);
  fs.writeFileSync(fullPath, Buffer.from(base64Data, 'base64'));
  res.status(201).json({ path: `/uploads/products/${finalName}` });
});

// ==================== AUTH & SETTINGS ====================
app.get('/api/public/branding', async (_req, res) => {
  const settings = await queryOne('SELECT company_name, company_subtitle, logo_data_url, currency_symbol FROM settings WHERE id = 1');
  res.json(settings || {});
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const { username, password, rememberMe } = req.body as { username?: string; password?: string; rememberMe?: boolean };
  if (!username || !password) {
    res.status(400).json({ error: 'Ingrese usuario y contraseña.' });
    return;
  }

  const user = await queryOne<{
    id: number;
    username: string;
    password_hash: string;
    full_name: string;
    email: string;
    phone: string;
    role: UserRole;
    active: number;
    permissions_json: string;
  }>('SELECT id, username, password_hash, full_name, email, phone, role, active, permissions_json FROM users WHERE username = ?', [
    username.trim(),
  ]);

  if (!user || !user.active || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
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
  const token = signToken(
    {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
    },
    rememberMe ? '7d' : '12h'
  );
  await logAudit(authUser, 'Inicio de sesión', 'Autenticación', `Usuario ${user.username} ingresó al portal`);
  res.json({ token, user: authUser });
});

app.get('/api/auth/me', authenticate, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

app.get('/api/settings', authenticate, async (_req, res) => {
  const settings = await queryOne<Record<string, unknown>>('SELECT * FROM settings WHERE id = 1');
  if (settings) {
    settings.tax_rate = Number(settings.tax_rate ?? 12);
    settings.default_margin = Number(settings.default_margin ?? 30);
  }
  res.json(settings);
});

app.put('/api/settings', authenticate, requireRole('super_admin'), async (req: AuthRequest, res) => {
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

  await execute(
    `UPDATE settings SET
      company_name = ?, company_subtitle = ?, company_phone = ?, company_email = ?,
      company_address = ?, company_nit = ?, currency_symbol = ?, tax_rate = ?,
      default_margin = ?, logo_data_url = ?
    WHERE id = 1`,
    [
      company_name,
      company_subtitle,
      company_phone,
      company_email,
      company_address,
      company_nit,
      currency_symbol || 'Q',
      Number(tax_rate ?? 12),
      Number(default_margin ?? 30),
      logo_data_url || '',
    ]
  );

  await logAudit(req.user, 'Actualizó configuración global', 'Configuración', company_name);
  res.json(await queryOne('SELECT * FROM settings WHERE id = 1'));
});

// ==================== CATALOGS ====================
app.get('/api/catalogs', authenticate, async (_req, res) => {
  const colors = await query('SELECT * FROM colors ORDER BY name ASC');
  const subcategories = await query('SELECT * FROM subcategories ORDER BY category ASC, name ASC');
  res.json({ colors, subcategories });
});

app.post('/api/colors', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { name, hex_code } = req.body as { name: string; hex_code?: string };
  if (!name?.trim()) {
    res.status(400).json({ error: 'Ingrese el nombre del color.' });
    return;
  }
  try {
    const result = await execute('INSERT INTO colors (name, hex_code) VALUES (?, ?)', [name.trim(), hex_code || '#64748b']);
    await logAudit(req.user, 'Agregó color', 'Catálogos', name.trim());
    res.status(201).json(await queryOne('SELECT * FROM colors WHERE id = ?', [result.insertId]));
  } catch {
    res.status(409).json({ error: 'Ese color ya existe.' });
  }
});

app.post('/api/subcategories', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { category, name } = req.body as { category: string; name: string };
  if (!category || !name?.trim()) {
    res.status(400).json({ error: 'Categoría y subcategoría son obligatorias.' });
    return;
  }
  try {
    const result = await execute('INSERT INTO subcategories (category, name) VALUES (?, ?)', [category, name.trim()]);
    await logAudit(req.user, 'Agregó subcategoría', 'Catálogos', `${category} -> ${name.trim()}`);
    res.status(201).json(await queryOne('SELECT * FROM subcategories WHERE id = ?', [result.insertId]));
  } catch {
    res.status(409).json({ error: 'Esa subcategoría ya existe.' });
  }
});

// ==================== USERS (HIERARCHY & GRANULAR CRUD) ====================
app.get('/api/users', authenticate, async (req: AuthRequest, res) => {
  if (req.user?.role === 'super_admin' || req.user?.role === 'admin') {
    const users = await query<{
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
    }>(
      'SELECT id, username, full_name, email, phone, role, active, remuneration_type, base_salary, next_payment_date, permissions_json, created_at FROM users ORDER BY id ASC'
    );
    res.json(
      users.map((u) => ({
        ...u,
        base_salary: Number(u.base_salary || 0),
        permissions: parsePermissions(u.role, u.permissions_json),
      }))
    );
    return;
  }
  res.json(await query('SELECT id, full_name, role, phone FROM users WHERE active = 1 ORDER BY full_name ASC'));
});

app.post('/api/users', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const { username, password, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date, permissions } = req.body;
  if (!username || !password || !full_name || !email || !role) {
    res.status(400).json({ error: 'Complete los campos obligatorios del usuario.' });
    return;
  }
  if ((role === 'super_admin' || role === 'admin') && req.user?.role !== 'super_admin') {
    res.status(403).json({ error: 'Solo Super Admin puede crear Administradores o Super Admin.' });
    return;
  }
  try {
    const hash = bcrypt.hashSync(password, 10);
    const permJson = permissions ? JSON.stringify(permissions) : '';
    const result = await execute(
      `INSERT INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date, permissions_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        username.trim(),
        hash,
        full_name.trim(),
        email.trim(),
        phone || '',
        role,
        remuneration_type || 'mensual',
        Number(base_salary || 0),
        next_payment_date || '',
        permJson,
      ]
    );
    await logAudit(req.user, 'Creó usuario', 'Usuarios', `${full_name} (${role})`);
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(409).json({ error: 'El nombre de usuario ya existe.' });
  }
});

app.put('/api/users/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { full_name, email, phone, role, active, password, remuneration_type, base_salary, next_payment_date, permissions } = req.body;
  const existing = await queryOne<{ role: UserRole }>('SELECT role FROM users WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  // Hierarchy: Admin cannot modify Super Admin or another Admin
  if (req.user?.role === 'admin' && (existing.role === 'super_admin' || existing.role === 'admin')) {
    res.status(403).json({ error: 'Un Administrador no tiene permisos para modificar a otros Administradores o Super Admin.' });
    return;
  }
  if (req.user?.role === 'admin' && (role === 'super_admin' || role === 'admin')) {
    res.status(403).json({ error: 'Solo Super Admin puede asignar roles de Administrador o Super Admin.' });
    return;
  }

  const permJson = permissions ? JSON.stringify(permissions) : '';
  await execute(
    `UPDATE users SET full_name = ?, email = ?, phone = ?, role = ?, active = ?, remuneration_type = ?, base_salary = ?, next_payment_date = ?, permissions_json = ?
     WHERE id = ?`,
    [full_name, email, phone || '', role, active ? 1 : 0, remuneration_type || 'mensual', Number(base_salary || 0), next_payment_date || '', permJson, id]
  );

  if (password && String(password).trim().length >= 4) {
    const hash = bcrypt.hashSync(String(password), 10);
    await execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, id]);
  }

  await logAudit(req.user, 'Actualizó usuario/permisos', 'Usuarios', `ID ${id} - ${full_name} (${role})`);
  res.json({ ok: true });
});

app.delete('/api/users/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.user?.id) {
    res.status(400).json({ error: 'No puede eliminar su propio usuario.' });
    return;
  }
  const existing = await queryOne<{ role: UserRole; full_name: string }>('SELECT role, full_name FROM users WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  if (req.user?.role === 'admin' && (existing.role === 'super_admin' || existing.role === 'admin')) {
    res.status(403).json({ error: 'Un Administrador no puede eliminar a otros Administradores o Super Admin.' });
    return;
  }
  await execute('DELETE FROM users WHERE id = ?', [id]);
  await logAudit(req.user, 'Eliminó usuario', 'Usuarios', `${existing.full_name} (ID ${id})`);
  res.json({ ok: true });
});

// ==================== CLIENTS ====================
app.get('/api/clients', authenticate, async (_req, res) => {
  res.json(await query('SELECT * FROM clients ORDER BY id DESC'));
});

app.post('/api/clients', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { first_name, last_name, address, phone, whatsapp, email, nit, location_ref, notes } = req.body;
  if (!first_name || !last_name || !address || !phone || !whatsapp || !email) {
    res.status(400).json({ error: 'Complete todos los campos obligatorios del cliente.' });
    return;
  }
  const result = await execute(
    `INSERT INTO clients (first_name, last_name, address, phone, whatsapp, email, nit, location_ref, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [first_name.trim(), last_name.trim(), address.trim(), phone.trim(), whatsapp.trim(), email.trim(), nit || '', location_ref || '', notes || '', req.user!.id]
  );
  await logAudit(req.user, 'Registró cliente', 'Clientes', `${first_name} ${last_name}`);
  res.status(201).json(await queryOne('SELECT * FROM clients WHERE id = ?', [result.insertId]));
});

app.put('/api/clients/:id', authenticate, async (req: AuthRequest, res) => {
  const canEditClient = req.user?.role === 'super_admin' || req.user?.role === 'admin' || req.user?.permissions?.actions?.clients?.edit;
  if (!canEditClient) {
    res.status(403).json({ error: 'No tiene permiso para editar clientes.' });
    return;
  }
  const id = Number(req.params.id);
  const { first_name, last_name, address, phone, whatsapp, email, nit, location_ref, notes } = req.body;
  await execute(
    `UPDATE clients SET first_name = ?, last_name = ?, address = ?, phone = ?, whatsapp = ?, email = ?, nit = ?, location_ref = ?, notes = ? WHERE id = ?`,
    [first_name, last_name, address, phone, whatsapp, email, nit || '', location_ref || '', notes || '', id]
  );
  await logAudit(req.user, 'Actualizó cliente', 'Clientes', `${first_name} ${last_name}`);
  res.json(await queryOne('SELECT * FROM clients WHERE id = ?', [id]));
});

app.delete('/api/clients/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM clients WHERE id = ?', [id]);
  await logAudit(req.user, 'Eliminó cliente', 'Clientes', `ID ${id}`);
  res.json({ ok: true });
});

// ==================== QUOTES (NEW FORMULA + ROOMS) ====================
interface IncomingQuoteItem {
  category: string;
  subcategory?: string;
  floor_level?: string;
  room_area?: string;
  code: string;
  name: string;
  measure_mode: 'area' | 'lineal';
  width: number;
  height: number;
  linear_meters: number;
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
    const margin = Number(item.margin_pct || 0);

    // Formula requested: (Total Metros * Costo de material) + Mano de obra + Margen
    const unitPrice = Number((totalMeters * mat + lab + margin).toFixed(2));
    const pricePerMeter = Number((unitPrice / totalMeters).toFixed(2));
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

app.get('/api/quotes', authenticate, async (req: AuthRequest, res) => {
  const isWorkshopView = req.user?.role === 'lector' || req.user?.role === 'taller';
  const quotes = await query<Record<string, unknown>>(
    `SELECT q.*, c.first_name, c.last_name, c.phone as client_phone, c.whatsapp as client_whatsapp, c.email as client_email, c.nit as client_nit,
            u.full_name as creator_name, u2.full_name as updater_name
     FROM quotes q
     JOIN clients c ON c.id = q.client_id
     LEFT JOIN users u ON u.id = q.created_by
     LEFT JOIN users u2 ON u2.id = q.updated_by
     ${isWorkshopView ? "WHERE q.status IN ('aprobada', 'en_taller', 'finalizada')" : ''}
     ORDER BY q.id DESC`
  );

  const enriched = await Promise.all(
    quotes.map(async (q) => {
      const items = await query<Record<string, unknown>>('SELECT * FROM quote_items WHERE quote_id = ? ORDER BY floor_level ASC, id ASC', [q.id]);
      const history = await query('SELECT * FROM quote_history WHERE quote_id = ? ORDER BY id DESC', [q.id]);
      return {
        ...q,
        subtotal: Number(q.subtotal || 0),
        discount_value: Number(q.discount_value || 0),
        discount: Number(q.discount || 0),
        tax_amount: Number(q.tax_amount || 0),
        total: Number(q.total || 0),
        items: items.map((it) => ({
          ...it,
          width: Number(it.width || 0),
          height: Number(it.height || 0),
          linear_meters: Number(it.linear_meters || 0),
          total_meters: Number(it.total_meters || 0),
          price_per_meter: Number(it.price_per_meter || 0),
          material_cost: Number(it.material_cost || 0),
          labor_cost: Number(it.labor_cost || 0),
          margin_pct: Number(it.margin_pct || 0),
          unit_price: Number(it.unit_price || 0),
          line_total: Number(it.line_total || 0),
        })),
        history,
      };
    })
  );
  res.json(enriched);
});

app.post('/api/quotes', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { client_id, project_name, project_address, total_levels, status, discount_type, discount_value, apply_tax, notes, valid_until, items } = req.body;
  if (!client_id || !project_name || !items || items.length === 0) {
    res.status(400).json({ error: 'Seleccione un cliente, nombre de proyecto y al menos un elemento.' });
    return;
  }

  const settings = await queryOne<{ tax_rate: number }>('SELECT tax_rate FROM settings WHERE id = 1');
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

  const countRow = await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM quotes');
  const quoteNumber = `COT-${new Date().getFullYear()}-${String(Number(countRow?.c || 0) + 1).padStart(3, '0')}`;

  const qResult = await execute(
    `INSERT INTO quotes (quote_number, client_id, project_name, project_address, total_levels, status, subtotal, discount_type, discount_value, discount, apply_tax, tax_amount, total, notes, valid_until, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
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
      req.user!.id,
    ]
  );

  const quoteId = qResult.insertId;
  for (const it of computedItems) {
    await execute(
      `INSERT INTO quote_items (quote_id, category, subcategory, floor_level, room_area, code, name, measure_mode, width, height, linear_meters, total_meters, price_per_meter, color_finish, material_spec, quantity, material_cost, labor_cost, margin_pct, unit_price, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quoteId,
        it.category,
        it.subcategory || '',
        it.floor_level || 'Nivel 1',
        it.room_area || '',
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
        it.line_total,
      ]
    );
  }

  await execute('INSERT INTO quote_history (quote_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)', [
    quoteId,
    req.user!.id,
    req.user!.full_name,
    `Creación inicial (${computedItems.length} elemento(s), ${total_levels || 1} nivel(es))`,
  ]);

  await logAudit(req.user, 'Creó cotización', 'Cotizaciones', `${quoteNumber} - ${project_name}`);
  res.status(201).json({ id: quoteId, quote_number: quoteNumber });
});

app.put('/api/quotes/:id', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const quoteId = Number(req.params.id);
  const existing = await queryOne<{ quote_number: string }>('SELECT quote_number FROM quotes WHERE id = ?', [quoteId]);
  if (!existing) {
    res.status(404).json({ error: 'Cotización no encontrada.' });
    return;
  }

  const { client_id, project_name, project_address, total_levels, status, discount_type, discount_value, apply_tax, notes, valid_until, items, change_note } =
    req.body;

  const settings = await queryOne<{ tax_rate: number }>('SELECT tax_rate FROM settings WHERE id = 1');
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

  await execute(
    `UPDATE quotes SET
       client_id = ?, project_name = ?, project_address = ?, total_levels = ?, status = ?,
       subtotal = ?, discount_type = ?, discount_value = ?, discount = ?, apply_tax = ?, tax_amount = ?, total = ?,
       notes = ?, valid_until = ?, updated_by = ?
     WHERE id = ?`,
    [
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
      quoteId,
    ]
  );

  await execute('DELETE FROM quote_items WHERE quote_id = ?', [quoteId]);
  for (const it of computedItems) {
    await execute(
      `INSERT INTO quote_items (quote_id, category, subcategory, floor_level, room_area, code, name, measure_mode, width, height, linear_meters, total_meters, price_per_meter, color_finish, material_spec, quantity, material_cost, labor_cost, margin_pct, unit_price, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quoteId,
        it.category,
        it.subcategory || '',
        it.floor_level || 'Nivel 1',
        it.room_area || '',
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
        it.line_total,
      ]
    );
  }

  const summary = change_note?.trim() ? change_note.trim() : `Actualización (${computedItems.length} elemento(s), Total: ${total})`;
  await execute('INSERT INTO quote_history (quote_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)', [
    quoteId,
    req.user!.id,
    req.user!.full_name,
    summary,
  ]);

  await logAudit(req.user, 'Editó cotización', 'Cotizaciones', `${existing.quote_number} - ${summary}`);
  res.json({ ok: true });
});

app.patch('/api/quotes/:id/status', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body as { status: string };
  await execute('UPDATE quotes SET status = ?, updated_by = ? WHERE id = ?', [status, req.user!.id, id]);
  await execute('INSERT INTO quote_history (quote_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)', [
    id,
    req.user!.id,
    req.user!.full_name,
    `Cambió estado a: ${status.toUpperCase()}`,
  ]);
  await logAudit(req.user, 'Cambió estado de cotización', 'Cotizaciones', `ID ${id} -> ${status}`);
  res.json({ ok: true });
});

app.delete('/api/quotes/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM quotes WHERE id = ?', [id]);
  await logAudit(req.user, 'Eliminó cotización', 'Cotizaciones', `ID ${id}`);
  res.json({ ok: true });
});

// ==================== VISITS (LINKED TO QUOTES) ====================
app.get('/api/visits', authenticate, async (_req, res) => {
  const visits = await query<Record<string, unknown>>(
    `SELECT v.*, c.first_name, c.last_name, c.phone as client_phone, c.whatsapp as client_whatsapp,
            q.quote_number, q.project_name as quote_project_name
     FROM visits v
     JOIN clients c ON c.id = v.client_id
     LEFT JOIN quotes q ON q.id = v.quote_id
     ORDER BY v.scheduled_date ASC, v.scheduled_time ASC`
  );
  const enriched = await Promise.all(
    visits.map(async (v) => ({
      ...v,
      assignees: await query(
        `SELECT u.id, u.full_name, u.phone, u.role FROM visit_assignees va JOIN users u ON u.id = va.user_id WHERE va.visit_id = ?`,
        [v.id]
      ),
    }))
  );
  res.json(enriched);
});

app.post('/api/visits', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { client_id, quote_id, visit_type, title, scheduled_date, scheduled_time, address, notes, assignee_ids } = req.body;
  if (!client_id || !title || !scheduled_date || !scheduled_time || !address) {
    res.status(400).json({ error: 'Complete los datos de la visita.' });
    return;
  }
  const result = await execute(
    `INSERT INTO visits (client_id, quote_id, visit_type, title, scheduled_date, scheduled_time, address, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [client_id, quote_id || null, visit_type || 'toma_medidas', title, scheduled_date, scheduled_time, address, notes || '', req.user!.id]
  );
  const visitId = result.insertId;
  for (const uid of assignee_ids || []) {
    await execute('INSERT IGNORE INTO visit_assignees (visit_id, user_id) VALUES (?, ?)', [visitId, uid]);
  }
  await logAudit(req.user, 'Programó visita', 'Agenda', `${title} (${scheduled_date} ${scheduled_time})`);
  res.status(201).json({ id: visitId });
});

app.patch('/api/visits/:id/reschedule', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { scheduled_date, scheduled_time, notes } = req.body;
  await execute("UPDATE visits SET scheduled_date = ?, scheduled_time = ?, status = 'reprogramada', notes = COALESCE(?, notes) WHERE id = ?", [
    scheduled_date,
    scheduled_time,
    notes ?? null,
    id,
  ]);
  await logAudit(req.user, 'Reprogramó visita', 'Agenda', `Visita ID ${id} -> ${scheduled_date} ${scheduled_time}`);
  res.json({ ok: true });
});

app.patch('/api/visits/:id/complete', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { field_observations, field_measurements } = req.body;
  await execute("UPDATE visits SET status = 'realizada', field_observations = ?, field_measurements = ?, completed_at = NOW() WHERE id = ?", [
    field_observations || '',
    field_measurements || '',
    id,
  ]);
  await logAudit(req.user, 'Completó visita en campo', 'Agenda', `Visita ID ${id}`);
  res.json({ ok: true });
});

app.delete('/api/visits/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM visits WHERE id = ?', [id]);
  await logAudit(req.user, 'Eliminó visita', 'Agenda', `Visita ID ${id}`);
  res.json({ ok: true });
});

// ==================== INVENTORY ====================
app.get('/api/inventory', authenticate, async (_req, res) => {
  const items = await query<Record<string, unknown>>('SELECT * FROM inventory_items ORDER BY (current_stock <= min_stock) DESC, name ASC');
  const movements = await query<Record<string, unknown>>(
    `SELECT m.*, i.name as item_name, i.sku, u.full_name as user_name
     FROM inventory_movements m
     JOIN inventory_items i ON i.id = m.item_id
     LEFT JOIN users u ON u.id = m.user_id
     ORDER BY m.id DESC LIMIT 50`
  );
  res.json({
    items: items.map((i) => ({
      ...i,
      current_stock: Number(i.current_stock || 0),
      min_stock: Number(i.min_stock || 0),
      unit_cost: Number(i.unit_cost || 0),
    })),
    movements: movements.map((m) => ({ ...m, quantity: Number(m.quantity || 0) })),
  });
});

app.post('/api/inventory', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const { sku, name, category, subcategory, material, unit, current_stock, min_stock, unit_cost, supplier, location, image_path } = req.body;
  if (!sku || !name || !category) {
    res.status(400).json({ error: 'SKU, nombre y categoría son obligatorios.' });
    return;
  }
  try {
    const result = await execute(
      `INSERT INTO inventory_items (sku, name, category, subcategory, material, unit, current_stock, min_stock, unit_cost, supplier, location, image_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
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
        image_path || '',
      ]
    );
    await logAudit(req.user, 'Agregó material a bodega', 'Inventario', `${sku} - ${name}`);
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(409).json({ error: 'El SKU ya existe en inventario.' });
  }
});

app.put('/api/inventory/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { sku, name, category, subcategory, material, unit, current_stock, min_stock, unit_cost, supplier, location, image_path } = req.body;
  await execute(
    `UPDATE inventory_items SET sku = ?, name = ?, category = ?, subcategory = ?, material = ?, unit = ?, current_stock = ?, min_stock = ?, unit_cost = ?, supplier = ?, location = ?, image_path = ? WHERE id = ?`,
    [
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
      image_path || '',
      id,
    ]
  );
  await logAudit(req.user, 'Editó material en bodega', 'Inventario', `${sku} - ${name}`);
  res.json({ ok: true });
});

app.delete('/api/inventory/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM inventory_items WHERE id = ?', [id]);
  await logAudit(req.user, 'Eliminó material de bodega', 'Inventario', `ID ${id}`);
  res.json({ ok: true });
});

app.post('/api/inventory/:id/movements', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const itemId = Number(req.params.id);
  const { movement_type, quantity, reason } = req.body as { movement_type: 'entrada' | 'salida' | 'ajuste'; quantity: number; reason?: string };
  const item = await queryOne<{ id: number; current_stock: number; name: string }>('SELECT id, current_stock, name FROM inventory_items WHERE id = ?', [itemId]);
  if (!item) {
    res.status(404).json({ error: 'Material no encontrado.' });
    return;
  }

  const qty = Number(quantity || 0);
  let newStock = Number(item.current_stock);
  if (movement_type === 'entrada') newStock += qty;
  else if (movement_type === 'salida') newStock = Math.max(0, newStock - qty);
  else if (movement_type === 'ajuste') newStock = Math.max(0, qty);

  await execute('UPDATE inventory_items SET current_stock = ? WHERE id = ?', [newStock, itemId]);
  await execute('INSERT INTO inventory_movements (item_id, movement_type, quantity, reason, user_id) VALUES (?, ?, ?, ?, ?)', [
    itemId,
    movement_type,
    qty,
    reason || '',
    req.user!.id,
  ]);
  await logAudit(req.user, `Movimiento inventario (${movement_type})`, 'Inventario', `${item.name}: ${qty}`);
  res.json({ current_stock: newStock });
});

// ==================== PAYROLL (HISTORY + FIXED DEDUCTIONS) ====================
app.get('/api/payroll/summary', authenticate, async (req: AuthRequest, res) => {
  const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
  if (req.user?.role === 'lector' || req.user?.role === 'taller') {
    res.status(403).json({ error: 'No tiene acceso a planillas.' });
    return;
  }
  if (isAdmin) {
    const employees = await query<Record<string, unknown>>(
      'SELECT id, full_name, role, phone, remuneration_type, base_salary, next_payment_date, active FROM users ORDER BY full_name ASC'
    );
    const payments = await query<Record<string, unknown>>(
      `SELECT p.*, u.full_name as employee_name, u.role as employee_role FROM payroll_payments p JOIN users u ON u.id = p.user_id ORDER BY p.payment_date DESC, p.id DESC`
    );
    const history = await query('SELECT * FROM payroll_history ORDER BY id DESC LIMIT 100');
    res.json({
      isAdmin: true,
      employees: employees.map((e) => ({ ...e, base_salary: Number(e.base_salary || 0) })),
      payments: payments.map((p) => ({ ...p, amount: Number(p.amount || 0), deduction_amount: Number(p.deduction_amount || 0) })),
      history,
    });
    return;
  }
  const employee = await queryOne<Record<string, unknown>>(
    'SELECT id, full_name, role, remuneration_type, base_salary, next_payment_date FROM users WHERE id = ?',
    [req.user!.id]
  );
  const payments = await query<Record<string, unknown>>('SELECT * FROM payroll_payments WHERE user_id = ? ORDER BY payment_date DESC, id DESC', [req.user!.id]);
  res.json({
    isAdmin: false,
    employees: employee ? [{ ...employee, base_salary: Number(employee.base_salary || 0) }] : [],
    payments: payments.map((p) => ({ ...p, amount: Number(p.amount || 0), deduction_amount: Number(p.deduction_amount || 0) })),
    history: [],
  });
});

app.post('/api/payroll/payments', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const { user_id, payment_type, remuneration_scheme, amount, payment_date, next_scheduled_date, project_ref, status, notes } = req.body;
  if (!user_id || amount === undefined || !payment_date) {
    res.status(400).json({ error: 'Complete colaborador, monto y fecha.' });
    return;
  }
  const result = await execute(
    `INSERT INTO payroll_payments (user_id, payment_type, remuneration_scheme, amount, payment_date, next_scheduled_date, project_ref, status, notes, registered_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [user_id, payment_type || 'egreso_sueldo', remuneration_scheme || 'mensual', Number(amount), payment_date, next_scheduled_date || '', project_ref || '', status || 'pagado', notes || '', req.user!.id]
  );
  if (next_scheduled_date) {
    await execute('UPDATE users SET next_payment_date = ? WHERE id = ?', [next_scheduled_date, user_id]);
  }
  await execute('INSERT INTO payroll_history (payment_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)', [
    result.insertId,
    req.user!.id,
    req.user!.full_name,
    `Registró pago #${result.insertId} por ${Number(amount).toFixed(2)} (${status || 'pagado'})`,
  ]);
  await logAudit(req.user, 'Registró pago de planilla', 'Planillas', `Colaborador ID ${user_id}, monto ${amount}`);
  res.status(201).json({ id: result.insertId });
});

app.put('/api/payroll/payments/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { payment_type, remuneration_scheme, amount, payment_date, next_scheduled_date, project_ref, status, notes } = req.body;
  await execute(
    `UPDATE payroll_payments SET payment_type = ?, remuneration_scheme = ?, amount = ?, payment_date = ?, next_scheduled_date = ?, project_ref = ?, status = ?, notes = ? WHERE id = ?`,
    [payment_type, remuneration_scheme, Number(amount), payment_date, next_scheduled_date || '', project_ref || '', status, notes || '', id]
  );
  await execute('INSERT INTO payroll_history (payment_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)', [
    id,
    req.user!.id,
    req.user!.full_name,
    `Editó pago #${id} — Nuevo monto: ${Number(amount).toFixed(2)}, Estado: ${status}`,
  ]);
  await logAudit(req.user, 'Editó pago de planilla', 'Planillas', `Pago ID ${id}`);
  res.json({ ok: true });
});

app.patch('/api/payroll/payments/:id/adjust', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { action_type, deduction_amount, justification } = req.body as { action_type: 'descontado' | 'anulado'; deduction_amount?: number; justification: string };
  if (!justification?.trim()) {
    res.status(400).json({ error: 'Debe ingresar una justificación obligatoria.' });
    return;
  }
  const existing = await queryOne<{ amount: number; status: string }>('SELECT amount, status FROM payroll_payments WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Registro no encontrado.' });
    return;
  }
  const currAmt = Number(existing.amount);
  const ded = action_type === 'anulado' ? currAmt : Math.min(currAmt, Math.max(0, Number(deduction_amount || 0)));
  const newAmount = Math.max(0, Number((currAmt - ded).toFixed(2)));
  // Keep status as 'descontado' (or 'anulado' if full cancel) without losing remaining amount
  await execute('UPDATE payroll_payments SET amount = ?, deduction_amount = deduction_amount + ?, status = ?, justification = ? WHERE id = ?', [
    newAmount,
    ded,
    action_type,
    justification.trim(),
    id,
  ]);
  await execute('INSERT INTO payroll_history (payment_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)', [
    id,
    req.user!.id,
    req.user!.full_name,
    `Aplicó ${action_type} de ${ded.toFixed(2)} al pago #${id} (restante: ${newAmount.toFixed(2)}) — Motivo: ${justification.trim()}`,
  ]);
  await logAudit(req.user, `Planilla (${action_type})`, 'Planillas', `ID ${id} - Descuento: ${ded} - ${justification.trim()}`);
  res.json({ ok: true, newAmount });
});

app.delete('/api/payroll/payments/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM payroll_payments WHERE id = ?', [id]);
  await execute('INSERT INTO payroll_history (payment_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)', [
    id,
    req.user!.id,
    req.user!.full_name,
    `Eliminó registro de planilla #${id}`,
  ]);
  await logAudit(req.user, 'Eliminó registro de planilla', 'Planillas', `ID ${id}`);
  res.json({ ok: true });
});

// ==================== CREDITS (FIX NaN + USER AUDIT ON ABONOS) ====================
app.get('/api/credits', authenticate, requireRole('super_admin', 'admin'), async (_req, res) => {
  const credits = await query<Record<string, unknown>>('SELECT * FROM credits ORDER BY id DESC');
  const enriched = await Promise.all(
    credits.map(async (c) => {
      const payments = await query<Record<string, unknown>>(
        `SELECT cp.*, u.full_name as registered_by_name
         FROM credit_payments cp
         LEFT JOIN users u ON u.id = cp.registered_by
         WHERE cp.credit_id = ?
         ORDER BY cp.payment_date DESC, cp.id DESC`,
        [c.id]
      );
      const extensions = await query<Record<string, unknown>>('SELECT * FROM credit_extensions WHERE credit_id = ? ORDER BY id DESC', [c.id]);
      const totalAmount = Number(c.total_amount || 0);
      const paidTotal = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const pendingBalance = Math.max(0, Number((totalAmount - paidTotal).toFixed(2)));
      return {
        ...c,
        total_amount: totalAmount,
        paid_total: Number(paidTotal.toFixed(2)),
        pending_balance: pendingBalance,
        payments: payments.map((p) => ({ ...p, amount: Number(p.amount || 0) })),
        extensions: extensions.map((ex) => ({ ...ex, added_amount: Number(ex.added_amount || 0) })),
      };
    })
  );
  res.json(enriched);
});

app.post('/api/credits', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const { lender_name, concept, total_amount, start_date, due_date, notes } = req.body;
  if (!lender_name || !concept || !total_amount || !start_date) {
    res.status(400).json({ error: 'Complete empresa otorgante, concepto, monto y fecha.' });
    return;
  }
  const result = await execute(
    `INSERT INTO credits (lender_name, concept, total_amount, start_date, due_date, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [lender_name.trim(), concept.trim(), Number(total_amount), start_date, due_date || '', notes || '', req.user!.id]
  );
  await logAudit(req.user, 'Registró línea de crédito', 'Finanzas', `${lender_name} - ${total_amount}`);
  res.status(201).json({ id: result.insertId });
});

app.put('/api/credits/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { lender_name, concept, total_amount, start_date, due_date, notes } = req.body;
  await execute(`UPDATE credits SET lender_name = ?, concept = ?, total_amount = ?, start_date = ?, due_date = ?, notes = ? WHERE id = ?`, [
    lender_name.trim(),
    concept.trim(),
    Number(total_amount),
    start_date,
    due_date || '',
    notes || '',
    id,
  ]);
  await logAudit(req.user, 'Editó crédito', 'Finanzas', `${lender_name} (ID ${id})`);
  res.json({ ok: true });
});

app.patch('/api/credits/:id/extend', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { added_amount, reason } = req.body as { added_amount: number; reason: string };
  if (!added_amount || added_amount <= 0 || !reason?.trim()) {
    res.status(400).json({ error: 'Ingrese un monto válido y el motivo de la ampliación.' });
    return;
  }
  await execute("UPDATE credits SET total_amount = total_amount + ?, status = 'activo' WHERE id = ?", [Number(added_amount), id]);
  await execute('INSERT INTO credit_extensions (credit_id, added_amount, reason, user_id, user_name) VALUES (?, ?, ?, ?, ?)', [
    id,
    Number(added_amount),
    reason.trim(),
    req.user!.id,
    req.user!.full_name,
  ]);
  await logAudit(req.user, 'Amplió línea de crédito', 'Finanzas', `Crédito ID ${id} +${added_amount}`);
  res.json({ ok: true });
});

app.delete('/api/credits/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM credits WHERE id = ?', [id]);
  await logAudit(req.user, 'Eliminó crédito', 'Finanzas', `ID ${id}`);
  res.json({ ok: true });
});

app.post('/api/credits/:id/payments', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const creditId = Number(req.params.id);
  const { amount, payment_date, payment_method, reference, notes } = req.body;
  const credit = await queryOne<{ id: number; total_amount: number; lender_name: string }>('SELECT id, total_amount, lender_name FROM credits WHERE id = ?', [
    creditId,
  ]);
  if (!credit) {
    res.status(404).json({ error: 'Crédito no encontrado.' });
    return;
  }
  await execute(
    `INSERT INTO credit_payments (credit_id, amount, payment_date, payment_method, reference, notes, registered_by) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [creditId, Number(amount), payment_date, payment_method || 'transferencia', reference || '', notes || '', req.user!.id]
  );
  const paidRow = await queryOne<{ paid: number }>('SELECT COALESCE(SUM(amount), 0) as paid FROM credit_payments WHERE credit_id = ?', [creditId]);
  const paid = Number(paidRow?.paid || 0);
  const liquidated = paid >= Number(credit.total_amount);
  if (liquidated) {
    await execute("UPDATE credits SET status = 'liquidado' WHERE id = ?", [creditId]);
  }
  await logAudit(req.user, 'Registró abono a crédito', 'Finanzas', `${credit.lender_name}: ${amount}`);
  res.status(201).json({ ok: true, paid_total: paid, liquidated });
});

// ==================== SALES MODULE (INVENTORY LINK + PER-ITEM DISCOUNT + TAX MODE + SUPER ADMIN AUDIT) ====================
app.get('/api/sales/products', authenticate, async (_req, res) => {
  const rows = await query<Record<string, unknown>>(
    `SELECT sp.*, inv.current_stock as linked_inv_stock, inv.name as linked_inv_name
     FROM sales_products sp
     LEFT JOIN inventory_items inv ON inv.id = sp.inventory_item_id
     ORDER BY sp.id DESC`
  );
  res.json(
    rows.map((r) => ({
      ...r,
      price: Number(r.price || 0),
      stock: r.inventory_item_id ? Number(r.linked_inv_stock ?? r.stock ?? 0) : Number(r.stock || 0),
    }))
  );
});

app.post('/api/sales/products', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { sku, name, category, subcategory, color_finish, price, unit, stock, inventory_item_id, image_path, description } = req.body;
  if (!sku || !name || !category) {
    res.status(400).json({ error: 'SKU, nombre y categoría son obligatorios.' });
    return;
  }
  try {
    const result = await execute(
      `INSERT INTO sales_products (sku, name, category, subcategory, color_finish, price, unit, stock, inventory_item_id, image_path, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sku.trim(),
        name.trim(),
        category,
        subcategory || '',
        color_finish || '',
        Number(price || 0),
        unit || 'unidad',
        Number(stock || 0),
        inventory_item_id || null,
        image_path || '',
        description || '',
      ]
    );
    await logAudit(req.user, 'Creó producto de venta', 'Ventas', `${sku} - ${name}`);
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(409).json({ error: 'El SKU ya existe en el catálogo.' });
  }
});

app.put('/api/sales/products/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { sku, name, category, subcategory, color_finish, price, unit, stock, inventory_item_id, image_path, description, active } = req.body;
  await execute(
    `UPDATE sales_products SET sku = ?, name = ?, category = ?, subcategory = ?, color_finish = ?, price = ?, unit = ?, stock = ?, inventory_item_id = ?, image_path = ?, description = ?, active = ? WHERE id = ?`,
    [
      sku.trim(),
      name.trim(),
      category,
      subcategory || '',
      color_finish || '',
      Number(price || 0),
      unit || 'unidad',
      Number(stock || 0),
      inventory_item_id || null,
      image_path || '',
      description || '',
      active ? 1 : 0,
      id,
    ]
  );
  await logAudit(req.user, 'Editó producto de venta', 'Ventas', `${sku} - ${name}`);
  res.json({ ok: true });
});

app.delete('/api/sales/products/:id', authenticate, requireRole('super_admin', 'admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM sales_products WHERE id = ?', [id]);
  await logAudit(req.user, 'Eliminó producto de venta', 'Ventas', `ID ${id}`);
  res.json({ ok: true });
});

app.get('/api/sales/orders', authenticate, async (_req, res) => {
  const orders = await query<Record<string, unknown>>(
    `SELECT s.*, c.first_name, c.last_name, u.full_name as seller_name
     FROM sales_orders s
     LEFT JOIN clients c ON c.id = s.client_id
     LEFT JOIN users u ON u.id = s.seller_id
     ORDER BY s.id DESC`
  );
  const enriched = await Promise.all(
    orders.map(async (o) => {
      const items = await query<Record<string, unknown>>('SELECT * FROM sales_order_items WHERE sale_id = ?', [o.id]);
      return {
        ...o,
        subtotal: Number(o.subtotal || 0),
        discount_value: Number(o.discount_value || 0),
        discount_amount: Number(o.discount_amount || 0),
        tax_amount: Number(o.tax_amount || 0),
        total: Number(o.total || 0),
        items: items.map((it) => ({
          ...it,
          unit_price: Number(it.unit_price || 0),
          discount_amount: Number(it.discount_amount || 0),
          line_total: Number(it.line_total || 0),
        })),
      };
    })
  );
  res.json(enriched);
});

app.get('/api/sales/audit', authenticate, requireRole('super_admin'), async (_req, res) => {
  res.json(await query('SELECT * FROM sales_audit_logs ORDER BY id DESC LIMIT 100'));
});

app.post('/api/sales/orders', authenticate, requireRole('super_admin', 'admin', 'vendedor'), async (req: AuthRequest, res) => {
  const { client_id, tax_mode, payment_method, notes, items } = req.body as {
    client_id?: number;
    tax_mode?: 'add' | 'included' | 'none';
    payment_method?: string;
    notes?: string;
    items: Array<{ product_id: number; quantity: number; discount_amount?: number }>;
  };
  if (!items || items.length === 0) {
    res.status(400).json({ error: 'Agregue al menos un producto a la venta.' });
    return;
  }

  const settings = await queryOne<{ tax_rate: number }>('SELECT tax_rate FROM settings WHERE id = 1');
  const taxRate = Number(settings?.tax_rate ?? 12);

  let rawSum = 0;
  let totalDiscount = 0;
  const resolvedItems: Array<{
    product_id: number;
    inventory_item_id: number | null;
    product_name: string;
    category: string;
    subcategory: string;
    color_finish: string;
    quantity: number;
    unit_price: number;
    discount_amount: number;
    line_total: number;
  }> = [];

  for (const it of items) {
    const prod = await queryOne<{
      id: number;
      inventory_item_id: number | null;
      name: string;
      category: string;
      subcategory: string;
      color_finish: string;
      price: number;
    }>('SELECT id, inventory_item_id, name, category, subcategory, color_finish, price FROM sales_products WHERE id = ?', [it.product_id]);
    if (!prod) continue;
    const qty = Math.max(1, Number(it.quantity || 1));
    const gross = Number((Number(prod.price) * qty).toFixed(2));
    const itemDisc = Math.min(gross, Math.max(0, Number(it.discount_amount || 0)));
    const lineTotal = Number((gross - itemDisc).toFixed(2));
    rawSum += lineTotal;
    totalDiscount += itemDisc;
    resolvedItems.push({
      product_id: prod.id,
      inventory_item_id: prod.inventory_item_id,
      product_name: prod.name,
      category: prod.category,
      subcategory: prod.subcategory,
      color_finish: prod.color_finish,
      quantity: qty,
      unit_price: Number(prod.price),
      discount_amount: itemDisc,
      line_total: lineTotal,
    });
  }

  const mode = tax_mode || 'add';
  let subtotal = rawSum;
  let taxAmount = 0;
  let total = rawSum;

  if (mode === 'add') {
    taxAmount = Number(((rawSum * taxRate) / 100).toFixed(2));
    total = Number((rawSum + taxAmount).toFixed(2));
  } else if (mode === 'included') {
    subtotal = Number((rawSum / (1 + taxRate / 100)).toFixed(2));
    taxAmount = Number((rawSum - subtotal).toFixed(2));
    total = Number(rawSum.toFixed(2));
  } else {
    subtotal = Number(rawSum.toFixed(2));
    taxAmount = 0;
    total = subtotal;
  }

  const countRow = await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM sales_orders');
  const saleNumber = `VTA-${new Date().getFullYear()}-${String(Number(countRow?.c || 0) + 1).padStart(4, '0')}`;

  const sResult = await execute(
    `INSERT INTO sales_orders (sale_number, client_id, seller_id, subtotal, discount_type, discount_value, discount_amount, apply_tax, tax_mode, tax_amount, total, payment_method, notes)
     VALUES (?, ?, ?, ?, 'amount', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [saleNumber, client_id || null, req.user!.id, subtotal, totalDiscount, totalDiscount, mode === 'none' ? 0 : 1, mode, taxAmount, total, payment_method || 'efectivo', notes || '']
  );

  const saleId = sResult.insertId;
  for (const ri of resolvedItems) {
    await execute(
      `INSERT INTO sales_order_items (sale_id, product_id, product_name, category, subcategory, color_finish, quantity, unit_price, discount_amount, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [saleId, ri.product_id, ri.product_name, ri.category, ri.subcategory, ri.color_finish, ri.quantity, ri.unit_price, ri.discount_amount, ri.line_total]
    );
    await execute('UPDATE sales_products SET stock = GREATEST(0, stock - ?) WHERE id = ?', [ri.quantity, ri.product_id]);
    // Unified inventory deduction
    if (ri.inventory_item_id) {
      await execute('UPDATE inventory_items SET current_stock = GREATEST(0, current_stock - ?) WHERE id = ?', [ri.quantity, ri.inventory_item_id]);
      await execute('INSERT INTO inventory_movements (item_id, movement_type, quantity, reason, user_id) VALUES (?, ?, ?, ?, ?)', [
        ri.inventory_item_id,
        'salida',
        ri.quantity,
        `Venta ${saleNumber}`,
        req.user!.id,
      ]);
    }
  }

  await logAudit(req.user, 'Registró venta directa', 'Ventas', `${saleNumber} - Total: ${total}`);
  res.status(201).json({ id: saleId, sale_number: saleNumber, total });
});

app.put('/api/sales/orders/:id', authenticate, requireRole('super_admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { payment_method, notes, reason } = req.body as { payment_method: string; notes: string; reason: string };
  const existing = await queryOne<{ sale_number: string }>('SELECT sale_number FROM sales_orders WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Venta no encontrada.' });
    return;
  }
  await execute('UPDATE sales_orders SET payment_method = ?, notes = ? WHERE id = ?', [payment_method, notes || '', id]);
  await execute('INSERT INTO sales_audit_logs (sale_number, action, user_id, user_name, reason) VALUES (?, ?, ?, ?, ?)', [
    existing.sale_number,
    'EDICIÓN',
    req.user!.id,
    req.user!.full_name,
    reason?.trim() || 'Actualización de método de pago / notas',
  ]);
  await logAudit(req.user, 'Editó venta', 'Ventas', `${existing.sale_number}`);
  res.json({ ok: true });
});

app.delete('/api/sales/orders/:id', authenticate, requireRole('super_admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { reason } = req.body as { reason?: string };
  if (!reason?.trim()) {
    res.status(400).json({ error: 'Debe ingresar un motivo obligatorio para eliminar una venta.' });
    return;
  }
  const existing = await queryOne<{ sale_number: string }>('SELECT sale_number FROM sales_orders WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Venta no encontrada.' });
    return;
  }
  await execute('DELETE FROM sales_orders WHERE id = ?', [id]);
  await execute('INSERT INTO sales_audit_logs (sale_number, action, user_id, user_name, reason) VALUES (?, ?, ?, ?, ?)', [
    existing.sale_number,
    'ELIMINACIÓN',
    req.user!.id,
    req.user!.full_name,
    reason.trim(),
  ]);
  await logAudit(req.user, 'Eliminó venta', 'Ventas', `${existing.sale_number} - Motivo: ${reason.trim()}`);
  res.json({ ok: true });
});

// ==================== SERVICE RENEWAL COUNTDOWNS (SUPER ADMIN) ====================
app.get('/api/renewals', authenticate, async (req: AuthRequest, res) => {
  const all = await query<Record<string, unknown>>('SELECT * FROM service_renewals ORDER BY due_date ASC');
  const parsed = all.map((r) => ({
    ...r,
    reminder_count: Number(r.reminder_count || 3),
    visible_roles: (() => {
      try {
        return JSON.parse(String(r.visible_roles_json || '["super_admin","admin"]')) as string[];
      } catch {
        return ['super_admin', 'admin'];
      }
    })(),
    alert_logs: (() => {
      try {
        return JSON.parse(String(r.alert_logs_json || '[]')) as Array<{ channel: string; sent_at: string; sent_by: string; note: string }>;
      } catch {
        return [];
      }
    })(),
  }));

  if (req.user?.role === 'super_admin') {
    res.json(parsed);
    return;
  }
  res.json(parsed.filter((r) => r.visible_roles.includes(req.user!.role)));
});

app.post('/api/renewals', authenticate, requireRole('super_admin'), async (req: AuthRequest, res) => {
  const { title, due_date, reminder_count, color, visible_roles, notify_email, notify_whatsapp, notify_system } = req.body;
  if (!title || !due_date) {
    res.status(400).json({ error: 'Título y fecha de vencimiento son obligatorios.' });
    return;
  }
  const result = await execute(
    `INSERT INTO service_renewals (title, due_date, reminder_count, color, visible_roles_json, notify_email, notify_whatsapp, notify_system, alert_logs_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)`,
    [
      title.trim(),
      due_date,
      Number(reminder_count || 3),
      color || 'blue',
      JSON.stringify(visible_roles || ['super_admin', 'admin']),
      notify_email ? 1 : 0,
      notify_whatsapp ? 1 : 0,
      notify_system ? 1 : 0,
      req.user!.id,
    ]
  );
  await logAudit(req.user, 'Creó contador de renovación', 'Renovaciones', `${title} (${due_date})`);
  res.status(201).json({ id: result.insertId });
});

app.put('/api/renewals/:id', authenticate, requireRole('super_admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { title, due_date, reminder_count, color, visible_roles, notify_email, notify_whatsapp, notify_system } = req.body;
  await execute(
    `UPDATE service_renewals SET title = ?, due_date = ?, reminder_count = ?, color = ?, visible_roles_json = ?, notify_email = ?, notify_whatsapp = ?, notify_system = ? WHERE id = ?`,
    [
      title.trim(),
      due_date,
      Number(reminder_count || 3),
      color || 'blue',
      JSON.stringify(visible_roles || ['super_admin', 'admin']),
      notify_email ? 1 : 0,
      notify_whatsapp ? 1 : 0,
      notify_system ? 1 : 0,
      id,
    ]
  );
  res.json({ ok: true });
});

app.post('/api/renewals/:id/log-alert', authenticate, requireRole('super_admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { channel, note } = req.body as { channel: string; note?: string };
  const row = await queryOne<{ alert_logs_json: string }>('SELECT alert_logs_json FROM service_renewals WHERE id = ?', [id]);
  if (!row) {
    res.status(404).json({ error: 'Renovación no encontrada.' });
    return;
  }
  const logs = (() => {
    try {
      return JSON.parse(row.alert_logs_json || '[]') as Array<Record<string, string>>;
    } catch {
      return [];
    }
  })();
  logs.unshift({
    channel: channel || 'Sistema',
    sent_at: new Date().toISOString().slice(0, 16).replace('T', ' '),
    sent_by: req.user!.full_name,
    note: note || 'Constancia de alerta registrada',
  });
  await execute('UPDATE service_renewals SET alert_logs_json = ? WHERE id = ?', [JSON.stringify(logs), id]);
  res.json({ ok: true, alert_logs: logs });
});

app.delete('/api/renewals/:id', authenticate, requireRole('super_admin'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await execute('DELETE FROM service_renewals WHERE id = ?', [id]);
  res.json({ ok: true });
});

// ==================== DASHBOARD, NOTIFICATIONS & AUDIT ====================
app.get('/api/notifications', authenticate, async (_req: AuthRequest, res) => {
  const lowStock = await query<Record<string, unknown>>(
    'SELECT id, sku, name, current_stock, min_stock, unit FROM inventory_items WHERE current_stock <= min_stock'
  );
  const upcomingVisits = await query(
    `SELECT v.id, v.title, v.scheduled_date, v.scheduled_time, v.visit_type, c.first_name, c.last_name
     FROM visits v
     JOIN clients c ON c.id = v.client_id
     WHERE v.status IN ('programada', 'reprogramada')
       AND STR_TO_DATE(v.scheduled_date, '%Y-%m-%d') >= DATE_SUB(CURDATE(), INTERVAL 1 DAY)
       AND STR_TO_DATE(v.scheduled_date, '%Y-%m-%d') <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
     ORDER BY v.scheduled_date ASC, v.scheduled_time ASC`
  );
  res.json({
    lowStock: lowStock.map((s) => ({
      ...s,
      current_stock: Number(s.current_stock || 0),
      min_stock: Number(s.min_stock || 0),
    })),
    upcomingVisits,
  });
});

app.get('/api/dashboard', authenticate, async (_req, res) => {
  const quoteStatsRaw = await queryOne<Record<string, unknown>>(
    `SELECT
      COUNT(*) as total_quotes,
      COALESCE(SUM(CASE WHEN status = 'enviada' THEN 1 ELSE 0 END), 0) as sent_count,
      COALESCE(SUM(CASE WHEN status IN ('aprobada', 'en_taller', 'finalizada') THEN 1 ELSE 0 END), 0) as approved_count,
      COALESCE(SUM(CASE WHEN status IN ('aprobada', 'en_taller', 'finalizada') THEN total ELSE 0 END), 0) as approved_amount,
      COALESCE(SUM(total), 0) as pipeline_amount
     FROM quotes`
  );
  const salesStatsRaw = await queryOne<Record<string, unknown>>(
    'SELECT COUNT(*) as direct_sales_count, COALESCE(SUM(total), 0) as direct_sales_amount FROM sales_orders'
  );
  const categoryBreakdownRaw = await query<Record<string, unknown>>(
    `SELECT category, COUNT(*) as items_count, COALESCE(SUM(line_total), 0) as total_amount FROM quote_items GROUP BY category ORDER BY total_amount DESC`
  );
  const sellerPerformanceRaw = await query<Record<string, unknown>>(
    `SELECT u.full_name, u.role,
            COUNT(DISTINCT q.id) as quotes_count,
            COALESCE(SUM(CASE WHEN q.status IN ('aprobada', 'en_taller', 'finalizada') THEN 1 ELSE 0 END), 0) as approved_count,
            COALESCE(SUM(CASE WHEN q.status IN ('aprobada', 'en_taller', 'finalizada') THEN q.total ELSE 0 END), 0) as total_sales,
            (SELECT COALESCE(SUM(s.total), 0) FROM sales_orders s WHERE s.seller_id = u.id) as direct_sales
     FROM users u
     LEFT JOIN quotes q ON q.created_by = u.id
     WHERE u.role IN ('vendedor', 'admin', 'super_admin')
     GROUP BY u.id, u.full_name, u.role
     ORDER BY (total_sales + direct_sales) DESC`
  );
  const lowStockRow = await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM inventory_items WHERE current_stock <= min_stock');
  const visitsRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM visits WHERE status IN ('programada', 'reprogramada')");
  const payrollRow = await queryOne<{ total: number }>("SELECT COALESCE(SUM(amount), 0) as total FROM payroll_payments WHERE status = 'pagado'");
  const creditsTotRow = await queryOne<{ total: number }>('SELECT COALESCE(SUM(total_amount), 0) as total FROM credits');
  const creditsPaidRow = await queryOne<{ total: number }>('SELECT COALESCE(SUM(amount), 0) as total FROM credit_payments');

  res.json({
    quoteStats: {
      total_quotes: Number(quoteStatsRaw?.total_quotes || 0),
      sent_count: Number(quoteStatsRaw?.sent_count || 0),
      approved_count: Number(quoteStatsRaw?.approved_count || 0),
      approved_amount: Number(quoteStatsRaw?.approved_amount || 0),
      pipeline_amount: Number(quoteStatsRaw?.pipeline_amount || 0),
    },
    salesStats: {
      direct_sales_count: Number(salesStatsRaw?.direct_sales_count || 0),
      direct_sales_amount: Number(salesStatsRaw?.direct_sales_amount || 0),
    },
    categoryBreakdown: categoryBreakdownRaw.map((c) => ({
      category: String(c.category),
      items_count: Number(c.items_count || 0),
      total_amount: Number(c.total_amount || 0),
    })),
    sellerPerformance: sellerPerformanceRaw.map((s) => ({
      full_name: String(s.full_name),
      role: String(s.role),
      quotes_count: Number(s.quotes_count || 0),
      approved_count: Number(s.approved_count || 0),
      total_sales: Number(s.total_sales || 0),
      direct_sales: Number(s.direct_sales || 0),
    })),
    lowStockCount: Number(lowStockRow?.c || 0),
    upcomingVisitsCount: Number(visitsRow?.c || 0),
    payrollOutflow: Number(payrollRow?.total || 0),
    creditsPending: Math.max(0, Number((Number(creditsTotRow?.total || 0) - Number(creditsPaidRow?.total || 0)).toFixed(2))),
  });
});

app.get('/api/audit', authenticate, requireRole('super_admin'), async (_req, res) => {
  res.json(await query('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150'));
});

// ==================== SERVE FRONTEND IN PRODUCTION ====================
const distPath = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Sistema Integral de Cotizaciones API (MySQL) corriendo en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Error al inicializar la base de datos MySQL:', err);
    process.exit(1);
  });
