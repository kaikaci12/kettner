export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  imageUrl: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface ValidatedCartLine {
  productId: string;
  slug?: string;
  name: string;
  imageUrl: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  stock: number;
  available: boolean;
  adjustedQuantity?: number;
}

export interface ValidatedCart {
  lines: ValidatedCartLine[];
  subtotalCents: number;
  totalCents: number;
}

export type OrderStatus = "pending" | "paid" | "cancelled";

export interface OrderItem {
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface Order {
  id: string;
  status: OrderStatus;
  subtotalCents: number;
  totalCents: number;
  customerName: string;
  customerEmail: string;
  createdAt: string;
  items: OrderItem[];
}

export interface InsufficientStockDetail {
  productId: string;
  requested: number;
  available: number;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isInsufficientStockDetails(
  details: unknown,
): details is InsufficientStockDetail[] {
  if (!Array.isArray(details)) return false;
  return details.every(
    (entry) =>
      typeof entry === "object" &&
      entry !== null &&
      typeof (entry as Record<string, unknown>).productId === "string" &&
      typeof (entry as Record<string, unknown>).requested === "number" &&
      typeof (entry as Record<string, unknown>).available === "number",
  );
}
