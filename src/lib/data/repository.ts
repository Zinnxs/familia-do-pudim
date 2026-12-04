import { randomBytes, randomUUID } from "node:crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { mutateLocalStore, readLocalStore } from "./local-store";
import { INITIAL_STORE_SETTINGS } from "./seed-data";
import { calculateFreightQuote } from "@/lib/delivery/freight";
import { slugify } from "@/lib/utils";
import type {
  AddonGroup,
  AddonItem,
  AuthorizeOrderResult,
  CashMovement,
  CashMovementType,
  CashPaymentMethod,
  CashRegister,
  CashRegisterSummary,
  CashRegisterWithDetails,
  Category,
  DeliveryAddress,
  DeliveryDistanceTier,
  DeliveryNeighborhood,
  FulfillmentType,
  ImportResult,
  ImportRowInput,
  ManagementReportsSnapshot,
  OperatorProfile,
  Order,
  OrderItem,
  OrderOrigin,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductUnit,
  SchedulingCampaign,
  SelectedAddonSnapshot,
  StoreSettings,
} from "@/types/database";

type SupabaseAddonGroupRow = Omit<AddonGroup, "items"> & {
  items?: AddonItem[];
  addon_items?: AddonItem[];
};

export interface ProductFilter {
  scope?: "public" | "admin";
  q?: string;
  categoryId?: string;
  status?: "all" | "active" | "paused";
  onlySchedulable?: boolean;
}

export interface ProductMutationInput {
  category_id: string;
  pdv_code?: string;
  name: string;
  description?: string;
  image_url?: string;
  unit?: ProductUnit;
  cost_price?: number;
  sale_price: number;
  is_active?: boolean;
  show_in_pdv?: boolean;
  show_online?: boolean;
  allow_scheduling?: boolean;
  ncm?: string;
  cfop?: string;
  csosn?: string;
  cest?: string;
  sort_order?: number;
  addon_groups?: Omit<AddonGroup, "product_id">[];
}

function normalizeStoreSettings(row: StoreSettings | null): StoreSettings {
  if (!row) return INITIAL_STORE_SETTINGS;
  return {
    ...row,
    min_order_value: Number(row.min_order_value ?? 20),
    freight_pricing_mode:
      row.freight_pricing_mode === "per_km" ? "per_km" : "tiers",
    freight_price_per_km: Number(row.freight_price_per_km ?? 3.5),
    freight_min_fee: Number(row.freight_min_fee ?? 5),
    freight_max_km: Number(row.freight_max_km ?? 10),
    freight_estimated_base_minutes: Number(
      row.freight_estimated_base_minutes ?? 25
    ),
  };
}

export async function getStoreSettings(): Promise<StoreSettings> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("store_settings")
      .select("*")
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return normalizeStoreSettings((data as StoreSettings | null) ?? null);
  }
  const state = await readLocalStore();
  return normalizeStoreSettings(state.storeSettings);
}

export async function getActiveCampaign(): Promise<SchedulingCampaign | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("scheduling_campaigns")
      .select("*")
      .eq("active", true)
      .order("start_date", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as SchedulingCampaign | null) ?? null;
  }
  const state = await readLocalStore();
  return state.campaigns.find((c) => c.active) ?? null;
}

export async function listCategories(onlyActive = false): Promise<Category[]> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    let query = supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (onlyActive) {
      query = query.eq("active", true);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as Category[];
  }
  const state = await readLocalStore();
  return state.categories
    .filter((c) => (onlyActive ? c.active : true))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "pt-BR"));
}

export async function createCategory(input: {
  name: string;
  active?: boolean;
  sort_order?: number;
}): Promise<Category> {
  const cleanName = input.name.trim();
  const baseSlug = slugify(cleanName) || `categoria-${Date.now()}`;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: existing } = await supabase
      .from("categories")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1);
    const nextOrder =
      input.sort_order ?? ((existing?.[0]?.sort_order as number | undefined) ?? 0) + 1;
    const { data, error } = await supabase
      .from("categories")
      .insert({
        name: cleanName,
        slug: baseSlug,
        sort_order: nextOrder,
        active: input.active ?? true,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as Category;
  }

  return mutateLocalStore((state) => {
    let slug = baseSlug;
    let suffix = 2;
    while (state.categories.some((c) => c.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    const maxOrder = state.categories.reduce(
      (max, c) => Math.max(max, c.sort_order),
      0
    );
    const created: Category = {
      id: `cat-${randomUUID().slice(0, 8)}`,
      name: cleanName,
      slug,
      sort_order: input.sort_order ?? maxOrder + 1,
      active: input.active ?? true,
    };
    state.categories.push(created);
    return created;
  });
}

export async function updateCategory(
  id: string,
  patch: Partial<Pick<Category, "name" | "sort_order" | "active">>
): Promise<Category> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const updatePayload: Record<string, unknown> = { ...patch };
    if (patch.name) {
      updatePayload.name = patch.name.trim();
      updatePayload.slug = slugify(patch.name.trim());
    }
    const { data, error } = await supabase
      .from("categories")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as Category;
  }

  return mutateLocalStore((state) => {
    const cat = state.categories.find((c) => c.id === id);
    if (!cat) throw new Error("Categoria não encontrada.");
    if (patch.name !== undefined) {
      cat.name = patch.name.trim();
      cat.slug = slugify(cat.name) || cat.slug;
    }
    if (patch.sort_order !== undefined) cat.sort_order = patch.sort_order;
    if (patch.active !== undefined) cat.active = patch.active;
    return cat;
  });
}

export interface DeleteCategoryOptions {
  mode?: "block" | "move" | "cascade";
  targetCategoryId?: string;
}

export async function deleteCategory(
  id: string,
  options: DeleteCategoryOptions = {}
): Promise<void> {
  const mode = options.mode ?? "block";

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { count } = await supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("category_id", id);

    if ((count ?? 0) > 0) {
      if (mode === "move") {
        const targetId = options.targetCategoryId?.trim();
        if (!targetId || targetId === id) {
          throw new Error("Escolha outra categoria de destino para mover os produtos.");
        }
        const { data: targetCat } = await supabase
          .from("categories")
          .select("id")
          .eq("id", targetId)
          .maybeSingle();
        if (!targetCat) {
          throw new Error("Categoria de destino não encontrada.");
        }
        const { error: moveErr } = await supabase
          .from("products")
          .update({ category_id: targetId })
          .eq("category_id", id);
        if (moveErr) throw new Error(moveErr.message);
      } else if (mode === "cascade") {
        const { error: prodErr } = await supabase
          .from("products")
          .delete()
          .eq("category_id", id);
        if (prodErr) throw new Error(prodErr.message);
      } else {
        throw new Error(
          "Esta categoria possui produtos vinculados. Escolha mover os produtos ou excluir em cascata."
        );
      }
    }

    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }

  mutateLocalStore((state) => {
    const idx = state.categories.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Categoria não encontrada.");

    const linkedProducts = state.products.filter((p) => p.category_id === id);
    if (linkedProducts.length > 0) {
      if (mode === "move") {
        const targetId = options.targetCategoryId?.trim();
        if (!targetId || targetId === id) {
          throw new Error("Escolha outra categoria de destino para mover os produtos.");
        }
        if (!state.categories.some((c) => c.id === targetId)) {
          throw new Error("Categoria de destino não encontrada.");
        }
        for (const p of state.products) {
          if (p.category_id === id) p.category_id = targetId;
        }
      } else if (mode === "cascade") {
        state.products = state.products.filter((p) => p.category_id !== id);
      } else {
        throw new Error(
          "Esta categoria possui produtos vinculados. Escolha mover os produtos ou excluir em cascata."
        );
      }
    }

    state.categories.splice(idx, 1);
  });
}

export async function listProducts(filter: ProductFilter = {}): Promise<Product[]> {
  let products: Product[];

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .select("*, addon_groups(*, addon_items(*))")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    products = (data ?? []).map((row) => {
      const r = row as Omit<Product, "addon_groups"> & {
        addon_groups?: SupabaseAddonGroupRow[];
      };
      return {
        ...r,
        cost_price: Number(r.cost_price ?? 0),
        sale_price: Number(r.sale_price ?? 0),
        addon_groups: (r.addon_groups ?? []).map((g) => ({
          id: g.id,
          product_id: g.product_id,
          name: g.name,
          min_select: g.min_select,
          max_select: g.max_select,
          required: g.required,
          sort_order: g.sort_order,
          items: (g.addon_items ?? g.items ?? []).map((item: AddonItem) => ({
            ...item,
            price: Number(item.price ?? 0),
          })),
        })),
      };
    });
  } else {
    const state = await readLocalStore();
    products = state.products;
  }

  return products
    .filter((p) => {
      if (filter.scope === "public") {
        if (!p.is_active) return false;
        if (filter.onlySchedulable) {
          if (!p.allow_scheduling) return false;
        } else if (!p.show_online) {
          return false;
        }
      }
      if (filter.categoryId && filter.categoryId !== "all" && p.category_id !== filter.categoryId) {
        return false;
      }
      if (filter.status === "active" && !p.is_active) return false;
      if (filter.status === "paused" && p.is_active) return false;
      if (filter.onlySchedulable && !p.allow_scheduling) return false;
      if (filter.q && filter.q.trim() !== "") {
        const needle = filter.q.trim().toLowerCase();
        const matchName = p.name.toLowerCase().includes(needle);
        const matchPdv = p.pdv_code.toLowerCase().includes(needle);
        const matchDesc = p.description.toLowerCase().includes(needle);
        if (!matchName && !matchPdv && !matchDesc) return false;
      }
      return true;
    })
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "pt-BR"))
    .map((p) =>
      filter.scope === "public"
        ? {
            ...p,
            cost_price: 0,
            ncm: "",
            cfop: "",
            csosn: "",
            cest: "",
          }
        : p
    );
}

