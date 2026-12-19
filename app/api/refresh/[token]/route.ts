import { adminDb, claimNextUrl, runByToken, savePage, step } from "@/lib/refresh-server";
import { serverSupabaseConfig } from "@/lib/supabase-server";

// ครั้งสุดท้ายจะ commit ขึ้น GitHub ใช้เวลาหลายวินาที เผื่อเวลาไว้
export const maxDuration = 60;

const text = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });

const EXPIRED = "ลิงก์รีเฟรชหมดอายุ กดปุ่มรีเฟรชในหน้าแอดมินใหม่";

// GET: ครั้งที่ 1 ได้หน้า list, ครั้งที่ 2 ได้หน้าค่าย (บรรทัดละ 1 URL), ครั้งที่ 3 จบรอบและคืนข้อความผลลัพธ์
export async function GET(_request: Request, ctx: RouteContext<"/api/refresh/[token]">) {
  const config = serverSupabaseConfig();
  if (!config) return text("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า", 503);
  const { token } = await ctx.params;
  const db = adminDb(config);
  const run = await runByToken(db, token);
  if (!run) return text(EXPIRED, 404);

  const result = await step(db, run);
  if (result.kind === "busy") return text("ระบบกำลังทำงานอยู่ ลองใหม่อีกครั้ง", 409);
  if (result.kind === "urls") return text(result.urls.join("\n"));
  return text(result.result.message, result.result.ok ? 200 : 422);
}

// POST: HTML ของหน้าที่ iPad เพิ่งดึงมา ทีละหน้าตามลำดับรายการ
export async function POST(request: Request, ctx: RouteContext<"/api/refresh/[token]">) {
  const config = serverSupabaseConfig();
  if (!config) return text("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า", 503);
  const { token } = await ctx.params;
  const db = adminDb(config);
  const run = await runByToken(db, token);
  if (!run || (run.phase !== "list" && run.phase !== "camps")) return text(EXPIRED, 404);

  const url = await claimNextUrl(db, run);
  if (!url) return text("ได้รับหน้าครบแล้ว", 409);
  try {
    const ok = await savePage(db, run, url, await request.text());
    return text(ok ? "ok" : "blocked");
  } catch (error) {
    console.error("บันทึกหน้าไม่สำเร็จ:", error instanceof Error ? error.message : error);
    return text("บันทึกไม่สำเร็จ", 500);
  }
}
