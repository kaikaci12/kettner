import { handle, json, readJson } from "../../../../server/http";
import { validateCart } from "../../../../server/products";
import { cartSchema } from "../../../../server/validation";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return handle(async () => {
    const { items } = cartSchema.parse(await readJson(request));
    return json(await validateCart(items));
  });
}
