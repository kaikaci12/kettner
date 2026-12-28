import { eq, getTableColumns, inArray } from "drizzle-orm";
import { withDatabase } from "../db";
import { products } from "../db/schema";
import { computeTotals, type LineItem } from "./cart";
import { AppError } from "./errors";

const fields = getTableColumns(products);
const projection = {
  id: fields.id, slug: fields.slug, name: fields.name, description: fields.description,
  priceCents: fields.priceCents, stock: fields.stock, imageUrl: fields.imageUrl,
};

export function listProducts() {
  return withDatabase(db => db.select(projection).from(products).orderBy(products.id));
}

export async function getProduct(slug: string) {
  const [product] = await withDatabase(db =>
    db.select(projection).from(products).where(eq(products.slug, slug))
  );
  if (!product) throw new AppError("NOT_FOUND", "Product not found.");
  return product;
}

export async function validateCart(items: LineItem[]) {
  const rows = items.length ? await withDatabase(db =>
    db.select(projection).from(products).where(inArray(products.id, items.map(i => i.productId)))
  ) : [];
  return priceCart(items, rows);
}

type CartProduct = Pick<typeof products.$inferSelect, "id" | "name" | "imageUrl" | "stock" | "priceCents">;

export function priceCart(items: LineItem[], rows: CartProduct[]) {
  const catalog = new Map(rows.map(row => [row.id, row]));
  const lines = items.map(({ productId, quantity }) => {
    const product = catalog.get(productId);
    const stock = product?.stock ?? 0;
    const effective = Math.min(quantity, stock);
    const unitPriceCents = product?.priceCents ?? 0;
    return {
      productId, quantity, stock, unitPriceCents,
      name: product?.name ?? "Unavailable product",
      imageUrl: product?.imageUrl ?? "",
      available: stock > 0,
      lineTotalCents: effective * unitPriceCents,
      ...(effective < quantity && { adjustedQuantity: effective }),
    };
  });
  return { lines, ...computeTotals(lines) };
}