export async function createProduct(input: ProductMutationInput): Promise<Product> {
  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .insert({
        category_id: input.category_id,
        pdv_code: (input.pdv_code ?? "").trim(),
        name: input.name.trim(),
        description: (input.description ?? "").trim(),
        image_url: (input.image_url ?? "").trim(),
        unit: input.unit ?? "UN",
        cost_price: input.cost_price ?? 0,
        sale_price: input.sale_price,
        is_active: input.is_active ?? true,
        show_in_pdv: input.show_in_pdv ?? true,
        show_online: input.show_online ?? true,
        allow_scheduling: input.allow_scheduling ?? false,
        ncm: (input.ncm ?? "19059090").trim(),
        cfop: (input.cfop ?? "5102").trim(),
        csosn: (input.csosn ?? "102").trim(),
        cest: (input.cest ?? "").trim(),
        sort_order: input.sort_order ?? 99,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    if (input.addon_groups && input.addon_groups.length > 0) {
      await replaceSupabaseAddons(supabase, data.id as string, input.addon_groups);
    }

    return {
      ...(data as Product),
      cost_price: Number(data.cost_price ?? 0),
      sale_price: Number(data.sale_price ?? 0),
      addon_groups: [],
    };
  }

  return mutateLocalStore((state) => {
    const id = `prod-${randomUUID().slice(0, 8)}`;
    const maxOrder = state.products
      .filter((p) => p.category_id === input.category_id)
      .reduce((max, p) => Math.max(max, p.sort_order), 0);

    const created: Product = {
      id,
      category_id: input.category_id,
      pdv_code: (input.pdv_code ?? "").trim(),
      name: input.name.trim(),
      description: (input.description ?? "").trim(),
      image_url: (input.image_url ?? "").trim(),
      unit: input.unit ?? "UN",
      cost_price: Number(input.cost_price ?? 0),
      sale_price: Number(input.sale_price),
      is_active: input.is_active ?? true,
      show_in_pdv: input.show_in_pdv ?? true,
      show_online: input.show_online ?? true,
      allow_scheduling: input.allow_scheduling ?? false,
      ncm: (input.ncm ?? "19059090").trim(),
      cfop: (input.cfop ?? "5102").trim(),
      csosn: (input.csosn ?? "102").trim(),
      cest: (input.cest ?? "").trim(),
      sort_order: input.sort_order ?? maxOrder + 1,
      created_at: now,
      updated_at: now,
      addon_groups: normalizeAddonGroups(id, input.addon_groups),
    };

    state.products.push(created);
    return created;
  });
}

export async function updateProduct(
  id: string,
  patch: Partial<ProductMutationInput>
): Promise<Product> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { addon_groups, ...fields } = patch;
    const { data, error } = await supabase
      .from("products")
      .update(fields)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (addon_groups !== undefined) {
      await replaceSupabaseAddons(supabase, id, addon_groups);
    }
    return {
      ...(data as Product),
      cost_price: Number(data.cost_price ?? 0),
      sale_price: Number(data.sale_price ?? 0),
    };
  }

  return mutateLocalStore((state) => {
    const prod = state.products.find((p) => p.id === id);
    if (!prod) throw new Error("Produto não encontrado.");

    if (patch.category_id !== undefined) prod.category_id = patch.category_id;
    if (patch.pdv_code !== undefined) prod.pdv_code = patch.pdv_code.trim();
    if (patch.name !== undefined) prod.name = patch.name.trim();
    if (patch.description !== undefined) prod.description = patch.description.trim();
    if (patch.image_url !== undefined) prod.image_url = patch.image_url.trim();
    if (patch.unit !== undefined) prod.unit = patch.unit;
    if (patch.cost_price !== undefined) prod.cost_price = Number(patch.cost_price);
    if (patch.sale_price !== undefined) prod.sale_price = Number(patch.sale_price);
    if (patch.is_active !== undefined) prod.is_active = patch.is_active;
    if (patch.show_in_pdv !== undefined) prod.show_in_pdv = patch.show_in_pdv;
    if (patch.show_online !== undefined) prod.show_online = patch.show_online;
    if (patch.allow_scheduling !== undefined) prod.allow_scheduling = patch.allow_scheduling;
    if (patch.ncm !== undefined) prod.ncm = patch.ncm.trim();
    if (patch.cfop !== undefined) prod.cfop = patch.cfop.trim();
    if (patch.csosn !== undefined) prod.csosn = patch.csosn.trim();
    if (patch.cest !== undefined) prod.cest = patch.cest.trim();
    if (patch.sort_order !== undefined) prod.sort_order = patch.sort_order;
    if (patch.addon_groups !== undefined) {
      prod.addon_groups = normalizeAddonGroups(prod.id, patch.addon_groups);
    }
    prod.updated_at = new Date().toISOString();
    return prod;
  });
}

export async function toggleProductStatus(
  id: string,
  is_active: boolean
): Promise<Product> {
  return updateProduct(id, { is_active });
}

export async function duplicateProduct(id: string): Promise<Product> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: source, error } = await supabase
      .from("products")
      .select("*, addon_groups(*, addon_items(*))")
      .eq("id", id)
      .single();
    if (error || !source) throw new Error("Produto não encontrado.");
    const src = source as Omit<Product, "addon_groups"> & {
      addon_groups?: SupabaseAddonGroupRow[];
    };
    return createProduct({
      category_id: src.category_id,
      pdv_code: src.pdv_code ? `${src.pdv_code}-COPIA` : "",
      name: `${src.name} (Cópia)`,
      description: src.description,
      image_url: src.image_url,
      unit: src.unit,
      cost_price: Number(src.cost_price ?? 0),
      sale_price: Number(src.sale_price ?? 0),
      is_active: false,
      show_in_pdv: src.show_in_pdv,
      show_online: src.show_online,
      allow_scheduling: src.allow_scheduling,
      ncm: src.ncm,
      cfop: src.cfop,
      csosn: src.csosn,
      cest: src.cest,
      sort_order: src.sort_order + 1,
      addon_groups: (src.addon_groups ?? []).map((g) => ({
        id: g.id,
        name: g.name,
        min_select: g.min_select,
        max_select: g.max_select,
        required: g.required,
        sort_order: g.sort_order,
        items: g.addon_items ?? g.items ?? [],
      })),
    });
  }

  return mutateLocalStore((state) => {
    const source = state.products.find((p) => p.id === id);
    if (!source) throw new Error("Produto não encontrado.");
    const now = new Date().toISOString();
    const newId = `prod-${randomUUID().slice(0, 8)}`;
    const clone: Product = {
      ...structuredClone(source),
      id: newId,
      pdv_code: source.pdv_code ? `${source.pdv_code}-COPIA` : "",
      name: `${source.name} (Cópia)`,
      is_active: false,
      created_at: now,
      updated_at: now,
      addon_groups: normalizeAddonGroups(newId, source.addon_groups),
    };
    state.products.push(clone);
    return clone;
  });
}

export async function deleteProduct(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }

  mutateLocalStore((state) => {
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error("Produto não encontrado.");
    state.products.splice(idx, 1);
  });
}

export async function importProductsBulk(
  rows: ImportRowInput[]
): Promise<ImportResult> {
  const result: ImportResult = {
    created: 0,
    updated: 0,
    categoriesCreated: 0,
    skipped: 0,
    errors: [],
  };

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const existingCats = await listCategories(false);
    const catBySlug = new Map(existingCats.map((c) => [c.slug, c]));
    const existingProds = await listProducts({ scope: "admin" });
    const prodByPdv = new Map(
      existingProds
        .filter((p) => p.pdv_code.trim() !== "")
        .map((p) => [p.pdv_code.trim().toLowerCase(), p])
    );
    const prodByName = new Map(
      existingProds.map((p) => [p.name.trim().toLowerCase(), p])
    );

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const name = (row.name ?? "").trim();
      const catName = (row.category_name ?? "").trim() || "Geral";
      if (!name || !Number.isFinite(row.sale_price) || row.sale_price < 0) {
        result.skipped++;
        result.errors.push(`Linha ${i + 1}: nome ou preço de venda inválido.`);
        continue;
      }

      const catSlug = slugify(catName) || "geral";
      let category = catBySlug.get(catSlug);
      if (!category) {
        category = await createCategory({ name: catName, active: true });
        catBySlug.set(catSlug, category);
        result.categoriesCreated++;
      }

      const pdv = (row.pdv_code ?? "").trim();
      const match =
        (pdv ? prodByPdv.get(pdv.toLowerCase()) : undefined) ??
        prodByName.get(name.toLowerCase());

      if (match) {
        const { error } = await supabase
          .from("products")
          .update({
            category_id: category.id,
            pdv_code: pdv || match.pdv_code,
            name,
            description: row.description?.trim() ?? match.description,
            unit: row.unit ?? match.unit,
            cost_price: row.cost_price ?? match.cost_price,
            sale_price: row.sale_price,
            is_active: row.is_active ?? match.is_active,
            allow_scheduling: row.allow_scheduling ?? match.allow_scheduling,
            ncm: row.ncm?.trim() || match.ncm,
            cfop: row.cfop?.trim() || match.cfop,
            csosn: row.csosn?.trim() || match.csosn,
          })
          .eq("id", match.id);
        if (error) {
          result.skipped++;
          result.errors.push(`Linha ${i + 1} (${name}): ${error.message}`);
        } else {
          result.updated++;
        }
      } else {
        const created = await createProduct({
          category_id: category.id,
          pdv_code: pdv,
          name,
          description: row.description ?? "",
          unit: row.unit ?? "UN",
          cost_price: row.cost_price ?? 0,
          sale_price: row.sale_price,
          is_active: row.is_active ?? true,
          allow_scheduling: row.allow_scheduling ?? false,
          ncm: row.ncm ?? "19059090",
          cfop: row.cfop ?? "5102",
          csosn: row.csosn ?? "102",
        });
        if (pdv) prodByPdv.set(pdv.toLowerCase(), created);
        prodByName.set(name.toLowerCase(), created);
        result.created++;
      }
    }

    return result;
  }

  return mutateLocalStore((state) => {
    const now = new Date().toISOString();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const name = (row.name ?? "").trim();
      const catName = (row.category_name ?? "").trim() || "Geral";
      if (!name || !Number.isFinite(row.sale_price) || row.sale_price < 0) {
        result.skipped++;
        result.errors.push(`Linha ${i + 1}: nome ou preço de venda inválido.`);
        continue;
      }

      const catSlug = slugify(catName) || "geral";
      let category = state.categories.find(
        (c) => c.slug === catSlug || c.name.toLowerCase() === catName.toLowerCase()
      );
      if (!category) {
        const maxOrder = state.categories.reduce(
          (max, c) => Math.max(max, c.sort_order),
          0
        );
        category = {
          id: `cat-${randomUUID().slice(0, 8)}`,
          name: catName,
          slug: catSlug,
          sort_order: maxOrder + 1,
          active: true,
        };
        state.categories.push(category);
        result.categoriesCreated++;
      }

      const pdv = (row.pdv_code ?? "").trim();
      const existing = state.products.find(
        (p) =>
          (pdv !== "" && p.pdv_code.trim().toLowerCase() === pdv.toLowerCase()) ||
          p.name.trim().toLowerCase() === name.toLowerCase()
      );

      if (existing) {
        existing.category_id = category.id;
        if (pdv) existing.pdv_code = pdv;
        existing.name = name;
        if (row.description !== undefined) existing.description = row.description.trim();
        if (row.unit) existing.unit = row.unit;
        if (row.cost_price !== undefined) existing.cost_price = Number(row.cost_price);
        existing.sale_price = Number(row.sale_price);
        if (row.is_active !== undefined) existing.is_active = row.is_active;
        if (row.allow_scheduling !== undefined) {
          existing.allow_scheduling = row.allow_scheduling;
        }
        if (row.ncm) existing.ncm = row.ncm.trim();
        if (row.cfop) existing.cfop = row.cfop.trim();
        if (row.csosn) existing.csosn = row.csosn.trim();
        existing.updated_at = now;
        result.updated++;
      } else {
        const maxOrder = state.products
          .filter((p) => p.category_id === category.id)
          .reduce((max, p) => Math.max(max, p.sort_order), 0);
        state.products.push({
          id: `prod-${randomUUID().slice(0, 8)}`,
          category_id: category.id,
          pdv_code: pdv,
          name,
          description: (row.description ?? "").trim(),
          image_url: "",
          unit: row.unit ?? "UN",
          cost_price: Number(row.cost_price ?? 0),
          sale_price: Number(row.sale_price),
          is_active: row.is_active ?? true,
          show_in_pdv: true,
          show_online: true,
          allow_scheduling: row.allow_scheduling ?? false,
          ncm: (row.ncm ?? "19059090").trim(),
          cfop: (row.cfop ?? "5102").trim(),
          csosn: (row.csosn ?? "102").trim(),
          cest: "",
          sort_order: maxOrder + 1,
          created_at: now,
          updated_at: now,
          addon_groups: [],
        });
        result.created++;
      }
    }

    return result;
  });
}

