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
  actions?: Record<string, CrudPermission>;
}

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  permissions: UserPermissions;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  company_subtitle: string;
  company_phone: string;
  company_email: string;
  company_address: string;
  company_nit: string;
  currency_symbol: string;
  tax_rate: number;
  default_margin: number;
  logo_data_url: string;
}

export interface UserRecord {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  active: number;
  remuneration_type: 'semanal' | 'mensual' | 'por_obra';
  base_salary: number;
  next_payment_date: string;
  permissions?: UserPermissions;
  created_at?: string;
}

export interface ColorOption {
  id: number;
  name: string;
  hex_code: string;
}

export interface SubcategoryOption {
  id: number;
  category: string;
  name: string;
}

export interface Client {
  id: number;
  first_name: string;
  last_name: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  nit: string;
  location_ref: string;
  notes: string;
  created_at: string;
}

export type QuoteCategory = 'ventanas' | 'puertas' | 'barandas' | 'portones' | 'estructuras';
export type QuoteStatus = 'borrador' | 'enviada' | 'aprobada' | 'en_taller' | 'finalizada' | 'rechazada';

export interface QuoteItem {
  id?: number;
  category: QuoteCategory;
  subcategory: string;
  floor_level: string;
  room_area: string;
  code: string;
  name: string;
  measure_mode: 'area' | 'lineal';
  width: number | '';
  height: number | '';
  linear_meters: number | '';
  total_meters: number;
  price_per_meter: number;
  color_finish: string;
  material_spec: string;
  quantity: number;
  material_cost: number | '';
  labor_cost: number | '';
  margin_pct: number | '';
  unit_price: number;
  line_total: number;
}

export interface QuoteHistoryEntry {
  id: number;
  quote_id: number;
  user_id: number;
  user_name: string;
  action_summary: string;
  created_at: string;
}

export interface Quote {
  id: number;
  quote_number: string;
  client_id: number;
  first_name: string;
  last_name: string;
  client_phone: string;
  client_whatsapp: string;
  client_email: string;
  client_nit: string;
  creator_name: string;
  updater_name?: string;
  project_name: string;
  project_address: string;
  total_levels: number;
  status: QuoteStatus;
  subtotal: number;
  discount_type: 'amount' | 'percent';
  discount_value: number;
  discount: number;
  apply_tax: number;
  tax_amount: number;
  total: number;
  notes: string;
  valid_until: string;
  created_at: string;
  updated_at?: string;
  items: QuoteItem[];
  history?: QuoteHistoryEntry[];
}

export interface VisitAssignee {
  id: number;
  full_name: string;
  phone: string;
  role: UserRole;
}

export interface Visit {
  id: number;
  client_id: number;
  quote_id?: number | null;
  quote_number?: string;
  quote_project_name?: string;
  first_name: string;
  last_name: string;
  client_phone: string;
  client_whatsapp: string;
  visit_type: 'toma_medidas' | 'instalacion' | 'seguimiento';
  title: string;
  scheduled_date: string;
  scheduled_time: string;
  address: string;
  status: 'programada' | 'reprogramada' | 'realizada' | 'cancelada';
  notes: string;
  field_observations: string;
  field_measurements: string;
  completed_at: string;
  assignees: VisitAssignee[];
}

export interface InventoryItem {
  id: number;
  sku: string;
  name: string;
  category: 'perfiles' | 'laminas' | 'vidrios' | 'herrajes' | 'otros';
  subcategory: string;
  material: string;
  unit: string;
  current_stock: number;
  min_stock: number;
  unit_cost: number;
  supplier: string;
  location: string;
  image_path?: string;
  updated_at: string;
}

export interface InventoryMovement {
  id: number;
  item_id: number;
  item_name: string;
  sku: string;
  movement_type: 'entrada' | 'salida' | 'ajuste';
  quantity: number;
  reason: string;
  user_name: string;
  created_at: string;
}

export interface PayrollPayment {
  id: number;
  user_id: number;
  employee_name?: string;
  employee_role?: UserRole;
  payment_type: 'egreso_sueldo' | 'anticipo' | 'bono' | 'pago_obra';
  remuneration_scheme: 'semanal' | 'mensual' | 'por_obra';
  amount: number;
  deduction_amount?: number;
  payment_date: string;
  next_scheduled_date: string;
  project_ref: string;
  status: 'pagado' | 'programado' | 'descontado' | 'anulado';
  justification?: string;
  notes: string;
}

export interface PayrollHistoryEntry {
  id: number;
  payment_id: number;
  user_name: string;
  action_summary: string;
  created_at: string;
}

export interface CreditPayment {
  id: number;
  credit_id: number;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference: string;
  notes: string;
  registered_by_name?: string;
  created_at?: string;
}

export interface CreditExtension {
  id: number;
  credit_id: number;
  added_amount: number;
  reason: string;
  user_name: string;
  created_at: string;
}

export interface Credit {
  id: number;
  lender_name: string;
  concept: string;
  total_amount: number;
  start_date: string;
  due_date: string;
  status: 'activo' | 'liquidado';
  notes: string;
  paid_total: number;
  pending_balance: number;
  payments: CreditPayment[];
  extensions?: CreditExtension[];
}

export interface SalesProduct {
  id: number;
  sku: string;
  name: string;
  category: string;
  subcategory: string;
  color_finish: string;
  price: number;
  unit: string;
  stock: number;
  inventory_item_id?: number | null;
  linked_inv_name?: string;
  image_path?: string;
  description: string;
  active: number;
}

export interface SalesOrderItem {
  id: number;
  sale_id: number;
  product_id: number;
  product_name: string;
  category: string;
  subcategory: string;
  color_finish: string;
  quantity: number;
  unit_price: number;
  discount_amount?: number;
  line_total: number;
}

export interface SalesOrder {
  id: number;
  sale_number: string;
  client_id: number | null;
  first_name?: string;
  last_name?: string;
  seller_id: number;
  seller_name: string;
  subtotal: number;
  discount_type: 'amount' | 'percent';
  discount_value: number;
  discount_amount: number;
  apply_tax: number;
  tax_mode?: 'add' | 'included' | 'none';
  tax_amount: number;
  total: number;
  payment_method: string;
  notes: string;
  created_at: string;
  items: SalesOrderItem[];
}

export interface SalesAuditEntry {
  id: number;
  sale_number: string;
  action: string;
  user_name: string;
  reason: string;
  created_at: string;
}

export interface ServiceRenewal {
  id: number;
  title: string;
  due_date: string;
  reminder_count: number;
  color: 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo';
  visible_roles: string[];
  notify_email: number;
  notify_whatsapp: number;
  notify_system: number;
  alert_logs: Array<{ channel: string; sent_at: string; sent_by: string; note: string }>;
}
