/**
 * TeleBotHost keys look like `sk_<id>.<secret>.<sig>` or `pub_...`.
 * The charset is base64url plus dots. Length matches utils/apiKeyUtil.js.
 */
const API_KEY_RE = /^(sk_|pub_)[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/;

export function isApiKey(value: string | undefined | null): boolean {
  if (typeof value !== "string") return false;
  const key = value.trim();
  return key.length >= 40 && key.length <= 200 && API_KEY_RE.test(key);
}

export function isSecretKey(value: string | undefined | null): value is string {
  return !!value && value.startsWith("sk_") && isApiKey(value);
}
