/**
 * Test mode: lets the automated API tests run the real server with a stand-in
 * model and test sign-in, even from a production build.
 *
 * It needs BOTH of these, so it cannot be switched on against real data by a
 * stray setting:
 *   - NUPI_TEST_MODE=1
 *   - the database name in DATABASE_URL ends with "_test"
 */
export function testMode(): boolean {
  if (process.env.NUPI_TEST_MODE !== "1") return false;
  try { return /_test$/.test(decodeURIComponent(new URL(process.env.DATABASE_URL ?? "").pathname.slice(1))); }
  catch { return false; }
}
