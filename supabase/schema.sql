-- ตารางสำหรับค่ายไหนดี + CampAlert
-- วิธีใช้: เปิด Supabase → SQL Editor → วางทั้งไฟล์นี้ → Run
-- รันซ้ำได้ ไม่พัง (มี if not exists / drop policy if exists)

-- 1) โปรไฟล์ผู้ใช้ (ผูกกับบัญชีที่ล็อกอินด้วย Discord)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  discord_id text unique,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- สร้างโปรไฟล์อัตโนมัติเมื่อมีคนล็อกอินครั้งแรก
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- ไม่เก็บรูปโปรไฟล์ (PDPA: เก็บเท่าที่จำเป็น) คอลัมน์ avatar_url คงไว้เพื่อไม่ให้ของเดิมพัง
  insert into public.profiles (id, discord_id, display_name)
  values (
    new.id,
    new.raw_user_meta_data->>'provider_id',
    coalesce(
      new.raw_user_meta_data->>'user_name',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name'
    )
  )
  on conflict (id) do update set
    discord_id = excluded.discord_id,
    display_name = excluded.display_name;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- 2) การตั้งค่าการแจ้งเตือน (1 คนมี 1 แถว)
create table if not exists public.notification_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mode text not null default 'both' check (mode in ('new', 'deadline', 'both')),
  field text not null default 'ทั้งหมด',
  advance int not null default 3 check (advance between 1 and 14),
  updated_at timestamptz not null default now()
);

-- 3) ค่ายที่ผู้ใช้กดมาร์กไว้
create table if not exists public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  camp_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, camp_id)
);

-- 4) เปิด RLS ให้แต่ละคนเห็นแค่ข้อมูลตัวเอง
alter table public.profiles enable row level security;
alter table public.notification_settings enable row level security;
alter table public.bookmarks enable row level security;

-- โปรไฟล์: อ่านได้อย่างเดียว ห้ามแก้เอง (กันคนเปลี่ยน discord_id เป็นของคนอื่น)
-- โปรไฟล์ถูกสร้าง/อัปเดตโดย trigger handle_new_user เท่านั้น
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read"
  on public.profiles for select
  using ((select auth.uid()) = id);

drop policy if exists "own profile update" on public.profiles;

drop policy if exists "own settings" on public.notification_settings;
create policy "own settings"
  on public.notification_settings for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own bookmarks" on public.bookmarks;
create policy "own bookmarks"
  on public.bookmarks for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 5) ฟังก์ชัน trigger ไม่ต้องให้ผู้ใช้เรียกผ่าน API
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 6) จำกัดความยาวข้อความ กันข้อมูลขยะ
alter table public.bookmarks
  drop constraint if exists bookmarks_camp_id_len;
alter table public.bookmarks
  add constraint bookmarks_camp_id_len check (char_length(camp_id) between 1 and 200);

alter table public.notification_settings
  drop constraint if exists notification_settings_field_len;
alter table public.notification_settings
  add constraint notification_settings_field_len check (char_length(field) <= 100);

-- 7) แจ้งเตือนผ่าน LINE: ดู supabase/migrations/20261205_line_alerts.sql
-- 8) PDPA (บันทึกความยินยอม, เลิกเก็บรูปโปรไฟล์): ดู supabase/migrations/20261206_pdpa.sql
