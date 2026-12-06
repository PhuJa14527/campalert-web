"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import ConsentForm, { Modal } from "@/app/consent-form";
import { consentStatus, deleteMyAccount, rememberConsent, saveConsent } from "@/lib/consent";
import { getSupabase, hasSupabaseConfig, signInWithDiscord, signOut } from "@/lib/supabase";

type Account = { name: string; avatar: string | null };

function readAccount(session: Session | null): Account | null {
  if (!session) return null;
  const meta = session.user.user_metadata ?? {};
  return {
    name: meta.user_name ?? meta.full_name ?? meta.name ?? "ผู้ใช้ Discord",
    avatar: meta.avatar_url ?? null,
  };
}

// กดแล้วต้องเลือกช่วงอายุและติ๊กยินยอมก่อน ถึงจะไปหน้า Discord ได้ (PDPA: ความยินยอมต้องชัดเจน)
export function SignInButton({ label = "เข้าสู่ระบบด้วย Discord" }: { label?: string }) {
  const isDefault = label === "เข้าสู่ระบบด้วย Discord";
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="whitespace-nowrap rounded-full bg-[#5865F2] px-3 py-2 text-xs font-medium text-white hover:bg-[#4752c4] sm:px-4 sm:text-sm"
      >
        {isDefault ? (
          <>
            <span className="sm:hidden">เข้าสู่ระบบ</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          label
        )}
      </button>
      {open ? (
        <Modal label="ยินยอมก่อนเข้าสู่ระบบ">
          <ConsentForm
            agreeLabel="ยินยอมและเข้าสู่ระบบด้วย Discord"
            onAgree={(ageGroup) => {
              rememberConsent(ageGroup);
              signInWithDiscord();
            }}
            onCancel={() => setOpen(false)}
          />
        </Modal>
      ) : null}
    </>
  );
}

// ผู้ใช้ที่ล็อกอินไว้ก่อนมีหน้าขอความยินยอม หรือนโยบายเปลี่ยน ต้องยินยอมใหม่ก่อนใช้ต่อ
function ConsentPrompt({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <Modal label="ขอความยินยอม">
      <ConsentForm
        title="เราอัปเดตนโยบายความเป็นส่วนตัว ขอให้ยืนยันอีกครั้ง"
        agreeLabel="ยินยอมและใช้งานต่อ"
        cancelLabel="ไม่ยินยอม ออกจากระบบ"
        busy={busy}
        onAgree={async (ageGroup) => {
          const supabase = getSupabase();
          if (!supabase) return;
          setBusy(true);
          const ok = await saveConsent(supabase, userId, ageGroup);
          setBusy(false);
          if (ok) onDone();
          else setError("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
        }}
        onCancel={() => void signOut()}
      />
      <div className="mt-4 border-t border-line dark:border-night-line pt-3 text-xs text-zinc-500 dark:text-zinc-400">
        {confirmDelete ? (
          <span className="flex flex-wrap items-center gap-2">
            ลบบัญชีและข้อมูลทั้งหมดถาวร?
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const supabase = getSupabase();
                if (!supabase) return;
                setBusy(true);
                const failed = await deleteMyAccount(supabase);
                if (failed) {
                  setBusy(false);
                  setError(failed);
                  return;
                }
                // โหลดหน้าใหม่ทั้งหน้า ล้างสถานะบัญชีและค่ายที่มาร์กที่ค้างในหน่วยความจำ
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign("/");
              }}
              className="font-semibold text-red-700 dark:text-red-300 underline"
            >
              ใช่ ลบเลย
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="underline">
              ไม่ลบ
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="underline">
            ไม่ยินยอมและอยากลบบัญชีทิ้ง
          </button>
        )}
        {error ? <p className="mt-2 text-red-700 dark:text-red-300">{error}</p> : null}
      </div>
    </Modal>
  );
}

export default function AccountBar() {
  const enabled = hasSupabaseConfig();
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [needsConsent, setNeedsConsent] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;

    // บันทึกความยินยอมที่กดไว้ก่อนไป Discord หรือถามใหม่ถ้ายังไม่เคยยินยอม
    async function checkConsent(session: Session | null) {
      if (!session || !supabase) {
        setNeedsConsent(null);
        return;
      }
      const status = await consentStatus(supabase, session.user.id);
      if (active) setNeedsConsent(status === "missing" ? session.user.id : null);
    }

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAccount(readAccount(data.session));
      setReady(true);
      void checkConsent(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setAccount(readAccount(session));
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void checkConsent(session);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  if (!enabled) return null;

  if (!ready) {
    return <span className="text-xs text-zinc-400 dark:text-zinc-400">กำลังเช็กบัญชี…</span>;
  }

  if (!account) {
    return <SignInButton />;
  }

  return (
    <div className="flex items-center gap-2">
      {needsConsent ? (
        <ConsentPrompt userId={needsConsent} onDone={() => setNeedsConsent(null)} />
      ) : null}
      <Link
        href="/settings"
        className="flex items-center gap-2 rounded-full border border-zinc-200 dark:border-night-line bg-white dark:bg-night-card px-2 py-1.5 text-sm hover:border-zinc-400 dark:hover:border-emerald-500"
      >
        {account.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={account.avatar}
            alt=""
            className="h-6 w-6 rounded-full"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="grid h-6 w-6 place-items-center rounded-full bg-zinc-200 dark:bg-zinc-700 text-xs">
            {account.name.slice(0, 1)}
          </span>
        )}
        <span className="max-w-28 truncate">{account.name}</span>
      </Link>
      <button
        type="button"
        onClick={() => void signOut()}
        className="text-xs text-zinc-500 dark:text-zinc-400 underline hover:text-zinc-800 dark:hover:text-zinc-200"
      >
        ออก
      </button>
    </div>
  );
}
