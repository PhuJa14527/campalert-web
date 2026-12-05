import { NextResponse } from "next/server";
import {
  LINE_STATE_COOKIE,
  callbackUrl,
  createState,
  lineConfig,
  supabaseUserId,
} from "@/lib/line-server";

// เบราว์เซอร์ส่ง access token ของ Supabase มา แล้วได้ลิงก์ LINE Login กลับไป
export async function POST(request: Request) {
  const config = lineConfig();
  if (!config) {
    return NextResponse.json({ error: "ยังไม่ได้ตั้งค่า LINE บนเซิร์ฟเวอร์" }, { status: 503 });
  }

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const userId = token ? await supabaseUserId(config, token) : null;
  if (!userId) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });
  }

  const { state, nonce } = createState(userId, config.channelSecret);
  const url = new URL("https://access.line.me/oauth2/v2.1/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.channelId);
  url.searchParams.set("redirect_uri", callbackUrl(request));
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "profile openid");
  url.searchParams.set("nonce", nonce);
  // ชวนเพิ่ม OA เป็นเพื่อนในหน้าเดียวกับที่กดยินยอม (ไม่เป็นเพื่อน = ส่งข้อความหาไม่ได้)
  url.searchParams.set("bot_prompt", "aggressive");

  const response = NextResponse.json({ url: url.toString() });
  // ผูก state กับเบราว์เซอร์นี้ กันคนอื่นส่งลิงก์ที่มี state ของตัวเองมาให้กด
  response.cookies.set(LINE_STATE_COOKIE, state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/line",
    maxAge: 600,
  });
  return response;
}