function normalizeAddonGroups(
  productId: string,
  groups?: Omit<AddonGroup, "product_id">[]
): AddonGroup[] {
  if (!groups) return [];
  return groups.map((g, gIdx) => {
    const groupId = g.id || `ag-${randomUUID().slice(0, 8)}`;
    return {
      id: groupId,
      product_id: productId,
      name: g.name.trim(),
      min_select: Number(g.min_select ?? 0),
      max_select: Number(g.max_select ?? 1),
      required: Boolean(g.required),
      sort_order: g.sort_order ?? gIdx + 1,
      items: (g.items ?? []).map((item, iIdx) => ({
        id: item.id || `ai-${randomUUID().slice(0, 8)}`,
        group_id: groupId,
        name: item.name.trim(),
        price: Number(item.price ?? 0),
        is_active: item.is_active ?? true,
        sort_order: item.sort_order ?? iIdx + 1,
      })),
    };
  });
}

async function replaceSupabaseAddons(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  productId: string,
  groups: Omit<AddonGroup, "product_id">[]
) {
  await supabase.from("addon_groups").delete().eq("product_id", productId);
  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const g = groups[gIdx];
    const { data: insertedGroup, error: gErr } = await supabase
      .from("addon_groups")
      .insert({
        product_id: productId,
        name: g.name.trim(),
        min_select: g.min_select ?? 0,
        max_select: g.max_select ?? 1,
        required: Boolean(g.required),
        sort_order: g.sort_order ?? gIdx + 1,
      })
      .select("id")
      .single();
    if (gErr || !insertedGroup) continue;
    if (g.items && g.items.length > 0) {
      await supabase.from("addon_items").insert(
        g.items.map((item, iIdx) => ({
          group_id: insertedGroup.id,
          name: item.name.trim(),
          price: Number(item.price ?? 0),
          is_active: item.is_active ?? true,
          sort_order: item.sort_order ?? iIdx + 1,
        }))
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Delivery Tiers, Neighborhoods, Campaigns & Catalog Orders (Sprint 2)
// ---------------------------------------------------------------------------

export async function listDeliveryTiers(): Promise<DeliveryDistanceTier[]> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("delivery_distance_tiers")
      .select("*")
      .order("min_km", { ascending: true });
    if (error) throw new Error(error.message);
    return ((data ?? []) as DeliveryDistanceTier[]).map((t) => ({
      ...t,
      min_km: Number(t.min_km),
      max_km: Number(t.max_km),
      fee: Number(t.fee),
    }));
  }
  const state = await readLocalStore();
  return [...state.deliveryDistanceTiers].sort((a, b) => a.min_km - b.min_km);
}

export async function listDeliveryNeighborhoods(): Promise<DeliveryNeighborhood[]> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("delivery_neighborhoods")
      .select("*")
      .order("neighborhood", { ascending: true });
    if (error) throw new Error(error.message);
    return ((data ?? []) as DeliveryNeighborhood[]).map((n) => ({
      ...n,
      fee: Number(n.fee),
    }));
  }
  const state = await readLocalStore();
  return [...state.deliveryNeighborhoods].sort((a, b) =>
    a.neighborhood.localeCompare(b.neighborhood, "pt-BR")
  );
}

export async function listCampaigns(
  onlyActive = false
): Promise<SchedulingCampaign[]> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    let query = supabase
      .from("scheduling_campaigns")
      .select("*")
      .order("start_date", { ascending: true });
    if (onlyActive) query = query.eq("active", true);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as SchedulingCampaign[];
  }
  const state = await readLocalStore();
  return state.campaigns
    .filter((c) => (onlyActive ? c.active : true))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
}

export interface CampaignMutationInput {
  name: string;
  active?: boolean;
  start_date: string;
  end_date: string;
  available_slots_json: string[];
  max_orders_per_day?: number | null;
  deposit_percent?: number;
  whatsapp_template?: string;
}

export async function createCampaign(
  input: CampaignMutationInput
): Promise<SchedulingCampaign> {
  const cleanName = input.name.trim();
  const baseSlug = slugify(cleanName) || `campanha-${Date.now()}`;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("scheduling_campaigns")
      .insert({
        name: cleanName,
        slug: baseSlug,
        active: input.active ?? true,
        start_date: input.start_date,
        end_date: input.end_date,
        available_slots_json: input.available_slots_json,
        max_orders_per_day: input.max_orders_per_day ?? null,
        deposit_percent: input.deposit_percent ?? 50,
        whatsapp_template:
          input.whatsapp_template ??
          "Olá {cliente}! Sua encomenda {codigo} da Família do Pudim foi AUTORIZADA para {data} ({turno}). Valor total: {total}. Para confirmar, envie o sinal de {sinal} via Pix: {pix}",
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as SchedulingCampaign;
  }

  return mutateLocalStore((state) => {
    let slug = baseSlug;
    let suffix = 2;
    while (state.campaigns.some((c) => c.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    const created: SchedulingCampaign = {
      id: `camp-${randomUUID().slice(0, 8)}`,
      name: cleanName,
      slug,
      active: input.active ?? true,
      start_date: input.start_date,
      end_date: input.end_date,
      available_slots_json: input.available_slots_json,
      max_orders_per_day: input.max_orders_per_day ?? null,
      deposit_percent: input.deposit_percent ?? 50,
      whatsapp_template:
        input.whatsapp_template ??
        "Olá {cliente}! Sua encomenda {codigo} da Família do Pudim foi AUTORIZADA para {data} ({turno}). Valor total: {total}. Para confirmar, envie o sinal de {sinal} via Pix: {pix}",
    };
    state.campaigns.push(created);
    return created;
  });
}

export async function updateCampaign(
  id: string,
  patch: Partial<CampaignMutationInput>
): Promise<SchedulingCampaign> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const payload: Record<string, unknown> = { ...patch };
    if (patch.name) {
      payload.name = patch.name.trim();
      payload.slug = slugify(patch.name.trim());
    }
    const { data, error } = await supabase
      .from("scheduling_campaigns")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as SchedulingCampaign;
  }

  return mutateLocalStore((state) => {
    const camp = state.campaigns.find((c) => c.id === id);
    if (!camp) throw new Error("Campanha não encontrada.");
    if (patch.name !== undefined) {
      camp.name = patch.name.trim();
      camp.slug = slugify(camp.name) || camp.slug;
    }
    if (patch.active !== undefined) camp.active = patch.active;
    if (patch.start_date !== undefined) camp.start_date = patch.start_date;
    if (patch.end_date !== undefined) camp.end_date = patch.end_date;
    if (patch.available_slots_json !== undefined) {
      camp.available_slots_json = patch.available_slots_json;
    }
    if (patch.max_orders_per_day !== undefined) {
      camp.max_orders_per_day = patch.max_orders_per_day;
    }
    if (patch.deposit_percent !== undefined) {
      camp.deposit_percent = patch.deposit_percent;
    }
    if (patch.whatsapp_template !== undefined) {
      camp.whatsapp_template = patch.whatsapp_template;
    }
    return camp;
  });
}

export async function countScheduledOrdersByDate(
  campaignId: string
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("count_campaign_orders_by_date", {
      p_campaign_id: campaignId,
    });
    if (error) throw new Error(error.message);
    if (data && typeof data === "object") {
      for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
        counts[key] = Number(val ?? 0);
      }
    }
    return counts;
  }

  const state = await readLocalStore();
  for (const ord of state.orders) {
    if (ord.campaign_id !== campaignId) continue;
    if (ord.status === "cancelado" || ord.status === "recusado") continue;
    if (!ord.scheduled_for) continue;
    const dateKey = ord.scheduled_for.slice(0, 10);
    counts[dateKey] = (counts[dateKey] ?? 0) + 1;
  }
  return counts;
}

