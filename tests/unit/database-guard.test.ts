import { expect, it } from "vitest";
import { assertTestDatabase } from "../api/database-guard";

const app = "postgresql://app.example/shop";

it("rejects identical URLs and alternate connections to the same endpoint", () => {
  for (const url of [app, "postgresql://APP.example./other", "postgresql://app-pooler.example/shop"]) {
    expect(() => assertTestDatabase(url, app)).toThrow("matches DATABASE_URL");
  }
});

it.each(["prod", "db-production", "live", "main", "primary", "non-test", "nontest", "not-test"])(
  "blocks the %s marker without exposing credentials",
  marker => {
    expect(() => assertTestDatabase(`postgresql://${marker}.example/shop`, app)).toThrow("non-test marker");
  },
);

it("accepts separate test endpoints and rejects malformed URLs safely", () => {
  expect(() => assertTestDatabase("postgresql://test.example/shop", app)).not.toThrow();
  expect(() => assertTestDatabase("invalid", app)).toThrow("database URL is invalid");
});
