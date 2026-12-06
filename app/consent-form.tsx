"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { AgeGroup } from "@/lib/consent";

const AGES: { id: AgeGroup; label: string; hint: string }[] = [
  { id: "10-19", label: "อายุ 10 ถึง 19 ปี", hint: "กดยินยอมเองได้ แต่ควรเล่าให้ผู้ปกครองฟังด้วย" },
  { id: "20+", label: "อายุ 20 ปีขึ้นไป", hint: "" },
  {
    id: "under10-guardian",
    label: "อายุต่ำกว่า 10 ปี",
    hint: "ให้พ่อแม่หรือผู้ปกครองเป็นคนอ่านและกดยินยอมแทน",
  },
];

// ฟอร์มขอความยินยอมแบบชัดเจน: ไม่มีอะไรติ๊กไว้ก่อน กดต่อได้เมื่อเลือกช่วงอายุและติ๊กยินยอมเองเท่านั้น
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
  onAgree: (ageGroup: AgeGroup) => void;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const id = useId();
  const [age, setAge] = useState<AgeGroup | null>(null);
  const [agreed, setAgreed] = useState(false);
  const guardian = age === "under10-guardian";
  const ready = age !== null && agreed && !busy;

  return (
    <div className="text-sm leading-6 text-zinc-700 dark:text-zinc-300">
      <p className="font-semibold text-zinc-900 dark:text-zinc-100">{title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>เราเก็บแค่รหัสผู้ใช้กับชื่อ Discord (และ LINE ถ้าเชื่อม) การตั้งค่า และค่ายที่มาร์กไว้</li>
        <li>ใช้เพื่อส่งแจ้งเตือนค่ายให้คุณเท่านั้น ไม่ขาย ไม่แชร์ ไม่ใช้ทำโฆษณา</li>
        <li>ลบบัญชีและข้อมูลทั้งหมดได้เองทุกเมื่อในหน้าตั้งค่า</li>
      </ul>

      <fieldset className="mt-4">
        <legend className="font-medium text-zinc-900 dark:text-zinc-100">คุณอายุเท่าไร</legend>
        <div className="mt-2 space-y-2">
          {AGES.map((option) => (
            <label
              key={option.id}
              className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 transition ${
                age === option.id
                  ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950"
                  : "border-zinc-300 dark:border-night-line-strong hover:border-emerald-300"
              }`}
            >
              <input
                type="radio"
                name={`${id}-age`}
                checked={age === option.id}
                onChange={() => setAge(option.id)}
                className="mt-1.5 accent-emerald-600"
              />
              <span>
                <span className="block font-medium text-zinc-900 dark:text-zinc-100">{option.label}</span>
                {option.hint ? (
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">{option.hint}</span>
                ) : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-4 flex cursor-pointer items-start gap-2">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          className="mt-1.5 accent-emerald-600"
        />
        <span>
          {guardian ? "ฉันเป็นผู้ปกครอง ได้อ่าน" : "ฉันได้อ่าน"}{" "}
          <Link
            href="/privacy"
            target="_blank"
            className="font-medium text-emerald-700 dark:text-emerald-300 underline underline-offset-2"
          >
            นโยบายความเป็นส่วนตัว
          </Link>{" "}
          แล้ว และยินยอมให้ CampAlert เก็บและใช้ข้อมูล{guardian ? "ของเด็ก" : ""}ตามที่เขียนไว้
        </span>
      </label>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={() => age && onAgree(age)}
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
