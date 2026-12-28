# Backend status

- schema+migration+seed done. All 12 catalog photo URLs returned HTTP 200. Migration and two seed runs passed on disposable PostgreSQL. The second seed preserved modified stock.
- API done. Seven dynamic endpoints. Cart totals use effective quantities. Checkout claims the idempotency key before reserving inventory.
- Tests and README done. 19 database-free tests pass. All 10 API tests passed against temporary local PostgreSQL through the Neon driver and a local WebSocket bridge, including contention, rollback, replay and status races. Without TEST_DATABASE_URL the suite skips those 10 tests.
- Next.js and OpenNext builds and Wrangler deploy --dry-run passed. OpenNext warns about native Windows and partial Cache Components support. No production deployment.
- Deferred by user: hosted Neon migration, seed and branch tests. Use separate DATABASE_URL and TEST_DATABASE_URL values. Playwright verification is owned by QA.
