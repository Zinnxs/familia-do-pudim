"use client";

import { useState } from "react";
import { Loader2, LocateFixed, MapPin, Navigation } from "lucide-react";
import { formatBRL } from "@/lib/utils";
import type { FreightQuote } from "@/types/database";

export interface DeliveryFormState {
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  reference: string;
  lat?: number;
  lon?: number;
}

interface DeliveryAddressFormProps {
  value: DeliveryFormState;
  onChange: (next: DeliveryFormState) => void;
  quote: FreightQuote | null;
  onQuoteChange: (quote: FreightQuote | null) => void;
}

export function DeliveryAddressForm({
  value,
  onChange,
  quote,
  onQuoteChange,
}: DeliveryAddressFormProps) {
  const [calculating, setCalculating] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestQuote(payload: {
    cep?: string;
    street?: string;
    neighborhood?: string;
    city?: string;
    lat?: number;
    lon?: number;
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
            "Não foi possível calcular o frete. Confira o CEP/endereço ou use sua localização."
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
        lat: payload.lat ?? value.lat,
        lon: payload.lon ?? value.lon,
      });
    } catch {
      onQuoteChange(null);
      setError("Falha de conexão ao calcular o frete.");
    } finally {
      setCalculating(false);
    }
  }

  function handleCalculateFromAddress() {
    const digits = value.cep.replace(/\D/g, "");
    if (
      digits.length === 8 ||
      (value.street.trim() && value.neighborhood.trim()) ||
      (typeof value.lat === "number" && typeof value.lon === "number")
    ) {
      void requestQuote({
        cep: value.cep,
        street: value.street,
        neighborhood: value.neighborhood,
        city: value.city || "Volta Redonda",
        lat: value.lat,
        lon: value.lon,
      });
    } else {
      setError("Informe o CEP (8 dígitos), Rua + Bairro ou use sua localização.");
    }
  }

  function handleCepChange(rawCep: string) {
    const nextState: DeliveryFormState = {
      ...value,
      cep: rawCep,
      lat: undefined,
      lon: undefined,
    };
    onChange(nextState);
    const digits = rawCep.replace(/\D/g, "");
    if (digits.length === 8) {
      void requestQuote({
        cep: rawCep,
        city: value.city || "Volta Redonda",
      });
    }
  }

  function handleUseGpsLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Seu navegador não suporta captura de localização automática.");
      return;
    }
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        onChange({ ...value, lat, lon });
        void requestQuote({
          cep: value.cep || undefined,
          street: value.street || undefined,
          neighborhood: value.neighborhood || undefined,
          city: value.city || "Volta Redonda",
          lat,
          lon,
        });
      },
      () => {
        setLocating(false);
        setError(
          "Permissão de localização negada. Digite seu CEP ou Rua + Bairro e clique em Calcular frete."
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-bg/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Endereço e Cálculo de Frete (por KM)
        </p>

        <button
          type="button"
          disabled={calculating || locating}
          onClick={handleUseGpsLocation}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/40 bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary transition hover:border-primary hover:bg-primary/5 disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-3 w-3" aria-hidden="true" />
          )}
          Usar minha localização
        </button>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label htmlFor="delivery-cep" className="sr-only">
            CEP para entrega
          </label>
          <input
            id="delivery-cep"
            type="text"
            inputMode="numeric"
            value={value.cep}
            onChange={(e) => handleCepChange(e.target.value)}
            placeholder="CEP (ex.: 27253-160)"
            className="w-full rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-primary focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled={calculating || locating}
          onClick={handleCalculateFromAddress}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-primary bg-primary px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-brand-deep disabled:opacity-60"
        >
          {calculating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Calcular frete
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_100px]">
        <input
          type="text"
          required
          value={value.street}
          onChange={(e) =>
            onChange({
              ...value,
              street: e.target.value,
              lat: undefined,
              lon: undefined,
            })
          }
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
          onChange={(e) =>
            onChange({
              ...value,
              neighborhood: e.target.value,
              lat: undefined,
              lon: undefined,
            })
          }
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

      {error && (
        <p className="rounded-lg border border-warning/40 bg-[#FEF3C7] px-2.5 py-1.5 text-[11px] font-medium text-warning-ink">
          {error}
        </p>
      )}

      {quote && (
        <div className="flex items-center justify-between rounded-xl border border-success/40 bg-[#E8F5E9] px-3 py-2 text-xs">
          <div>
            <p className="font-semibold text-success-ink">{quote.label}</p>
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
