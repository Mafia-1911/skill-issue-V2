import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password.ts";

describe("password hashing", () => {
  it("round-trips with the production parameters", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash).toMatch(/^scrypt\$131072\$8\$1\$/);
    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true);
    expect(await verifyPassword("Correct horse battery staple", hash)).toBe(false);
  });

  it("salts every hash and verifies hashes made with other parameters", async () => {
    const fast = { N: 2 ** 10, r: 8, p: 1 };
    const [a, b] = await Promise.all([hashPassword("pw", fast), hashPassword("pw", fast)]);
    expect(a).not.toBe(b);
    expect(await verifyPassword("pw", a)).toBe(true);
  });

  it("rejects malformed stored hashes", async () => {
    expect(await verifyPassword("pw", "")).toBe(false);
    expect(await verifyPassword("pw", "bcrypt$abc")).toBe(false);
  });
});
