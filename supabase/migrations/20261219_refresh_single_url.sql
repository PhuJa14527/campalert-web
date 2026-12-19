-- คำสั่งลัดแบบง่าย: ใช้ลิงก์เดียวทั้งรอบ ไม่ต้องต่อข้อความใน Shortcuts
-- GET ครั้งที่ 1 = หน้า list, ครั้งที่ 2 = หน้าค่าย, ครั้งที่ 3 = จบรอบ
-- POST ไม่ต้องบอก url เว็บจับคู่ตามลำดับรายการที่เพิ่งส่งไป (คำสั่งลัดทำทีละหน้าตามลำดับ)
-- รันซ้ำได้ ไม่พัง

alter table public.refresh_runs add column if not exists gets int not null default 0;
alter table public.refresh_runs add column if not exists urls jsonb;
alter table public.refresh_runs add column if not exists cursor int not null default 0;
