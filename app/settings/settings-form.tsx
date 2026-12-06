"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SignInButton } from "@/app/account-bar";
import { deleteMyAccount } from "@/lib/consent";
import { getSupabase, hasSupabaseConfig } from "@/lib/supabase";

type Mode = "new" | "deadline" | "both";
type Settings = {
  mode: Mode;
  field: string;
  advance: number;
  discordEnabled: boolean;
  lineEnabled: boolean;
};
type LineLink = { displayName: string | null; isFriend: boolean };

// ดึงค่าล่าสุดใหม่เป็นระยะตอนเปิดหน้าค้างไว้ เผื่อเปลี่ยนจากคำสั่งในบอท Discord
const REFRESH_EVERY_MS = 30_000;

// LINE Official Account ที่ส่งแจ้งเตือน (ใช้ทำลิงก์เพิ่มเพื่อน)
const LINE_OA_ID = process.env.NEXT_PUBLIC_LINE_OA_ID || "@437igild";
const LINE_ADD_FRIEND_URL = `https://line.me/R/ti/p/${encodeURIComponent(LINE_OA_ID)}`;

// ผลที่ /api/line/callback ส่งกลับมาทาง ?line=
const LINE_RESULT: Record<string, string> = {
  linked: "เชื่อม LINE แล้ว ✅ แจ้งเตือนจะส่งเข้า LINE ด้วย",
  "linked-not-friend": "เชื่อม LINE แล้ว แต่ยังไม่ได้เพิ่ม CampAlert เป็นเพื่อน กดเพิ่มเพื่อนด้านล่างก่อนนะ",
  cancelled: "ยกเลิกการเชื่อม LINE",
  expired: "ลิงก์หมดอายุ ลองกดเชื่อม LINE ใหม่อีกครั้ง",
  unavailable: "ตอนนี้ยังเชื่อม LINE ไม่ได้ (เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า)",
  error: "เชื่อม LINE ไม่สำเร็จ ลองใหม่อีกครั้ง",
};

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "new", label: "ค่ายใหม่", hint: "แจ้งเมื่อมีค่ายใหม่ตรงสายที่สนใจ" },
  { id: "deadline", label: "ใกล้ปิดรับ", hint: "แจ้งก่อนปิดรับสมัครตามจำนวนวันที่ตั้งไว้" },
  { id: "both", label: "ทั้งสองอย่าง", hint: "แจ้งทั้งค่ายใหม่และใกล้ปิดรับ" },
];

