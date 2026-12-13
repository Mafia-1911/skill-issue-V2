// Google sign-in: OAuth 2.0 authorization-code flow with PKCE + OpenID Connect.
// https://developers.google.com/identity/openid-connect/openid-connect
import { createHash, randomBytes } from "node:crypto";
import { env } from "../env.ts";

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

export const GOOGLE_REDIRECT_PATH = "/api/auth/google/callback";
export const redirectUri = () => `${env.APP_URL}${GOOGLE_REDIRECT_PATH}`;

export interface GoogleClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export class GoogleAuthError extends Error {}

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

export function createAuthorizationUrl(params: { state: string; codeVerifier: string; nonce: string }): string {
  const url = new URL(AUTH_ENDPOINT);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: params.state,
    nonce: params.nonce,
    code_challenge: createHash("sha256").update(params.codeVerifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** Exchange the authorization code for tokens and return the verified identity claims. */
export async function exchangeCode(code: string, codeVerifier: string, nonce: string): Promise<GoogleClaims> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      code,
      code_verifier: codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: redirectUri(),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string };
  if (!res.ok || !body.id_token) {
    throw new GoogleAuthError(`Token exchange failed (${res.status}${body.error ? `: ${body.error}` : ""})`);
  }
  return verifyIdTokenClaims(body.id_token, nonce);
}

/**
 * The ID token comes straight from Google's token endpoint over TLS, so per
 * OIDC Core §3.1.3.7 the TLS channel authenticates the issuer and the JWS
 * signature check is optional. The claims still have to be validated.
 */
export function verifyIdTokenClaims(idToken: string, expectedNonce: string, now = Date.now()): GoogleClaims {
  const payload = idToken.split(".")[1];
  if (!payload) throw new GoogleAuthError("Malformed ID token");
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    throw new GoogleAuthError("Malformed ID token");
  }

  const aud = claims.aud;
  const audOk = Array.isArray(aud) ? aud.includes(env.GOOGLE_CLIENT_ID) : aud === env.GOOGLE_CLIENT_ID;
  if (!ISSUERS.has(String(claims.iss))) throw new GoogleAuthError("Unexpected token issuer");
  if (!audOk) throw new GoogleAuthError("Token was issued for a different client");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < now - 60_000) throw new GoogleAuthError("Token expired");
  if (claims.nonce !== expectedNonce) throw new GoogleAuthError("Nonce mismatch");
  if (typeof claims.sub !== "string" || typeof claims.email !== "string") {
    throw new GoogleAuthError("Token is missing the account id or email");
  }

  return {
    sub: claims.sub,
    email: claims.email.toLowerCase(),
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    name: typeof claims.name === "string" ? claims.name : null,
    picture: typeof claims.picture === "string" ? claims.picture : null,
  };
}
