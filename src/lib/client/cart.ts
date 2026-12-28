"use client";

import { useSyncExternalStore } from "react";
import type { CartItem } from "./types";

export const CART_STORAGE_KEY = "mini-cart-v1";
export const MAX_ITEM_QUANTITY = 99;
export const MAX_CART_LINES = 50;

const EMPTY_CART: CartItem[] = [];

type Listener = () => void;
const listeners = new Set<Listener>();

let cachedRaw: string | null | undefined = undefined;
let cachedItems: CartItem[] = EMPTY_CART;

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sanitizes untrusted localStorage content into strict [{productId, quantity}].
 * Strips extra fields (such as tampered priceCents), drops malformed IDs,
 * merges duplicates, and bounds quantities.
 */
export function sanitizeCartItems(input: unknown): CartItem[] {
  if (!Array.isArray(input)) return [];

  const merged = new Map<string, number>();

  for (const entry of input) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const productId =
      typeof record.productId === "string"
        ? record.productId.trim().toLowerCase()
        : "";
    const rawQty = record.quantity;

    if (
      !UUID_PATTERN.test(productId) ||
      typeof rawQty !== "number" ||
      !Number.isFinite(rawQty)
    ) {
      continue;
    }

    const intQty = Math.trunc(rawQty);
    if (intQty <= 0) continue;

    const existing = merged.get(productId) ?? 0;
    const nextQty = Math.min(MAX_ITEM_QUANTITY, existing + intQty);

    if (!merged.has(productId) && merged.size >= MAX_CART_LINES) {
      continue;
    }
    merged.set(productId, nextQty);
  }

  return Array.from(merged.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

function readStorageSnapshot(): CartItem[] {
  if (typeof window === "undefined") {
    return EMPTY_CART;
  }

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CART_STORAGE_KEY);
  } catch {
    return EMPTY_CART;
  }

  if (raw === cachedRaw) {
    return cachedItems;
  }

  cachedRaw = raw;

  if (!raw) {
    cachedItems = EMPTY_CART;
    return cachedItems;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const clean = sanitizeCartItems(parsed);
    cachedItems = clean.length > 0 ? clean : EMPTY_CART;
  } catch {
    cachedItems = EMPTY_CART;
  }

  return cachedItems;
}

function writeStorage(items: CartItem[]): void {
  const clean = sanitizeCartItems(items);
  const serialized = JSON.stringify(clean);

  cachedRaw = serialized;
  cachedItems = clean.length > 0 ? clean : EMPTY_CART;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota or private mode failures after updating in-memory state.
    }
  }

  notify();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);

  if (typeof window !== "undefined") {
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_STORAGE_KEY || event.key === null) {
        cachedRaw = undefined;
        notify();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  return () => {
    listeners.delete(listener);
  };
}

function getServerSnapshot(): CartItem[] {
  return EMPTY_CART;
}

export function getCartItems(): CartItem[] {
  return readStorageSnapshot();
}

export function getCartItemCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function addToCart(
  productId: string,
  quantity = 1,
  maxStock?: number,
): { added: number; clamped: boolean; nextQuantity: number } {
  const current = readStorageSnapshot();
  const safeAdd = Math.max(1, Math.min(MAX_ITEM_QUANTITY, Math.trunc(quantity)));
  const cap =
    typeof maxStock === "number" && Number.isFinite(maxStock)
      ? Math.max(0, Math.min(MAX_ITEM_QUANTITY, Math.trunc(maxStock)))
      : MAX_ITEM_QUANTITY;

  if (cap === 0) {
    return { added: 0, clamped: true, nextQuantity: 0 };
  }

  const existing = current.find((item) => item.productId === productId);
  const existingQty = existing?.quantity ?? 0;
  const desiredQty = existingQty + safeAdd;
  const nextQty = Math.min(cap, desiredQty);
  const clamped = nextQty < desiredQty;

  if (nextQty <= 0) {
    return { added: 0, clamped: true, nextQuantity: 0 };
  }

  const nextItems = existing
    ? current.map((item) =>
        item.productId === productId ? { ...item, quantity: nextQty } : item,
      )
    : [...current, { productId, quantity: nextQty }];

  writeStorage(nextItems);
  return { added: Math.max(0, nextQty - existingQty), clamped, nextQuantity: nextQty };
}

export function setCartItemQuantity(
  productId: string,
  quantity: number,
  maxStock?: number,
): void {
  const current = readStorageSnapshot();
  const intQty = Math.trunc(quantity);

  if (!Number.isFinite(intQty) || intQty <= 0) {
    writeStorage(current.filter((item) => item.productId !== productId));
    return;
  }

  const cap =
    typeof maxStock === "number" && Number.isFinite(maxStock)
      ? Math.max(0, Math.min(MAX_ITEM_QUANTITY, Math.trunc(maxStock)))
      : MAX_ITEM_QUANTITY;

  if (cap === 0) {
    writeStorage(current.filter((item) => item.productId !== productId));
    return;
  }

  const bounded = Math.min(cap, intQty);
  const exists = current.some((item) => item.productId === productId);
  const nextItems = exists
    ? current.map((item) =>
        item.productId === productId ? { ...item, quantity: bounded } : item,
      )
    : [...current, { productId, quantity: bounded }];

  writeStorage(nextItems);
}

export function removeCartItem(productId: string): void {
  const current = readStorageSnapshot();
  writeStorage(current.filter((item) => item.productId !== productId));
}

export function applyCartAdjustments(
  adjustments: { productId: string; available: number }[],
): void {
  const current = readStorageSnapshot();
  const map = new Map(adjustments.map((adj) => [adj.productId, adj.available]));

  const nextItems: CartItem[] = [];
  for (const item of current) {
    if (!map.has(item.productId)) {
      nextItems.push(item);
      continue;
    }
    const available = Math.max(0, Math.trunc(map.get(item.productId) ?? 0));
    if (available > 0) {
      nextItems.push({
        productId: item.productId,
        quantity: Math.min(item.quantity, available, MAX_ITEM_QUANTITY),
      });
    }
  }

  writeStorage(nextItems);
}

export function clearCart(): void {
  writeStorage([]);
}

export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, readStorageSnapshot, getServerSnapshot);
}

export function useCartCount(): number {
  const items = useCart();
  return getCartItemCount(items);
}
