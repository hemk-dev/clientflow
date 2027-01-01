import "dotenv/config";
import { execFileSync } from "node:child_process";
import { testUrl } from "./url";
export default function setup() {
  const url = testUrl();
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url }, stdio: "pipe" });
}
