import type {
  CashMovement,
  CashRegister,
  Category,
  DeliveryDistanceTier,
  DeliveryNeighborhood,
  OperatorProfile,
  Order,
  Product,
  SchedulingCampaign,
  StoreSettings,
} from "@/types/database";

export interface LocalOperatorRecord extends OperatorProfile {
  password: string;
}

export interface LocalDatabaseState {
  storeSettings: StoreSettings;
  operators: LocalOperatorRecord[];
  categories: Category[];
  products: Product[];
  campaigns: SchedulingCampaign[];
  deliveryDistanceTiers: DeliveryDistanceTier[];
  deliveryNeighborhoods: DeliveryNeighborhood[];
  orders: Order[];
  nextOrderNumber: number;
  cashRegisters: CashRegister[];
  cashMovements: CashMovement[];
  nextRegisterCode: number;
}

const NOW = "2026-12-03T12:00:00.000Z";

export const INITIAL_STORE_SETTINGS: StoreSettings = {
  id: "store-familia-do-pudim",
  store_name: "Família do Pudim",
  legal_name: "Familia do Pudim",
  cnpj: "44.182.085/0001-41",
  ie: "12980256",
  address:
    "Rua São Sebastião, 121 - loja - Monte Castelo, Volta Redonda - RJ, 27253-160",
  phone: "(24) 98119-6699",
  whatsapp: "5524981196699",
  instagram_handle: "@familia_dopudim",
  instagram_url: "https://www.instagram.com/familia_dopudim/",
  opening_hours_json: {
    dom: { open: "12:45", close: "17:00" },
    seg: { open: "12:50", close: "21:45" },
    ter: { open: "12:45", close: "21:45" },
    qua: { open: "12:50", close: "21:45" },
    qui: { open: "12:50", close: "21:45" },
    sex: { open: "12:50", close: "21:45" },
    sab: { open: "12:49", close: "21:45" },
  },
  min_order_value: 20.0,
  pix_key: "44.182.085/0001-41",
  pix_receiver_name: "Familia do Pudim",
  fiscal_provider: "nuvemfiscal",
  fiscal_env: "homologacao",
  is_open_override: null,
  freight_pricing_mode: "tiers",
  freight_price_per_km: 3.5,
  freight_min_fee: 5.0,
  freight_max_km: 10.0,
  freight_estimated_base_minutes: 25,
};

export const INITIAL_OPERATORS: LocalOperatorRecord[] = [
  {
    id: "op-ivan",
    full_name: "Ivan",
    email: "ivan@familiadopudim.com.br",
    role: "admin",
    active: true,
    password: process.env.DEV_ADMIN_PASSWORD || "pudim123",
  },
  {
    id: "op-cintia",
    full_name: "Cintia",
    email: "cintia@familiadopudim.com.br",
    role: "operator",
    active: true,
    password: process.env.DEV_OPERATOR_PASSWORD || "pudim123",
  },
  {
    id: "op-gisele",
    full_name: "Gisele",
    email: "gisele@familiadopudim.com.br",
    role: "operator",
    active: true,
    password: process.env.DEV_OPERATOR_PASSWORD || "pudim123",
  },
];

export const INITIAL_CATEGORIES: Category[] = [
  { id: "cat-pudins", name: "Pudins", slug: "pudins", sort_order: 1, active: true },
  {
    id: "cat-coxinha-morango",
    name: "Coxinha de Morango",
    slug: "coxinha-de-morango",
    sort_order: 2,
    active: true,
  },
  { id: "cat-cookies", name: "Cookie's", slug: "cookies", sort_order: 3, active: true },
  {
    id: "cat-copudim",
    name: "Copo da Felicidade com Pudim",
    slug: "copo-da-felicidade-com-pudim",
    sort_order: 4,
    active: true,
  },
  {
    id: "cat-copos",
    name: "Copos da Felicidade",
    slug: "copos-da-felicidade",
    sort_order: 5,
    active: true,
  },
  {
    id: "cat-bombom",
    name: "Bombom no Pote",
    slug: "bombom-no-pote",
    sort_order: 6,
    active: true,
  },
  {
    id: "cat-bolo-pote",
    name: "Bolo no Pote",
    slug: "bolo-no-pote",
    sort_order: 7,
    active: true,
  },
  { id: "cat-tortinha", name: "Tortinha", slug: "tortinha", sort_order: 8, active: true },
  {
    id: "cat-bolo-caseiro",
    name: "Bolo Caseiro",
    slug: "bolo-caseiro",
    sort_order: 9,
    active: true,
  },
  {
    id: "cat-salgados",
    name: "Coxinhas Salgadas Recheadas",
    slug: "coxinhas-salgadas-recheadas",
    sort_order: 10,
    active: true,
  },
  {
    id: "cat-brownie",
    name: "Brownie Recheado",
    slug: "brownie-recheado",
    sort_order: 11,
    active: true,
  },
  {
    id: "cat-geladao",
    name: "Geladão Gourmet",
    slug: "geladao-gourmet",
    sort_order: 12,
    active: true,
  },
  { id: "cat-bebidas", name: "Bebidas", slug: "bebidas", sort_order: 13, active: true },
];

