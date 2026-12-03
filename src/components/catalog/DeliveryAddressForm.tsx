"use client";

import { useState } from "react";
import { Loader2, MapPin, Navigation } from "lucide-react";
import { formatBRL } from "@/lib/utils";
import type { DeliveryNeighborhood, FreightQuote } from "@/types/database";

export interface DeliveryFormState {
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  reference: string;
  neighborhoodId: string;
}

interface DeliveryAddressFormProps {
  value: DeliveryFormState;
  onChange: (next: DeliveryFormState) => void;
  neighborhoods: DeliveryNeighborhood[];
  quote: FreightQuote | null;
  onQuoteChange: (quote: FreightQuote | null) => void;
}

export function DeliveryAddressForm({
  value,
  onChange,
  neighborhoods,
  quote,
  onQuoteChange,
}: DeliveryAddressFormProps) {
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestQuote(payload: {
    cep?: string;
    street?: string;
    neighborhood?: string;
    city?: string;
    neighborhoodId?: string;
  }) {
    setError(null);
    setCalculating(true);
    try {
      const res = await fetch("/api/delivery/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        quote?: FreightQuote;
        error?: string;
      };
      if (!res.ok || !data.quote) {
        onQuoteChange(null);
        setError(
          data.error ??
            "Não foi possível calcular automaticamente. Selecione seu bairro."
        );
        return;
      }
      onQuoteChange(data.quote);
      onChange({
        ...value,
        cep: data.quote.address?.cep || value.cep,
        street: data.quote.address?.street || value.street,
        neighborhood: data.quote.address?.neighborhood || value.neighborhood,
        city: data.quote.address?.city || value.city || "Volta Redonda",
        neighborhoodId: payload.neighborhoodId ?? value.neighborhoodId,
      });
    } catch {
      onQuoteChange(null);
      setError("Falha de conexão ao calcular frete.");
    } finally {
      setCalculating(false);
    }
  }

  function handleCepBlurOrCalculate() {
    const digits = value.cep.replace(/\D/g, "");
    if (digits.length === 8 || (value.street.trim() && value.neighborhood.trim())) {
      void requestQuote({
        cep: value.cep,
        street: value.street,
        neighborhood: value.neighborhood,
        city: value.city || "Volta Redonda",
      });
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-bg/50 p-3.5">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MapPin className="h-3.5 w-3.5 text-primary" />
          Endereço de Entrega (Volta Redonda)
        </p>
        {calculating && (
          <span className="inline-flex items-center gap-1 text-[11px] text-primary">
            <Loader2 className="h-3 w-3 animate-spin" />
            Calculando...
          </span>
        )}
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <input
          type="text"
          value={value.cep}
          onChange={(e) =>
            onChange({ ...value, cep: e.target.value, neighborhoodId: "" })
          }
          onBlur={handleCepBlurOrCalculate}
          placeholder="CEP (ex.: 27253-160)"
          className="rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-primary focus:outline-none"
        />
        <button
          type="button"
          disabled={calculating}
          onClick={handleCepBlurOrCalculate}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-primary/40 bg-surface px-3 py-2 text-xs font-semibold text-primary hover:border-primary disabled:opacity-60"
        >
          <Navigation className="h-3.5 w-3.5" />
          Calcular frete
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_100px]">
        <input
          type="text"
          required
          value={value.street}
          onChange={(e) => onChange({ ...value, street: e.target.value })}
          placeholder="Rua / Avenida *"
          className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        />
        <input
          type="text"
          required
          value={value.number}
          onChange={(e) => onChange({ ...value, number: e.target.value })}
          placeholder="Número *"
          className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <input
          type="text"
          required
          value={value.neighborhood}
          onChange={(e) => onChange({ ...value, neighborhood: e.target.value })}
          placeholder="Bairro *"
          className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        />
        <input
          type="text"
          value={value.complement}
          onChange={(e) => onChange({ ...value, complement: e.target.value })}
          placeholder="Apto / Bloco / Casa"
          className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        />
      </div>

      <input
        type="text"
        value={value.reference}
        onChange={(e) => onChange({ ...value, reference: e.target.value })}
        placeholder="Ponto de referência (ex.: Portão branco grade)"
        className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
      />

      {/* Fallback Neighborhood Selector */}
      <div>
        <label className="block text-[11px] font-medium text-muted">
          Ou selecione seu bairro na tabela fixa (reserva):
        </label>
        <select
          value={value.neighborhoodId}
          onChange={(e) => {
            const id = e.target.value;
            if (!id) {
              onChange({ ...value, neighborhoodId: "" });
              return;
            }
            onChange({ ...value, neighborhoodId: id });
            void requestQuote({ neighborhoodId: id });
          }}
          className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        >
          <option value="">Selecionar bairro manualmente...</option>
          {neighborhoods.map((nb) => (
            <option key={nb.id} value={nb.id}>
              {nb.neighborhood} — {formatBRL(nb.fee)} (~{nb.estimated_minutes}{" "}
              min)
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-[11px] font-medium text-warning">
          {error}
        </p>
      )}

      {quote && (
        <div className="flex items-center justify-between rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs">
          <div>
            <p className="font-semibold text-success">{quote.label}</p>
            <p className="text-[11px] text-ink">
              Previsão aproximada: {quote.estimated_minutes} min
            </p>
          </div>
          <span className="font-mono text-sm font-bold text-brand-deep">
            {formatBRL(quote.fee)}
          </span>
        </div>
      )}
    </div>
  );
}
