-- แจ้งเตือนผ่าน LINE (Official Account CampAlert)
-- รันซ้ำได้ ไม่พัง และไม่แตะข้อมูลเดิม

-- 1) ผูกบัญชีเว็บกับ LINE userId (1 คน ผูกได้ 1 LINE และ 1 LINE ผูกได้ 1 คน)
--    เขียนได้จากฝั่งเซิร์ฟเวอร์เท่านั้น (route /api/line/callback ใช้ service_role)
--    เพราะต้องพิสูจน์ผ่าน LINE Login ก่อนว่าเป็นเจ้าของ LINE นั้นจริง
create table if not exists public.line_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  line_user_id text not null unique check (line_user_id ~ '^U[0-9a-f]{32}$'),
  display_name text check (char_length(display_name) <= 100),
  is_friend boolean not null default false,
  linked_at timestamptz not null default now()
);

alter table public.line_links enable row level security;

-- ผู้ใช้ดูได้และกดยกเลิกการเชื่อมได้ แต่เพิ่ม/แก้เองไม่ได้
drop policy if exists "own line link read" on public.line_links;
create policy "own line link read"
  on public.line_links for select
  using ((select auth.uid()) = user_id);

drop policy if exists "own line link delete" on public.line_links;
create policy "own line link delete"
  on public.line_links for delete
  using ((select auth.uid()) = user_id);

-- 2) เปิด/ปิดแต่ละช่องทาง (ค่าเดิมทุกคน: Discord เปิด, LINE เปิดเมื่อเชื่อมแล้ว)
alter table public.notification_settings
  add column if not exists discord_enabled boolean not null default true,
  add column if not exists line_enabled boolean not null default true;
