import { handle, json, readJson } from "../../../server/http";
import { createOrder } from "../../../server/orders";
import { identifier, orderSchema } from "../../../server/validation";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return handle(async () => {
    const key = identifier.parse(request.headers.get("Idempotency-Key"));
    const checkout = orderSchema.parse(await readJson(request));
    const { order, replay } = await createOrder(checkout, key);
    return json({ order }, replay ? 200 : 201);
  });
}
