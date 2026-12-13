import { describe, expect, it } from "vitest";
import { GoogleAuthError, verifyIdTokenClaims } from "./google.ts";

// GOOGLE_CLIENT_ID is "test-client" (see vitest.config.ts).
const NOW = Date.parse("2026-12-14T00:00:00Z");
const token = (claims: Record<string, unknown>) =>
  `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
const valid = {
  iss: "https://accounts.google.com",
  aud: "test-client",
  exp: NOW / 1000 + 300,
  nonce: "n-1",
  sub: "1234567890",
  email: "Ada@Example.com",
  email_verified: true,
  name: "Ada",
  picture: "https://lh3.googleusercontent.com/a/x",
};

describe("verifyIdTokenClaims", () => {
  it("accepts a valid token and normalises the email", () => {
    expect(verifyIdTokenClaims(token(valid), "n-1", NOW)).toEqual({
      sub: "1234567890",
      email: "ada@example.com",
      emailVerified: true,
      name: "Ada",
      picture: "https://lh3.googleusercontent.com/a/x",
    });
  });

  it.each([
    ["wrong audience", { aud: "someone-else" }],
    ["wrong issuer", { iss: "https://evil.example" }],
    ["expired", { exp: NOW / 1000 - 3600 }],
    ["nonce mismatch", { nonce: "replayed" }],
    ["missing subject", { sub: undefined }],
  ])("rejects a token with %s", (_label, patch) => {
    expect(() => verifyIdTokenClaims(token({ ...valid, ...patch }), "n-1", NOW)).toThrow(GoogleAuthError);
  });

  it("rejects garbage", () => {
    expect(() => verifyIdTokenClaims("not-a-jwt", "n-1", NOW)).toThrow(GoogleAuthError);
  });
});
