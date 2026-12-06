// ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น (route /api/*) ห้าม import จาก client component
// service_role key อยู่แค่ใน env ของเซิร์ฟเวอร์ ไม่มี NEXT_PUBLIC_ จึงไม่ถูกส่งไปเบราว์เซอร์

export function serverSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceKey) return null;
  return { supabaseUrl, anonKey, serviceKey };
}

export type ServerSupabaseConfig = NonNullable<ReturnType<typeof serverSupabaseConfig>>;

export function bearerToken(request: Request) {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || null;
}

// ตรวจ access token ของ Supabase ที่เบราว์เซอร์ส่งมา ว่าเป็นใคร
export async function userIdFromToken(
  config: { supabaseUrl: string; anonKey: string },
  accessToken: string,
) {
  const res = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string };
  return user.id ?? null;
}

// ลบผู้ใช้ออกจาก Supabase Auth ทุกตารางที่อ้าง auth.users ด้วย on delete cascade จะถูกลบตาม
// (profiles, notification_settings, bookmarks, line_links, consents)
export async function deleteAuthUser(config: ServerSupabaseConfig, userId: string) {
  const res = await fetch(
    `${config.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
    {
      method: "DELETE",
      headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` },
      cache: "no-store",
    },
  );
  if (!res.ok && res.status !== 404) {
    throw new Error(`Supabase ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
}
