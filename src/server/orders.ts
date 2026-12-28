import { and, eq, inArray, sql } from "drizzle-orm";
import { withDatabase, type Database } from "../db";
import { orderItems, orders, products } from "../db/schema";
import { computeTotals, type LineItem } from "./cart";
import { AppError } from "./errors";
import type { Checkout } from "./validation";

type Order = typeof orders.$inferSelect;

async function assembleOrder(db: Database, row: Order | undefined) {
  if (!row) throw new AppError("NOT_FOUND", "Order not found.");
  const { id, status, customerName, customerEmail, createdAt, subtotalCents, totalCents } = row;
  const items = await db.select({
    productId: orderItems.productId,
    name: orderItems.nameSnapshot,
    quantity: orderItems.quantity,
    unitPriceCents: orderItems.unitPriceCents,
    lineTotalCents: orderItems.lineTotalCents,
  }).from(orderItems).where(eq(orderItems.orderId, id)).orderBy(orderItems.productId);
  return { id, status, customerName, customerEmail, createdAt, subtotalCents, totalCents, items };
}

export function getOrder(id: string) {
  return withDatabase(async db => {
    const [row] = await db.select().from(orders).where(eq(orders.id, id));
    return assembleOrder(db, row);
  });
}

async function reserveStock(tx: Database, items: LineItem[], orderId: string) {
  // Take locks in the same order as cancellation. Keep prices and shortage details stable.
  const rows = await tx.select().from(products)
    .where(inArray(products.id, items.map(item => item.productId)))
    .orderBy(products.id).for("update");
  if (rows.length !== items.length) {
    throw new AppError("PRODUCT_NOT_FOUND", "One or more products do not exist.");
  }

  const quantities = new Map(items.map(item => [item.productId, item.quantity]));
  const shortages = [];
  const snapshots = [];
  for (const { id, name, stock, priceCents } of rows) {
    const quantity = quantities.get(id)!;
    const [updated] = await tx.update(products).set({ stock: sql`${products.stock} - ${quantity}` })
      .where(and(eq(products.id, id), sql`${products.stock} >= ${quantity}`))
      .returning({ id: products.id });
    if (!updated) shortages.push({ productId: id, requested: quantity, available: stock });
    snapshots.push({
      productId: id, orderId, nameSnapshot: name, quantity,
      unitPriceCents: priceCents, lineTotalCents: priceCents * quantity,
    });
  }
  if (shortages.length) {
    throw new AppError("INSUFFICIENT_STOCK", "Some quantities exceed stock.", shortages);
  }
  return snapshots;
}

export function createOrder({ customerName, customerEmail, items }: Checkout, key: string) {
  return withDatabase(db => db.transaction(async tx => {
    // Claim the key before touching inventory. A competing insert waits for commit or rollback.
    const [claim] = await tx.insert(orders).values({
      customerName, customerEmail, idempotencyKey: key, subtotalCents: 0, totalCents: 0,
    }).onConflictDoNothing({ target: orders.idempotencyKey }).returning({ id: orders.id });

    if (!claim) {
      const [existing] = await tx.select().from(orders).where(eq(orders.idempotencyKey, key));
      return { order: await assembleOrder(tx, existing), replay: true };
    }
    const snapshots = await reserveStock(tx, items, claim.id);
    const totals = computeTotals(snapshots);
    if (totals.totalCents > 2_147_483_647) {
      throw new AppError("VALIDATION_ERROR", "Order exceeds the maximum supported total.");
    }
    await tx.insert(orderItems).values(snapshots);
    const [row] = await tx.update(orders).set(totals).where(eq(orders.id, claim.id)).returning();
    return { order: await assembleOrder(tx, row), replay: false };
  }));
}

function transition(id: string, status: "paid" | "cancelled") {
  return withDatabase(db => db.transaction(async tx => {
    const [row] = await tx.update(orders).set({ status })
      .where(and(eq(orders.id, id), eq(orders.status, "pending"))).returning();
    if (!row) {
      const [existing] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.id, id));
      if (!existing) throw new AppError("NOT_FOUND", "Order not found.");
      throw new AppError("INVALID_STATUS", "Only pending orders can be paid or cancelled.");
    }
    const order = await assembleOrder(tx, row);
    if (status === "cancelled") {
      for (const { productId, quantity } of order.items) {
        await tx.update(products).set({ stock: sql`${products.stock} + ${quantity}` })
          .where(eq(products.id, productId));
      }
    }
    return order;
  }));
}

export const cancelOrder = (id: string) => transition(id, "cancelled");
export const payOrder = (id: string) => transition(id, "paid");
