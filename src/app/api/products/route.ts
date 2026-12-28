import { handle, json } from "../../../server/http";
import { listProducts } from "../../../server/products";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(async () => {
    return json({ products: await listProducts() });
  });
}