export default function SettingsForm({ fields }: { fields: string[] }) {
  const enabled = hasSupabaseConfig();
  const [status, setStatus] = useState<"loading" | "anon" | "signed">("loading");
  const [userId, setUserId] = useState<string | null>(null);
  const [discordName, setDiscordName] = useState<string>("");
  const [settings, setSettings] = useState<Settings>({
    mode: "both",
    field: "ทั้งหมด",
    advance: 3,
    discordEnabled: true,
    lineEnabled: true,
  });
  // false = ยังไม่มีแถวการตั้งค่า (ยังไม่เคยตั้ง หรือปิดด้วย /stop ในบอท)
  const [hasSettings, setHasSettings] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  // แก้ในฟอร์มแล้วยังไม่กดบันทึก: ห้ามเอาค่าจากฐานข้อมูลมาทับ
  const dirty = useRef(false);
  // updated_at ของค่าที่โชว์ในฟอร์มอยู่ ใช้เทียบว่ามีคนเปลี่ยนจากที่อื่นไหม
  const shownUpdatedAt = useRef<string | null>(null);
  const [remoteChanged, setRemoteChanged] = useState(false);
  const [lineLink, setLineLink] = useState<LineLink | null>(null);
  const [lineBusy, setLineBusy] = useState(false);
  const [lineMessage, setLineMessage] = useState<string | null>(null);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteStep, setDeleteStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;

    // กลับมาจากหน้า LINE Login แล้ว โชว์ผลแล้วลบ ?line= ออกจาก URL
    const result = new URLSearchParams(window.location.search).get("line");
    if (result) {
      queueMicrotask(() => setLineMessage(LINE_RESULT[result] ?? null));
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    }

    async function load() {
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      if (!active) return;

      if (!data.session) {
        setStatus("anon");
        return;
      }

      const user = data.session.user;
      setUserId(user.id);
      setDiscordName(user.user_metadata?.user_name ?? user.user_metadata?.name ?? "");

      const [settingsRow, bookmarks, lineRow] = await Promise.all([
        supabase
          .from("notification_settings")
          .select("mode, field, advance, discord_enabled, line_enabled, updated_at")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("bookmarks")
          .select("camp_id", { count: "exact", head: true })
          .eq("user_id", user.id),
        supabase
          .from("line_links")
          .select("display_name, is_friend")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

      if (!active) return;

      // อ่านไม่สำเร็จ (เน็ตหลุด ฯลฯ) คงค่าที่แสดงอยู่ไว้
      if (!settingsRow.error) {
        const row = settingsRow.data;
        const nextUpdatedAt = (row?.updated_at as string | undefined) ?? null;
        if (dirty.current) {
          // ผู้ใช้กำลังแก้อยู่ แค่บอกว่ามีค่าใหม่จากที่อื่น
          if (shownUpdatedAt.current !== nextUpdatedAt) setRemoteChanged(true);
        } else {
          setHasSettings(Boolean(row));
          shownUpdatedAt.current = nextUpdatedAt;
          setUpdatedAt(nextUpdatedAt);
          setRemoteChanged(false);
          if (row) {
            setSettings({
              mode: row.mode as Mode,
              field: row.field as string,
              advance: row.advance as number,
              discordEnabled: row.discord_enabled !== false,
              lineEnabled: row.line_enabled !== false,
            });
          }
        }
      }
      if (!lineRow.error) {
        setLineLink(
          lineRow.data
            ? {
                displayName: (lineRow.data.display_name as string | null) ?? null,
                isFriend: lineRow.data.is_friend === true,
              }
            : null,
        );
      }
      if (!bookmarks.error) setBookmarkCount(bookmarks.count ?? 0);
      setStatus("signed");
    }

    void load();

    // กลับมาที่แท็บนี้ (เช่น หลังพิมพ์ /notify ใน Discord) ให้ดึงค่าล่าสุดทันที
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, REFRESH_EVERY_MS);

    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(timer);
    };
  }, []);

  // เปลี่ยนค่าในฟอร์ม = มีของที่ยังไม่บันทึก
  function edit(change: Partial<Settings>) {
    dirty.current = true;
    setSettings((prev) => ({ ...prev, ...change }));
  }

  async function save() {
    const supabase = getSupabase();
    if (!supabase || !userId) return;
    setSaving(true);
    setMessage(null);

    const savedAt = new Date().toISOString();
    const { error } = await supabase.from("notification_settings").upsert(
      {
        user_id: userId,
        mode: settings.mode,
        field: settings.field,
        advance: settings.advance,
        discord_enabled: settings.discordEnabled,
        line_enabled: settings.lineEnabled,
        updated_at: savedAt,
      },
      { onConflict: "user_id" },
    );

    setSaving(false);
    if (!error) {
      dirty.current = false;
      setHasSettings(true);
      shownUpdatedAt.current = savedAt;
      setUpdatedAt(savedAt);
      setRemoteChanged(false);
    }
    setMessage(error ? `บันทึกไม่สำเร็จ: ${error.message}` : "บันทึกแล้ว ✅ จะแจ้งเตือนตามนี้");
  }

  async function connectLine() {
    const supabase = getSupabase();
    if (!supabase) return;
    setLineBusy(true);
    setLineMessage(null);
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/line/start", {
      method: "POST",
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    }).catch(() => null);
    const body = res ? ((await res.json().catch(() => ({}))) as { url?: string; error?: string }) : {};
    if (body.url) {
      window.location.assign(body.url);
      return;
    }
    setLineBusy(false);
    setLineMessage(body.error ?? "เชื่อม LINE ไม่สำเร็จ ลองใหม่อีกครั้ง");
  }

  async function disconnectLine() {
    const supabase = getSupabase();
    if (!supabase || !userId) return;
    setLineBusy(true);
    const { error } = await supabase.from("line_links").delete().eq("user_id", userId);
    setLineBusy(false);
    if (error) {
      setLineMessage(`ยกเลิกไม่สำเร็จ: ${error.message}`);
      return;
    }
    setLineLink(null);
    setLineMessage("ยกเลิกการเชื่อม LINE แล้ว จะไม่มีข้อความเข้า LINE อีก");
  }

  async function deleteAccount() {
    const supabase = getSupabase();
    if (!supabase) return;
    setDeleteStep("busy");
    setDeleteError(null);
    const failed = await deleteMyAccount(supabase);
    if (failed) {
      setDeleteStep("confirm");
      setDeleteError(failed);
      return;
    }
    // โหลดหน้าใหม่ทั้งหน้า ล้างสถานะบัญชีและค่ายที่มาร์กที่ค้างในหน่วยความจำ
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }

  if (!enabled) {
    return (
      <p className="rounded-2xl border border-dashed border-zinc-300 dark:border-night-line-strong p-6 text-sm text-zinc-500 dark:text-zinc-400">
        ยังไม่ได้ตั้งค่า Supabase ใน `.env.local`
      </p>
    );
  }

  if (status === "loading") {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">กำลังโหลด…</p>;
  }

  if (status === "anon") {
    return (
      <div className="rounded-2xl border border-zinc-200 dark:border-night-line bg-white dark:bg-night-card p-6">
        <p className="text-base font-semibold">เข้าสู่ระบบก่อนตั้งค่า</p>
        <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
          ใช้บัญชี Discord ของคุณ เพื่อให้การตั้งค่าตรงกับ DM ที่บอทจะส่ง
          และให้ค่ายที่มาร์กไว้อยู่กับบัญชี ไม่หายเมื่อเปลี่ยนเครื่อง
        </p>
        <div className="mt-4">
          <SignInButton />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-card p-5">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          เข้าสู่ระบบในชื่อ <span className="font-medium text-zinc-800 dark:text-zinc-200">{discordName || "ผู้ใช้ Discord"}</span>
          {" · "}
          <span>มาร์กค่ายไว้ {bookmarkCount} ค่าย</span>
          {hasSettings && updatedAt ? (
            <>
              {" · "}
              <span>อัปเดตล่าสุด {formatUpdatedAt(updatedAt)}</span>
            </>
          ) : null}
        </p>

        {!hasSettings ? (
          <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
            ตอนนี้ยังไม่ได้ตั้งค่าการแจ้งเตือน (หรือปิดไว้ด้วย /stop ในบอท Discord)
            เลือกด้านล่างแล้วกดบันทึก หรือพิมพ์ /notify ในบอทเพื่อเปิด
          </p>
        ) : null}
        {remoteChanged ? (
          <p className="mt-3 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-100">
            มีการเปลี่ยนการตั้งค่าจากที่อื่น (เช่นคำสั่งในบอท Discord) ระหว่างที่คุณแก้อยู่{" "}
            <button
              type="button"
              onClick={() => {
                dirty.current = false;
                window.dispatchEvent(new Event("focus"));
              }}
              className="font-semibold underline underline-offset-2"
            >
              โหลดค่าล่าสุด
            </button>{" "}
            หรือกดบันทึกเพื่อใช้ค่าบนหน้านี้
          </p>
        ) : null}

        <fieldset className="mt-5">
          <legend className="text-sm font-medium">จะให้แจ้งเรื่องอะไร</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {MODES.map((mode) => (
              <label
                key={mode.id}
                className={`cursor-pointer rounded-xl border p-3 text-sm transition ${
                  settings.mode === mode.id
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-zinc-300 dark:border-night-line-strong bg-white dark:bg-night-card text-zinc-700 dark:text-zinc-300 hover:border-emerald-300"
                }`}
              >
                <input
                  type="radio"
                  name="mode"
                  value={mode.id}
                  checked={settings.mode === mode.id}
                  onChange={() => edit({ mode: mode.id })}
                  className="sr-only"
                />
                <span className="block font-medium">{mode.label}</span>
                <span
                  className={`mt-0.5 block text-xs ${
                    settings.mode === mode.id ? "text-white/70" : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {mode.hint}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium">สายที่สนใจ</span>
            <select
              value={settings.field}
              onChange={(event) => edit({ field: event.target.value })}
              className="mt-2 w-full rounded-xl border border-zinc-300 dark:border-night-line-strong bg-white dark:bg-night-card px-3 py-2.5"
            >
              <option value="ทั้งหมด">ทุกสาย</option>
              {fields.map((field) => (
                <option key={field} value={field}>
                  {field}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="font-medium">แจ้งล่วงหน้ากี่วันก่อนปิดรับ</span>
            <div className="mt-2 flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={14}
                value={settings.advance}
                onChange={(event) => edit({ advance: Number(event.target.value) })}
                className="w-full accent-emerald-600 dark:accent-emerald-400"
              />
              <span className="w-14 shrink-0 rounded-lg border border-zinc-200 dark:border-night-line px-2 py-1 text-center">
                {settings.advance} วัน
              </span>
            </div>
          </label>
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-medium">ส่งแจ้งเตือนทางไหน</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                { key: "discordEnabled", label: "Discord (DM)" },
                { key: "lineEnabled", label: lineLink ? "LINE" : "LINE (ยังไม่ได้เชื่อม)" },
              ] as const
            ).map((channel) => (
              <label
                key={channel.key}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
                  settings[channel.key]
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-zinc-300 dark:border-night-line-strong bg-white dark:bg-night-card text-zinc-700 dark:text-zinc-300 hover:border-emerald-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={settings[channel.key]}
                  onChange={(event) => edit({ [channel.key]: event.target.checked })}
                  className="sr-only"
                />
                <span aria-hidden="true">{settings[channel.key] ? "✓" : "○"}</span>
                {channel.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {saving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}
          </button>
          {message ? <p className="text-sm text-zinc-600 dark:text-zinc-300">{message}</p> : null}
        </div>
      </section>

      <section
        id="line"
        className="scroll-mt-6 rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-card p-5 text-sm leading-6 text-zinc-600 dark:text-zinc-300"
      >
        <p className="font-semibold text-zinc-900 dark:text-zinc-100">แจ้งเตือนทาง LINE</p>
        {lineLink ? (
          <>
            <p className="mt-1">
              เชื่อมกับ LINE{" "}
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {lineLink.displayName || "ของคุณ"}
              </span>{" "}
              แล้ว ข้อความจะมาจากบัญชี CampAlert ({LINE_OA_ID}) ตามเงื่อนไขเดียวกับด้านบน
            </p>
            {!lineLink.isFriend ? (
              <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
                ตอนเชื่อมยังไม่ได้เพิ่ม CampAlert เป็นเพื่อน ถ้ายังไม่ได้เพิ่ม ข้อความจะส่งไม่ถึง{" "}
                <a
                  href={LINE_ADD_FRIEND_URL}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="font-semibold underline underline-offset-2"
                >
                  เพิ่มเพื่อน
                </a>
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => void disconnectLine()}
              disabled={lineBusy}
              className="mt-3 rounded-full border border-zinc-300 dark:border-night-line-strong px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300 transition hover:border-red-400 hover:text-red-700 dark:hover:text-red-300 disabled:opacity-50"
            >
              ยกเลิกการเชื่อม LINE
            </button>
          </>
        ) : (
          <>
            <p className="mt-1">
              กดเชื่อมแล้วยืนยันในหน้า LINE ระบบจะชวนเพิ่มบัญชี CampAlert เป็นเพื่อนด้วย
              เพิ่มเพื่อนไว้ถึงจะได้รับข้อความ เราได้แค่ชื่อกับรหัสผู้ใช้ LINE ไม่เห็นแชตหรือรายชื่อเพื่อน{" "}
              <Link href="/privacy" className="text-emerald-700 dark:text-emerald-300 underline underline-offset-2">
                อ่านนโยบายความเป็นส่วนตัว
              </Link>
            </p>
            <button
              type="button"
              onClick={() => void connectLine()}
              disabled={lineBusy}
              className="mt-3 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {lineBusy ? "กำลังไปหน้า LINE…" : "เชื่อม LINE"}
            </button>
          </>
        )}
        {lineMessage ? <p className="mt-2 text-zinc-700 dark:text-zinc-200">{lineMessage}</p> : null}
      </section>

      <section className="rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-card p-5 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        <p className="font-semibold text-zinc-900 dark:text-zinc-100">ค่ายที่มาร์กไว้</p>
        <p className="mt-1">
          กดดาวที่การ์ดค่ายในหน้าแรก ค่ายที่มาร์กจะขึ้นในปฏิทิน (จุดสีเหลือง) และส่งไปบอทเพื่อแจ้งเตือน
          ถ้าอยากดูรายการทั้งหมด <Link href="/" className="text-emerald-700 dark:text-emerald-300 underline underline-offset-2">กลับไปหน้าแรก</Link>
        </p>
      </section>

      <section
        id="delete"
        className="scroll-mt-6 rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-night-card p-5 text-sm leading-6 text-zinc-600 dark:text-zinc-300"
      >
        <p className="font-semibold text-zinc-900 dark:text-zinc-100">ลบบัญชีและข้อมูลทั้งหมด</p>
        <p className="mt-1">
          ลบบัญชี การตั้งค่า ค่ายที่มาร์ก การเชื่อม LINE และบันทึกความยินยอมออกจากระบบทันที
          ถือเป็นการถอนความยินยอม หลังลบจะไม่มีแจ้งเตือนส่งมาอีก ถ้าอยากใช้ใหม่ก็เข้าสู่ระบบใหม่ได้{" "}
          <Link href="/privacy" className="text-emerald-700 dark:text-emerald-300 underline underline-offset-2">
            อ่านเพิ่มเติม
          </Link>
        </p>
        {deleteStep === "idle" ? (
          <button
            type="button"
            onClick={() => setDeleteStep("confirm")}
            className="mt-3 rounded-full border border-red-300 dark:border-red-800 px-4 py-2 text-sm font-semibold text-red-700 dark:text-red-300 transition hover:bg-red-50 dark:hover:bg-red-950"
          >
            ลบบัญชีของฉัน
          </button>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="font-medium text-red-700 dark:text-red-300">ลบถาวร กู้คืนไม่ได้ แน่ใจไหม?</span>
            <button
              type="button"
              onClick={() => void deleteAccount()}
              disabled={deleteStep === "busy"}
              className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
            >
              {deleteStep === "busy" ? "กำลังลบ…" : "ใช่ ลบทั้งหมด"}
            </button>
            <button
              type="button"
              onClick={() => setDeleteStep("idle")}
              disabled={deleteStep === "busy"}
              className="rounded-full border border-zinc-300 dark:border-night-line-strong px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300"
            >
              ไม่ลบ
            </button>
          </div>
        )}
        {deleteError ? <p className="mt-2 text-red-700 dark:text-red-300">{deleteError}</p> : null}
      </section>
    </div>
  );
}

function formatUpdatedAt(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
