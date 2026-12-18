import { adminDb, nextUrls, runByToken } from "@/lib/refresh-server";
import { serverSupabaseConfig } from "@/lib/supabase-server";

// คำสั่งลัดเรียก 2 ครั้ง: ครั้งแรกได้หน้า list ครั้งที่สองได้หน้าค่าย (บรรทัดละ 1 URL)
export async function GET(_request: Request, ctx: RouteContext<"/api/refresh/[token]/urls">) {
  const config = serverSupabaseConfig();
  if (!config) return new Response("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า", { status: 503 });
  const { token } = await ctx.params;
  const db = adminDb(config);
  const run = await runByToken(db, token);
  if (!run) return new Response("ลิงก์รีเฟรชหมดอายุ กดปุ่มรีเฟรชในหน้าแอดมินใหม่", { status: 404 });
  const urls = await nextUrls(db, run);
  return new Response(urls.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
