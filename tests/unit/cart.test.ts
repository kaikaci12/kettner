import { expect, it } from "vitest";
import { computeTotals, mergeLineItems } from "../../src/server/cart";

it("combines duplicate quantities without changing display order", () => {
  const first = { productId: "b", quantity: 2 };
  const second = { productId: "a", quantity: 1 };
  expect(mergeLineItems([first, second, first])).toEqual([{ ...first, quantity: 4 }, second]);
  expect(first.quantity).toBe(2);
});

it("sums cents with free shipping", () => {
  expect(computeTotals([])).toEqual({ subtotalCents: 0, totalCents: 0 });
  expect(computeTotals([{ lineTotalCents: 199 }, { lineTotalCents: 502 }]))
    .toEqual({ subtotalCents: 701, totalCents: 701 });
});
