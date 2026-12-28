import {
  mockCancelOrder,
  mockCreateOrder,
  mockGetOrder,
  mockGetProductBySlug,
  mockGetProducts,
  mockPayOrder,
  mockValidateCart,
} from "./mock";
import {
  ApiError,
  type ApiErrorEnvelope,
  type CartItem,
  type Order,
  type Product,
  type ValidatedCart,
} from "./types";

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "1";

async function parseErrorResponse(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorEnvelope>;
    if (body?.error && typeof body.error.message === "string") {
      return new ApiError(
        response.status,
        typeof body.error.code === "string" ? body.error.code : "REQUEST_FAILED",
        body.error.message,
        body.error.details,
      );
    }
  } catch {
    // Non-JSON error body
  }

  return new ApiError(
    response.status,
    "HTTP_ERROR",
    `Request failed with status ${response.status}.`,
  );
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<{ data: T; status: number }> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the server. Check your connection and try again.",
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as T;
  return { data, status: response.status };
}

export async function fetchProducts(): Promise<Product[]> {
  if (USE_MOCK) return mockGetProducts();
  const { data } = await requestJson<{ products: Product[] }>("/api/products");
  return data.products;
}

export async function fetchProductBySlug(slug: string): Promise<Product> {
  if (USE_MOCK) return mockGetProductBySlug(slug);
  const { data } = await requestJson<{ product: Product }>(
    `/api/products/${encodeURIComponent(slug)}`,
  );
  return data.product;
}

export async function validateCart(items: CartItem[]): Promise<ValidatedCart> {
  if (USE_MOCK) return mockValidateCart(items);
  const { data } = await requestJson<ValidatedCart>("/api/cart/validate", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
  return data;
}

export async function createOrder(input: {
  customerName: string;
  customerEmail: string;
  items: CartItem[];
  idempotencyKey: string;
}): Promise<{ order: Order; replayed: boolean }> {
  if (USE_MOCK) return mockCreateOrder(input);
  const { data, status } = await requestJson<{ order: Order }>("/api/orders", {
    method: "POST",
    headers: {
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      items: input.items,
    }),
  });
  return { order: data.order, replayed: status === 200 };
}

export async function fetchOrder(id: string): Promise<Order> {
  if (USE_MOCK) return mockGetOrder(id);
  const { data } = await requestJson<{ order: Order }>(
    `/api/orders/${encodeURIComponent(id)}`,
  );
  return data.order;
}

export async function cancelOrder(id: string): Promise<Order> {
  if (USE_MOCK) return mockCancelOrder(id);
  const { data } = await requestJson<{ order: Order }>(
    `/api/orders/${encodeURIComponent(id)}/cancel`,
    { method: "POST" },
  );
  return data.order;
}

export async function payOrder(id: string): Promise<Order> {
  if (USE_MOCK) return mockPayOrder(id);
  const { data } = await requestJson<{ order: Order }>(
    `/api/orders/${encodeURIComponent(id)}/pay`,
    { method: "POST" },
  );
  return data.order;
}