export interface CreateCatalogOrderItemInput {
  product_id: string;
  quantity: number;
  addon_item_ids?: string[];
  notes?: string;
}

export interface CreateCatalogOrderInput {
  fulfillment_type: Extract<
    FulfillmentType,
    "delivery" | "pickup" | "dine_in" | "scheduled"
  >;
  scheduled_delivery_mode?: "pickup" | "delivery";
  campaign_id?: string;
  scheduled_date?: string; // YYYY-MM-DD
  scheduled_slot?: string;
  customer_name: string;
  customer_phone: string;
  customer_cpf?: string;
  payment_method: Exclude<PaymentMethod, "combinado">;
  change_for?: number | null;
  notes?: string;
  delivery?: {
    cep?: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city?: string;
    reference?: string;
    lat?: number;
    lon?: number;
  };
  items: CreateCatalogOrderItemInput[];
}

function generateLocalOrderSuffix(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(4);
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return suffix;
}

function normalizePublicOrderResponse(raw: Record<string, unknown>): Order {
  const ord = raw as Omit<Order, "items"> & { items?: OrderItem[]; order_items?: OrderItem[] };
  return {
    ...ord,
    public_code: String(ord.public_code ?? "").replace(/^FDP-/i, "FAM-"),
    customer_cpf: "",
    register_id: null,
    created_by: null,
    delivery_fee: Number(ord.delivery_fee ?? 0),
    subtotal: Number(ord.subtotal ?? 0),
    discount: Number(ord.discount ?? 0),
    total: Number(ord.total ?? 0),
    change_for:
      ord.change_for !== null && ord.change_for !== undefined
        ? Number(ord.change_for)
        : null,
    items: (ord.items ?? ord.order_items ?? []).map((it) => ({
      ...it,
      unit_cost: undefined,
      unit_price: Number(it.unit_price),
      quantity: Number(it.quantity),
      total_price: Number(it.total_price),
    })),
  };
}

export async function createCatalogOrder(
  input: CreateCatalogOrderInput
): Promise<Order> {
  if (input.items.length === 0) {
    throw new Error("Adicione pelo menos um item antes de finalizar.");
  }

  const [store, categories, allProducts, tiers, campaigns] =
    await Promise.all([
      getStoreSettings(),
      listCategories(false),
      listProducts({ scope: "admin" }),
      listDeliveryTiers(),
      listCampaigns(false),
    ]);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

  const isScheduled = input.fulfillment_type === "scheduled";
  let selectedCampaign: SchedulingCampaign | null = null;

  if (isScheduled) {
    selectedCampaign =
      campaigns.find((c) => c.id === input.campaign_id && c.active) ??
      campaigns.find((c) => c.active) ??
      null;
    if (!selectedCampaign) {
      throw new Error("Nenhuma campanha de agendamento ativa no momento.");
    }
    if (!input.scheduled_date || !input.scheduled_slot) {
      throw new Error("Selecione a data e o turno da sua encomenda.");
    }
    if (
      input.scheduled_date < selectedCampaign.start_date ||
      input.scheduled_date > selectedCampaign.end_date
    ) {
      throw new Error(
        `Escolha uma data entre ${selectedCampaign.start_date} e ${selectedCampaign.end_date}.`
      );
    }
    if (
      !selectedCampaign.available_slots_json.includes(input.scheduled_slot)
    ) {
      throw new Error("Turno selecionado não está disponível nesta campanha.");
    }
    if (selectedCampaign.max_orders_per_day) {
      const counts = await countScheduledOrdersByDate(selectedCampaign.id);
      const used = counts[input.scheduled_date] ?? 0;
      if (used >= selectedCampaign.max_orders_per_day) {
        throw new Error(
          "As vagas de encomenda para esta data já esgotaram. Escolha outro dia."
        );
      }
    }
  }

  // Resolve and price items strictly on the server
  let subtotal = 0;
  const resolvedItems: Omit<OrderItem, "id" | "order_id">[] = [];

  for (const reqItem of input.items) {
    const product = productMap.get(reqItem.product_id);
    if (!product || !product.is_active) {
      throw new Error("Um dos produtos selecionados não está mais disponível.");
    }
    if (isScheduled && !product.allow_scheduling) {
      throw new Error(
        `O item "${product.name}" não faz parte do cardápio de encomendas agendadas.`
      );
    }
    if (!isScheduled && !product.show_online) {
      throw new Error(
        `O item "${product.name}" está disponível apenas no balcão.`
      );
    }
    const qty = Math.max(1, Math.round(reqItem.quantity));

    const addonById = new Map<
      string,
      { groupName: string; itemName: string; price: number }
    >();
    for (const grp of product.addon_groups ?? []) {
      for (const it of grp.items) {
        if (it.is_active) {
          addonById.set(it.id, {
            groupName: grp.name,
            itemName: it.name,
            price: Number(it.price),
          });
        }
      }
    }

    const selectedAddons: SelectedAddonSnapshot[] = [];
    let addonsTotal = 0;
    for (const addonId of reqItem.addon_item_ids ?? []) {
      const found = addonById.get(addonId);
      if (found) {
        selectedAddons.push({
          group_name: found.groupName,
          item_name: found.itemName,
          price: found.price,
        });
        addonsTotal += found.price;
      }
    }

    const unitPrice = Number((product.sale_price + addonsTotal).toFixed(2));
    const totalPrice = Number((unitPrice * qty).toFixed(2));
    subtotal = Number((subtotal + totalPrice).toFixed(2));

    resolvedItems.push({
      product_id: product.id,
      pdv_code: product.pdv_code,
      product_name: product.name,
      category_name: catMap.get(product.category_id) ?? "Geral",
      unit_cost: product.cost_price,
      unit_price: unitPrice,
      quantity: qty,
      total_price: totalPrice,
      addons_json: selectedAddons,
      notes: (reqItem.notes ?? "").trim(),
    });
  }

  const needsDelivery =
    input.fulfillment_type === "delivery" ||
    (isScheduled && input.scheduled_delivery_mode === "delivery");

  if (
    input.fulfillment_type === "delivery" &&
    subtotal < store.min_order_value
  ) {
    throw new Error(
      `O pedido mínimo para delivery é de R$ ${store.min_order_value
        .toFixed(2)
        .replace(".", ",")}.`
    );
  }

  let deliveryFee = 0;
  let deliveryAddress: DeliveryAddress | null = null;

  if (needsDelivery) {
    if (!input.delivery?.street?.trim() || !input.delivery?.number?.trim()) {
      throw new Error("Informe rua e número para entrega.");
    }
    const quote = await calculateFreightQuote(
      {
        cep: input.delivery.cep,
        street: input.delivery.street,
        neighborhood: input.delivery.neighborhood,
        city: input.delivery.city ?? "Volta Redonda",
        lat: input.delivery.lat,
        lon: input.delivery.lon,
      },
      tiers,
      store
    );
    deliveryFee = quote.fee;
    deliveryAddress = {
      cep: input.delivery.cep?.trim() || quote.address?.cep,
      street: input.delivery.street.trim(),
      number: input.delivery.number.trim(),
      complement: input.delivery.complement?.trim(),
      neighborhood:
        quote.address?.neighborhood || input.delivery.neighborhood.trim(),
      city: quote.address?.city || input.delivery.city || "Volta Redonda",
      reference: input.delivery.reference?.trim(),
      distance_km: quote.distance_km,
      fee_source: quote.source,
    };
  }

  const total = Number((subtotal + deliveryFee).toFixed(2));
  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("create_catalog_order_secure", {
      p_payload: {
        fulfillment_type: input.fulfillment_type,
        scheduled_delivery_mode: isScheduled
          ? input.scheduled_delivery_mode ?? "pickup"
          : null,
        campaign_id: selectedCampaign?.id ?? null,
        scheduled_date: isScheduled ? input.scheduled_date : null,
        scheduled_slot: isScheduled ? input.scheduled_slot : null,
        customer_name: input.customer_name.trim(),
        customer_phone: input.customer_phone.trim(),
        customer_cpf: (input.customer_cpf ?? "").trim(),
        payment_method: input.payment_method,
        change_for:
          input.payment_method === "dinheiro" ? input.change_for ?? null : null,
        notes: (input.notes ?? "").trim(),
        delivery_address_json: deliveryAddress,
        delivery_fee: deliveryFee,
        items: input.items,
      },
    });

    if (error || !data) {
      throw new Error(error?.message ?? "Erro ao registrar pedido.");
    }

    return normalizePublicOrderResponse(data as Record<string, unknown>);
  }

  return mutateLocalStore((state) => {
    const orderNumber = state.nextOrderNumber++;
    const orderId = `ord-${randomUUID().slice(0, 8)}`;
    const publicCode = `FAM-${orderNumber}-${generateLocalOrderSuffix()}`;

    const items: OrderItem[] = resolvedItems.map((it) => ({
      ...it,
      id: `oi-${randomUUID().slice(0, 8)}`,
      order_id: orderId,
    }));

    const order: Order = {
      id: orderId,
      order_number: orderNumber,
      public_code: publicCode,
      register_id: null,
      origin: "catalog",
      fulfillment_type: input.fulfillment_type,
      scheduled_delivery_mode: isScheduled
        ? input.scheduled_delivery_mode ?? "pickup"
        : undefined,
      campaign_id: selectedCampaign?.id ?? null,
      scheduled_for: isScheduled
        ? `${input.scheduled_date}T12:00:00-03:00`
        : null,
      scheduled_slot: isScheduled ? input.scheduled_slot ?? null : null,
      status: isScheduled ? "aguardando_autorizacao" : "iniciado",
      authorization_status: isScheduled ? "pending" : "none",
      customer_name: input.customer_name.trim(),
      customer_phone: input.customer_phone.trim(),
      customer_cpf: (input.customer_cpf ?? "").trim(),
      delivery_address_json: deliveryAddress,
      delivery_fee: deliveryFee,
      subtotal,
      discount: 0,
      total,
      payment_method: input.payment_method,
      change_for:
        input.payment_method === "dinheiro" ? input.change_for ?? null : null,
      notes: (input.notes ?? "").trim(),
      created_by: null,
      created_by_name: "Catálogo Online",
      closed_at: null,
      created_at: now,
      updated_at: now,
      items,
    };

    state.orders.unshift(order);
    return order;
  });
}

