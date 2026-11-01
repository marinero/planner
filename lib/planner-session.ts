export const PLANNER_COOKIE = "__Secure-planner-auth";
const MAX_AGE = 30 * 24 * 60 * 60;

export type PlannerSession = { email: string; name: string; username?: string; role?: string; exp: number };

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signPlannerSession(
  session: { email: string; name: string; username?: string; role?: string },
  secret: string,
) {
  const payload: PlannerSession = {
    email: session.email,
    name: session.name,
    exp: Math.floor(Date.now() / 1000) + MAX_AGE,
  };
  if (session.username) payload.username = session.username;
  if (session.role) payload.role = session.role;
  const body = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(body)));
  return `${body}.${bytesToBase64Url(signature)}`;
}

export async function readPlannerSession(token: string | undefined, secret: string): Promise<PlannerSession | null> {
  if (!token || !secret) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), base64UrlToBytes(signature), new TextEncoder().encode(body));
  if (!valid) return null;
  const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(body))) as PlannerSession;
  if (!payload.email || !payload.name || payload.exp < Date.now() / 1000) return null;
  return payload;
}
