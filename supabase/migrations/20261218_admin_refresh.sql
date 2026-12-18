-- ปุ่มรีเฟรชของแอดมิน: iPad ดึงหน้า CAMPHUB ผ่านคำสั่งลัด แล้วส่ง HTML มาให้เว็บแยกข้อมูล
-- เก็บแค่รอบรีเฟรชกับข้อมูลที่แยกแล้วของแต่ละหน้า (ไม่เก็บ HTML ทั้งหน้า)
-- ทั้งสองตารางเปิด RLS แต่ไม่มี policy: อ่าน/เขียนได้เฉพาะเซิร์ฟเวอร์ที่ใช้ service_role
-- รันซ้ำได้ ไม่พัง

create table if not exists public.refresh_runs (
  id uuid primary key default gen_random_uuid(),
  -- เก็บแค่ sha256 ของรหัสรอบ รหัสจริงอยู่ในลิงก์ที่ส่งให้คำสั่งลัดเท่านั้น
  token_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  -- list = รอส่งหน้า list, camps = รอส่งหน้าค่าย, done = อัปเดตแล้ว, failed = ไม่อัปเดต
  phase text not null default 'list' check (phase in ('list', 'camps', 'done', 'failed')),
  message text,
  pr_url text,
  camp_count int,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.refresh_pages (
  run_id uuid not null references public.refresh_runs(id) on delete cascade,
  url text not null,
  kind text not null check (kind in ('list', 'camp')),
  ok boolean not null,
  data jsonb,
  received_at timestamptz not null default now(),
  primary key (run_id, url)
);

alter table public.refresh_runs enable row level security;
alter table public.refresh_pages enable row level security;
