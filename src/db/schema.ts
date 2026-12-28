import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const id = () => uuid("id").defaultRandom().primaryKey();
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const products = pgTable("products", {
  id: id(),
  slug: text("slug").unique().notNull(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  priceCents: integer("price_cents").notNull(),
  stock: integer("stock").notNull(),
  imageUrl: text("image_url").notNull(),
  createdAt: createdAt(),
}, t => [
  check("stock_nonnegative", sql`${t.stock} >= 0`),
  check("price_nonnegative", sql`${t.priceCents} >= 0`),
]);

export const orderStatus = pgEnum("order_status", ["pending", "paid", "cancelled"]);
export const orders = pgTable("orders", {
  id: id(),
  status: orderStatus("status").default("pending").notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  totalCents: integer("total_cents").notNull(),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email").notNull(),
  idempotencyKey: uuid("idempotency_key").unique(),
  createdAt: createdAt(),
}, t => [
  check("totals_nonnegative", sql`${t.subtotalCents} >= 0 and ${t.totalCents} >= 0`),
]);

export const orderItems = pgTable("order_items", {
  id: id(),
  orderId: uuid("order_id").references(() => orders.id).notNull(),
  productId: uuid("product_id").references(() => products.id).notNull(),
  nameSnapshot: text("name_snapshot").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull(),
  quantity: integer("quantity").notNull(),
  lineTotalCents: integer("line_total_cents").notNull(),
}, t => [
  index("items_order_idx").on(t.orderId),
  index("items_product_idx").on(t.productId),
  check("quantity_positive", sql`${t.quantity} > 0`),
  check("unit_price_nonnegative", sql`${t.unitPriceCents} >= 0`),
  check("line_total_correct", sql`${t.lineTotalCents} = ${t.quantity} * ${t.unitPriceCents}`),
]);
