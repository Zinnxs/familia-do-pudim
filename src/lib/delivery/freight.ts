import type {
  DeliveryDistanceTier,
  FreightPricingMode,
  FreightQuote,
  StoreSettings,
} from "@/types/database";

// Rua São Sebastião, 121 - Monte Castelo, Volta Redonda - RJ
const STORE_COORDS = {
  lat: -22.5196255,
  lon: -44.0894811,
};

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export async function lookupCep(cep: string): Promise<{
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
} | null> {
  const digits = cep.replace(/\D/g, "");
  if (digits.length !== 8) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      erro?: boolean;
      cep?: string;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
    };
    if (data.erro) return null;
    return {
      cep: data.cep ?? digits,
      street: data.logradouro ?? "",
      neighborhood: data.bairro ?? "",
      city: data.localidade ?? "Volta Redonda",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function reverseGeocodeCoords(
  lat: number,
  lon: number
): Promise<{
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
} | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(lat)
    )}&lon=${encodeURIComponent(String(lon))}&accept-language=pt-BR`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "FamiliaDoPudim/1.0 (contato@familiadopudim.com.br)",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      address?: {
        road?: string;
        pedestrian?: string;
        suburb?: string;
        neighbourhood?: string;
        quarter?: string;
        city?: string;
        town?: string;
        municipality?: string;
        postcode?: string;
      };
    };
    const addr = data.address;
    if (!addr) return null;
    return {
      cep: (addr.postcode ?? "").trim(),
      street: (addr.road || addr.pedestrian || "").trim(),
      neighborhood: (
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        ""
      ).trim(),
      city: (addr.city || addr.town || addr.municipality || "Volta Redonda").trim(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function queryNominatimCoords(
  query: string
): Promise<{ lat: number; lon: number } | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "FamiliaDoPudim/1.0 (contato@familiadopudim.com.br)",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { lat?: string; lon?: string }[];
    if (!rows[0]?.lat || !rows[0]?.lon) return null;
    const lat = Number(rows[0].lat);
    const lon = Number(rows[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

    // Sanity check: ignore false-positive matches from other states/countries (> 80 km)
    const directKm = haversineKm(STORE_COORDS.lat, STORE_COORDS.lon, lat, lon);
    if (directKm > 80) return null;

    return { lat, lon };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function toRoadKm(lat: number, lon: number): number {
  // Multiply straight-line distance by 1.25 road winding factor
  const roadKm = haversineKm(STORE_COORDS.lat, STORE_COORDS.lon, lat, lon) * 1.25;
  return Math.max(0.1, Math.round(roadKm * 10) / 10);
}

export async function estimateRoadDistanceKm(
  street: string,
  neighborhood: string,
  city = "Volta Redonda",
  cep?: string
): Promise<number | null> {
  const cleanStreet = street.trim();
  const cleanNeighborhood = neighborhood.trim();
  const cleanCity = (city || "Volta Redonda").trim();
  const cepDigits = (cep ?? "").replace(/\D/g, "");

  const candidates: string[] = [];
  if (cleanStreet && cleanNeighborhood) {
    candidates.push(`${cleanStreet}, ${cleanNeighborhood}, ${cleanCity}, RJ, Brasil`);
  }
  if (cleanStreet) {
    candidates.push(`${cleanStreet}, ${cleanCity}, RJ, Brasil`);
  }
  if (cleanNeighborhood) {
    candidates.push(`${cleanNeighborhood}, ${cleanCity}, RJ, Brasil`);
  }
  if (cepDigits.length === 8) {
    candidates.push(`${cepDigits}, RJ, Brasil`);
  }

  for (const query of candidates) {
    const coords = await queryNominatimCoords(query);
    if (coords) {
      return toRoadKm(coords.lat, coords.lon);
    }
  }

  return null;
}

export interface FreightQuoteInput {
  cep?: string;
  street?: string;
  neighborhood?: string;
  city?: string;
  lat?: number;
  lon?: number;
}

export type FreightPricingConfig = Pick<
  StoreSettings,
  | "freight_pricing_mode"
  | "freight_price_per_km"
  | "freight_min_fee"
  | "freight_max_km"
  | "freight_estimated_base_minutes"
>;

export async function calculateFreightQuote(
  input: FreightQuoteInput,
  tiers: DeliveryDistanceTier[],
  pricingConfig: FreightPricingConfig
): Promise<FreightQuote> {
  let street = (input.street ?? "").trim();
  let neighborhood = (input.neighborhood ?? "").trim();
  let city = (input.city ?? "Volta Redonda").trim();
  let cep = (input.cep ?? "").trim();

  const hasValidGps =
    typeof input.lat === "number" &&
    typeof input.lon === "number" &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lon);

  if (cep) {
    const cepData = await lookupCep(cep);
    if (cepData) {
      cep = cepData.cep;
      if (!street) street = cepData.street;
      if (!neighborhood) neighborhood = cepData.neighborhood;
      if (cepData.city) city = cepData.city;
    }
  }

  if (hasValidGps && (!street || !neighborhood)) {
    const rev = await reverseGeocodeCoords(input.lat!, input.lon!);
    if (rev) {
      if (!cep && rev.cep) cep = rev.cep;
      if (!street && rev.street) street = rev.street;
      if (!neighborhood && rev.neighborhood) neighborhood = rev.neighborhood;
      if (rev.city) city = rev.city;
    }
  }

  let km: number | null = null;
  if (street || neighborhood || cep) {
    km = await estimateRoadDistanceKm(street, neighborhood, city, cep);
  }

  if (km === null && hasValidGps) {
    const gpsDirectKm = haversineKm(
      STORE_COORDS.lat,
      STORE_COORDS.lon,
      input.lat!,
      input.lon!
    );
    if (gpsDirectKm <= 80) {
      km = toRoadKm(input.lat!, input.lon!);
    }
  } else if (km !== null && hasValidGps) {
    // Anti-spoofing: keep address distance when address and GPS diverge significantly (> 1.5 km)
    const gpsRoadKm = toRoadKm(input.lat!, input.lon!);
    if (Math.abs(km - gpsRoadKm) <= 1.5) {
      km = gpsRoadKm;
    }
  }

  if (km === null) {
    throw new Error(
      "Não foi possível localizar o endereço para calcular a distância em KM. Confira o CEP, a rua e o bairro ou use sua localização."
    );
  }

  const kmLabel = km.toFixed(1).replace(".", ",");
  const mode: FreightPricingMode = pricingConfig.freight_pricing_mode ?? "tiers";

  if (mode === "per_km") {
    const maxKm = Math.max(0.5, Number(pricingConfig.freight_max_km ?? 10));
    if (km > maxKm) {
      throw new Error(
        `Endereço a ~${kmLabel} km excede o raio máximo de entrega (${maxKm
          .toFixed(1)
          .replace(".", ",")} km). Entre em contato pelo WhatsApp.`
      );
    }

    const pricePerKm = Math.max(0, Number(pricingConfig.freight_price_per_km ?? 3.5));
    const minFee = Math.max(0, Number(pricingConfig.freight_min_fee ?? 5));
    const baseMin = Math.max(
      5,
      Number(pricingConfig.freight_estimated_base_minutes ?? 25)
    );

    const fee = Number(Math.max(minFee, km * pricePerKm).toFixed(2));
    const estimatedMinutes = Math.max(15, Math.round(baseMin + km * 4));

    return {
      fee,
      estimated_minutes: estimatedMinutes,
      label: `Frete por KM (~${kmLabel} km)`,
      source: "per_km",
      distance_km: km,
      address: { cep, street, neighborhood, city },
    };
  }

  const activeTiers = tiers
    .filter((t) => t.active)
    .sort((a, b) => a.min_km - b.min_km || a.max_km - b.max_km);

  if (activeTiers.length === 0) {
    throw new Error(
      "Nenhuma faixa de entrega por KM está ativa no momento. Entre em contato pelo WhatsApp."
    );
  }

  const maxKm = activeTiers[activeTiers.length - 1].max_km;
  if (km > maxKm) {
    throw new Error(
      `Endereço a ~${kmLabel} km excede o raio máximo de entrega (${maxKm
        .toFixed(1)
        .replace(".", ",")} km). Entre em contato pelo WhatsApp.`
    );
  }

  const matchedTier =
    activeTiers.find((t) => km >= t.min_km && km <= t.max_km) ??
    activeTiers.find((t) => km <= t.max_km) ??
    activeTiers[activeTiers.length - 1];

  return {
    fee: Number(matchedTier.fee),
    estimated_minutes: matchedTier.estimated_minutes,
    label: `${matchedTier.label} (~${kmLabel} km)`,
    source: "distance",
    distance_km: km,
    address: { cep, street, neighborhood, city },
  };
}
