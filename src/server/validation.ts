import { z } from "zod";
import { mergeLineItems } from "./cart";

export const identifier = z.uuid().toLowerCase();
const item = z.object({ productId: identifier, quantity: z.int().min(1).max(99) });
const items = z.array(item).max(50).transform(mergeLineItems).pipe(z.array(item));

export const cartSchema = z.object({ items });
export const orderSchema = z.object({
  customerName: z.string().trim().min(1).max(120).regex(/^[^\p{Cc}]+$/u),
  customerEmail: z.string().trim().max(254).pipe(z.email()),
  items: items.pipe(z.array(item).min(1)),
});
export type Checkout = z.infer<typeof orderSchema>;
