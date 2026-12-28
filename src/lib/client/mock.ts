import {
  ApiError,
  type CartItem,
  type InsufficientStockDetail,
  type Order,
  type Product,
  type ValidatedCart,
  type ValidatedCartLine,
} from "./types";

const INITIAL_PRODUCTS: Product[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    slug: "ribbed-porcelain-dripper",
    name: "Ribbed Porcelain Dripper 02",
    description:
      "Slip-cast stoneware pour-over cone with 18 internal ribs for steady drawdown. Fits standard 02 paper filters and brews 1 to 3 cups.",
    priceCents: 3800,
    stock: 14,
    imageUrl:
      "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    slug: "matte-gooseneck-kettle",
    name: "Matte Gooseneck Kettle 900ml",
    description:
      "304 stainless steel kettle with balanced walnut handle and restricted-flow spout for controlled spiral pours. Works on gas, electric, and induction.",
    priceCents: 9400,
    stock: 8,
    imageUrl:
      "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    slug: "borosilicate-range-server",
    name: "Borosilicate Glass Server 600ml",
    description:
      "Heat-resistant glass carafe with printed 100ml graduations and a dripless spout. Holds two full mugs without cooling fast.",
    priceCents: 3200,
    stock: 19,
    imageUrl:
      "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111104",
    slug: "burr-hand-grinder",
    name: "38mm Steel Burr Hand Grinder",
    description:
      "Machined aluminum body with dual-bearing drive shaft and 36 stepped grind clicks from fine espresso to coarse immersion.",
    priceCents: 11800,
    stock: 2,
    imageUrl:
      "https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111105",
    slug: "precision-brew-scale",
    name: "0.1g Brew Scale with Timer",
    description:
      "USB-C rechargeable coffee scale with waterproof silicone mat, auto-tare, and built-in pour timer accurate to 0.1 grams up to 2kg.",
    priceCents: 6800,
    stock: 11,
    imageUrl:
      "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111106",
    slug: "speckled-stoneware-mug",
    name: "Speckled Stoneware Mug 300ml",
    description:
      "Wheel-thrown stoneware mug with satin ash glaze and unglazed foot ring. Dishwasher and microwave safe.",
    priceCents: 2600,
    stock: 24,
    imageUrl:
      "https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111107",
    slug: "walnut-monitor-riser",
    name: "Solid Walnut Monitor Shelf",
    description:
      "American walnut desk shelf on bent steel legs. Raises a display by 105mm and leaves clearance underneath for a 65% keyboard and notebook.",
    priceCents: 16500,
    stock: 6,
    imageUrl:
      "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111108",
    slug: "vegetable-tanned-desk-mat",
    name: "Full-Grain Leather Desk Mat",
    description:
      "700 × 350mm vegetable-tanned leather work pad backed with natural cork so it stays flat and grips wood or laminate desktops.",
    priceCents: 8200,
    stock: 9,
    imageUrl:
      "https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111109",
    slug: "machined-brass-pen",
    name: "Machined Brass Rollerball Pen",
    description:
      "Solid C360 brass barrel turned to 10mm diameter with stainless pocket clip. Takes standard Schmidt P8126 refills.",
    priceCents: 5400,
    stock: 15,
    imageUrl:
      "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111110",
    slug: "anodized-aluminum-tray",
    name: "Anodized Aluminum Catchall Tray",
    description:
      "CNC-milled 6061 aluminum tray with bead-blasted finish and silicone feet. Holds pens, keys, and USB drives without cluttering the desk.",
    priceCents: 4600,
    stock: 0,
    imageUrl:
      "https://images.unsplash.com/photo-1507919909716-c8262e491cde?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "lay-flat-grid-notebook",
    name: "Lay-Flat 5mm Grid Notebook",
    description:
      "Thread-sewn 192-page B5 notebook with 100gsm fountain-pen-friendly paper and raw bookcloth cover. Opens flat to 180 degrees.",
    priceCents: 2200,
    stock: 31,
    imageUrl:
      "https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "11111111-1111-4111-8111-111111111112",
    slug: "brass-task-lamp",
    name: "Counterweighted Brass Desk Lamp",
    description:
      "Articulated warm-white LED task lamp (2700K, CRI 95+) with heavy cast-iron base and rotary dimmer switch.",
    priceCents: 18900,
    stock: 5,
    imageUrl:
      "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1200&q=80",
  },
];

// In-memory state for mock mode (NEXT_PUBLIC_USE_MOCK=1 only)
const productsState: Product[] = INITIAL_PRODUCTS.map((p) => ({ ...p }));
const ordersById = new Map<string, Order>();
const ordersByIdempotencyKey = new Map<string, Order>();

