"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Product } from "@/types/database";

export interface CartAddonChoice {
  id: string;
  groupName: string;
  name: string;
  price: number;
}

export interface CartItem {
  key: string;
  product_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  addons: CartAddonChoice[];
  notes: string;
}

function buildItemKey(
  productId: string,
  addons: CartAddonChoice[],
  notes: string
): string {
  const addonPart = addons
    .map((a) => a.id)
    .sort()
    .join(",");
  return `${productId}::${addonPart}::${notes.trim().toLowerCase()}`;
}

export function useCart(bucket: "immediate" | "scheduled") {
  const storageKey = `fam_cart_${bucket}_v1`;
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // Ignore malformed storage
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, hydrated, storageKey]);

  const addItem = useCallback(
    (
      product: Product,
      quantity: number,
      addons: CartAddonChoice[],
      notes: string
    ) => {
      const addonsTotal = addons.reduce((acc, a) => acc + a.price, 0);
      const unitPrice = Number((product.sale_price + addonsTotal).toFixed(2));
      const key = buildItemKey(product.id, addons, notes);

      setItems((prev) => {
        const existing = prev.find((it) => it.key === key);
        if (existing) {
          return prev.map((it) =>
            it.key === key
              ? { ...it, quantity: Math.min(99, it.quantity + quantity) }
              : it
          );
        }
        return [
          ...prev,
          {
            key,
            product_id: product.id,
            name: product.name,
            unit_price: unitPrice,
            quantity,
            addons,
            notes: notes.trim(),
          },
        ];
      });
    },
    []
  );

  const updateQuantity = useCallback((key: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((it) =>
          it.key === key ? { ...it, quantity: it.quantity + delta } : it
        )
        .filter((it) => it.quantity > 0)
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const subtotal = useMemo(
    () =>
      Number(
        items
          .reduce((sum, it) => sum + it.unit_price * it.quantity, 0)
          .toFixed(2)
      ),
    [items]
  );

  const totalCount = useMemo(
    () => items.reduce((sum, it) => sum + it.quantity, 0),
    [items]
  );

  return {
    items,
    hydrated,
    subtotal,
    totalCount,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
  };
}
