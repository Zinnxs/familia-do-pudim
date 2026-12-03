"use client";

import { useState } from "react";
import {
  CalendarHeart,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  X,
  XCircle,
} from "lucide-react";
import type { SchedulingCampaign } from "@/types/database";

interface CampaignsManagerProps {
  initialCampaigns: SchedulingCampaign[];
  usageByCampaign: Record<string, Record<string, number>>;
}

export function CampaignsManager({
  initialCampaigns,
  usageByCampaign,
}: CampaignsManagerProps) {
  const [campaigns, setCampaigns] =
    useState<SchedulingCampaign[]>(initialCampaigns);
  const [editing, setEditing] = useState<SchedulingCampaign | null | undefined>(
    undefined
  );

  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("2026-12-10");
  const [endDate, setEndDate] = useState("2026-12-25");
  const [slotsText, setSlotsText] = useState(
    "10:00 - 12:00, 13:00 - 16:00, 16:30 - 19:00"
  );
  const [maxPerDay, setMaxPerDay] = useState("40");
  const [depositPercent, setDepositPercent] = useState("50");
  const [whatsappTemplate, setWhatsappTemplate] = useState("");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  function notify(message: string, tone: "success" | "error" = "success") {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((cur) => (cur?.message === message ? null : cur));
    }, 3500);
  }

  function openModal(camp: SchedulingCampaign | null) {
    setEditing(camp);
    if (camp) {
      setName(camp.name);
      setStartDate(camp.start_date);
      setEndDate(camp.end_date);
      setSlotsText(camp.available_slots_json.join(", "));
      setMaxPerDay(camp.max_orders_per_day ? String(camp.max_orders_per_day) : "");
      setDepositPercent(String(camp.deposit_percent));
      setWhatsappTemplate(camp.whatsapp_template);
      setActive(camp.active);
    } else {
      setName("");
      setStartDate("2026-12-10");
      setEndDate("2026-12-25");
      setSlotsText("10:00 - 12:00, 13:00 - 16:00, 16:30 - 19:00");
      setMaxPerDay("40");
      setDepositPercent("50");
      setWhatsappTemplate(
        "Olá {cliente}! Sua encomenda {codigo} da Família do Pudim foi AUTORIZADA para {data} ({turno}). Valor total: {total}. Para confirmar, envie o sinal de {sinal} via Pix: {pix}"
      );
      setActive(true);
    }
  }

  async function handleToggle(camp: SchedulingCampaign) {
    const res = await fetch(`/api/campaigns/${camp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !camp.active }),
    });
    const data = (await res.json()) as {
      campaign?: SchedulingCampaign;
      error?: string;
    };
    if (!res.ok || !data.campaign) {
      notify(data.error ?? "Erro ao atualizar campanha.", "error");
      return;
    }
    setCampaigns((prev) =>
      prev.map((c) => (c.id === camp.id ? data.campaign! : c))
    );
    notify(
      `Campanha "${camp.name}" ${
        data.campaign.active ? "ativada" : "pausada"
      }.`
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const slots = slotsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name,
      active,
      start_date: startDate,
      end_date: endDate,
      available_slots_json: slots,
      max_orders_per_day: maxPerDay.trim() ? Number(maxPerDay) : null,
      deposit_percent: Number(depositPercent) || 0,
      whatsapp_template: whatsappTemplate,
    };

    try {
      const isNew = editing === null;
      const res = await fetch(
        isNew ? "/api/campaigns" : `/api/campaigns/${editing!.id}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as {
        campaign?: SchedulingCampaign;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        notify(data.error ?? "Erro ao salvar campanha.", "error");
        return;
      }
      if (isNew) {
        setCampaigns((prev) => [...prev, data.campaign!]);
        notify(`Campanha "${data.campaign.name}" criada.`);
      } else {
        setCampaigns((prev) =>
          prev.map((c) => (c.id === data.campaign!.id ? data.campaign! : c))
        );
        notify(`Campanha "${data.campaign.name}" atualizada.`);
      }
      setEditing(undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-brand-deep">
            Campanhas de Encomendas Sazonais
          </h1>
          <p className="mt-1 text-sm text-muted">
            Configure datas, turnos, limite diário e percentual de sinal Pix para Natal, Páscoa e datas especiais.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-deep"
        >
          <Plus className="h-4 w-4" />
          Nova Campanha
        </button>
      </div>

      <div className="grid gap-4">
        {campaigns.map((camp) => {
          const daily = usageByCampaign[camp.id] ?? {};
          const totalScheduled = Object.values(daily).reduce(
            (sum, n) => sum + n,
            0
          );

          return (
            <div
              key={camp.id}
              className="rounded-2xl border border-border bg-surface p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                    <CalendarHeart className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl font-bold text-brand-deep">
                        {camp.name}
                      </h2>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          camp.active
                            ? "border-success/30 bg-success/10 text-success"
                            : "border-warning/30 bg-warning/10 text-warning"
                        }`}
                      >
                        {camp.active ? "Ativa" : "Inativa"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Período: <strong className="font-mono text-ink">{camp.start_date}</strong> até{" "}
                      <strong className="font-mono text-ink">{camp.end_date}</strong> · Limite diário:{" "}
                      <strong className="font-mono text-ink">
                        {camp.max_orders_per_day ?? "Ilimitado"}
                      </strong>{" "}
                      · Sinal Pix:{" "}
                      <strong className="font-mono text-ink">
                        {camp.deposit_percent}%
                      </strong>{" "}
                      · Encomendas registradas:{" "}
                      <strong className="font-mono text-ink">
                        {totalScheduled}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggle(camp)}
                    className="cursor-pointer rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary"
                  >
                    {camp.active ? "Pausar" : "Ativar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal(camp)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-bg px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {camp.available_slots_json.map((slot) => (
                  <span
                    key={slot}
                    className="rounded-lg border border-border bg-bg/60 px-2.5 py-1 font-mono text-xs text-ink"
                  >
                    {slot}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {editing !== undefined && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
          onClick={() => setEditing(undefined)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-2xl font-bold text-brand-deep">
                {editing === null ? "Nova Campanha" : `Editar · ${editing.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(undefined)}
                className="cursor-pointer rounded-full border border-border p-1.5 text-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink">
                  Nome da campanha *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Encomendas de Natal 2026"
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Data inicial *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Data final *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Turnos disponíveis (separados por vírgula) *
                </label>
                <input
                  type="text"
                  required
                  value={slotsText}
                  onChange={(e) => setSlotsText(e.target.value)}
                  placeholder="10:00 - 12:00, 13:00 - 16:00, 16:30 - 19:00"
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Limite máximo por dia (opcional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={maxPerDay}
                    onChange={(e) => setMaxPerDay(e.target.value)}
                    placeholder="Ex.: 40"
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Percentual do sinal Pix (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={depositPercent}
                    onChange={(e) => setDepositPercent(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Modelo de mensagem WhatsApp (após autorizar)
                </label>
                <textarea
                  rows={3}
                  value={whatsappTemplate}
                  onChange={(e) => setWhatsappTemplate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-muted">
                  Variáveis: {"{cliente}"}, {"{codigo}"}, {"{data}"}, {"{turno}"}, {"{total}"}, {"{sinal}"}, {"{pix}"}.
                </p>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Campanha ativa no Catálogo Online
              </label>

              <div className="flex justify-end gap-3 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(undefined)}
                  className="cursor-pointer rounded-xl border border-border px-4 py-2 text-sm font-medium text-ink"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Salvar Campanha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-xl border border-border bg-surface px-4 py-3 text-xs font-semibold shadow-lg"
        >
          {toast.tone === "error" ? (
            <XCircle className="h-4 w-4 text-danger" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-success" />
          )}
          <span className="text-ink">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
