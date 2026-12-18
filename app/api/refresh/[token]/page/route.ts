import { adminDb, isCamphubUrl, runByToken, savePage } from "@/lib/refresh-server";
import { serverSupabaseConfig } from "@/lib/supabase-server";

// คำสั่งลัดส่ง HTML ของหน้า CAMPHUB ที่ iPad ดึงมา (body = HTML, ?url= = หน้านั้น)
export async function POST(request: Request, ctx: RouteContext<"/api/refresh/[token]/page">) {
  const config = serverSupabaseConfig();
  if (!config) return new Response("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า", { status: 503 });
  const { token } = await ctx.params;
  const url = new URL(request.url).searchParams.get("url")?.trim() ?? "";
  if (!isCamphubUrl(url)) return new Response("url ไม่ใช่หน้า CAMPHUB", { status: 400 });

  const db = adminDb(config);
  const run = await runByToken(db, token);
  if (!run || (run.phase !== "list" && run.phase !== "camps")) {
    return new Response("ลิงก์รีเฟรชหมดอายุ กดปุ่มรีเฟรชในหน้าแอดมินใหม่", { status: 404 });
  }

  const html = await request.text();
  try {
    const ok = await savePage(db, run, url, html);
    return new Response(ok ? "ok" : "blocked", { headers: { "Content-Type": "text/plain" } });
  } catch (error) {
    console.error("บันทึกหน้าไม่สำเร็จ:", error instanceof Error ? error.message : error);
    return new Response("บันทึกไม่สำเร็จ", { status: 500 });
  }
}
