"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

// เปลี่ยนเลขนี้เมื่อแก้นโยบายความเป็นส่วนตัวในเรื่องที่ต้องขอความยินยอมใหม่
export const POLICY_VERSION = "2026-12-06";

export type AgeGroup = "under10-guardian" | "10-19" | "20+";

const PENDING_KEY = "campalert.pendingConsent";

type Pending = { version: string; ageGroup: AgeGroup; at: string };

// กดยินยอมก่อนไปหน้า Discord แล้วจำไว้ในเครื่อง กลับมาล็อกอินสำเร็จค่อยบันทึกลงบัญชี
export function rememberConsent(ageGroup: AgeGroup) {
  const value: Pending = { version: POLICY_VERSION, ageGroup, at: new Date().toISOString() };
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(value));
  } catch {
    // โหมดส่วนตัวบางเบราว์เซอร์เขียน localStorage ไม่ได้ จะถามยินยอมอีกครั้งหลังล็อกอิน
  }
}

function readPending(): Pending | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Pending;
    return value.version === POLICY_VERSION ? value : null;
  } catch {
    return null;
  }
}

export async function saveConsent(supabase: SupabaseClient, userId: string, ageGroup: AgeGroup) {
  const { error } = await supabase
    .from("consents")
    .upsert(
      { user_id: userId, policy_version: POLICY_VERSION, age_group: ageGroup },
      { onConflict: "user_id,policy_version", ignoreDuplicates: true },
    );
  return !error;
}

// "missing" = ยังไม่เคยยินยอมนโยบายฉบับนี้ ต้องถามก่อนใช้งานต่อ
// "unknown" = อ่านตารางไม่ได้ (เช่น ยังไม่ได้รัน migration) ไม่บล็อกผู้ใช้
export async function consentStatus(
  supabase: SupabaseClient,
  userId: string,
): Promise<"ok" | "missing" | "unknown"> {
  const pending = readPending();
  if (pending) {
    const saved = await saveConsent(supabase, userId, pending.ageGroup);
    if (saved) {
      window.localStorage.removeItem(PENDING_KEY);
      return "ok";
    }
  }

  const { data, error } = await supabase
    .from("consents")
    .select("policy_version")
    .eq("user_id", userId)
    .eq("policy_version", POLICY_VERSION)
    .maybeSingle();
  if (error) return pending ? "ok" : "unknown";
  return data ? "ok" : "missing";
}

// ลบบัญชีและข้อมูลทั้งหมด (= ถอนความยินยอม) แล้วออกจากระบบ
export async function deleteMyAccount(supabase: SupabaseClient) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/account/delete", {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
  }).catch(() => null);
  const body = res ? ((await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }) : {};
  if (!res?.ok || !body.ok) return body.error ?? "ลบบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง";

  await supabase.auth.signOut().catch(() => {});
  try {
    // ค่ายที่มาร์กไว้ในเครื่องก็ลบด้วย
    window.localStorage.removeItem("campalert.bookmarks.v1");
    window.localStorage.removeItem(PENDING_KEY);
  } catch {}
  return null;
}
