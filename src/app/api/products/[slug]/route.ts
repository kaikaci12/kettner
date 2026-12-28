import { handle, json } from "../../../../server/http";
import { getProduct } from "../../../../server/products";

export function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return handle(async () => {
    return json({ product: await getProduct((await params).slug) });
  });
}
