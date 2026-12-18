import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.DB_PATH || path.join(dataDir, 'sic.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL DEFAULT 'Sistema Integral de Cotizaciones',
      company_subtitle TEXT NOT NULL DEFAULT 'Ventanas, Puertas, Barandas y Portones',
      company_phone TEXT NOT NULL DEFAULT '+502 5555-0100',
      company_email TEXT NOT NULL DEFAULT 'contacto@sic-empresa.com',
      company_address TEXT NOT NULL DEFAULT 'Ciudad de Guatemala',
      company_nit TEXT NOT NULL DEFAULT '1234567-8',
      currency_symbol TEXT NOT NULL DEFAULT 'Q',
      tax_rate REAL NOT NULL DEFAULT 12.0,
      default_margin REAL NOT NULL DEFAULT 30.0,
      logo_data_url TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'vendedor', 'lector')),
      active INTEGER NOT NULL DEFAULT 1,
      remuneration_type TEXT NOT NULL DEFAULT 'mensual' CHECK (remuneration_type IN ('semanal', 'mensual', 'por_obra')),
      base_salary REAL NOT NULL DEFAULT 0,
      next_payment_date TEXT DEFAULT '',
      permissions_json TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS colors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      hex_code TEXT DEFAULT '#64748b'
    );

    CREATE TABLE IF NOT EXISTS subcategories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      UNIQUE(category, name)
    );

    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      email TEXT NOT NULL,
      nit TEXT DEFAULT '',
      location_ref TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_number TEXT NOT NULL UNIQUE,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      project_address TEXT NOT NULL,
      total_levels INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'borrador' CHECK (status IN ('borrador', 'enviada', 'aprobada', 'en_taller', 'finalizada', 'rechazada')),
      subtotal REAL NOT NULL DEFAULT 0,
      discount_type TEXT NOT NULL DEFAULT 'amount',
      discount_value REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      apply_tax INTEGER NOT NULL DEFAULT 1,
      tax_amount REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      valid_until TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      updated_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quote_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('ventanas', 'puertas', 'barandas', 'portones', 'estructuras')),
      subcategory TEXT DEFAULT '',
      floor_level TEXT NOT NULL DEFAULT 'Nivel 1',
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      measure_mode TEXT NOT NULL DEFAULT 'area' CHECK (measure_mode IN ('area', 'lineal')),
      width REAL NOT NULL DEFAULT 0,
      height REAL NOT NULL DEFAULT 0,
      linear_meters REAL NOT NULL DEFAULT 0,
      total_meters REAL NOT NULL DEFAULT 1,
      price_per_meter REAL NOT NULL DEFAULT 0,
      color_finish TEXT NOT NULL DEFAULT '',
      material_spec TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1,
      material_cost REAL NOT NULL DEFAULT 0,
      labor_cost REAL NOT NULL DEFAULT 0,
      margin_pct REAL NOT NULL DEFAULT 30,
      unit_price REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS quote_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id),
      user_name TEXT NOT NULL,
      action_summary TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      visit_type TEXT NOT NULL DEFAULT 'toma_medidas' CHECK (visit_type IN ('toma_medidas', 'instalacion', 'seguimiento')),
      title TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      address TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'programada' CHECK (status IN ('programada', 'reprogramada', 'realizada', 'cancelada')),
      notes TEXT DEFAULT '',
      field_observations TEXT DEFAULT '',
      field_measurements TEXT DEFAULT '',
      completed_at TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS visit_assignees (
      visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (visit_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('perfiles', 'laminas', 'vidrios', 'herrajes', 'otros')),
      subcategory TEXT DEFAULT '',
      material TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL DEFAULT 'unidad',
      current_stock REAL NOT NULL DEFAULT 0,
      min_stock REAL NOT NULL DEFAULT 5,
      unit_cost REAL NOT NULL DEFAULT 0,
      supplier TEXT DEFAULT '',
      location TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('entrada', 'salida', 'ajuste')),
      quantity REAL NOT NULL,
      reason TEXT DEFAULT '',
      user_id INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payroll_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      payment_type TEXT NOT NULL CHECK (payment_type IN ('egreso_sueldo', 'anticipo', 'bono', 'pago_obra')),
      remuneration_scheme TEXT NOT NULL CHECK (remuneration_scheme IN ('semanal', 'mensual', 'por_obra')),
      amount REAL NOT NULL,
      deduction_amount REAL NOT NULL DEFAULT 0,
      payment_date TEXT NOT NULL,
      next_scheduled_date TEXT DEFAULT '',
      project_ref TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pagado',
      justification TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      registered_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS credits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lender_name TEXT NOT NULL,
      concept TEXT NOT NULL,
      total_amount REAL NOT NULL,
      start_date TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'activo' CHECK (status IN ('activo', 'liquidado')),
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS credit_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_id INTEGER NOT NULL REFERENCES credits(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_date TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'transferencia',
      reference TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      registered_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS credit_extensions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_id INTEGER NOT NULL REFERENCES credits(id) ON DELETE CASCADE,
      added_amount REAL NOT NULL,
      reason TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id),
      user_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      subcategory TEXT DEFAULT '',
      color_finish TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'unidad',
      stock INTEGER NOT NULL DEFAULT 0,
      description TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_number TEXT NOT NULL UNIQUE,
      client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
      seller_id INTEGER REFERENCES users(id),
      subtotal REAL NOT NULL DEFAULT 0,
      discount_type TEXT NOT NULL DEFAULT 'amount',
      discount_value REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      apply_tax INTEGER NOT NULL DEFAULT 1,
      tax_amount REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'efectivo',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES sales_products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      category TEXT NOT NULL,
      subcategory TEXT DEFAULT '',
      color_finish TEXT DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for existing DBs
  ensureColumn('users', 'permissions_json', "TEXT DEFAULT ''");
  ensureColumn('quotes', 'total_levels', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('quotes', 'discount_type', "TEXT NOT NULL DEFAULT 'amount'");
  ensureColumn('quotes', 'discount_value', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('quotes', 'apply_tax', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('quotes', 'updated_by', 'INTEGER REFERENCES users(id)');
  ensureColumn('quote_items', 'subcategory', "TEXT DEFAULT ''");
  ensureColumn('quote_items', 'floor_level', "TEXT NOT NULL DEFAULT 'Nivel 1'");
  ensureColumn('quote_items', 'price_per_meter', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('quote_items', 'total_meters', 'REAL NOT NULL DEFAULT 1');
  ensureColumn('inventory_items', 'subcategory', "TEXT DEFAULT ''");
  ensureColumn('payroll_payments', 'deduction_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('payroll_payments', 'justification', "TEXT DEFAULT ''");

  seedInitialData();
}

function seedInitialData() {
  const settingsRow = db.prepare('SELECT id FROM settings WHERE id = 1').get();
  if (!settingsRow) {
    db.prepare(`
      INSERT INTO settings (id, company_name, company_subtitle, company_phone, company_email, company_address, company_nit, currency_symbol, tax_rate, default_margin)
      VALUES (1, 'Sistema Integral de Cotizaciones', 'Ventanas, Puertas, Barandas y Portones', '+502 5555-0190', 'proyectos@cotizaciones-pro.com', 'Zona 10, Ciudad de Guatemala', '9845123-4', 'Q', 12.0, 30.0)
    `).run();
  }

  const colorCount = (db.prepare('SELECT COUNT(*) as c FROM colors').get() as { c: number }).c;
  if (colorCount === 0) {
    const insColor = db.prepare('INSERT OR IGNORE INTO colors (name, hex_code) VALUES (?, ?)');
    [
      ['Blanco', '#ffffff'],
      ['Negro Mate', '#1e293b'],
      ['Anodizado Natural', '#cbd5e1'],
      ['Bronce', '#78350f'],
      ['Gris Antracita', '#334155'],
      ['Madera Nogal', '#92400e'],
      ['Acero Inoxidable Cepillado', '#94a3b8'],
    ].forEach(([n, h]) => insColor.run(n, h));
  }

  const subCount = (db.prepare('SELECT COUNT(*) as c FROM subcategories').get() as { c: number }).c;
  if (subCount === 0) {
    const insSub = db.prepare('INSERT OR IGNORE INTO subcategories (category, name) VALUES (?, ?)');
    const defaults: Array<[string, string]> = [
      ['ventanas', 'Corrediza'],
      ['ventanas', 'Abatible'],
      ['ventanas', 'Proyectable'],
      ['ventanas', 'Fija'],
      ['ventanas', 'Guillotina'],
      ['puertas', 'Abatible'],
      ['puertas', 'Corrediza'],
      ['puertas', 'Doble Hoja'],
      ['puertas', 'Seguridad / Blindada'],
      ['barandas', 'Vidrio Templado'],
      ['barandas', 'Acero Inoxidable'],
      ['barandas', 'Hierro Forjado'],
      ['portones', 'Eléctrico Abatible'],
      ['portones', 'Corredizo'],
      ['portones', 'Levadizo'],
      ['estructuras', 'Pérgola'],
      ['estructuras', 'Techo Policarbonato'],
      ['estructuras', 'Fachada Flotante'],
      ['perfiles', 'Aluminio'],
      ['perfiles', 'Hierro'],
      ['perfiles', 'PVC'],
      ['vidrios', 'Templado'],
      ['vidrios', 'Laminado'],
      ['vidrios', 'Claro / Bronce'],
      ['herrajes', 'Chapas y Cerraduras'],
      ['herrajes', 'Rodos y Bisagras'],
      ['laminas', 'Galvanizada'],
      ['laminas', 'Policarbonato'],
    ];
    defaults.forEach(([c, s]) => insSub.run(c, s));
  }

  const salesProdCount = (db.prepare('SELECT COUNT(*) as c FROM sales_products').get() as { c: number }).c;
  if (salesProdCount === 0) {
    const insProd = db.prepare(`
      INSERT INTO sales_products (sku, name, category, subcategory, color_finish, price, unit, stock, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insProd.run('VNT-COR-120', 'Ventana Corrediza Estándar 1.20x1.20m', 'ventanas', 'Corrediza', 'Negro Mate', 1450, 'unidad', 8, 'Aluminio Serie 80 + Vidrio claro 5mm');
    insProd.run('VNT-PRO-080', 'Ventana Proyectable Baño 0.80x0.60m', 'ventanas', 'Proyectable', 'Blanco', 680, 'unidad', 14, 'Aluminio Serie 50 + Vidrio nevado');
    insProd.run('PRT-SEG-090', 'Puerta Peatonal Reforzada 0.90x2.10m', 'puertas', 'Seguridad / Blindada', 'Gris Antracita', 3250, 'unidad', 4, 'Hierro chapa 14 + cerradura multipunto');
    insProd.run('HER-CHP-001', 'Chapa de Seguridad Multipunto', 'herrajes', 'Chapas y Cerraduras', 'Acero Inoxidable Cepillado', 490, 'unidad', 15, 'Incluye 5 llaves de seguridad');
    insProd.run('BAR-KIT-100', 'Poste Baranda Acero 304 (1.0m)', 'barandas', 'Acero Inoxidable', 'Acero Inoxidable Cepillado', 385, 'unidad', 22, 'Con pinzas para vidrio 10mm');
  }

  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const hash = (pw: string) => bcrypt.hashSync(pw, 10);
    const insertUser = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run('superadmin', hash('Super123!'), 'Andrew Castro', 'andrew@sic-empresa.com', '55550101', 'super_admin', 'mensual', 9500, '2026-12-15');
    insertUser.run('admin', hash('Admin123!'), 'Yeison Morales', 'yeison@sic-empresa.com', '55550102', 'admin', 'mensual', 8500, '2026-12-15');
    insertUser.run('vendedor', hash('Vendedor123!'), 'Carlos Méndez', 'carlos@sic-empresa.com', '55550103', 'vendedor', 'semanal', 1500, '2026-12-07');
    insertUser.run('tecnico2', hash('Tecnico123!'), 'Luis Ramírez', 'luis@sic-empresa.com', '55550104', 'vendedor', 'por_obra', 2200, '2026-12-12');
    insertUser.run('lector', hash('Lector123!'), 'Taller Consulta', 'taller@sic-empresa.com', '55550105', 'lector', 'mensual', 4200, '2026-12-15');

    // Seed Clients
    const insertClient = db.prepare(`
      INSERT INTO clients (first_name, last_name, address, phone, whatsapp, email, nit, location_ref, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertClient.run('Roberto', 'Gómez', 'Residenciales Las Flores Casa 14, Zona 16', '55443322', '50255443322', 'roberto.gomez@email.com', '4567891-2', 'Portón gris frente al parque', 'Proyecto remodelación fachada', 3);
    insertClient.run('María', 'Castillo', 'Condominio El Roble Lote 8, Carretera a El Salvador', '44332211', '50244332211', 'maria.castillo@email.com', 'CF', 'Km 14.5 entrada principal', 'Interesada en barandas de vidrio templado', 3);
    insertClient.run('Constructora', 'Horizonte S.A.', 'Boulevard Los Próceres 18-40, Zona 10', '22334455', '50222334455', 'compras@horizonte.com', '7788991-0', 'Torre Empresarial Nivel 4', 'Cliente corporativo frecuente', 2);

    // Seed Quotes
    const insertQuote = db.prepare(`
      INSERT INTO quotes (quote_number, client_id, project_name, project_address, total_levels, status, subtotal, discount_type, discount_value, discount, apply_tax, tax_amount, total, notes, valid_until, created_by, updated_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertQuote.run('COT-2026-001', 1, 'Ventanería y Portón Casa 14', 'Residenciales Las Flores Casa 14, Zona 16', 2, 'aprobada', 18500, 'amount', 0, 0, 1, 2220, 20720, 'Incluye instalación y sellado perimetral.', '2026-12-20', 3, 3, '2026-11-28 10:00:00');
    insertQuote.run('COT-2026-002', 2, 'Barandas Terraza Principal', 'Condominio El Roble Lote 8', 2, 'enviada', 11200, 'amount', 200, 200, 1, 1320, 12320, 'Vidrio templado 10mm con pasamanos acero.', '2026-12-25', 3, 3, '2026-12-01 14:30:00');
    insertQuote.run('COT-2026-003', 3, 'Puertas de Acceso Oficinas N4', 'Boulevard Los Próceres 18-40, Zona 10', 4, 'en_taller', 24000, 'amount', 0, 0, 1, 2880, 26880, 'Entrega programada para la próxima semana.', '2026-12-18', 2, 2, '2026-11-20 09:15:00');

    const insertItem = db.prepare(`
      INSERT INTO quote_items (quote_id, category, subcategory, floor_level, code, name, measure_mode, width, height, linear_meters, total_meters, price_per_meter, color_finish, material_spec, quantity, material_cost, labor_cost, margin_pct, unit_price, line_total)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertItem.run(1, 'ventanas', 'Corrediza', 'Nivel 2', 'V-01', 'Ventana Corrediza Serie 80', 'area', 2.40, 1.50, 0, 3.60, 1027.78, 'Negro Mate', 'Aluminio Serie 80 + Vidrio Claro 6mm', 3, 2100, 750, 30, 3700, 11100);
    insertItem.run(1, 'portones', 'Eléctrico Abatible', 'Nivel 1', 'PT-01', 'Portón Eléctrico Abatible', 'area', 3.20, 2.40, 0, 7.68, 963.54, 'Gris Antracita', 'Hierro estructural 2x2 + Lámina lisa', 1, 4200, 1500, 30, 7400, 7400);
    insertItem.run(2, 'barandas', 'Vidrio Templado', 'Nivel 2', 'BR-01', 'Baranda Vidrio Templado', 'lineal', 0, 0, 8.0, 8.0, 1400, 'Acero Inoxidable Cepillado', 'Postes acero 304 + Templado 10mm', 1, 6800, 1800, 30, 11200, 11200);
    insertItem.run(3, 'puertas', 'Doble Hoja', 'Nivel 4', 'PR-01', 'Puerta Doble Hoja Comercial', 'area', 1.80, 2.20, 0, 3.96, 3030.30, 'Anodizado Natural', 'Aluminio pesado + Chapa barra antipánico', 2, 7200, 2000, 30, 12000, 24000);

    // Seed Quote History
    const insHist = db.prepare('INSERT INTO quote_history (quote_id, user_id, user_name, action_summary) VALUES (?, ?, ?, ?)');
    insHist.run(1, 3, 'Carlos Méndez', 'Creación inicial de cotización COT-2026-001');
    insHist.run(2, 3, 'Carlos Méndez', 'Creación inicial de cotización COT-2026-002');
    insHist.run(3, 2, 'Yeison Morales', 'Creación inicial de cotización COT-2026-003');

    // Seed Visits
    const insertVisit = db.prepare(`
      INSERT INTO visits (client_id, visit_type, title, scheduled_date, scheduled_time, address, status, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertVisit.run(1, 'instalacion', 'Instalación Ventanas S80', '2026-12-10', '09:30', 'Residenciales Las Flores Casa 14, Zona 16', 'programada', 'Llevar silicón estructural y taladro percutor.', 2);
    insertVisit.run(2, 'toma_medidas', 'Toma de Medidas Balcón 2do Nivel', '2026-12-11', '14:00', 'Condominio El Roble Lote 8, Carretera a El Salvador', 'programada', 'Confirmar acceso en garita.', 3);
    insertVisit.run(3, 'seguimiento', 'Revisión vanos Nivel 4', '2026-12-12', '10:30', 'Boulevard Los Próceres 18-40, Zona 10', 'reprogramada', 'Cliente solicitó mover a sábado por la mañana.', 3);

    db.prepare('INSERT INTO visit_assignees (visit_id, user_id) VALUES (?, ?)').run(1, 3);
    db.prepare('INSERT INTO visit_assignees (visit_id, user_id) VALUES (?, ?)').run(1, 4);
    db.prepare('INSERT INTO visit_assignees (visit_id, user_id) VALUES (?, ?)').run(2, 3);
    db.prepare('INSERT INTO visit_assignees (visit_id, user_id) VALUES (?, ?)').run(3, 4);

    // Seed Inventory
    const insertInv = db.prepare(`
      INSERT INTO inventory_items (sku, name, category, subcategory, material, unit, current_stock, min_stock, unit_cost, supplier, location)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertInv.run('PRF-AL80-NEG', 'Perfil Marco Serie 80 Negro Mate (6.4m)', 'perfiles', 'Aluminio', 'Aluminio', 'barra', 18, 10, 285, 'Alumix Centroamérica', 'Rack A-1');
    insertInv.run('PRF-HIE-2X2', 'Tubo Estructural Hierro 2x2 Chapa 14 (6m)', 'perfiles', 'Hierro', 'Hierro', 'barra', 4, 8, 195, 'Aceros del Norte', 'Rack B-3');
    insertInv.run('VID-TMP-10', 'Vidrio Templado Claro 10mm', 'vidrios', 'Templado', 'Vidrio Templado', 'm²', 14.5, 12, 420, 'VitroGlass S.A.', 'Estante V-1');
    insertInv.run('HER-CHP-ANT', 'Chapa Barra Antipánico Comercial', 'herrajes', 'Chapas y Cerraduras', 'Acero', 'unidad', 2, 4, 890, 'Herrajes Pro', 'Bodega C-2');
    insertInv.run('LAM-GAL-16', 'Lámina Galvanizada Lisa Calibre 16 (4x8)', 'laminas', 'Galvanizada', 'Acero Galvanizado', 'plancha', 9, 5, 360, 'Aceros del Norte', 'Rack B-1');

    // Seed Payroll
    const insertPay = db.prepare(`
      INSERT INTO payroll_payments (user_id, payment_type, remuneration_scheme, amount, payment_date, next_scheduled_date, project_ref, status, notes, registered_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPay.run(3, 'egreso_sueldo', 'semanal', 1500, '2026-11-30', '2026-12-07', '', 'pagado', 'Pago semana 48', 2);
    insertPay.run(4, 'pago_obra', 'por_obra', 2200, '2026-11-29', '2026-12-12', 'COT-2026-001', 'pagado', 'Avance instalación portón', 2);
    insertPay.run(3, 'egreso_sueldo', 'semanal', 1500, '2026-12-07', '2026-12-14', '', 'programado', 'Planilla semana 49', 2);

    // Seed Credits
    const insertCredit = db.prepare(`
      INSERT INTO credits (lender_name, concept, total_amount, start_date, due_date, status, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertCredit.run('Alumix Centroamérica', 'Línea de crédito perfiles aluminio Q4', 35000, '2026-10-15', '2027-01-15', 'activo', 'Crédito a 90 días sin recargo', 2);
    insertCredit.run('Banco Industrial', 'Financiamiento maquinaria corte y soldadura', 50000, '2026-09-01', '2027-09-01', 'activo', 'Cuotas mensuales fijas', 1);

    const insertCreditPay = db.prepare(`
      INSERT INTO credit_payments (credit_id, amount, payment_date, payment_method, reference, notes, registered_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertCreditPay.run(1, 10000, '2026-11-01', 'transferencia', 'TRF-88210', 'Primer abono', 2);
    insertCreditPay.run(1, 7500, '2026-11-25', 'cheque', 'CHQ-00412', 'Segundo abono', 2);
    insertCreditPay.run(2, 12500, '2026-11-05', 'transferencia', 'BI-99102', 'Cuotas Sept-Nov', 1);

    db.prepare(`
      INSERT INTO audit_logs (user_id, user_name, action, module, details)
      VALUES (1, 'Andrew Castro', 'Inicialización del sistema', 'Sistema', 'Base de datos y roles iniciales configurados')
    `).run();
  }
}
