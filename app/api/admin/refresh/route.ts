import { NextResponse } from "next/server";
import { adminFromRequest } from "@/lib/admin-server";
import {
  adminDb,
  createRun,
  latestRun,
  pageCounts,
  queuePcRun,
  watcherSeenAt,
} from "@/lib/refresh-server";
import { serverSupabaseConfig } from "@/lib/supabase-server";

// POST: แอดมินกดปุ่มรีเฟรช
// - body { via: "pc" } → ฝากคำขอไว้ให้คอมที่บ้านดึง (กดจากเครื่องไหนก็ได้)
// - ไม่ส่ง via → สร้างรอบใหม่ คืนลิงก์ที่ส่งต่อให้คำสั่งลัดใน iPad
export async function POST(request: Request) {
  const config = serverSupabaseConfig();
  if (!config) return NextResponse.json({ error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า" }, { status: 503 });
  const admin = await adminFromRequest(config, request);
  if (!admin) return NextResponse.json({ error: "สำหรับแอดมินเท่านั้น" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { via?: unknown } | null;
  try {
    if (body?.via === "pc") {
      await queuePcRun(adminDb(config), admin.id);
      return NextResponse.json({ queued: true });
    }
    const { token } = await createRun(adminDb(config), admin.id);
    const origin = new URL(request.url).origin;
    return NextResponse.json({ runUrl: `${origin}/api/refresh/${token}` });
  } catch (error) {
    console.error("สร้างรอบรีเฟรชไม่สำเร็จ:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "สร้างรอบรีเฟรชไม่สำเร็จ" }, { status: 500 });
  }
}

// GET: สถานะของรอบล่าสุด ให้หน้าแอดมินโชว์ความคืบหน้า
export async function GET(request: Request) {
  const config = serverSupabaseConfig();
  if (!config) return NextResponse.json({ error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า" }, { status: 503 });
  const admin = await adminFromRequest(config, request);
  if (!admin) return NextResponse.json({ error: "สำหรับแอดมินเท่านั้น" }, { status: 403 });

  const db = adminDb(config);
  const [run, pcSeenAt] = await Promise.all([latestRun(db), watcherSeenAt(db)]);
  const counts = run && (run.phase === "list" || run.phase === "camps") ? await pageCounts(db, run.id) : null;
  return NextResponse.json({ run, counts, pcSeenAt }, { headers: { "Cache-Control": "no-store" } });
}