export async function getOrderByPublicCode(
  code: string
): Promise<Order | null> {
  const cleanCode = code.trim().toUpperCase().replace(/^FDP-/, "FAM-");
  if (cleanCode.length < 7) return null;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("get_public_order_by_code", {
      p_public_code: cleanCode,
    });
    if (error) throw new Error(error.message);
    if (!data) return null;
    return normalizePublicOrderResponse(data as Record<string, unknown>);
  }

  const state = await readLocalStore();
  const found = state.orders.find(
    (o) =>
      o.origin === "catalog" &&
      o.public_code.toUpperCase().replace(/^FDP-/, "FAM-") === cleanCode
  );
  if (!found) return null;

  return normalizePublicOrderResponse(found as unknown as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Cash Register, PDV, Realtime Orders & Natal Authorization (Sprint 3)
// ---------------------------------------------------------------------------

const ORIGIN_LABELS: Record<OrderOrigin, string> = {
  pdv: "Balcão PDV",
  catalog: "Catálogo Online",
  whatsapp: "WhatsApp",
  ifood: "iFood",
  "99food": "99Food",
};

function mapCashPaymentMethod(method: PaymentMethod | CashPaymentMethod): CashPaymentMethod {
  if (method === "combinado") return "outros";
  return method;
}

function normalizeRegisterRow(row: CashRegister): CashRegister {
  return {
    ...row,
    code: Number(row.code),
    opening_balance: Number(row.opening_balance ?? 0),
    expected_balance:
      row.expected_balance !== null && row.expected_balance !== undefined
        ? Number(row.expected_balance)
        : null,
    reported_balance:
      row.reported_balance !== null && row.reported_balance !== undefined
        ? Number(row.reported_balance)
        : null,
  };
}

function normalizeMovementRow(row: CashMovement): CashMovement {
  return {
    ...row,
    amount: Number(row.amount ?? 0),
  };
}

export function computeRegisterSummary(
  register: CashRegister,
  movements: CashMovement[]
): CashRegisterSummary {
  const byPayment: Record<CashPaymentMethod, number> = {
    dinheiro: 0,
    credito: 0,
    debito: 0,
    pix: 0,
    outros: 0,
  };

  let totalSales = 0;
  let totalSupplies = 0;
  let totalBleeds = 0;
  let totalExpenses = 0;
  let cashSupplies = 0;
  let cashOutflows = 0;

  for (const m of movements) {
    const amt = Number(m.amount ?? 0);
    if (m.type === "sale") {
      totalSales = Number((totalSales + amt).toFixed(2));
      const pm = byPayment[m.payment_method] !== undefined ? m.payment_method : "outros";
      byPayment[pm] = Number((byPayment[pm] + amt).toFixed(2));
    } else if (m.type === "supply") {
      totalSupplies = Number((totalSupplies + amt).toFixed(2));
      if (m.payment_method === "dinheiro") {
        cashSupplies = Number((cashSupplies + amt).toFixed(2));
      }
    } else if (m.type === "bleed") {
      totalBleeds = Number((totalBleeds + amt).toFixed(2));
      if (m.payment_method === "dinheiro") {
        cashOutflows = Number((cashOutflows + amt).toFixed(2));
      }
    } else if (m.type === "expense") {
      totalExpenses = Number((totalExpenses + amt).toFixed(2));
      if (m.payment_method === "dinheiro") {
        cashOutflows = Number((cashOutflows + amt).toFixed(2));
      }
    }
  }

  const opening = Number(register.opening_balance ?? 0);
  const totalInflows = Number((totalSales + totalSupplies).toFixed(2));
  const totalOutflows = Number((totalBleeds + totalExpenses).toFixed(2));
  const expectedCashBalance = Number(
    (opening + byPayment.dinheiro + cashSupplies - cashOutflows).toFixed(2)
  );
  const expectedTotalBalance = Number(
    (opening + totalInflows - totalOutflows).toFixed(2)
  );

  return {
    opening_balance: opening,
    total_sales: totalSales,
    total_supplies: totalSupplies,
    total_bleeds: totalBleeds,
    total_expenses: totalExpenses,
    total_inflows: totalInflows,
    total_outflows: totalOutflows,
    by_payment_method: byPayment,
    expected_cash_balance: expectedCashBalance,
    expected_total_balance: expectedTotalBalance,
  };
}

export async function getOpenCashRegister(): Promise<CashRegisterWithDetails | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: reg, error } = await supabase
      .from("cash_registers")
      .select("*")
      .eq("status", "open")
      .order("opened_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!reg) return null;

    const normalizedReg = normalizeRegisterRow(reg as CashRegister);
    const { data: movs, error: movErr } = await supabase
      .from("cash_movements")
      .select("*")
      .eq("register_id", normalizedReg.id)
      .order("created_at", { ascending: false });
    if (movErr) throw new Error(movErr.message);

    const movements = ((movs ?? []) as CashMovement[]).map(normalizeMovementRow);
    return {
      ...normalizedReg,
      movements,
      summary: computeRegisterSummary(normalizedReg, movements),
    };
  }

  const state = await readLocalStore();
  const openReg = state.cashRegisters.find((r) => r.status === "open");
  if (!openReg) return null;
  const movements = state.cashMovements
    .filter((m) => m.register_id === openReg.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    ...openReg,
    movements,
    summary: computeRegisterSummary(openReg, movements),
  };
}

export async function listCashRegisters(limit = 20): Promise<CashRegister[]> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("cash_registers")
      .select("*")
      .order("opened_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return ((data ?? []) as CashRegister[]).map(normalizeRegisterRow);
  }

  const state = await readLocalStore();
  return [...state.cashRegisters]
    .sort((a, b) => b.opened_at.localeCompare(a.opened_at))
    .slice(0, limit);
}

export async function getCashRegisterById(
  id: string
): Promise<CashRegisterWithDetails | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: reg } = await supabase
      .from("cash_registers")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!reg) return null;
    const normalizedReg = normalizeRegisterRow(reg as CashRegister);
    const { data: movs } = await supabase
      .from("cash_movements")
      .select("*")
      .eq("register_id", id)
      .order("created_at", { ascending: false });
    const movements = ((movs ?? []) as CashMovement[]).map(normalizeMovementRow);
    return {
      ...normalizedReg,
      movements,
      summary: computeRegisterSummary(normalizedReg, movements),
    };
  }

  const state = await readLocalStore();
  const found = state.cashRegisters.find((r) => r.id === id);
  if (!found) return null;
  const movements = state.cashMovements
    .filter((m) => m.register_id === found.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    ...found,
    movements,
    summary: computeRegisterSummary(found, movements),
  };
}

export async function openCashRegister(
  operator: OperatorProfile,
  input: { opening_balance: number; opening_note?: string }
): Promise<CashRegisterWithDetails> {
  const existingOpen = await getOpenCashRegister();
  if (existingOpen) {
    throw new Error(
      `Já existe um caixa aberto (#${existingOpen.code} por ${existingOpen.opened_by_name}). Feche-o antes de abrir outro.`
    );
  }

  const openingBalance = Math.max(0, Number(input.opening_balance ?? 0));
  const openingNote = (input.opening_note ?? "").trim();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("cash_registers")
      .insert({
        opened_by: operator.id,
        opened_by_name: operator.full_name,
        opening_balance: openingBalance,
        opening_note: openingNote,
        status: "open",
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Erro ao abrir caixa.");
    }
    const normalized = normalizeRegisterRow(data as CashRegister);
    return {
      ...normalized,
      movements: [],
      summary: computeRegisterSummary(normalized, []),
    };
  }

  return mutateLocalStore((state) => {
    const code = state.nextRegisterCode++;
    const created: CashRegister = {
      id: `cx-${randomUUID().slice(0, 8)}`,
      code,
      opened_by: operator.id,
      opened_by_name: operator.full_name,
      opened_at: new Date().toISOString(),
      opening_balance: openingBalance,
      opening_note: openingNote,
      closed_by: null,
      closed_by_name: null,
      closed_at: null,
      expected_balance: null,
      reported_balance: null,
      status: "open",
    };
    state.cashRegisters.unshift(created);
    return {
      ...created,
      movements: [],
      summary: computeRegisterSummary(created, []),
    };
  });
}

