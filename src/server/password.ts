import "server-only";
import bcrypt from "bcryptjs";

const COST = 12;
// Compared against when the account does not exist, so both cases take the same time.
let decoy: Promise<string> | undefined;

export const hashPassword = (p: string) => bcrypt.hash(p, COST);
export async function verifyPassword(p: string, hash?: string | null) {
  const match = await bcrypt.compare(p, hash ?? (await (decoy ??= bcrypt.hash("decoy-password", COST))));
  return match && !!hash;
}
