import { NextResponse } from "next/server";
import {
  LINE_STATE_COOKIE,
  callbackUrl,
  lineConfig,
  readState,
  serviceRest,
} from "@/lib/line-server";

function back(request: Request, result: string) {
  const response = NextResponse.redirect(
    new URL(`/settings?line=${result}#line`, request.url),
    303,
  );
  response.cookies.delete({ name: LINE_STATE_COOKIE, path: "/api/line" });
  return response;
}

export async function GET(request: Request) {
  const config = lineConfig();
  if (!config) return back(request, "unavailable");

  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const state = params.get("state") ?? "";
  const cookieState = request.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((part) => part.startsWith(`${LINE_STATE_COOKIE}=`))
    ?.slice(LINE_STATE_COOKIE.length + 1);

  // ผู้ใช้กดยกเลิกในหน้า LINE
  if (params.get("error")) return back(request, "cancelled");

  const data = readState(state, config.channelSecret);
  if (!code || !data || !cookieState || decodeURIComponent(cookieState) !== state) {
    return back(request, "expired");
  }

  try {
    // 1) แลก code เป็น token
    const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: callbackUrl(request),
        client_id: config.channelId,
        client_secret: config.channelSecret,
      }),
      cache: "no-store",
    });
    if (!tokenRes.ok) throw new Error(`token ${tokenRes.status}`);
    const token = (await tokenRes.json()) as { id_token?: string; access_token?: string };
    if (!token.id_token || !token.access_token) throw new Error("ไม่มี id_token");

    // 2) ให้ LINE ตรวจ id_token (ลายเซ็น, channel, nonce) แล้วได้ userId กลับมา
    const verifyRes = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        id_token: token.id_token,
        client_id: config.channelId,
        nonce: data.nonce,
      }),
      cache: "no-store",
    });
    if (!verifyRes.ok) throw new Error(`verify ${verifyRes.status}`);
    const profile = (await verifyRes.json()) as { sub?: string; name?: string };
    if (!profile.sub || !/^U[0-9a-f]{32}$/.test(profile.sub)) throw new Error("userId ไม่ถูกต้อง");

    // 3) เช็คว่าเพิ่ม OA เป็นเพื่อนแล้วหรือยัง
    const friendRes = await fetch("https://api.line.me/friendship/v1/status", {
      headers: { Authorization: `Bearer ${token.access_token}` },
      cache: "no-store",
    });
    const friend = friendRes.ok
      ? ((await friendRes.json()) as { friendFlag?: boolean }).friendFlag === true
      : false;

    // 4) ถ้า LINE นี้เคยผูกกับบัญชีอื่น ย้ายมาผูกกับบัญชีนี้แทน (เจ้าของ LINE ยืนยันตัวแล้ว)
    await serviceRest(
      config,
      `line_links?line_user_id=eq.${profile.sub}&user_id=neq.${data.uid}`,
      { method: "DELETE" },
    );
    await serviceRest(config, "line_links?on_conflict=user_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        user_id: data.uid,
        line_user_id: profile.sub,
        display_name: (profile.name ?? "").slice(0, 100) || null,
        is_friend: friend,
        linked_at: new Date().toISOString(),
      }),
    });

    return back(request, friend ? "linked" : "linked-not-friend");
  } catch (error) {
    console.error("เชื่อม LINE ไม่สำเร็จ:", error instanceof Error ? error.message : error);
    return back(request, "error");
  }
}
