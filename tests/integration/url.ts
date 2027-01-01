/** TEST_DATABASE_URL, or DATABASE_URL with "_test" added to the database name. */
export function testUrl() {
  if (process.env.TEST_DATABASE_URL) return check(process.env.TEST_DATABASE_URL);
  const u = new URL(process.env.DATABASE_URL ?? "postgresql://localhost:5432/clientflow");
  if (!u.pathname.endsWith("_test")) u.pathname += "_test";
  return check(u.toString());
}
function check(url: string) {
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("The test database name must end in _test, because tests empty it.");
  return url;
}