function makeProduct(
  id: string,
  category_id: string,
  pdv_code: string,
  name: string,
  description: string,
  cost_price: number,
  sale_price: number,
  opts: Partial<Product> = {}
): Product {
  return {
    id,
    category_id,
    pdv_code,
    name,
    description,
    image_url: opts.image_url ?? "",
    unit: opts.unit ?? "UN",
    cost_price,
    sale_price,
    is_active: opts.is_active ?? true,
    show_in_pdv: opts.show_in_pdv ?? true,
    show_online: opts.show_online ?? true,
    allow_scheduling: opts.allow_scheduling ?? false,
    ncm: opts.ncm ?? "19059090",
    cfop: opts.cfop ?? "5102",
    csosn: opts.csosn ?? "102",
    cest: opts.cest ?? "",
    sort_order: opts.sort_order ?? 1,
    created_at: NOW,
    updated_at: NOW,
    addon_groups: opts.addon_groups ?? [],
  };
}

export const INITIAL_PRODUCTS: Product[] = [
  makeProduct(
    "prod-157",
    "cat-pudins",
    "157",
    "Pudim Individual Tradicional",
    "Nosso clássico pudim de leite condensado lisinho com calda artesanal de caramelo (120g).",
    4.0,
    13.9,
    {
      sort_order: 1,
      addon_groups: [
        {
          id: "ag-157",
          product_id: "prod-157",
          name: "Deseja calda extra?",
          min_select: 0,
          max_select: 1,
          required: false,
          sort_order: 1,
          items: [
            {
              id: "ai-157-1",
              group_id: "ag-157",
              name: "Potinho extra de calda de caramelo",
              price: 2.5,
              is_active: true,
              sort_order: 1,
            },
          ],
        },
      ],
    }
  ),
  makeProduct(
    "prod-196",
    "cat-pudins",
    "196",
    "Pudim Individual de Café",
    "Pudim cremoso com toque suave de café especial e calda caramelizada.",
    4.5,
    14.9,
    { sort_order: 2 }
  ),
  makeProduct(
    "prod-158",
    "cat-pudins",
    "158",
    "Pudim Individual Chocolate Branco com Calda de Morango",
    "Pudim de chocolate branco nobre coberto com redução artesanal de morangos frescos.",
    6.2,
    17.9,
    { sort_order: 3 }
  ),
  makeProduct(
    "prod-111",
    "cat-pudins",
    "111",
    "Pudim Tradicional 500g",
    "Tamanho médio ideal para compartilhar em família na sobremesa.",
    14.5,
    42.9,
    { sort_order: 4, allow_scheduling: true }
  ),
  makeProduct(
    "prod-116",
    "cat-pudins",
    "116",
    "Pudim Tradicional 1kg",
    "Nosso clássico pudim de 1kg para festas, ceias e encomendas de Natal.",
    27.5,
    67.9,
    { sort_order: 5, allow_scheduling: true }
  ),
  makeProduct(
    "prod-192",
    "cat-pudins",
    "192",
    "Pudim Chocolate Branco com Calda de Morango Artesanal 1Kg",
    "Edição especial de 1kg com chocolate branco nobre e calda de morango artesanal.",
    42.0,
    115.9,
    { sort_order: 6, allow_scheduling: true }
  ),

  // Coxinha de Morango
  makeProduct(
    "prod-269",
    "cat-coxinha-morango",
    "269",
    "Morango do Amor Cravejado",
    "Brigadeiro de Ninho cremoso, morangos fresquinhos e chocolate nobre branco cravejado.",
    8.5,
    19.9,
    { sort_order: 1, ncm: "18069000" }
  ),
  makeProduct(
    "prod-164",
    "cat-coxinha-morango",
    "164",
    "Coxinha Chocolate Ao Leite",
    "Morango selecionado envolvido em brigadeiro cremoso e cobertura de chocolate ao leite.",
    4.95,
    14.9,
    { sort_order: 2, ncm: "18069000" }
  ),
  makeProduct(
    "prod-162",
    "cat-coxinha-morango",
    "162",
    "Coxinha Ferrero",
    "Morango fresco com brigadeiro gourmet, chocolate ao leite e amendoim torrado.",
    4.95,
    14.9,
    { sort_order: 3, ncm: "18069000" }
  ),
  makeProduct(
    "prod-163",
    "cat-coxinha-morango",
    "163",
    "Coxinha Ninho com Nutella",
    "Morango fresco envolto em brigadeiro de Leite Ninho com creme de avelã.",
    5.2,
    14.9,
    { sort_order: 4, ncm: "18069000" }
  ),

  // Cookie's
  makeProduct(
    "prod-238",
    "cat-cookies",
    "238",
    "Cookies Nutella",
    "Cookie artesanal crocante por fora, macio por dentro e recheado com Nutella.",
    7.0,
    16.9,
    { sort_order: 1, ncm: "19053100" }
  ),

  // Copudim
  makeProduct(
    "prod-172",
    "cat-copudim",
    "172",
    "Copudim",
    "Camadas generosas de creme, brownie, brigadeiro e um pudim inteiro no topo.",
    9.5,
    23.9,
    { sort_order: 1 }
  ),

  // Copos da Felicidade
  makeProduct(
    "prod-174",
    "cat-copos",
    "174",
    "Copo Danoninho",
    "Mousse aerado de morango com brigadeiro branco e pedaços de chocolate.",
    7.8,
    20.9,
    { sort_order: 1 }
  ),
  makeProduct(
    "prod-198",
    "cat-copos",
    "198",
    "Copo Duplo Chocolate",
    "Camadas intensas de brigadeiro ao leite, mousse de chocolate e brownie.",
    8.1,
    20.9,
    { sort_order: 2 }
  ),
  makeProduct(
    "prod-175",
    "cat-copos",
    "175",
    "Copo Maracujá",
    "Equilíbrio perfeito entre mousse cítrico de maracujá e brigadeiro meio amargo.",
    7.9,
    20.9,
    { sort_order: 3 }
  ),
  makeProduct(
    "prod-179",
    "cat-copos",
    "179",
    "Copo Oreo",
    "Creme de Ninho com pedaços crocantes de Oreo e brigadeiro cremoso.",
    8.45,
    20.9,
    { sort_order: 4 }
  ),
  makeProduct(
    "prod-159",
    "cat-copos",
    "159",
    "Duplo Ninho",
    "Camadas extras de creme de Leite Ninho com chocolate branco e morangos.",
    8.95,
    22.9,
    { sort_order: 5 }
  ),

  // Bombom no Pote
  makeProduct(
    "prod-215",
    "cat-bombom",
    "215",
    "Banoffe",
    "Bananas caramelizadas, doce de leite artesanal, biscoito amanteigado e chantilly.",
    6.5,
    16.9,
    { sort_order: 1 }
  ),
  makeProduct(
    "prod-216",
    "cat-bombom",
    "216",
    "Bombom de Uva",
    "Uvas verdes sem semente no creme branco suave com ganache de chocolate ao leite.",
    6.95,
    16.9,
    { sort_order: 2 }
  ),

  // Bolo no Pote
  makeProduct(
    "prod-208",
    "cat-bolo-pote",
    "208",
    "Bolo Ninho com Chocolate Branco",
    "Massa fofinha molhadinha com recheio cremoso de Leite Ninho e chocolate branco.",
    5.8,
    15.9,
    { sort_order: 1 }
  ),
  makeProduct(
    "prod-209",
    "cat-bolo-pote",
    "209",
    "Chocolatudo",
    "Massa de cacau 50% bem molhadinha com duplo recheio de brigadeiro cremoso.",
    5.9,
    15.9,
    { sort_order: 2 }
  ),

  // Tortinha
  makeProduct(
    "prod-220",
    "cat-tortinha",
    "220",
    "Tortinha de Limão",
    "Base crocante amanteigada com mousse de limão Tahiti e cobertura suave.",
    3.4,
    8.9,
    { sort_order: 1 }
  ),

  // Bolo Caseiro
  makeProduct(
    "prod-232",
    "cat-bolo-caseiro",
    "232",
    "Bolo Piscina Cenoura com Brigadeiro",
    "Bolo caseiro fofinho de cenoura com piscina generosa de brigadeiro cremoso.",
    17.45,
    37.9,
    { sort_order: 1, allow_scheduling: true }
  ),
  makeProduct(
    "prod-201",
    "cat-bolo-caseiro",
    "201",
    "Bolo Caseirinho Chocolatudo",
    "Bolo caseiro artesanal de chocolate com cobertura cremosa.",
    17.45,
    37.9,
    { sort_order: 2, is_active: false, allow_scheduling: true }
  ),

  // Coxinhas Salgadas Recheadas
  makeProduct(
    "prod-311",
    "cat-salgados",
    "311",
    "Combo 10% Off — Coxinha Frango Catupiry + Pudim 120g + Coca-Cola 200ml",
    "Combo completo com salgado artesanal, pudim clássico e refrigerante gelado.",
    15.0,
    31.5,
    { sort_order: 1 }
  ),
  makeProduct(
    "prod-309",
    "cat-salgados",
    "309",
    "Coxinha de Costela com Cream Cheese",
    "Massa dourada crocante recheada com costela desfiada e cream cheese.",
    8.0,
    17.9,
    { sort_order: 2 }
  ),
  makeProduct(
    "prod-308",
    "cat-salgados",
    "308",
    "Coxinha de Frango com Requeijão Catupiry",
    "Frango desfiado bem temperado com autêntico requeijão cremoso Catupiry.",
    7.0,
    15.9,
    { sort_order: 3 }
  ),

  // Brownie Recheado
  makeProduct(
    "prod-256",
    "cat-brownie",
    "256",
    "Brownie Brigadeiro Chocolate",
    "Brownie molhadinho de casquinha crocante com camada generosa de brigadeiro.",
    5.8,
    13.9,
    { sort_order: 1 }
  ),

  // Geladão Gourmet (pausados conforme tela Consumer do cliente)
  makeProduct(
    "prod-187",
    "cat-geladao",
    "187",
    "Coco com Abacaxi",
    "Geladão gourmet cremoso com pedaços de abacaxi cozido e coco fresco.",
    5.0,
    10.0,
    { sort_order: 1, ncm: "21050010" }
  ),
  makeProduct(
    "prod-286",
    "cat-geladao",
    "286",
    "Geladão Pudim",
    "Geladão gourmet sabor pudim tradicional com calda caramelizada.",
    5.0,
    10.0,
    { sort_order: 2, is_active: false, ncm: "21050010" }
  ),
  makeProduct(
    "prod-284",
    "cat-geladao",
    "284",
    "Maracujá com Geleia de Maracujá Artesanal",
    "Geladão gourmet cremoso com redução artesanal de maracujá.",
    5.0,
    10.0,
    { sort_order: 3, is_active: false, ncm: "21050010" }
  ),

  // Bebidas
  makeProduct(
    "prod-401",
    "cat-bebidas",
    "401",
    "Água s/ Gás 500ml",
    "Garrafa 500ml bem gelada.",
    1.5,
    4.0,
    { sort_order: 1, ncm: "22011000" }
  ),
  makeProduct(
    "prod-402",
    "cat-bebidas",
    "402",
    "Água c/ Gás 500ml",
    "Garrafa 500ml bem gelada.",
    1.8,
    4.5,
    { sort_order: 2, ncm: "22011000" }
  ),
  makeProduct(
    "prod-403",
    "cat-bebidas",
    "403",
    "Coca-Cola 200ml",
    "Mini garrafa 200ml bem gelada.",
    1.9,
    3.5,
    { sort_order: 3, ncm: "22021000" }
  ),
  makeProduct(
    "prod-404",
    "cat-bebidas",
    "404",
    "Coca-Cola 350ml",
    "Lata 350ml bem gelada.",
    3.2,
    6.0,
    { sort_order: 4, ncm: "22021000" }
  ),
  makeProduct(
    "prod-405",
    "cat-bebidas",
    "405",
    "Guaraviton 500ml",
    "Bebida mista sabor guaraná 500ml.",
    3.1,
    6.0,
    { sort_order: 5, ncm: "22021000" }
  ),
];