function delay(ms = 120): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mergeItems(items: CartItem[]): CartItem[] {
  const map = new Map<string, number>();
  for (const item of items) {
    map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
  }
  return Array.from(map.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

export async function mockGetProducts(): Promise<Product[]> {
  await delay();
  return productsState.map((p) => ({ ...p }));
}

export async function mockGetProductBySlug(slug: string): Promise<Product> {
  await delay();
  const product = productsState.find((p) => p.slug === slug);
  if (!product) {
    throw new ApiError(404, "NOT_FOUND", `Product "${slug}" was not found.`);
  }
  return { ...product };
}

export async function mockValidateCart(items: CartItem[]): Promise<ValidatedCart> {
  await delay(100);
  const merged = mergeItems(items);
  const lines: ValidatedCartLine[] = [];
  let subtotalCents = 0;

  for (const item of merged) {
    const product = productsState.find((p) => p.id === item.productId);
    if (!product) {
      lines.push({
        productId: item.productId,
        name: "Unavailable item",
        imageUrl: "",
        unitPriceCents: 0,
        quantity: item.quantity,
        lineTotalCents: 0,
        stock: 0,
        available: false,
        adjustedQuantity: 0,
      });
      continue;
    }

    const clampedQty = Math.min(item.quantity, product.stock);
    const available = product.stock > 0;
    const effectiveQty = available ? clampedQty : 0;
    const lineTotalCents = product.priceCents * effectiveQty;
    subtotalCents += lineTotalCents;

    lines.push({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      imageUrl: product.imageUrl,
      unitPriceCents: product.priceCents,
      quantity: item.quantity,
      lineTotalCents,
      stock: product.stock,
      available,
      ...(clampedQty !== item.quantity ? { adjustedQuantity: clampedQty } : {}),
    });
  }

  return {
    lines,
    subtotalCents,
    totalCents: subtotalCents,
  };
}

export async function mockCreateOrder(input: {
  customerName: string;
  customerEmail: string;
  items: CartItem[];
  idempotencyKey: string;
}): Promise<{ order: Order; replayed: boolean }> {
  await delay(180);

  if (!input.idempotencyKey.trim()) {
    throw new ApiError(422, "VALIDATION_ERROR", "Idempotency-Key header is required.");
  }

  const existing = ordersByIdempotencyKey.get(input.idempotencyKey);
  if (existing) {
    return { order: { ...existing, items: [...existing.items] }, replayed: true };
  }

  const name = input.customerName.trim();
  const email = input.customerEmail.trim();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Enter a valid name and email address.");
  }

  const merged = mergeItems(input.items);
  if (merged.length === 0 || merged.length > 50) {
    throw new ApiError(422, "VALIDATION_ERROR", "Cart must contain between 1 and 50 items.");
  }

  const insufficient: InsufficientStockDetail[] = [];

  for (const item of merged) {
    const product = productsState.find((p) => p.id === item.productId);
    if (!product) {
      throw new ApiError(404, "PRODUCT_NOT_FOUND", "One or more items no longer exist.");
    }
    if (product.stock < item.quantity) {
      insufficient.push({
        productId: product.id,
        requested: item.quantity,
        available: product.stock,
      });
    }
  }

  if (insufficient.length > 0) {
    throw new ApiError(
      409,
      "INSUFFICIENT_STOCK",
      "Some items in your cart no longer have enough stock.",
      insufficient,
    );
  }

  let subtotalCents = 0;
  const orderItems = merged.map((item) => {
    const product = productsState.find((p) => p.id === item.productId)!;
    product.stock -= item.quantity;
    const lineTotalCents = product.priceCents * item.quantity;
    subtotalCents += lineTotalCents;
    return {
      productId: product.id,
      name: product.name,
      unitPriceCents: product.priceCents,
      quantity: item.quantity,
      lineTotalCents,
    };
  });

  const order: Order = {
    id: crypto.randomUUID(),
    status: "pending",
    subtotalCents,
    totalCents: subtotalCents,
    customerName: name,
    customerEmail: email,
    createdAt: new Date().toISOString(),
    items: orderItems,
  };

  ordersById.set(order.id, order);
  ordersByIdempotencyKey.set(input.idempotencyKey, order);

  return { order: { ...order, items: [...order.items] }, replayed: false };
}

export async function mockGetOrder(id: string): Promise<Order> {
  await delay(100);
  const order = ordersById.get(id);
  if (!order) {
    throw new ApiError(404, "NOT_FOUND", "Order not found.");
  }
  return { ...order, items: [...order.items] };
}

export async function mockCancelOrder(id: string): Promise<Order> {
  await delay(150);
  const order = ordersById.get(id);
  if (!order) {
    throw new ApiError(404, "NOT_FOUND", "Order not found.");
  }
  if (order.status !== "pending") {
    throw new ApiError(409, "INVALID_STATUS", `Cannot cancel an order that is ${order.status}.`);
  }
  order.status = "cancelled";
  for (const item of order.items) {
    const product = productsState.find((p) => p.id === item.productId);
    if (product) {
      product.stock += item.quantity;
    }
  }
  return { ...order, items: [...order.items] };
}

export async function mockPayOrder(id: string): Promise<Order> {
  await delay(150);
  const order = ordersById.get(id);
  if (!order) {
    throw new ApiError(404, "NOT_FOUND", "Order not found.");
  }
  if (order.status !== "pending") {
    throw new ApiError(409, "INVALID_STATUS", `Cannot pay an order that is ${order.status}.`);
  }
  order.status = "paid";
  return { ...order, items: [...order.items] };
}
