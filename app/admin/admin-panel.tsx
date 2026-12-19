"use client";

import { useEffect, useState } from "react";
import { getSupabase, hasSupabaseConfig, signOut } from "@/lib/supabase";

type Status = "loading" | "anon" | "not-admin" | "admin";

const card =
  "rounded-2xl border border-line bg-white p-5 dark:border-night-line dark:bg-night-card";
const primaryButton =
  "w-full rounded-full bg-emerald-700 px-5 py-3 text-base font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500";

function formatThai(iso: string) {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

async function authHeader() {
  const supabase = getSupabase();
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : null;
}

function EmailSignIn() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase || !email.trim()) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      setBusy(false);
      setError("ตอนนี้ส่งลิงก์ไม่ได้ ลองใหม่อีกครั้ง");
      return;
    }
    // ไม่สร้างบัญชีใหม่จากตรงนี้ บัญชีแอดมินถูกสร้างไว้แล้วโดย /api/admin/login
    await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/admin` },
    });
    setBusy(false);
    setSent(true);
  }

  if (sent) {
    return (
      <div className={card}>
        <p className="font-semibold">เช็กอีเมลได้เลย</p>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
          ถ้าอีเมลนี้เป็นแอดมิน จะได้ลิงก์เข้าสู่ระบบภายในไม่กี่นาที
          เปิดลิงก์ในเครื่องเดียวกับที่ขอ (เช่นใน iPad เครื่องนี้)
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={card}>
      <label htmlFor="admin-email" className="text-sm font-semibold">
        เข้าสู่ระบบแอดมินด้วยอีเมล
      </label>
      <input
        id="admin-email"
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className="mt-2 w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base dark:border-night-line-strong dark:bg-night"
        placeholder="you@example.com"
      />
      <button type="submit" disabled={busy} className={`${primaryButton} mt-4`}>
        {busy ? "กำลังส่ง…" : "ส่งลิงก์เข้าสู่ระบบ"}
      </button>
      {error ? <p className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </form>
  );
}

/** ชื่อคำสั่งลัดใน iPad ต้องตรงกันทุกตัวอักษร */
const SHORTCUT_NAME = "CampAlert Refresh";

type Run = {
  phase: "list" | "camps" | "done" | "failed";
  message: string | null;
  pr_url: string | null;
  created_at: string;
  finished_at: string | null;
};
type Counts = { listPages: number; listOk: number; campPages: number; campOk: number };

function shortcutLink(runUrl: string) {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(runUrl)}`;
}

