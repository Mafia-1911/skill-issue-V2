// Error codes the API appends as ?error=… when redirecting back from Google.
const MESSAGES: Record<string, string> = {
  google_disabled: "Google sign-in isn't configured on this server yet.",
  google_cancelled: "Google sign-in was cancelled.",
  google_state: "Your sign-in attempt expired. Please try again.",
  google_failed: "Google sign-in failed. Please try again.",
  google_unverified: "Your Google account's email address isn't verified.",
  account_exists:
    "An account with this email already exists. Sign in with your password, then connect Google from Settings.",
  google_in_use: "That Google account is already connected to a different user.",
  google_already_linked: "A different Google account is already connected to your profile.",
};

export function authErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return MESSAGES[code] ?? "Something went wrong while signing in.";
}
