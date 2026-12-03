import { randomUUID } from "node:crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { mutateLocalStore, readLocalStore } from "./local-store";
import { calculateFreightQuote } from "@/lib/delivery/freight";
import { slugify } from "@/lib/utils";
import type {
  AddonGroup,
  AddonItem,
  Category,
  DeliveryAddress,
  DeliveryDistanceTier,
  DeliveryNeighborhood,
  FulfillmentType,
  ImportResult,
  ImportRowInput,
  Order,
  OrderItem,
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

export async function getStoreSettings(): Promise<StoreSettings> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("store_settings")
      .select("*")
      .limit(1)
      .single();
    if (!error && data) {
      return data as StoreSettings;
    }
  }
  const state = await readLocalStore();
  return state.storeSettings;
}

export async function getActiveCampaign(): Promise<SchedulingCampaign | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("scheduling_campaigns")
      .select("*")
      .eq("active", true)
      .order("start_date", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (data) return data as SchedulingCampaign;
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
    if (!error && data) return data as Category[];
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

export async function deleteCategory(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { count } = await supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("category_id", id);
    if ((count ?? 0) > 0) {
      throw new Error(
        "Não é possível excluir uma categoria que ainda possui produtos vinculados."
      );
    }
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }

  mutateLocalStore((state) => {
    const hasProducts = state.products.some((p) => p.category_id === id);
    if (hasProducts) {
      throw new Error(
        "Não é possível excluir uma categoria que ainda possui produtos vinculados."
      );
    }
    const idx = state.categories.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Categoria não encontrada.");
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
      if (filter.scope === "public" && (!p.is_active || !p.show_online)) {
        return false;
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
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "pt-BR"));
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
    if (!error && data) {
      return (data as DeliveryDistanceTier[]).map((t) => ({
        ...t,
        min_km: Number(t.min_km),
        max_km: Number(t.max_km),
        fee: Number(t.fee),
      }));
    }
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
    if (!error && data) {
      return (data as DeliveryNeighborhood[]).map((n) => ({
        ...n,
        fee: Number(n.fee),
      }));
    }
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
    if (!error && data) return data as SchedulingCampaign[];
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
    const { data } = await supabase
      .from("orders")
      .select("scheduled_for, status, authorization_status")
      .eq("campaign_id", campaignId)
      .neq("status", "cancelado")
      .neq("status", "recusado");
    for (const row of data ?? []) {
      const r = row as { scheduled_for: string | null };
      if (!r.scheduled_for) continue;
      const dateKey = r.scheduled_for.slice(0, 10);
      counts[dateKey] = (counts[dateKey] ?? 0) + 1;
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
    neighborhoodId?: string;
  };
  items: CreateCatalogOrderItemInput[];
}

export async function createCatalogOrder(
  input: CreateCatalogOrderInput
): Promise<Order> {
  if (input.items.length === 0) {
    throw new Error("Adicione pelo menos um item antes de finalizar.");
  }

  const [store, categories, allProducts, tiers, neighborhoods, campaigns] =
    await Promise.all([
      getStoreSettings(),
      listCategories(false),
      listProducts({ scope: "admin" }),
      listDeliveryTiers(),
      listDeliveryNeighborhoods(),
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
        neighborhoodId: input.delivery.neighborhoodId,
      },
      tiers,
      neighborhoods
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
    const { data: insertedOrder, error: orderErr } = await supabase
      .from("orders")
      .insert({
        public_code: "",
        origin: "catalog",
        fulfillment_type: input.fulfillment_type,
        scheduled_delivery_mode: isScheduled
          ? input.scheduled_delivery_mode ?? "pickup"
          : null,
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
        created_by_name: "Catálogo Online",
      })
      .select("*")
      .single();

    if (orderErr || !insertedOrder) {
      throw new Error(orderErr?.message ?? "Erro ao registrar pedido.");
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

    if (itemsErr) {
      throw new Error(itemsErr.message);
    }

    return {
      ...(insertedOrder as Omit<Order, "items">),
      scheduled_delivery_mode: input.scheduled_delivery_mode,
      items: (insertedItems ?? []) as OrderItem[],
    };
  }

  return mutateLocalStore((state) => {
    const orderNumber = state.nextOrderNumber++;
    const orderId = `ord-${randomUUID().slice(0, 8)}`;
    const publicCode = `FDP-${orderNumber}`;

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
  const cleanCode = code.trim().toUpperCase();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: ord } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("public_code", cleanCode)
      .maybeSingle();
    if (!ord) return null;
    const raw = ord as Omit<Order, "items"> & { order_items?: OrderItem[] };
    return {
      ...raw,
      delivery_fee: Number(raw.delivery_fee ?? 0),
      subtotal: Number(raw.subtotal ?? 0),
      discount: Number(raw.discount ?? 0),
      total: Number(raw.total ?? 0),
      items: (raw.order_items ?? []).map((it) => ({
        ...it,
        unit_cost: undefined,
        unit_price: Number(it.unit_price),
        quantity: Number(it.quantity),
        total_price: Number(it.total_price),
      })),
    };
  }

  const state = await readLocalStore();
  const found = state.orders.find(
    (o) => o.public_code.toUpperCase() === cleanCode
  );
  if (!found) return null;

  // Strip internal unit_cost from public tracker
  return {
    ...found,
    items: found.items.map((it) => ({
      ...it,
      unit_cost: undefined,
    })),
  };
}