export const INITIAL_CAMPAIGNS: SchedulingCampaign[] = [
  {
    id: "camp-natal-2026",
    name: "Encomendas de Natal 2026",
    slug: "natal-2026",
    active: true,
    start_date: "2026-12-10",
    end_date: "2026-12-25",
    available_slots_json: ["10:00 - 12:00", "13:00 - 16:00", "16:30 - 19:00"],
    max_orders_per_day: 40,
    deposit_percent: 50,
    whatsapp_template:
      "Olá {cliente}! Sua encomenda {codigo} da Família do Pudim foi AUTORIZADA para {data} ({turno}). Valor total: {total}. Para confirmar, envie o sinal de {sinal} via Pix: {pix}",
  },
];

export const INITIAL_DISTANCE_TIERS: DeliveryDistanceTier[] = [
  {
    id: "tier-1",
    label: "Até 2 km (Monte Castelo / Centro)",
    min_km: 0,
    max_km: 2,
    fee: 5.0,
    estimated_minutes: 25,
    active: true,
  },
  {
    id: "tier-2",
    label: "De 2 a 4 km",
    min_km: 2.01,
    max_km: 4,
    fee: 8.0,
    estimated_minutes: 35,
    active: true,
  },
  {
    id: "tier-3",
    label: "De 4 a 7 km",
    min_km: 4.01,
    max_km: 7,
    fee: 11.0,
    estimated_minutes: 50,
    active: true,
  },
  {
    id: "tier-4",
    label: "De 7 a 10 km",
    min_km: 7.01,
    max_km: 10,
    fee: 15.0,
    estimated_minutes: 70,
    active: true,
  },
];

