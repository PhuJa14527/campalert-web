"use client";

import Link from "next/link";
import { useState } from "react";

// ฟอร์มขอความยินยอมแบบชัดเจน: ไม่มีอะไรติ๊กไว้ก่อน กดต่อได้เมื่อติ๊กยินยอมเองเท่านั้น
export default function ConsentForm({
  title = "ก่อนเข้าสู่ระบบ อ่านตรงนี้แป๊บนึง",
  agreeLabel,
  busy = false,
  onAgree,
  onCancel,
  cancelLabel = "ยกเลิก",
}: {
  title?: string;
  agreeLabel: string;
  busy?: boolean;
  onAgree: () => void;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const [agreed, setAgreed] = useState(false);
  const ready = agreed && !busy;

  return (
    <div className="text-sm leading-6 text-zinc-700 dark:text-zinc-300">
      <p className="font-semibold text-zinc-900 dark:text-zinc-100">{title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>เราเก็บแค่รหัสผู้ใช้กับชื่อ Discord (และ LINE ถ้าเชื่อม) การตั้งค่า และค่ายที่มาร์กไว้</li>
        <li>ใช้เพื่อส่งแจ้งเตือนค่ายให้คุณเท่านั้น ไม่ขาย ไม่แชร์ ไม่ใช้ทำโฆษณา</li>
        <li>ลบบัญชีและข้อมูลทั้งหมดได้เองทุกเมื่อในหน้าตั้งค่า</li>
      </ul>

      <label className="mt-4 flex cursor-pointer items-start gap-2">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          className="mt-1.5 accent-emerald-600"
        />
        <span>
          ฉันได้อ่าน{" "}
          <Link
            href="/privacy"
            target="_blank"
            className="font-medium text-emerald-700 dark:text-emerald-300 underline underline-offset-2"
          >
            นโยบายความเป็นส่วนตัว
          </Link>{" "}
          แล้ว และยินยอมให้ CampAlert เก็บและใช้ข้อมูลตามที่เขียนไว้
        </span>
      </label>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={onAgree}
          className="rounded-full bg-[#5865F2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {agreeLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-zinc-300 dark:border-night-line-strong px-4 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 transition hover:border-zinc-400"
        >
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}

export function Modal({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-zinc-950/60 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-card p-5 text-left shadow-2xl">
        {children}
      </div>
    </div>
  );
}