export async function addCashMovement(
  operator: OperatorProfile,
  registerId: string,
  input: {
    type: CashMovementType;
    payment_method: CashPaymentMethod;
    amount: number;
    description: string;
    order_id?: string | null;
  }
): Promise<CashMovement> {
  const amount = Number(input.amount ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Informe um valor maior que zero.");
  }

  const register = await getCashRegisterById(registerId);
  if (!register) {
    throw new Error("Caixa não encontrado.");
  }
  if (register.status !== "open") {
    throw new Error("Este caixa já foi fechado.");
  }

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (input.order_id && input.type === "sale") {
      const { data: existingMov } = await supabase
        .from("cash_movements")
        .select("*")
        .eq("register_id", registerId)
        .eq("order_id", input.order_id)
        .eq("type", "sale")
        .maybeSingle();
      if (existingMov) {
        return normalizeMovementRow(existingMov as CashMovement);
      }
    }

    const { data, error } = await supabase
      .from("cash_movements")
      .insert({
        register_id: registerId,
        order_id: input.order_id ?? null,
        type: input.type,
        payment_method: input.payment_method,
        amount,
        description: input.description.trim(),
        created_by: operator.id,
        created_by_name: operator.full_name,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Erro ao registrar movimentação.");
    }
    return normalizeMovementRow(data as CashMovement);
  }

  return mutateLocalStore((state) => {
    if (input.order_id && input.type === "sale") {
      const existing = state.cashMovements.find(
        (m) =>
          m.register_id === registerId &&
          m.order_id === input.order_id &&
          m.type === "sale"
      );
      if (existing) return existing;
    }

    const created: CashMovement = {
      id: `mov-${randomUUID().slice(0, 8)}`,
      register_id: registerId,
      order_id: input.order_id ?? null,
      type: input.type,
      payment_method: input.payment_method,
      amount,
      description: input.description.trim(),
      created_by: operator.id,
      created_by_name: operator.full_name,
      created_at: new Date().toISOString(),
    };
    state.cashMovements.unshift(created);
    return created;
  });
}

export async function closeCashRegister(
  operator: OperatorProfile,
  registerId: string,
  input: { reported_balance: number }
): Promise<CashRegisterWithDetails> {
  const current = await getCashRegisterById(registerId);
  if (!current) {
    throw new Error("Caixa não encontrado.");
  }
  if (current.status !== "open") {
    throw new Error("Este caixa já está fechado.");
  }

  const expectedBalance = current.summary.expected_cash_balance;
  const reportedBalance = Math.max(0, Number(input.reported_balance ?? 0));
  const closedAt = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("cash_registers")
      .update({
        status: "closed",
        closed_by: operator.id,
        closed_by_name: operator.full_name,
        closed_at: closedAt,
        expected_balance: expectedBalance,
        reported_balance: reportedBalance,
      })
      .eq("id", registerId)
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Erro ao fechar caixa.");
    }
    const normalized = normalizeRegisterRow(data as CashRegister);
    return {
      ...normalized,
      movements: current.movements,
      summary: computeRegisterSummary(normalized, current.movements),
    };
  }

  return mutateLocalStore((state) => {
    const reg = state.cashRegisters.find((r) => r.id === registerId);
    if (!reg) throw new Error("Caixa não encontrado.");
    reg.status = "closed";
    reg.closed_by = operator.id;
    reg.closed_by_name = operator.full_name;
    reg.closed_at = closedAt;
    reg.expected_balance = expectedBalance;
    reg.reported_balance = reportedBalance;
    const movements = state.cashMovements
      .filter((m) => m.register_id === reg.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      ...reg,
      movements,
      summary: computeRegisterSummary(reg, movements),
    };
  });
}

function normalizeAdminOrder(
  raw: Omit<Order, "items"> & { order_items?: OrderItem[]; items?: OrderItem[] },
  operator: OperatorProfile
): Order {
  const isAdmin = operator.role === "admin";
  const items = (raw.order_items ?? raw.items ?? []).map((it) => ({
    ...it,
    unit_cost: isAdmin ? Number(it.unit_cost ?? 0) : undefined,
    unit_price: Number(it.unit_price ?? 0),
    quantity: Number(it.quantity ?? 1),
    total_price: Number(it.total_price ?? 0),
  }));
  return {
    ...(raw as Order),
    public_code: String(raw.public_code ?? "").replace(/^FDP-/i, "FAM-"),
    delivery_fee: Number(raw.delivery_fee ?? 0),
    subtotal: Number(raw.subtotal ?? 0),
    discount: Number(raw.discount ?? 0),
    total: Number(raw.total ?? 0),
    change_for:
      raw.change_for !== null && raw.change_for !== undefined
        ? Number(raw.change_for)
        : null,
    items,
  };
}

export async function listAdminOrders(
  operator: OperatorProfile,
  filter: { status?: string; origin?: string; q?: string; limit?: number } = {}
): Promise<Order[]> {
  let orders: Order[];

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false })
      .limit(filter.limit ?? 150);
    if (error) throw new Error(error.message);
    orders = (data ?? []).map((row) =>
      normalizeAdminOrder(
        row as Omit<Order, "items"> & { order_items?: OrderItem[] },
        operator
      )
    );
  } else {
    const state = await readLocalStore();
    orders = [...state.orders]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, filter.limit ?? 150)
      .map((o) => normalizeAdminOrder(o, operator));
  }

  return orders.filter((o) => {
    if (filter.status && filter.status !== "all") {
      if (filter.status === "active") {
        const activeSet: OrderStatus[] = [
          "aguardando_autorizacao",
          "autorizado",
          "iniciado",
          "preparando",
          "pronto",
          "em_rota",
        ];
        if (!activeSet.includes(o.status)) return false;
      } else if (o.status !== filter.status) {
        return false;
      }
    }
    if (filter.origin && filter.origin !== "all" && o.origin !== filter.origin) {
      return false;
    }
    if (filter.q && filter.q.trim() !== "") {
      const needle = filter.q.trim().toLowerCase();
      const matchCode =
        o.public_code.toLowerCase().includes(needle) ||
        String(o.order_number).includes(needle);
      const matchCustomer =
        o.customer_name.toLowerCase().includes(needle) ||
        o.customer_phone.toLowerCase().includes(needle);
      if (!matchCode && !matchCustomer) return false;
    }
    return true;
  });
}

export async function getAdminOrderById(
  operator: OperatorProfile,
  orderId: string
): Promise<Order | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("id", orderId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return normalizeAdminOrder(
      data as Omit<Order, "items"> & { order_items?: OrderItem[] },
      operator
    );
  }

  const state = await readLocalStore();
  const found = state.orders.find((o) => o.id === orderId);
  if (!found) return null;
  return normalizeAdminOrder(found, operator);
}

export interface CreatePdvOrderInput {
  origin?: OrderOrigin;
  fulfillment_type?: Extract<
    FulfillmentType,
    "counter" | "pickup" | "dine_in" | "delivery"
  >;
  customer_name?: string;
  customer_phone?: string;
  customer_cpf?: string;
  payment_method: Exclude<PaymentMethod, "combinado">;
  change_for?: number | null;
  discount?: number;
  delivery_fee?: number;
  delivery_address?: DeliveryAddress | null;
  notes?: string;
  items: CreateCatalogOrderItemInput[];
}

export async function createPdvOrder(
  operator: OperatorProfile,
  input: CreatePdvOrderInput
): Promise<Order> {
  if (input.items.length === 0) {
    throw new Error("Adicione pelo menos um item à venda.");
  }

  const [categories, allProducts, openRegister] = await Promise.all([
    listCategories(false),
    listProducts({ scope: "admin" }),
    getOpenCashRegister(),
  ]);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

  let subtotal = 0;
  const resolvedItems: Omit<OrderItem, "id" | "order_id">[] = [];

  for (const reqItem of input.items) {
    const product = productMap.get(reqItem.product_id);
    if (!product || !product.is_active) {
      throw new Error("Produto inválido ou pausado.");
    }
    const qty = Math.max(1, Math.round(reqItem.quantity));

    const addonById = new Map<
      string,
      { groupName: string; itemName: string; price: number }
    >();
    for (const grp of product.addon_groups ?? []) {
      for (const it of grp.items) {
        if (it.is_active) {
          addonById.set(it.id, {
            groupName: grp.name,
            itemName: it.name,
            price: Number(it.price),
          });
        }
      }
    }

    const selectedAddons: SelectedAddonSnapshot[] = [];
    let addonsTotal = 0;
    for (const addonId of reqItem.addon_item_ids ?? []) {
      const found = addonById.get(addonId);
      if (found) {
        selectedAddons.push({
          group_name: found.groupName,
          item_name: found.itemName,
          price: found.price,
        });
        addonsTotal += found.price;
      }
    }

    const unitPrice = Number((product.sale_price + addonsTotal).toFixed(2));
    const totalPrice = Number((unitPrice * qty).toFixed(2));
    subtotal = Number((subtotal + totalPrice).toFixed(2));

    resolvedItems.push({
      product_id: product.id,
      pdv_code: product.pdv_code,
      product_name: product.name,
      category_name: catMap.get(product.category_id) ?? "Geral",
      unit_cost: product.cost_price,
      unit_price: unitPrice,
      quantity: qty,
      total_price: totalPrice,
      addons_json: selectedAddons,
      notes: (reqItem.notes ?? "").trim(),
    });
  }

  const origin: OrderOrigin = input.origin ?? "pdv";
  const fulfillmentType = input.fulfillment_type ?? "counter";
  const deliveryFee =
    fulfillmentType === "delivery"
      ? Math.max(0, Number(input.delivery_fee ?? 0))
      : 0;
  const discount = Math.max(0, Number(input.discount ?? 0));
  const total = Math.max(
    0,
    Number((subtotal + deliveryFee - discount).toFixed(2))
  );

  const isImmediateClose =
    fulfillmentType === "counter" || fulfillmentType === "dine_in";
  const status: OrderStatus = isImmediateClose ? "finalizado" : "iniciado";
  const now = new Date().toISOString();
  const closedAt = isImmediateClose ? now : null;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: insertedOrder, error: orderErr } = await supabase
      .from("orders")
      .insert({
        public_code: "",
        register_id: openRegister?.id ?? null,
        origin,
        fulfillment_type: fulfillmentType,
        status,
        authorization_status: "none",
        customer_name: (input.customer_name ?? "").trim(),
        customer_phone: (input.customer_phone ?? "").trim(),
        customer_cpf: (input.customer_cpf ?? "").trim(),
        delivery_address_json: input.delivery_address ?? null,
        delivery_fee: deliveryFee,
        subtotal,
        discount,
        total,
        payment_method: input.payment_method,
        change_for:
          input.payment_method === "dinheiro" ? input.change_for ?? null : null,
        notes: (input.notes ?? "").trim(),
        created_by: operator.id,
        created_by_name: operator.full_name,
        closed_at: closedAt,
      })
      .select("*")
      .single();

    if (orderErr || !insertedOrder) {
      throw new Error(orderErr?.message ?? "Erro ao registrar venda no PDV.");
    }

    const { data: insertedItems, error: itemsErr } = await supabase
      .from("order_items")
      .insert(
        resolvedItems.map((it) => ({
          ...it,
          order_id: insertedOrder.id,
        }))
      )
      .select("*");
    if (itemsErr) throw new Error(itemsErr.message);

    if (isImmediateClose && openRegister && total > 0) {
      await addCashMovement(operator, openRegister.id, {
        type: "sale",
        payment_method: mapCashPaymentMethod(input.payment_method),
        amount: total,
        description: `Pedido #${insertedOrder.order_number} (${ORIGIN_LABELS[origin]})`,
        order_id: insertedOrder.id as string,
      });
    }

    return normalizeAdminOrder(
      {
        ...(insertedOrder as Omit<Order, "items">),
        items: (insertedItems ?? []) as OrderItem[],
      },
      operator
    );
  }

  const created = await mutateLocalStore((state) => {
    const orderNumber = state.nextOrderNumber++;
    const orderId = `ord-${randomUUID().slice(0, 8)}`;
    const publicCode = `FAM-${orderNumber}`;
    const items: OrderItem[] = resolvedItems.map((it) => ({
      ...it,
      id: `oi-${randomUUID().slice(0, 8)}`,
      order_id: orderId,
    }));

    const order: Order = {
      id: orderId,
      order_number: orderNumber,
      public_code: publicCode,
      register_id: openRegister?.id ?? null,
      origin,
      fulfillment_type: fulfillmentType,
      campaign_id: null,
      scheduled_for: null,
      scheduled_slot: null,
      status,
      authorization_status: "none",
      customer_name: (input.customer_name ?? "").trim(),
      customer_phone: (input.customer_phone ?? "").trim(),
      customer_cpf: (input.customer_cpf ?? "").trim(),
      delivery_address_json: input.delivery_address ?? null,
      delivery_fee: deliveryFee,
      subtotal,
      discount,
      total,
      payment_method: input.payment_method,
      change_for:
        input.payment_method === "dinheiro" ? input.change_for ?? null : null,
      notes: (input.notes ?? "").trim(),
      created_by: operator.id,
      created_by_name: operator.full_name,
      closed_at: closedAt,
      created_at: now,
      updated_at: now,
      items,
    };

    state.orders.unshift(order);
    return order;
  });

  if (isImmediateClose && openRegister && total > 0) {
    await addCashMovement(operator, openRegister.id, {
      type: "sale",
      payment_method: mapCashPaymentMethod(input.payment_method),
      amount: total,
      description: `Pedido #${created.order_number} (${ORIGIN_LABELS[origin]})`,
      order_id: created.id,
    });
  }

  return normalizeAdminOrder(created, operator);
}

