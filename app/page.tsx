import Link from "next/link";
import CampExplorer from "@/app/camp-explorer";
import SiteHeader, { CampMark } from "@/app/site-header";
import { BotInvitePopup } from "@/app/settings/bot-invite";
import {
  campFields,
  campLevels,
  campProvinces,
  campTypes,
  campUniversities,
  camps,
  dataFetchedAt,
  dataSource,
  dataStats,
  organizerCounts,
  organizerKinds,
  priceRanges,
} from "@/lib/camps";

const fetchedLabel = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Bangkok",
}).format(new Date(dataFetchedAt));

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-paper dark:bg-night text-zinc-900 dark:text-zinc-100">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16">
        <section className="pt-12 pb-10 sm:pt-16">
          <h1 className="max-w-2xl text-[2rem] font-bold leading-[1.25] tracking-tight text-zinc-900 sm:text-5xl sm:leading-[1.2] dark:text-zinc-50">
            เจอค่ายที่ใช่ <span className="whitespace-nowrap">ก่อนปิดรับสมัคร</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-zinc-600 sm:text-lg sm:leading-8 dark:text-zinc-300">
            รวมค่ายและกิจกรรมจาก CAMPHUB ที่ยังเปิดรับสมัครไว้ในที่เดียว
            พร้อมวันจัด สถานที่ ค่าใช้จ่าย และกำหนดปิดรับสมัคร
            ตรวจสอบรายละเอียดจากต้นฉบับแล้วสมัครได้ทันที
          </p>
          <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">ยังเปิดรับ</dt>
              <dd className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">{camps.length} ค่าย</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">แหล่งข้อมูล</dt>
              <dd className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">CAMPHUB</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">อัปเดตล่าสุด</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                {fetchedLabel}
              </dd>
            </div>
          </dl>
        </section>

        <CampExplorer
          camps={camps}
          types={campTypes}
          fields={campFields}
          levels={campLevels}
          provinces={campProvinces}
          prices={priceRanges.map(({ id, label }) => ({ id, label }))}
          universities={campUniversities}
          organizerKinds={organizerKinds.map(({ id, label }) => ({ id, label }))}
          organizerCounts={organizerCounts}
          fetchedLabel={fetchedLabel}
          stats={dataStats}
        />

        <section className="mt-14 border-t border-line pt-8 text-sm leading-7 text-zinc-600 dark:border-night-line dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">ข้อมูลนี้มาจากไหน</h2>
          <p className="mt-2 max-w-2xl">
            เว็บนี้ดึงข้อมูลจากหน้าเว็บสาธารณะของ{" "}
            <a
              className="font-medium text-emerald-700 dark:text-emerald-300 underline underline-offset-2 hover:text-emerald-800 dark:hover:text-emerald-200"
              href={dataSource}
              target="_blank"
              rel="noreferrer noopener"
            >
              CAMPHUB
            </a>{" "}
            เฉพาะชื่อค่าย วันจัด สถานที่ ค่าใช้จ่าย วันปิดรับสมัคร และหมวดหมู่
            ไม่ได้คัดลอกบทความหรือรูปภาพมาเก็บไว้ และทุกการ์ดมีลิงก์กลับไปยังต้นฉบับ
            ข้อมูลเป็นของผู้จัดแต่ละราย ควรตรวจสอบรายละเอียดกับต้นฉบับก่อนสมัครเสมอ
          </p>
          <p className="mt-3 max-w-2xl">
            ความสดของข้อมูล: CAMPHUB ไม่มี API สาธารณะให้ดึงแบบวินาทีต่อวินาที
            เราจึงดึงหน้าเว็บใหม่วันละครั้ง แล้วแสดงวันที่ดึงล่าสุดไว้บนหน้านี้
            รายละเอียดที่อาจเปลี่ยนภายหลังให้ยึดหน้าต้นฉบับเป็นหลัก
          </p>
        </section>
      </main>

      <footer className="bg-emerald-900 text-emerald-50 dark:bg-emerald-950">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-lg font-bold text-white">
              <CampMark className="size-5 text-emerald-300" />
              CampAlert
            </p>
            <p className="mt-1 text-sm text-emerald-100/80">
              ค่ายไหนดี · ทำโดยนักเรียน เพื่อน ๆ โรงเรียนเดียวกัน
            </p>
          </div>
          <div className="max-w-md text-sm leading-6 text-emerald-100/80">
            <p>ข้อมูลเป็นของผู้จัดแต่ละราย ควรตรวจสอบรายละเอียดกับต้นฉบับก่อนสมัคร</p>
            <p className="mt-1">
              ดึงข้อมูลวันละครั้งจาก{" "}
              <a
                className="font-medium text-white underline underline-offset-2 hover:text-emerald-200"
                href={dataSource}
                target="_blank"
                rel="noreferrer noopener"
              >
                CAMPHUB
              </a>{" "}
              · มีค่ายที่ยังไม่เปิดรับจะขึ้นเองในรอบถัดไป
            </p>
            <p className="mt-1">
              <Link
                className="font-medium text-white underline underline-offset-2 hover:text-emerald-200"
                href="/privacy"
              >
                นโยบายความเป็นส่วนตัว
              </Link>
            </p>
          </div>
        </div>
      </footer>

      <BotInvitePopup />
    </div>
  );
}
