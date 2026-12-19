import SiteHeader from "@/app/site-header";
import AdminPanel from "@/app/admin/admin-panel";
import { dataFetchedAt, camps } from "@/lib/camps";

export const metadata = {
  title: "แอดมิน · CampAlert",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="flex flex-1 flex-col bg-paper dark:bg-night text-zinc-900 dark:text-zinc-100">
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-5 pb-16">
        <section className="pt-10 pb-6">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">แอดมิน</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
            รีเฟรชข้อมูลค่ายจาก CAMPHUB ได้จากทุกเครื่องที่เข้าสู่ระบบแอดมิน
          </p>
        </section>
        <AdminPanel fetchedAt={dataFetchedAt} campCount={camps.length} />
      </main>
    </div>
  );
}