export async function updateOrderStatus(
  operator: OperatorProfile,
  orderId: string,
  input: { status: OrderStatus; notes?: string }
): Promise<Order> {
  const existing = await getAdminOrderById(operator, orderId);
  if (!existing) {
    throw new Error("Pedido não encontrado.");
  }

  const isFinal = input.status === "finalizado";
  const now = new Date().toISOString();
  const openRegister = isFinal ? await getOpenCashRegister() : null;
  const registerIdToBind =
    existing.register_id ?? (isFinal ? openRegister?.id ?? null : null);

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const patch: Record<string, unknown> = {
      status: input.status,
      register_id: registerIdToBind,
    };
    if (input.notes !== undefined) patch.notes = input.notes.trim();
    if (isFinal && !existing.closed_at) patch.closed_at = now;

    const { data, error } = await supabase
      .from("orders")
      .update(patch)
      .eq("id", orderId)
      .select("*, order_items(*)")
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Erro ao atualizar status.");
    }

    if (isFinal && openRegister && Number(existing.total) > 0) {
      await addCashMovement(operator, openRegister.id, {
        type: "sale",
        payment_method: mapCashPaymentMethod(existing.payment_method),
        amount: Number(existing.total),
        description: `Pedido #${existing.order_number} (${ORIGIN_LABELS[existing.origin]})`,
        order_id: existing.id,
      });
    }

    return normalizeAdminOrder(
      data as Omit<Order, "items"> & { order_items?: OrderItem[] },
      operator
    );
  }

  const updated = await mutateLocalStore((state) => {
    const ord = state.orders.find((o) => o.id === orderId);
    if (!ord) throw new Error("Pedido não encontrado.");
    ord.status = input.status;
    ord.register_id = registerIdToBind;
    if (input.notes !== undefined) ord.notes = input.notes.trim();
    if (isFinal && !ord.closed_at) ord.closed_at = now;
    ord.updated_at = now;
    return ord;
  });

  if (isFinal && openRegister && Number(updated.total) > 0) {
    await addCashMovement(operator, openRegister.id, {
      type: "sale",
      payment_method: mapCashPaymentMethod(updated.payment_method),
      amount: Number(updated.total),
      description: `Pedido #${updated.order_number} (${ORIGIN_LABELS[updated.origin]})`,
      order_id: updated.id,
    });
  }

  return normalizeAdminOrder(updated, operator);
}

function formatBrPhoneForWhatsapp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  return `55${digits}`;
}

export async function authorizeScheduledOrder(
  operator: OperatorProfile,
  orderId: string,
  input: { decision: "approved" | "rejected"; reason?: string }
): Promise<AuthorizeOrderResult> {
  const [existing, store, campaigns] = await Promise.all([
    getAdminOrderById(operator, orderId),
    getStoreSettings(),
    listCampaigns(false),
  ]);

  if (!existing) {
    throw new Error("Encomenda não encontrada.");
  }

  const isApproved = input.decision === "approved";
  const newStatus: OrderStatus = isApproved ? "autorizado" : "recusado";
  const newAuthStatus = isApproved ? "approved" : "rejected";
  const reason = (input.reason ?? "").trim();
  const nextNotes =
    !isApproved && reason
      ? [existing.notes, `Motivo da recusa: ${reason}`].filter(Boolean).join(" | ")
      : existing.notes;
  const now = new Date().toISOString();

  let updatedOrder: Order;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("orders")
      .update({
        status: newStatus,
        authorization_status: newAuthStatus,
        notes: nextNotes,
      })
      .eq("id", orderId)
      .select("*, order_items(*)")
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Erro ao processar autorização.");
    }
    updatedOrder = normalizeAdminOrder(
      data as Omit<Order, "items"> & { order_items?: OrderItem[] },
      operator
    );
  } else {
    const localUpdated = await mutateLocalStore((state) => {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) throw new Error("Encomenda não encontrada.");
      ord.status = newStatus;
      ord.authorization_status = newAuthStatus;
      ord.notes = nextNotes;
      ord.updated_at = now;
      return ord;
    });
    updatedOrder = normalizeAdminOrder(localUpdated, operator);
  }

  const campaign =
    campaigns.find((c) => c.id === updatedOrder.campaign_id) ??
    campaigns.find((c) => c.active) ??
    null;

  const depositPercent = campaign?.deposit_percent ?? 50;
  const depositAmount = Number(
    ((updatedOrder.total * depositPercent) / 100).toFixed(2)
  );
  const dateLabel = updatedOrder.scheduled_for
    ? updatedOrder.scheduled_for.slice(0, 10).split("-").reverse().join("/")
    : "data combinada";
  const slotLabel = updatedOrder.scheduled_slot || "horário combinado";
  const fmtMoney = (v: number) =>
    `R$ ${v.toFixed(2).replace(".", ",")}`;

  let whatsappMessage: string;
  if (isApproved) {
    const template =
      campaign?.whatsapp_template ||
      "Olá {cliente}! Sua encomenda {codigo} da Família do Pudim foi AUTORIZADA para {data} ({turno}). Valor total: {total}. Para confirmar, envie o sinal de {sinal} via Pix: {pix}";
    whatsappMessage = template
      .replace(/\{cliente\}/g, updatedOrder.customer_name || "cliente")
      .replace(/\{codigo\}/g, updatedOrder.public_code)
      .replace(/\{data\}/g, dateLabel)
      .replace(/\{turno\}/g, slotLabel)
      .replace(/\{total\}/g, fmtMoney(updatedOrder.total))
      .replace(/\{sinal\}/g, fmtMoney(depositAmount))
      .replace(/\{pix\}/g, store.pix_key);
  } else {
    whatsappMessage = `Olá ${updatedOrder.customer_name || "cliente"}! Infelizmente não conseguimos confirmar sua encomenda ${updatedOrder.public_code} para ${dateLabel} (${slotLabel}).${reason ? ` Motivo: ${reason}.` : ""} Entre em contato para vermos outro horário!`;
  }

  const waPhone = formatBrPhoneForWhatsapp(updatedOrder.customer_phone);
  const whatsappUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(whatsappMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  return {
    order: updatedOrder,
    whatsappMessage,
    whatsappUrl,
  };
}

// ---------------------------------------------------------------------------
// Store Settings & Admin Operator Management (CRUD)
// ---------------------------------------------------------------------------

export async function updateStoreSettings(
  patch: Partial<
    Pick<
      StoreSettings,
      | "store_name"
      | "phone"
      | "whatsapp"
      | "pix_key"
      | "pix_receiver_name"
      | "min_order_value"
      | "is_open_override"
    >
  >
): Promise<StoreSettings> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const current = await getStoreSettings();
    const { data, error } = await supabase
      .from("store_settings")
      .update(patch)
      .eq("id", current.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return normalizeStoreSettings(data as StoreSettings);
  }

  return mutateLocalStore((state) => {
    state.storeSettings = normalizeStoreSettings({
      ...state.storeSettings,
      ...patch,
    });
    return state.storeSettings;
  });
}

export interface SaveDeliverySettingsInput {
  freight_pricing_mode: "per_km" | "tiers";
  freight_price_per_km: number;
  freight_min_fee: number;
  freight_max_km: number;
  freight_estimated_base_minutes: number;
  tiers: {
    id?: string;
    label: string;
    min_km: number;
    max_km: number;
    fee: number;
    estimated_minutes: number;
    active: boolean;
  }[];
}

