// ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น: ตรวจว่าใครเป็นแอดมิน
//
// รายชื่ออีเมลแอดมินอยู่ใน env ADMIN_EMAILS (คั่นด้วยจุลภาค) ไม่เขียนไว้ในโค้ด
// เพราะ repo นี้เปิดสาธารณะ ตั้งใน Vercel → Settings → Environment Variables
import { bearerToken, type ServerSupabaseConfig } from "@/lib/supabase-server";

export function adminEmails() {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined) {
  return Boolean(email) && adminEmails().includes(String(email).trim().toLowerCase());
}

// อ่านผู้ใช้จาก access token ที่เบราว์เซอร์ส่งมา แล้วเช็กอีเมลกับรายชื่อแอดมิน
export async function adminFromRequest(config: ServerSupabaseConfig, request: Request) {
  const token = bearerToken(request);
  if (!token) return null;
  const res = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string; email?: string; email_confirmed_at?: string };
  if (!user.id || !user.email_confirmed_at || !isAdminEmail(user.email)) return null;
  return { id: user.id, email: user.email as string };
}

// สร้างบัญชีแอดมินให้ก่อน (ถ้ายังไม่มี) เพื่อให้หน้าเว็บขอลิงก์เข้าสู่ระบบแบบ
// shouldCreateUser: false ได้ คนอื่นจึงสมัครบัญชีด้วยอีเมลเองไม่ได้
export async function ensureAdminUser(config: ServerSupabaseConfig, email: string) {
  const res = await fetch(`${config.supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, email_confirm: true }),
    cache: "no-store",
  });
  // 422 = มีบัญชีอีเมลนี้อยู่แล้ว ถือว่าใช้ได้
  if (!res.ok && res.status !== 422) {
    throw new Error(`Supabase ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
}
