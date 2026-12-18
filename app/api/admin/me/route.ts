import { NextResponse } from "next/server";
import { adminFromRequest } from "@/lib/admin-server";
import { serverSupabaseConfig } from "@/lib/supabase-server";

// บอกหน้า /admin ว่าคนที่ล็อกอินอยู่เป็นแอดมินไหม
export async function GET(request: Request) {
  const config = serverSupabaseConfig();
  if (!config) return NextResponse.json({ admin: false }, { status: 503 });
  const admin = await adminFromRequest(config, request);
  return NextResponse.json({ admin: Boolean(admin) }, { headers: { "Cache-Control": "no-store" } });
}
