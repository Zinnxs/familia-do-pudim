export type UserRole = "admin" | "operator";

export type ProductUnit = "UN" | "KG" | "L";

export type OrderOrigin = "pdv" | "catalog" | "whatsapp" | "ifood" | "99food";

export type FulfillmentType =
  | "counter"
  | "delivery"
  | "pickup"
  | "dine_in"
  | "scheduled";

export type OrderStatus =
  | "aguardando_autorizacao"
  | "autorizado"
  | "recusado"
  | "iniciado"
  | "preparando"
  | "pronto"
  | "em_rota"
  | "finalizado"
  | "cancelado";

export type AuthorizationStatus = "none" | "pending" | "approved" | "rejected";

export type PaymentMethod =
  | "dinheiro"
  | "credito"
  | "debito"
  | "pix"
  | "combinado";

export interface OpeningHour {
  open: string;
  close: string;
}

export type FreightPricingMode = "per_km" | "tiers";

export interface StoreSettings {
  id: string;
  store_name: string;
  legal_name: string;
  cnpj: string;
  ie: string;
  address: string;
  phone: string;
  whatsapp: string;
  instagram_handle: string;
  instagram_url: string;
  opening_hours_json: Record<string, OpeningHour>;
  min_order_value: number;
  pix_key: string;
  pix_receiver_name: string;
  fiscal_provider: string;
  fiscal_env: "homologacao" | "producao";
  is_open_override: boolean | null;
  freight_pricing_mode: FreightPricingMode;
  freight_price_per_km: number;
  freight_min_fee: number;
  freight_max_km: number;
  freight_estimated_base_minutes: number;
}

export interface OperatorProfile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  active: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  active: boolean;
}

export interface AddonItem {
  id: string;
  group_id: string;
  name: string;
  price: number;
  is_active: boolean;
  sort_order: number;
}

export interface AddonGroup {
  id: string;
  product_id: string;
  name: string;
  min_select: number;
  max_select: number;
  required: boolean;
  sort_order: number;
  items: AddonItem[];
}

export interface Product {
  id: string;
  category_id: string;
  pdv_code: string;
  name: string;
  description: string;
  image_url: string;
  unit: ProductUnit;
  cost_price: number;
  sale_price: number;
  is_active: boolean;
  show_in_pdv: boolean;
  show_online: boolean;
  allow_scheduling: boolean;
  ncm: string;
  cfop: string;
  csosn: string;
  cest: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  addon_groups?: AddonGroup[];
}

export interface DeliveryDistanceTier {
  id: string;
  label: string;
  min_km: number;
  max_km: number;
  fee: number;
  estimated_minutes: number;
  active: boolean;
}

export interface DeliveryNeighborhood {
  id: string;
  neighborhood: string;
  city: string;
  fee: number;
  estimated_minutes: number;
  active: boolean;
}

export interface FreightQuote {
  fee: number;
  estimated_minutes: number;
  label: string;
  source: "distance" | "per_km" | "neighborhood";
  distance_km?: number;
  address?: {
    cep?: string;
    street?: string;
    neighborhood?: string;
    city?: string;
  };
}

export interface SchedulingCampaign {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  start_date: string;
  end_date: string;
  available_slots_json: string[];
  max_orders_per_day: number | null;
  deposit_percent: number;
  whatsapp_template: string;
}

export interface DeliveryAddress {
  cep?: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  reference?: string;
  distance_km?: number;
  fee_source?: "distance" | "per_km" | "neighborhood";
}

export interface SelectedAddonSnapshot {
  group_name: string;
  item_name: string;
  price: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  pdv_code: string;
  product_name: string;
  category_name: string;
  unit_cost?: number;
  unit_price: number;
  quantity: number;
  total_price: number;
  addons_json: SelectedAddonSnapshot[];
  notes: string;
}

export interface Order {
  id: string;
  order_number: number;
  public_code: string;
  register_id: string | null;
  origin: OrderOrigin;
  fulfillment_type: FulfillmentType;
  scheduled_delivery_mode?: "pickup" | "delivery";
  campaign_id: string | null;
  scheduled_for: string | null;
  scheduled_slot: string | null;
  status: OrderStatus;
  authorization_status: AuthorizationStatus;
  customer_name: string;
  customer_phone: string;
  customer_cpf: string;
  delivery_address_json: DeliveryAddress | null;
  delivery_fee: number;
  subtotal: number;
  discount: number;
  total: number;
  payment_method: PaymentMethod;
  change_for: number | null;
  notes: string;
  created_by: string | null;
  created_by_name: string;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface ImportRowInput {
  pdv_code?: string;
  category_name: string;
  name: string;
  description?: string;
  unit?: ProductUnit;
  cost_price?: number;
  sale_price: number;
  is_active?: boolean;
  allow_scheduling?: boolean;
  ncm?: string;
  cfop?: string;
  csosn?: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  categoriesCreated: number;
  skipped: number;
  errors: string[];
}

export type CashRegisterStatus = "open" | "closed";

export type CashMovementType = "sale" | "supply" | "bleed" | "expense";

export type CashPaymentMethod =
  | "dinheiro"
  | "credito"
  | "debito"
  | "pix"
  | "outros";

export interface CashRegister {
  id: string;
  code: number;
  opened_by: string;
  opened_by_name: string;
  opened_at: string;
  opening_balance: number;
  opening_note: string;
  closed_by: string | null;
  closed_by_name: string | null;
  closed_at: string | null;
  expected_balance: number | null;
  reported_balance: number | null;
  status: CashRegisterStatus;
}

export interface CashMovement {
  id: string;
  register_id: string;
  order_id: string | null;
  type: CashMovementType;
  payment_method: CashPaymentMethod;
  amount: number;
  description: string;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
}

export interface CashRegisterSummary {
  opening_balance: number;
  total_sales: number;
  total_supplies: number;
  total_bleeds: number;
  total_expenses: number;
  total_inflows: number;
  total_outflows: number;
  by_payment_method: Record<CashPaymentMethod, number>;
  expected_cash_balance: number;
  expected_total_balance: number;
}

export interface CashRegisterWithDetails extends CashRegister {
  movements: CashMovement[];
  summary: CashRegisterSummary;
}

export interface AuthorizeOrderResult {
  order: Order;
  whatsappMessage: string;
  whatsappUrl: string;
}

export interface ManagementReportsSnapshot {
  from: string;
  to: string;
  orders: Order[];
  cashRegisters: CashRegisterWithDetails[];
  store: StoreSettings;
}
