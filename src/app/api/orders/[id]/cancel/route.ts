import { handle, json } from "../../../../../server/http";
import { cancelOrder } from "../../../../../server/orders";
import { identifier } from "../../../../../server/validation";

export const dynamic = "force-dynamic";

export function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = identifier.parse((await params).id);
    return json({ order: await cancelOrder(id) });
  });
}
