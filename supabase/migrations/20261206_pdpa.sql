-- PDPA: บันทึกความยินยอม และเลิกเก็บข้อมูลที่ไม่จำเป็น
-- รันซ้ำได้ ไม่พัง

-- 1) บันทึกว่าใครกดยินยอมนโยบายฉบับไหน เมื่อไร (ใช้พิสูจน์ความยินยอมตาม PDPA มาตรา 19)
--    age_group: '10-19' = อายุ 10 ถึงต่ำกว่า 20 ปี, '20+' = 20 ปีขึ้นไป, 'under10-guardian' = ผู้ปกครองยินยอมแทน
create table if not exists public.consents (
  user_id uuid not null references auth.users(id) on delete cascade,
  policy_version text not null check (char_length(policy_version) between 1 and 20),
  age_group text not null check (age_group in ('under10-guardian', '10-19', '20+')),
  consented_at timestamptz not null default now(),
  primary key (user_id, policy_version)
);

alter table public.consents enable row level security;

drop policy if exists "own consent read" on public.consents;
create policy "own consent read"
  on public.consents for select
  using ((select auth.uid()) = user_id);

-- เพิ่มได้เฉพาะของตัวเอง แก้ย้อนหลังไม่ได้ (ถอนความยินยอม = ลบบัญชี ซึ่งลบแถวนี้ตาม cascade)
drop policy if exists "own consent insert" on public.consents;
create policy "own consent insert"
  on public.consents for insert
  with check ((select auth.uid()) = user_id);

-- 2) ไม่เก็บรูปโปรไฟล์ Discord ในตาราง profiles อีก (เว็บไม่ได้ใช้ บอทไม่ได้ใช้)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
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

revoke execute on function public.handle_new_user() from public, anon, authenticated;

update public.profiles set avatar_url = null where avatar_url is not null;