function RunStatus({ run, counts }: { run: Run; counts: Counts | null }) {
  const running = run.phase === "list" || run.phase === "camps";
  if (running) {
    return (
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        กำลังดึงข้อมูลบน iPad · หน้า list {counts?.listOk ?? 0}/{counts?.listPages ?? 0} · หน้าค่าย{" "}
        {counts?.campOk ?? 0}/{counts?.campPages ?? 0}
        {counts && counts.listPages > 0 && counts.listOk === 0 ? (
          <span className="block text-red-700 dark:text-red-300">
            CAMPHUB ยังไม่ยอมให้ดึง ลองต่อ Wi-Fi บ้านแล้วกดใหม่
          </span>
        ) : null}
      </p>
    );
  }
  return (
    <p
      className={`text-sm leading-6 ${run.phase === "done" ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}
    >
      {run.message}
      {run.finished_at ? (
        <span className="block text-zinc-500 dark:text-zinc-400">เมื่อ {formatThai(run.finished_at)}</span>
      ) : null}
    </p>
  );
}

function RefreshCard({ fetchedAt, campCount }: { fetchedAt: string; campCount: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runUrl, setRunUrl] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);

  // ดูสถานะรอบล่าสุดเป็นระยะ ระหว่างที่คำสั่งลัดใน iPad ทำงานอยู่
  useEffect(() => {
    let active = true;
    async function load() {
      const headers = await authHeader();
      if (!headers) return;
      const res = await fetch("/api/admin/refresh", { headers, cache: "no-store" });
      if (!res.ok || !active) return;
      const body = (await res.json()) as { run: Run | null; counts: Counts | null };
      setRun(body.run);
      setCounts(body.counts);
    }
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    const headers = await authHeader();
    const res = headers ? await fetch("/api/admin/refresh", { method: "POST", headers }) : null;
    const body = res ? ((await res.json().catch(() => ({}))) as { runUrl?: string; error?: string }) : {};
    setBusy(false);
    if (!res?.ok || !body.runUrl) {
      setError(body.error ?? "เริ่มรีเฟรชไม่สำเร็จ ลองใหม่อีกครั้ง");
      return;
    }
    setRunUrl(body.runUrl);
    window.location.href = shortcutLink(body.runUrl);
  }

  const running = run?.phase === "list" || run?.phase === "camps";

  return (
    <div className={card}>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">ข้อมูลบนเว็บตอนนี้</p>
      <p className="mt-1 font-semibold">
        {campCount} ค่าย · อัปเดต {formatThai(fetchedAt)}
      </p>
      <button type="button" disabled={busy} onClick={() => void start()} className={`${primaryButton} mt-5`}>
        {busy ? "กำลังเตรียม…" : running ? "เริ่มรีเฟรชใหม่" : "รีเฟรชข้อมูลตอนนี้"}
      </button>
      <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
        กดแล้ว iPad จะเปิดคำสั่งลัด “{SHORTCUT_NAME}” ให้ดึงหน้า CAMPHUB ใช้เวลาราว 5–10 นาที
        เปิดจอค้างไว้จนขึ้นข้อความว่าเสร็จ
      </p>
      {runUrl ? (
        <a href={shortcutLink(runUrl)} className="mt-3 inline-block text-sm font-semibold text-emerald-700 underline dark:text-emerald-300">
          ถ้าคำสั่งลัดไม่เปิดเอง แตะที่นี่
        </a>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      {run ? (
        <div className="mt-4 border-t border-line pt-3 dark:border-night-line">
          <p className="mb-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">รอบล่าสุด</p>
          <RunStatus run={run} counts={counts} />
        </div>
      ) : null}
    </div>
  );
}

// ทุกช่อง URL ใช้ตัวแปร Shortcut Input ตัวเดียว ไม่ต้องพิมพ์หรือต่อข้อความ
// วิธีเลือก: แตะคำว่า URL สีฟ้าในแอ็คชัน แล้วเลือก Shortcut Input (อินพุตคำสั่งลัด) จากเมนูที่เด้งขึ้นมา
const SETUP_STEPS: { action: string; detail: string }[] = [
  { action: "Repeat (ทำซ้ำ)", detail: "ตั้งเป็น 2 ครั้ง แล้วลากขั้น 2–6 ไปไว้ข้างใน" },
  { action: "Get Contents of URL (รับเนื้อหาของ URL)", detail: "แตะ URL แล้วเลือก Shortcut Input" },
  { action: "Split Text (แยกข้อความ)", detail: "แยกด้วย New Lines (บรรทัดใหม่)" },
  { action: "Repeat with Each (ทำซ้ำกับแต่ละรายการ)", detail: "ลากขั้น 5–6 ไปไว้ข้างใน" },
  { action: "Get Contents of URL", detail: "แตะ URL แล้วเลือก Repeat Item (รายการที่ทำซ้ำ)" },
  {
    action: "Get Contents of URL",
    detail:
      "แตะ URL แล้วเลือก Shortcut Input · แตะลูกศร > เพื่อเปิดตัวเลือก: Method = POST · Request Body = File · แตะ File แล้วเลือก Contents of URL (ผลของขั้น 5)",
  },
  { action: "Get Contents of URL", detail: "(ไว้ใต้ลูปทั้งสอง) แตะ URL แล้วเลือก Shortcut Input" },
  { action: "Show Result (แสดงผลลัพธ์)", detail: "จะขึ้นข้อความว่าอัปเดตสำเร็จหรือติดอะไร" },
];

function ShortcutSetup() {
  return (
    <details className={card}>
      <summary className="cursor-pointer font-semibold">ตั้งคำสั่งลัดใน iPad (ทำครั้งเดียว)</summary>
      <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        เปิดแอป Shortcuts (คำสั่งลัด) → กด + → ตั้งชื่อว่า <b>{SHORTCUT_NAME}</b> ให้ตรงทุกตัวอักษร
        แล้วแตะ ⓘ เปิด Show in Share Sheet (ให้มีตัวแปร Shortcut Input) และตั้ง “If there’s no input” เป็น Continue
        จากนั้นเพิ่มแอ็คชันตามลำดับนี้ ทุกช่อง URL ไม่ต้องพิมพ์อะไร ให้แตะคำว่า URL สีฟ้า แล้วเลือกจากเมนู
      </p>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6">
        {SETUP_STEPS.map((step) => (
          <li key={step.action + step.detail}>
            <b>{step.action}</b> · {step.detail}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        ครั้งแรกที่รัน iPad จะถามว่าให้คำสั่งลัดเชื่อมต่อ camphub.in.th และเว็บนี้ได้ไหม ให้กด “อนุญาตเสมอ”
        ควรต่อ Wi-Fi บ้านหรือเน็ตมือถือ (เน็ตบางที่ เช่น VPN อาจโดน CAMPHUB บล็อก)
      </p>
    </details>
  );
}

export default function AdminPanel({ fetchedAt, campCount }: { fetchedAt: string; campCount: number }) {
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;

    async function check() {
      const headers = await authHeader();
      if (!headers) {
        if (active) setStatus("anon");
        return;
      }
      const res = await fetch("/api/admin/me", { headers, cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { admin?: boolean };
      if (active) setStatus(body.admin ? "admin" : "not-admin");
    }

    void check();
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void check();
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  if (!hasSupabaseConfig()) {
    return <p className="text-sm">เว็บนี้ยังไม่ได้ตั้งค่า Supabase</p>;
  }
  if (status === "loading") {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">กำลังเช็กบัญชี…</p>;
  }
  if (status === "anon") return <EmailSignIn />;
  if (status === "not-admin") {
    return (
      <div className={card}>
        <p className="font-semibold">บัญชีนี้ไม่ใช่แอดมิน</p>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
          ออกจากระบบแล้วเข้าใหม่ด้วยอีเมลแอดมิน
        </p>
        <button type="button" onClick={() => void signOut()} className="mt-3 text-sm underline">
          ออกจากระบบ
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <RefreshCard fetchedAt={fetchedAt} campCount={campCount} />
      <ShortcutSetup />
      <button type="button" onClick={() => void signOut()} className="text-sm text-zinc-500 underline dark:text-zinc-400">
        ออกจากระบบแอดมิน
      </button>
    </div>
  );
}