export const INITIAL_NEIGHBORHOODS: DeliveryNeighborhood[] = [
  {
    id: "nb-1",
    neighborhood: "Monte Castelo",
    city: "Volta Redonda",
    fee: 4.0,
    estimated_minutes: 25,
    active: true,
  },
  {
    id: "nb-2",
    neighborhood: "Sessenta",
    city: "Volta Redonda",
    fee: 6.0,
    estimated_minutes: 30,
    active: true,
  },
  {
    id: "nb-3",
    neighborhood: "Vila Santa Cecília",
    city: "Volta Redonda",
    fee: 8.0,
    estimated_minutes: 40,
    active: true,
  },
  {
    id: "nb-4",
    neighborhood: "Aterrado",
    city: "Volta Redonda",
    fee: 7.0,
    estimated_minutes: 35,
    active: true,
  },
  {
    id: "nb-5",
    neighborhood: "Parque Vitória",
    city: "Volta Redonda",
    fee: 11.0,
    estimated_minutes: 55,
    active: true,
  },
];

export function createInitialLocalState(): LocalDatabaseState {
  return {
    storeSettings: structuredClone(INITIAL_STORE_SETTINGS),
    operators: structuredClone(INITIAL_OPERATORS),
    categories: structuredClone(INITIAL_CATEGORIES),
    products: structuredClone(INITIAL_PRODUCTS),
    campaigns: structuredClone(INITIAL_CAMPAIGNS),
    deliveryDistanceTiers: structuredClone(INITIAL_DISTANCE_TIERS),
    deliveryNeighborhoods: structuredClone(INITIAL_NEIGHBORHOODS),
    orders: [],
    nextOrderNumber: 17620,
    cashRegisters: [],
    cashMovements: [],
    nextRegisterCode: 1003,
  };
}
