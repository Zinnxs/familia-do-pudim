import type {
  DeliveryDistanceTier,
  DeliveryNeighborhood,
  FreightQuote,
} from "@/types/database";

// Rua São Sebastião, 121 - Monte Castelo, Volta Redonda - RJ
const STORE_COORDS = {
  lat: -22.5236,
  lon: -44.1042,
};

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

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

export async function estimateRoadDistanceKm(
  street: string,
  neighborhood: string,
  city = "Volta Redonda"
): Promise<number | null> {
  const queryParts = [street, neighborhood, city, "RJ", "Brasil"]
    .map((p) => p.trim())
    .filter(Boolean);
  if (queryParts.length < 2) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      queryParts.join(", ")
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

    // Multiply straight-line distance by 1.25 road winding factor
    const roadKm = haversineKm(STORE_COORDS.lat, STORE_COORDS.lon, lat, lon) * 1.25;
    return Math.round(roadKm * 10) / 10;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export interface FreightQuoteInput {
  cep?: string;
  street?: string;
  neighborhood?: string;
  city?: string;
  neighborhoodId?: string;
}

export async function calculateFreightQuote(
  input: FreightQuoteInput,
  tiers: DeliveryDistanceTier[],
  neighborhoods: DeliveryNeighborhood[]
): Promise<FreightQuote> {
  const activeTiers = tiers
    .filter((t) => t.active)
    .sort((a, b) => a.min_km - b.min_km);
  const activeNeighborhoods = neighborhoods.filter((n) => n.active);

  // 1. Explicit neighborhood selection (fallback or direct)
  if (input.neighborhoodId) {
    const nb = activeNeighborhoods.find((n) => n.id === input.neighborhoodId);
    if (!nb) {
      throw new Error("Bairro selecionado não está disponível para entrega.");
    }
    return {
      fee: nb.fee,
      estimated_minutes: nb.estimated_minutes,
      label: `Bairro ${nb.neighborhood} (${nb.city})`,
      source: "neighborhood",
      address: {
        cep: input.cep,
        street: input.street,
        neighborhood: nb.neighborhood,
        city: nb.city,
      },
    };
  }

  // 2. Resolve address via CEP if provided
  let street = (input.street ?? "").trim();
  let neighborhood = (input.neighborhood ?? "").trim();
  let city = (input.city ?? "Volta Redonda").trim();
  let cep = (input.cep ?? "").trim();

  if (cep) {
    const cepData = await lookupCep(cep);
    if (cepData) {
      cep = cepData.cep;
      if (!street) street = cepData.street;
      if (!neighborhood) neighborhood = cepData.neighborhood;
      if (cepData.city) city = cepData.city;
    }
  }

  // 3. Try road distance calculation against distance tiers
  if ((street || neighborhood) && activeTiers.length > 0) {
    const km = await estimateRoadDistanceKm(street, neighborhood, city);
    if (km !== null) {
      const matchedTier = activeTiers.find(
        (t) => km >= t.min_km && km <= t.max_km
      );
      if (matchedTier) {
        return {
          fee: matchedTier.fee,
          estimated_minutes: matchedTier.estimated_minutes,
          label: `${matchedTier.label} (~${km.toFixed(1)} km)`,
          source: "distance",
          distance_km: km,
          address: { cep, street, neighborhood, city },
        };
      }
      const maxKm = activeTiers[activeTiers.length - 1]?.max_km ?? 10;
      if (km > maxKm) {
        throw new Error(
          `Endereço a ~${km.toFixed(1)} km excede o raio máximo de entrega (${maxKm} km). Entre em contato pelo WhatsApp.`
        );
      }
    }
  }

  // 4. Fallback: match neighborhood name against delivery_neighborhoods
  if (neighborhood) {
    const norm = normalizeText(neighborhood);
    const nb = activeNeighborhoods.find(
      (n) =>
        normalizeText(n.neighborhood) === norm ||
        norm.includes(normalizeText(n.neighborhood)) ||
        normalizeText(n.neighborhood).includes(norm)
    );
    if (nb) {
      return {
        fee: nb.fee,
        estimated_minutes: nb.estimated_minutes,
        label: `Bairro ${nb.neighborhood} (tabela reserva)`,
        source: "neighborhood",
        address: {
          cep,
          street,
          neighborhood: nb.neighborhood,
          city: nb.city,
        },
      };
    }
  }

  throw new Error(
    "Não foi possível calcular automaticamente por km. Selecione seu bairro de Volta Redonda abaixo."
  );
}
