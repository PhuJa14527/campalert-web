import Link from "next/link";
import SiteHeader from "@/app/site-header";

export const metadata = {
  title: "นโยบายความเป็นส่วนตัว · CampAlert",
  description: "CampAlert เก็บข้อมูลอะไร ใช้ทำอะไร และลบได้อย่างไร",
};

const UPDATED = "5 ธันวาคม 2569";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
      <div className="mt-2 space-y-2 text-sm leading-7 text-zinc-700 dark:text-zinc-300">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="flex flex-1 flex-col bg-paper dark:bg-night text-zinc-900 dark:text-zinc-100">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16">
        <section className="pt-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">นโยบายความเป็นส่วนตัว</h1>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">อัปเดตล่าสุด {UPDATED}</p>
          <p className="mt-4 text-sm leading-7 text-zinc-700 dark:text-zinc-300">
            CampAlert (ค่ายไหนดี) เป็นเว็บรวมค่ายที่นักเรียนทำกันเอง ไม่ได้หารายได้จากข้อมูลของคุณ
            หน้านี้บอกว่าเราเก็บอะไร เก็บไว้ที่ไหน และลบได้อย่างไร
            ถ้าแค่เปิดดูค่ายโดยไม่เข้าสู่ระบบ เราไม่ได้เก็บข้อมูลส่วนตัวของคุณเลย
          </p>
        </section>

        <Section title="ข้อมูลที่เราเก็บ">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <span className="font-medium">เมื่อเข้าสู่ระบบด้วย Discord:</span> รหัสผู้ใช้ Discord ชื่อ และรูปโปรไฟล์
              (ไม่ได้ขออีเมล ไม่เห็นข้อความหรือเซิร์ฟเวอร์ของคุณ)
            </li>
            <li>
              <span className="font-medium">การตั้งค่าแจ้งเตือน:</span> โหมด สายค่ายที่สนใจ จำนวนวันแจ้งล่วงหน้า
              และช่องทางที่เปิดไว้ (Discord / LINE)
            </li>
            <li>
              <span className="font-medium">ค่ายที่มาร์กไว้:</span> รหัสค่ายที่คุณกดดาว
            </li>
            <li>
              <span className="font-medium">เมื่อเชื่อม LINE:</span> รหัสผู้ใช้ LINE ชื่อที่แสดงใน LINE
              และสถานะว่าเพิ่มบัญชี CampAlert เป็นเพื่อนแล้วหรือยัง
              (ไม่เห็นแชต รายชื่อเพื่อน อีเมล หรือเบอร์โทร)
            </li>
            <li>
              <span className="font-medium">ในเครื่องของคุณเอง (localStorage):</span> ธีม ขนาดตัวอักษร
              ความคืบหน้าของทัวร์แนะนำ และค่ายที่มาร์กก่อนเข้าสู่ระบบ ข้อมูลส่วนนี้ไม่ได้ส่งมาที่เรา
            </li>
          </ul>
        </Section>

        <Section title="เราใช้ข้อมูลทำอะไร">
          <p>
            ใช้เพื่อส่งแจ้งเตือนค่ายใหม่ ค่ายใกล้ปิดรับสมัคร และค่ายที่คุณมาร์กไว้ ไปที่ Discord (DM) และ LINE
            ตามที่คุณตั้งไว้ และเพื่อให้การตั้งค่ากับค่ายที่มาร์กอยู่กับบัญชี เปลี่ยนเครื่องก็ไม่หาย
          </p>
          <p>เราไม่ขาย ไม่แชร์ และไม่ใช้ข้อมูลของคุณเพื่อโฆษณา</p>
        </Section>

        <Section title="ข้อมูลเก็บไว้ที่ไหน">
          <ul className="list-disc space-y-1 pl-5">
            <li>Supabase เก็บบัญชี การตั้งค่า ค่ายที่มาร์ก และการเชื่อม LINE (เปิดสิทธิ์ให้แต่ละคนเห็นเฉพาะข้อมูลตัวเอง)</li>
            <li>Vercel ให้บริการหน้าเว็บ</li>
            <li>Railway รันบอทที่ส่งแจ้งเตือน และจำว่าค่ายไหนแจ้งไปแล้วเพื่อไม่ส่งซ้ำ</li>
            <li>Discord และ LINE เป็นช่องทางส่งข้อความ ข้อความที่ส่งไปอยู่ภายใต้นโยบายของแต่ละแพลตฟอร์ม</li>
          </ul>
        </Section>

        <Section title="ยกเลิกหรือลบข้อมูล">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              ยกเลิกการเชื่อม LINE: กด &quot;ยกเลิกการเชื่อม LINE&quot; ใน{" "}
              <Link href="/settings#line" className="text-emerald-700 dark:text-emerald-300 underline underline-offset-2">
                หน้าตั้งค่า
              </Link>{" "}
              หรือบล็อกบัญชี CampAlert ใน LINE
            </li>
            <li>ปิดแจ้งเตือนทั้งหมด: พิมพ์ /stop ในบอท Discord หรือปิดทุกช่องทางในหน้าตั้งค่า</li>
            <li>เลิกมาร์กค่าย: กดดาวซ้ำที่การ์ดค่าย</li>
            <li>
              ลบบัญชีและข้อมูลทั้งหมด: แจ้งผู้ดูแลเว็บผ่านเซิร์ฟเวอร์ Discord ที่ใช้บอท CampAlert
              เราจะลบให้ภายใน 30 วัน
            </li>
          </ul>
        </Section>

        <Section title="ข้อมูลค่าย">
          <p>
            ข้อมูลค่ายมาจากหน้าเว็บสาธารณะของ CAMPHUB เป็นของผู้จัดแต่ละราย
            เราเก็บเฉพาะข้อมูลสั้น ๆ พร้อมลิงก์กลับต้นฉบับ ควรตรวจสอบกับผู้จัดก่อนสมัคร
          </p>
        </Section>

        <Section title="การเปลี่ยนแปลง">
          <p>ถ้าเราเปลี่ยนวิธีเก็บหรือใช้ข้อมูล จะอัปเดตหน้านี้และวันที่ด้านบน</p>
        </Section>

        <div className="mt-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-night-line-strong bg-white dark:bg-night-card px-5 py-3 text-sm font-semibold text-zinc-700 dark:text-zinc-300 shadow-sm transition hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
          >
            <span aria-hidden="true">←</span>
            กลับหน้าแรก
          </Link>
        </div>
      </main>
    </div>
  );
}
