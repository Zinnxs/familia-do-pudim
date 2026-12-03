import type { OpeningHour } from "@/types/database";

export function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(value) ? value : 0);
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function calcMarginPercent(cost: number, sale: number): number {
  if (sale <= 0) return 0;
  return ((sale - cost) / sale) * 100;
}

const DAY_KEYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;
const DAY_LABELS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
] as const;

export function getStoreOpenStatus(
  hours: Record<string, OpeningHour>,
  override: boolean | null,
  now = new Date()
): { isOpen: boolean; label: string; todaySchedule: string } {
  // Resolve current time in America/Sao_Paulo
  const spString = now.toLocaleString("en-US", {
    timeZone: "America/Sao_Paulo",
    hour12: false,
  });
  const spDate = new Date(spString);
  const dayIdx = spDate.getDay();
  const key = DAY_KEYS[dayIdx];
  const slot = hours[key];

  const todaySchedule = slot ? `${slot.open} às ${slot.close}` : "Fechado";

  if (override === true) {
    return {
      isOpen: true,
      label: `Aberto agora · Hoje ${todaySchedule}`,
      todaySchedule,
    };
  }
  if (override === false) {
    return {
      isOpen: false,
      label: "Loja pausada temporariamente",
      todaySchedule,
    };
  }

  if (!slot) {
    return {
      isOpen: false,
      label: `Fechado agora (${DAY_LABELS[dayIdx]})`,
      todaySchedule,
    };
  }

  const [oh, om] = slot.open.split(":").map(Number);
  const [ch, cm] = slot.close.split(":").map(Number);
  const minutesNow = spDate.getHours() * 60 + spDate.getMinutes();
  const openMinutes = oh * 60 + om;
  const closeMinutes = ch * 60 + cm;
  const isOpen = minutesNow >= openMinutes && minutesNow <= closeMinutes;

  return {
    isOpen,
    label: isOpen
      ? `Aberto agora · até ${slot.close}`
      : `Fechado agora · Hoje ${todaySchedule}`,
    todaySchedule,
  };
}
