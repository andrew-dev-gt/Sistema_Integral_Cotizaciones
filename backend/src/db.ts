import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

function createPoolConfig() {
  if (process.env.DATABASE_URL) {
    return {
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    };
  }
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'u212916603_dev_ops18AG',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'u212916603_lopeze',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  };
}

const cfg = createPoolConfig();
export const pool = 'uri' in cfg && cfg.uri ? mysql.createPool(cfg.uri) : mysql.createPool(cfg);

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}

export async function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  const rows = await query<T>(sql, params);
  return rows[0];
}

export async function execute(sql: string, params: unknown[] = []): Promise<mysql.ResultSetHeader> {
  const [result] = await pool.execute(sql, params as never);
  return result as mysql.ResultSetHeader;
}

async function ensureColumn(table: string, column: string, definition: string) {
  const existing = await queryOne<{ COLUMN_NAME: string }>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  if (!existing) {
    await execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export async function initDatabase() {
  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS settings (
      id INT PRIMARY KEY,
      company_name VARCHAR(255) NOT NULL DEFAULT 'Sistema Integral de Cotizaciones',
      company_subtitle VARCHAR(255) NOT NULL DEFAULT 'Ventanas, Puertas, Barandas y Portones',
      company_phone VARCHAR(60) NOT NULL DEFAULT '+502 5555-0100',
      company_email VARCHAR(150) NOT NULL DEFAULT 'contacto@sic-empresa.com',
      company_address VARCHAR(255) NOT NULL DEFAULT 'Ciudad de Guatemala',
      company_nit VARCHAR(60) NOT NULL DEFAULT '1234567-8',
      currency_symbol VARCHAR(10) NOT NULL DEFAULT 'Q',
      tax_rate DECIMAL(5,2) NOT NULL DEFAULT 12.00,
      default_margin DECIMAL(5,2) NOT NULL DEFAULT 30.00,
      logo_data_url LONGTEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(80) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      email VARCHAR(150) NOT NULL,
      phone VARCHAR(60) DEFAULT '',
      role ENUM('super_admin', 'admin', 'vendedor', 'lector', 'taller') NOT NULL DEFAULT 'vendedor',
      active TINYINT(1) NOT NULL DEFAULT 1,
      remuneration_type ENUM('semanal', 'mensual', 'por_obra') NOT NULL DEFAULT 'mensual',
      base_salary DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      next_payment_date VARCHAR(20) DEFAULT '',
      permissions_json TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS colors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      hex_code VARCHAR(20) DEFAULT '#64748b'
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS subcategories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      category VARCHAR(60) NOT NULL,
      name VARCHAR(100) NOT NULL,
      UNIQUE KEY uq_cat_sub (category, name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS clients (
      id INT AUTO_INCREMENT PRIMARY KEY,
      first_name VARCHAR(120) NOT NULL,
      last_name VARCHAR(120) NOT NULL,
      address VARCHAR(255) NOT NULL,
      phone VARCHAR(60) NOT NULL,
      whatsapp VARCHAR(60) NOT NULL,
      email VARCHAR(150) NOT NULL,
      nit VARCHAR(60) DEFAULT '',
      location_ref VARCHAR(255) DEFAULT '',
      notes TEXT,
      created_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS quotes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      quote_number VARCHAR(40) NOT NULL UNIQUE,
      client_id INT NOT NULL,
      project_name VARCHAR(200) NOT NULL,
      project_address VARCHAR(255) NOT NULL,
      total_levels INT NOT NULL DEFAULT 1,
      status ENUM('borrador', 'enviada', 'aprobada', 'en_taller', 'finalizada', 'rechazada') NOT NULL DEFAULT 'borrador',
      subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      discount_type ENUM('amount', 'percent') NOT NULL DEFAULT 'amount',
      discount_value DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      discount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      apply_tax TINYINT(1) NOT NULL DEFAULT 1,
      tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      notes TEXT,
      valid_until VARCHAR(20) DEFAULT '',
      created_by INT NULL,
      updated_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS quote_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      quote_id INT NOT NULL,
      category ENUM('ventanas', 'puertas', 'barandas', 'portones', 'estructuras') NOT NULL,
      subcategory VARCHAR(100) DEFAULT '',
      floor_level VARCHAR(60) NOT NULL DEFAULT 'Nivel 1',
      room_area VARCHAR(100) DEFAULT '',
      code VARCHAR(40) NOT NULL,
      name VARCHAR(200) NOT NULL,
      measure_mode ENUM('area', 'lineal') NOT NULL DEFAULT 'area',
      width DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      height DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      linear_meters DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      total_meters DECIMAL(10,4) NOT NULL DEFAULT 1.0000,
      price_per_meter DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      color_finish VARCHAR(100) NOT NULL DEFAULT '',
      material_spec VARCHAR(255) NOT NULL DEFAULT '',
      quantity INT NOT NULL DEFAULT 1,
      material_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      labor_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      margin_pct DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      line_total DECIMAL(12,2) NOT NULL DEFAULT 0.00
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS quote_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      quote_id INT NOT NULL,
      user_id INT NULL,
      user_name VARCHAR(150) NOT NULL,
      action_summary TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS visits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_id INT NOT NULL,
      quote_id INT NULL,
      visit_type ENUM('toma_medidas', 'instalacion', 'seguimiento') NOT NULL DEFAULT 'toma_medidas',
      title VARCHAR(200) NOT NULL,
      scheduled_date VARCHAR(20) NOT NULL,
      scheduled_time VARCHAR(20) NOT NULL,
      address VARCHAR(255) NOT NULL,
      status ENUM('programada', 'reprogramada', 'realizada', 'cancelada') NOT NULL DEFAULT 'programada',
      notes TEXT,
      field_observations TEXT,
      field_measurements TEXT,
      completed_at VARCHAR(30) DEFAULT '',
      created_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS visit_assignees (
      visit_id INT NOT NULL,
      user_id INT NOT NULL,
      PRIMARY KEY (visit_id, user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS inventory_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sku VARCHAR(80) NOT NULL UNIQUE,
      name VARCHAR(200) NOT NULL,
      category ENUM('perfiles', 'laminas', 'vidrios', 'herrajes', 'otros') NOT NULL,
      subcategory VARCHAR(100) DEFAULT '',
      material VARCHAR(100) NOT NULL DEFAULT '',
      unit VARCHAR(40) NOT NULL DEFAULT 'unidad',
      current_stock DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      min_stock DECIMAL(12,2) NOT NULL DEFAULT 5.00,
      unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      supplier VARCHAR(150) DEFAULT '',
      location VARCHAR(100) DEFAULT '',
      image_path VARCHAR(255) DEFAULT '',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS inventory_movements (
      id INT AUTO_INCREMENT PRIMARY KEY,
      item_id INT NOT NULL,
      movement_type ENUM('entrada', 'salida', 'ajuste') NOT NULL,
      quantity DECIMAL(12,2) NOT NULL,
      reason VARCHAR(255) DEFAULT '',
      user_id INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS payroll_payments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      payment_type ENUM('egreso_sueldo', 'anticipo', 'bono', 'pago_obra') NOT NULL,
      remuneration_scheme ENUM('semanal', 'mensual', 'por_obra') NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      deduction_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      payment_date VARCHAR(20) NOT NULL,
      next_scheduled_date VARCHAR(20) DEFAULT '',
      project_ref VARCHAR(100) DEFAULT '',
      status VARCHAR(30) NOT NULL DEFAULT 'pagado',
      justification TEXT,
      notes TEXT,
      registered_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS payroll_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      payment_id INT NULL,
      user_id INT NULL,
      user_name VARCHAR(150) NOT NULL,
      action_summary TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS credits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      lender_name VARCHAR(180) NOT NULL,
      concept VARCHAR(255) NOT NULL,
      total_amount DECIMAL(12,2) NOT NULL,
      start_date VARCHAR(20) NOT NULL,
      due_date VARCHAR(20) DEFAULT '',
      status ENUM('activo', 'liquidado') NOT NULL DEFAULT 'activo',
      notes TEXT,
      created_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS credit_payments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      credit_id INT NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      payment_date VARCHAR(20) NOT NULL,
      payment_method VARCHAR(50) NOT NULL DEFAULT 'transferencia',
      reference VARCHAR(100) DEFAULT '',
      notes TEXT,
      registered_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS credit_extensions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      credit_id INT NOT NULL,
      added_amount DECIMAL(12,2) NOT NULL,
      reason VARCHAR(255) NOT NULL,
      user_id INT NULL,
      user_name VARCHAR(150) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS sales_products (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sku VARCHAR(80) NOT NULL UNIQUE,
      name VARCHAR(200) NOT NULL,
      category VARCHAR(80) NOT NULL,
      subcategory VARCHAR(100) DEFAULT '',
      color_finish VARCHAR(100) NOT NULL DEFAULT '',
      price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      unit VARCHAR(40) NOT NULL DEFAULT 'unidad',
      stock INT NOT NULL DEFAULT 0,
      inventory_item_id INT NULL,
      image_path VARCHAR(255) DEFAULT '',
      description TEXT,
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS sales_orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sale_number VARCHAR(40) NOT NULL UNIQUE,
      client_id INT NULL,
      seller_id INT NULL,
      subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      discount_type ENUM('amount', 'percent') NOT NULL DEFAULT 'amount',
      discount_value DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      apply_tax TINYINT(1) NOT NULL DEFAULT 1,
      tax_mode VARCHAR(20) NOT NULL DEFAULT 'add',
      tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      payment_method VARCHAR(50) NOT NULL DEFAULT 'efectivo',
      notes TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS sales_order_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sale_id INT NOT NULL,
      product_id INT NULL,
      product_name VARCHAR(200) NOT NULL,
      category VARCHAR(80) NOT NULL,
      subcategory VARCHAR(100) DEFAULT '',
      color_finish VARCHAR(100) DEFAULT '',
      quantity INT NOT NULL DEFAULT 1,
      unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      line_total DECIMAL(12,2) NOT NULL DEFAULT 0.00
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS sales_audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sale_number VARCHAR(40) NOT NULL,
      action VARCHAR(40) NOT NULL,
      user_id INT NULL,
      user_name VARCHAR(150) NOT NULL,
      reason TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS service_renewals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      due_date VARCHAR(20) NOT NULL,
      reminder_count INT NOT NULL DEFAULT 3,
      color VARCHAR(30) NOT NULL DEFAULT 'blue',
      visible_roles_json TEXT,
      notify_email TINYINT(1) NOT NULL DEFAULT 1,
      notify_whatsapp TINYINT(1) NOT NULL DEFAULT 1,
      notify_system TINYINT(1) NOT NULL DEFAULT 1,
      alert_logs_json LONGTEXT,
      created_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      user_name VARCHAR(150) NOT NULL,
      action VARCHAR(180) NOT NULL,
      module VARCHAR(80) NOT NULL,
      details TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  ];

  for (const ddl of ddlStatements) {
    await execute(ddl);
  }

  // Safe migrations for existing Hostinger MySQL tables
  try {
    await execute("ALTER TABLE users MODIFY COLUMN role ENUM('super_admin', 'admin', 'vendedor', 'lector', 'taller') NOT NULL DEFAULT 'vendedor'");
  } catch {
    // Already updated
  }
  await ensureColumn('quote_items', 'room_area', "VARCHAR(100) DEFAULT ''");
  await ensureColumn('visits', 'quote_id', 'INT NULL');
  await ensureColumn('inventory_items', 'image_path', "VARCHAR(255) DEFAULT ''");
  await ensureColumn('sales_products', 'inventory_item_id', 'INT NULL');
  await ensureColumn('sales_products', 'image_path', "VARCHAR(255) DEFAULT ''");
  await ensureColumn('sales_orders', 'tax_mode', "VARCHAR(20) NOT NULL DEFAULT 'add'");
  await ensureColumn('sales_order_items', 'discount_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');

  await seedInitialData();
}

async function seedInitialData() {
  const settingsRow = await queryOne('SELECT id FROM settings WHERE id = 1');
  if (!settingsRow) {
    await execute(
      `INSERT INTO settings (id, company_name, company_subtitle, company_phone, company_email, company_address, company_nit, currency_symbol, tax_rate, default_margin)
       VALUES (1, 'Sistema Integral de Cotizaciones', 'Ventanas, Puertas, Barandas y Portones', '+502 5555-0190', 'proyectos@cotizaciones-pro.com', 'Zona 10, Ciudad de Guatemala', '9845123-4', 'Q', 12.00, 30.00)`
    );
  }

  const colorCount = await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM colors');
  if (!colorCount || Number(colorCount.c) === 0) {
    for (const [n, h] of [
      ['Blanco', '#ffffff'],
      ['Negro Mate', '#1e293b'],
      ['Anodizado Natural', '#cbd5e1'],
      ['Bronce', '#78350f'],
      ['Gris Antracita', '#334155'],
      ['Madera Nogal', '#92400e'],
      ['Acero Inoxidable Cepillado', '#94a3b8'],
    ]) {
      await execute('INSERT IGNORE INTO colors (name, hex_code) VALUES (?, ?)', [n, h]);
    }
  }

  const subCount = await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM subcategories');
  if (!subCount || Number(subCount.c) === 0) {
    const defaults: Array<[string, string]> = [
      ['ventanas', 'Corrediza'],
      ['ventanas', 'Abatible'],
      ['ventanas', 'Proyectable'],
      ['ventanas', 'Fija'],
      ['puertas', 'Abatible'],
      ['puertas', 'Corrediza'],
      ['puertas', 'Doble Hoja'],
      ['puertas', 'Seguridad / Blindada'],
      ['barandas', 'Vidrio Templado'],
      ['barandas', 'Acero Inoxidable'],
      ['portones', 'Eléctrico Abatible'],
      ['portones', 'Corredizo'],
      ['estructuras', 'Pérgola'],
      ['estructuras', 'Techo Policarbonato'],
      ['perfiles', 'Aluminio'],
      ['perfiles', 'Hierro'],
      ['vidrios', 'Templado'],
      ['herrajes', 'Chapas y Cerraduras'],
      ['laminas', 'Galvanizada'],
    ];
    for (const [c, s] of defaults) {
      await execute('INSERT IGNORE INTO subcategories (category, name) VALUES (?, ?)', [c, s]);
    }
  }

  const userCount = await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM users');
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);
  if (!userCount || Number(userCount.c) === 0) {
    await execute(
      `INSERT INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['superadmin', hash('Super123!'), 'Andrew Castro', 'andrew@sic-empresa.com', '55550101', 'super_admin', 'mensual', 9500, '2026-12-15']
    );
    await execute(
      `INSERT INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['admin', hash('Admin123!'), 'Yeison Morales', 'yeison@sic-empresa.com', '55550102', 'admin', 'mensual', 8500, '2026-12-15']
    );
    await execute(
      `INSERT INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['vendedor', hash('Vendedor123!'), 'Carlos Méndez', 'carlos@sic-empresa.com', '55550103', 'vendedor', 'semanal', 1500, '2026-12-07']
    );
    await execute(
      `INSERT INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['lector', hash('Lector123!'), 'Consulta General', 'lector@sic-empresa.com', '55550105', 'lector', 'mensual', 4200, '2026-12-15']
    );
  }

  // Ensure Taller user exists
  const tallerUser = await queryOne('SELECT id FROM users WHERE username = ?', ['taller']);
  if (!tallerUser) {
    await execute(
      `INSERT IGNORE INTO users (username, password_hash, full_name, email, phone, role, remuneration_type, base_salary, next_payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['taller', hash('Taller123!'), 'Jefe de Taller', 'taller@sic-empresa.com', '55550106', 'taller', 'mensual', 4800, '2026-12-15']
    );
  }
}
