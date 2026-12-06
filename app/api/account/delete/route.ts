import { NextResponse } from "next/server";
import {
  bearerToken,
  deleteAuthUser,
  serverSupabaseConfig,
  userIdFromToken,
} from "@/lib/supabase-server";

// ลบบัญชีและข้อมูลทั้งหมดของผู้ใช้ที่ล็อกอินอยู่ (PDPA: สิทธิ์ขอลบข้อมูล / ถอนความยินยอม)
// ลบได้เฉพาะบัญชีของตัวเอง เพราะ user id มาจาก access token ไม่ได้มาจาก body
export async function POST(request: Request) {
  const config = serverSupabaseConfig();
  if (!config) {
    return NextResponse.json({ error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าการลบบัญชี" }, { status: 503 });
  }

  const token = bearerToken(request);
  const userId = token ? await userIdFromToken(config, token) : null;
  if (!userId) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });
  }

  try {
    await deleteAuthUser(config, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("ลบบัญชีไม่สำเร็จ:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "ลบบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 500 });
  }
}
