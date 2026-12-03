import * as XLSX from "xlsx";
import type { ImportRowInput, ProductUnit } from "@/types/database";

function normalizeHeader(h: string): string {
  return h
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function parseBrazilianNumber(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (raw === null || raw === undefined) return 0;
  const str = String(raw)
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!str) return 0;
  // Handle "1.234,56" or "15,90" vs "15.90"
  const normalized = str.includes(",")
    ? str.replace(/\./g, "").replace(",", ".")
    : str;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

function parseUnit(raw: unknown): ProductUnit {
  const val = String(raw ?? "UN")
    .trim()
    .toUpperCase();
  if (val === "KG" || val === "QUILO") return "KG";
  if (val === "L" || val === "LT" || val === "LITRO") return "L";
  return "UN";
}

function parseActiveStatus(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  const val = String(raw ?? "ativo")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (!val) return true;
  if (val.includes("pausad") || val.includes("inativ") || val === "nao" || val === "0" || val === "false") {
    return false;
  }
  return true;
}

function parseBoolFlag(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  const val = String(raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  return val === "sim" || val === "true" || val === "1" || val === "s" || val === "ativo";
}

function pickField(
  row: Record<string, unknown>,
  candidates: string[]
): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    for (const [k, v] of entries) {
      if (normalizeHeader(k) === cand) return v;
    }
  }
  for (const cand of candidates) {
    for (const [k, v] of entries) {
      if (normalizeHeader(k).includes(cand)) return v;
    }
  }
  return undefined;
}

export function parseConsumerSpreadsheetBuffer(
  buffer: ArrayBuffer
): ImportRowInput[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return [];

  const sheet = workbook.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  const parsed: ImportRowInput[] = [];

  for (const raw of rawRows) {
    const nameRaw = pickField(raw, [
      "nome",
      "produto",
      "nome produto",
      "descricao produto",
      "item",
    ]);
    const name = String(nameRaw ?? "").trim();
    if (!name) continue;

    const categoryRaw = pickField(raw, ["categoria", "grupo", "cat prod"]);
    const pdvRaw = pickField(raw, [
      "cod pdv",
      "codigo pdv",
      "cod personalizado",
      "codigo personalizado",
      "pdv",
      "cod sistema",
    ]);
    const costRaw = pickField(raw, [
      "preco custo",
      "preco de custo",
      "custo",
      "custo medio",
    ]);
    const saleRaw = pickField(raw, [
      "preco venda",
      "preco de venda",
      "venda",
      "preco",
      "valor",
    ]);
    const unitRaw = pickField(raw, ["medida", "unidade", "un"]);
    const statusRaw = pickField(raw, ["status venda", "status", "ativo"]);
    const descRaw = pickField(raw, ["descricao", "observacao", "detalhes"]);
    const scheduleRaw = pickField(raw, [
      "encomenda",
      "agendamento",
      "aceita agendamento",
      "natal",
    ]);
    const ncmRaw = pickField(raw, ["ncm"]);
    const cfopRaw = pickField(raw, ["cfop"]);
    const csosnRaw = pickField(raw, ["csosn"]);

    parsed.push({
      pdv_code: String(pdvRaw ?? "").trim(),
      category_name: String(categoryRaw ?? "").trim() || "Geral",
      name,
      description: String(descRaw ?? "").trim(),
      unit: parseUnit(unitRaw),
      cost_price: parseBrazilianNumber(costRaw),
      sale_price: parseBrazilianNumber(saleRaw),
      is_active: parseActiveStatus(statusRaw),
      allow_scheduling: scheduleRaw !== undefined ? parseBoolFlag(scheduleRaw) : false,
      ncm: String(ncmRaw ?? "").trim() || undefined,
      cfop: String(cfopRaw ?? "").trim() || undefined,
      csosn: String(csosnRaw ?? "").trim() || undefined,
    });
  }

  return parsed;
}
