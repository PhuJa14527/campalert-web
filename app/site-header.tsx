import Link from "next/link";
import AccountBar from "@/app/account-bar";
import DisplaySettings from "@/app/display-settings";

/** โลโก้: เต็นท์เส้นเดียว สื่อถึงค่ายแบบเรียบที่สุด */
export function CampMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M12 3 2.5 20h19L12 3Zm0 8.5L8.6 20h6.8L12 11.5Z" fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

export default function SiteHeader() {
  return (
    <header className="border-b border-line bg-white dark:border-night-line dark:bg-night-card">
      <div className="relative mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <Link href="/" className="flex items-center gap-2">
          <CampMark className="size-6 text-emerald-700 dark:text-emerald-400" />
          <span className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            CampAlert
          </span>
          <span className="hidden text-xs font-medium text-zinc-500 dark:text-zinc-400 sm:inline">
            ค่ายไหนดี
          </span>
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-3">
          <DisplaySettings />
          <Link
            href="/settings"
            aria-label="ตั้งค่าการแจ้งเตือน"
            className="whitespace-nowrap rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:border-emerald-400 hover:text-emerald-700 sm:px-4 dark:border-night-line-strong dark:bg-night-card dark:text-zinc-300 dark:hover:border-emerald-500 dark:hover:text-emerald-300"
          >
            <span className="sm:hidden">ตั้งค่า</span>
            <span className="hidden sm:inline">ตั้งค่าการแจ้งเตือน</span>
          </Link>
          <AccountBar />
        </div>
      </div>
    </header>
  );
}
