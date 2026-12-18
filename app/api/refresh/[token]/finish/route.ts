import { adminDb, finish, runByToken } from "@/lib/refresh-server";
import { serverSupabaseConfig } from "@/lib/supabase-server";

// commit ขึ้น GitHub ใช้เวลาหลายวินาที เผื่อเวลาไว้
export const maxDuration = 60;

// คำสั่งลัดเรียกเป็นขั้นสุดท้าย คืนข้อความภาษาไทยให้โชว์บน iPad
export async function POST(_request: Request, ctx: RouteContext<"/api/refresh/[token]/finish">) {
  const config = serverSupabaseConfig();
  if (!config) return new Response("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า", { status: 503 });
  const { token } = await ctx.params;
  const db = adminDb(config);
  const run = await runByToken(db, token);
  if (!run) return new Response("ลิงก์รีเฟรชหมดอายุ กดปุ่มรีเฟรชในหน้าแอดมินใหม่", { status: 404 });
  const result = await finish(db, run);
  return new Response(result.message, {
    status: result.ok ? 200 : 422,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