export async function saveDeliverySettings(
  input: SaveDeliverySettingsInput
): Promise<{ store: StoreSettings; tiers: DeliveryDistanceTier[] }> {
  const sortedTiers = [...input.tiers]
    .map((t) => ({
      id: t.id,
      label: t.label.trim(),
      min_km: Number(Number(t.min_km).toFixed(2)),
      max_km: Number(Number(t.max_km).toFixed(2)),
      fee: Number(Number(t.fee).toFixed(2)),
      estimated_minutes: Math.max(5, Math.round(t.estimated_minutes)),
      active: Boolean(t.active),
    }))
    .sort((a, b) => a.min_km - b.min_km || a.max_km - b.max_km);

  const settingsPatch = {
    freight_pricing_mode: input.freight_pricing_mode,
    freight_price_per_km: Number(Number(input.freight_price_per_km).toFixed(2)),
    freight_min_fee: Number(Number(input.freight_min_fee).toFixed(2)),
    freight_max_km: Number(Number(input.freight_max_km).toFixed(2)),
    freight_estimated_base_minutes: Math.max(
      5,
      Math.round(input.freight_estimated_base_minutes)
    ),
  };

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const current = await getStoreSettings();
    const { data: updatedStore, error: storeErr } = await supabase
      .from("store_settings")
      .update(settingsPatch)
      .eq("id", current.id)
      .select("*")
      .single();
    if (storeErr || !updatedStore) {
      throw new Error(storeErr?.message ?? "Erro ao salvar regras de frete.");
    }

    const { error: delErr } = await supabase
      .from("delivery_distance_tiers")
      .delete()
      .not("id", "is", null);
    if (delErr) throw new Error(delErr.message);

    let savedTiers: DeliveryDistanceTier[] = [];
    if (sortedTiers.length > 0) {
      const { data: insTiers, error: insErr } = await supabase
        .from("delivery_distance_tiers")
        .insert(
          sortedTiers.map((t) => ({
            label: t.label,
            min_km: t.min_km,
            max_km: t.max_km,
            fee: t.fee,
            estimated_minutes: t.estimated_minutes,
            active: t.active,
          }))
        )
        .select("*")
        .order("min_km", { ascending: true });
      if (insErr) throw new Error(insErr.message);
      savedTiers = ((insTiers ?? []) as DeliveryDistanceTier[]).map((t) => ({
        ...t,
        min_km: Number(t.min_km),
        max_km: Number(t.max_km),
        fee: Number(t.fee),
      }));
    }

    return {
      store: normalizeStoreSettings(updatedStore as StoreSettings),
      tiers: savedTiers,
    };
  }

  return mutateLocalStore((state) => {
    state.storeSettings = normalizeStoreSettings({
      ...state.storeSettings,
      ...settingsPatch,
    });
    state.deliveryDistanceTiers = sortedTiers.map((t) => ({
      id: t.id || `tier-${randomUUID().slice(0, 8)}`,
      label: t.label,
      min_km: t.min_km,
      max_km: t.max_km,
      fee: t.fee,
      estimated_minutes: t.estimated_minutes,
      active: t.active,
    }));
    return {
      store: state.storeSettings,
      tiers: state.deliveryDistanceTiers,
    };
  });
}

export async function listOperators(): Promise<OperatorProfile[]> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, active")
      .eq("archived", false)
      .order("role", { ascending: true })
      .order("full_name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as OperatorProfile[];
  }

  const state = await readLocalStore();
  return state.operators
    .map(({ id, full_name, email, role, active }) => ({
      id,
      full_name,
      email,
      role,
      active,
    }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR"));
}

export async function createOperator(input: {
  full_name: string;
  email: string;
  password: string;
  role: "admin" | "operator";
}): Promise<OperatorProfile> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("admin_create_operator", {
      p_full_name: input.full_name,
      p_email: input.email,
      p_password: input.password,
      p_role: input.role,
    });
    if (error) throw new Error(error.message);
    return data as OperatorProfile;
  }

  return mutateLocalStore((state) => {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (state.operators.some((o) => o.email.toLowerCase() === normalizedEmail)) {
      throw new Error("Já existe um operador cadastrado com este e-mail.");
    }
    const created = {
      id: `op-${randomUUID().slice(0, 8)}`,
      full_name: input.full_name.trim(),
      email: normalizedEmail,
      role: input.role,
      active: true,
      password: input.password,
    };
    state.operators.push(created);
    return {
      id: created.id,
      full_name: created.full_name,
      email: created.email,
      role: created.role,
      active: created.active,
    };
  });
}

export async function updateOperator(
  currentAdminId: string,
  targetId: string,
  input: {
    full_name: string;
    email: string;
    role: "admin" | "operator";
    active: boolean;
    new_password?: string;
  }
): Promise<OperatorProfile> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("admin_update_operator", {
      p_target_id: targetId,
      p_full_name: input.full_name,
      p_email: input.email,
      p_role: input.role,
      p_active: input.active,
      p_new_password: input.new_password?.trim() || null,
    });
    if (error) throw new Error(error.message);
    return data as OperatorProfile;
  }

  return mutateLocalStore((state) => {
    const op = state.operators.find((o) => o.id === targetId);
    if (!op) throw new Error("Operador não encontrado.");
    if (targetId === currentAdminId && (input.role !== "admin" || !input.active)) {
      throw new Error("Você não pode remover seu próprio acesso de administrador.");
    }
    const normalizedEmail = input.email.trim().toLowerCase();
    if (
      state.operators.some(
        (o) => o.id !== targetId && o.email.toLowerCase() === normalizedEmail
      )
    ) {
      throw new Error("Já existe outro operador usando este e-mail.");
    }
    op.full_name = input.full_name.trim();
    op.email = normalizedEmail;
    op.role = input.role;
    op.active = input.active;
    if (input.new_password && input.new_password.trim().length >= 6) {
      op.password = input.new_password.trim();
    }
    return {
      id: op.id,
      full_name: op.full_name,
      email: op.email,
      role: op.role,
      active: op.active,
    };
  });
}

export async function removeOperator(
  currentAdminId: string,
  targetId: string
): Promise<void> {
  if (targetId === currentAdminId) {
    throw new Error("Você não pode excluir o usuário atualmente logado.");
  }

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.rpc("admin_remove_operator", {
      p_target_id: targetId,
    });
    if (error) throw new Error(error.message);
    return;
  }

  mutateLocalStore((state) => {
    const idx = state.operators.findIndex((o) => o.id === targetId);
    if (idx === -1) throw new Error("Operador não encontrado.");
    state.operators.splice(idx, 1);
  });
}

// ---------------------------------------------------------------------------
// Management Reports Snapshot (Sprint 4 — Admin Only)
// ---------------------------------------------------------------------------

export async function getManagementReportsSnapshot(
  operator: OperatorProfile,
  input: { from: string; to: string }
): Promise<ManagementReportsSnapshot> {
  if (operator.role !== "admin") {
    throw new Error("Acesso restrito ao perfil Administrador.");
  }

  const fromDate = input.from.trim();
  const toDate = input.to.trim();
  const fromIso = new Date(`${fromDate}T00:00:00-03:00`).toISOString();
  const toIso = new Date(`${toDate}T23:59:59.999-03:00`).toISOString();

  const store = await getStoreSettings();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();

    const [ordersRes, registersRes] = await Promise.all([
      supabase
        .from("orders")
        .select("*, order_items(*)")
        .gte("created_at", fromIso)
        .lte("created_at", toIso)
        .order("created_at", { ascending: false })
        .limit(3000),
      supabase
        .from("cash_registers")
        .select("*")
        .gte("opened_at", fromIso)
        .lte("opened_at", toIso)
        .order("opened_at", { ascending: false })
        .limit(500),
    ]);

    if (ordersRes.error) throw new Error(ordersRes.error.message);
    if (registersRes.error) throw new Error(registersRes.error.message);

    const orders = (ordersRes.data ?? []).map((row) =>
      normalizeAdminOrder(
        row as Omit<Order, "items"> & { order_items?: OrderItem[] },
        operator
      )
    );

    const registers = ((registersRes.data ?? []) as CashRegister[]).map(
      normalizeRegisterRow
    );
    const registerIds = registers.map((r) => r.id);

    const movementsByReg = new Map<string, CashMovement[]>();
    if (registerIds.length > 0) {
      const { data: movData, error: movErr } = await supabase
        .from("cash_movements")
        .select("*")
        .in("register_id", registerIds)
        .order("created_at", { ascending: false });
      if (movErr) throw new Error(movErr.message);

      for (const rawMov of (movData ?? []) as CashMovement[]) {
        const mov = normalizeMovementRow(rawMov);
        const list = movementsByReg.get(mov.register_id) ?? [];
        list.push(mov);
        movementsByReg.set(mov.register_id, list);
      }
    }

    const cashRegisters: CashRegisterWithDetails[] = registers.map((reg) => {
      const movs = movementsByReg.get(reg.id) ?? [];
      return {
        ...reg,
        movements: movs,
        summary: computeRegisterSummary(reg, movs),
      };
    });

    return {
      from: fromDate,
      to: toDate,
      orders,
      cashRegisters,
      store,
    };
  }

  const state = await readLocalStore();
  const orders = state.orders
    .filter((o) => o.created_at >= fromIso && o.created_at <= toIso)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((o) => normalizeAdminOrder(o, operator));

  const cashRegisters: CashRegisterWithDetails[] = state.cashRegisters
    .filter((r) => r.opened_at >= fromIso && r.opened_at <= toIso)
    .sort((a, b) => b.opened_at.localeCompare(a.opened_at))
    .map((r) => {
      const movs = state.cashMovements
        .filter((m) => m.register_id === r.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      return {
        ...r,
        movements: movs,
        summary: computeRegisterSummary(r, movs),
      };
    });

  return {
    from: fromDate,
    to: toDate,
    orders,
    cashRegisters,
    store,
  };
}

