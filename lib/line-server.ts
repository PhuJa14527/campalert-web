// ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น (route /api/line/*) ห้าม import จาก client component
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const LINE_STATE_COOKIE = "campalert_line_state";
const STATE_TTL_MS = 10 * 60 * 1000;

export function lineConfig() {
  const channelId = process.env.LINE_LOGIN_CHANNEL_ID;
  const channelSecret = process.env.LINE_LOGIN_CHANNEL_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!channelId || !channelSecret || !supabaseUrl || !anonKey || !serviceKey) return null;
  return { channelId, channelSecret, supabaseUrl, anonKey, serviceKey };
}

export type LineConfig = NonNullable<ReturnType<typeof lineConfig>>;

export function callbackUrl(request: Request) {
  return `${new URL(request.url).origin}/api/line/callback`;
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

// state = ข้อมูล (user id + เวลาหมดอายุ + nonce) + ลายเซ็น กันคนปลอม state มาผูก LINE เข้าบัญชีคนอื่น
export function createState(userId: string, secret: string) {
  const nonce = randomBytes(16).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + STATE_TTL_MS, nonce }),
  ).toString("base64url");
  return { state: `${payload}.${sign(payload, secret)}`, nonce };
}

export function readState(state: string, secret: string) {
  const [payload, signature] = state.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.uid !== "string" || typeof data.nonce !== "string") return null;
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return data as { uid: string; nonce: string; exp: number };
  } catch {
    return null;
  }
}

// ตรวจ access token ของ Supabase ที่เบราว์เซอร์ส่งมา ว่าเป็นใคร
export async function supabaseUserId(config: LineConfig, accessToken: string) {
  const res = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string };
  return user.id ?? null;
}

export async function serviceRest(config: LineConfig, path: string, init: RequestInit = {}) {
  const res = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase ${res.status} ${(await res.text()).slice(0, 200)}`);
}
