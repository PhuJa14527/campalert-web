import { NextResponse } from "next/server";
import { ensureAdminUser, isAdminEmail } from "@/lib/admin-server";
import { serverSupabaseConfig } from "@/lib/supabase-server";

// ก่อนส่งลิงก์เข้าสู่ระบบทางอีเมล: ถ้าเป็นอีเมลแอดมิน สร้างบัญชีไว้ให้ก่อน
// ตอบเหมือนกันทุกกรณี จะได้เดาไม่ได้ว่าอีเมลไหนเป็นแอดมิน
export async function POST(request: Request) {
  const config = serverSupabaseConfig();
  if (!config) {
    return NextResponse.json({ error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  if (isAdminEmail(email)) {
    try {
      await ensureAdminUser(config, email);
    } catch (error) {
      console.error("สร้างบัญชีแอดมินไม่สำเร็จ:", error instanceof Error ? error.message : error);
      return NextResponse.json({ error: "ตอนนี้ส่งลิงก์ไม่ได้ ลองใหม่อีกครั้ง" }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true });
}
