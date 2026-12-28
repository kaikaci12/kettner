import { connection } from "next/server";
import { handle, json } from "../../../server/http";
import { listProducts } from "../../../server/products";

export async function GET() {
  await connection();
  return handle(async () => {
    return json({ products: await listProducts() });
  });
}
