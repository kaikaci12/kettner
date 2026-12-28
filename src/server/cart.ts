export type LineItem = { productId: string; quantity: number };

export function mergeLineItems(items: LineItem[]): LineItem[] {
  const quantities = new Map<string, number>();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));
}

export function computeTotals(lines: { lineTotalCents: number }[]) {
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  return { subtotalCents, totalCents: subtotalCents };
}
