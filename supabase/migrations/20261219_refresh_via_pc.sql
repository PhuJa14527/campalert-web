-- ให้แอดมินกดรีเฟรชจากเครื่องไหนก็ได้ แล้วให้คอมที่บ้านเป็นคนดึง CAMPHUB
-- เว็บใส่คำขอไว้ (via = 'pc', phase = 'queued') คอมที่บ้านเช็กทุก 5 นาที (scripts/refresh-watch.mjs)
-- รันซ้ำได้ ไม่พัง

alter table public.refresh_runs add column if not exists via text not null default 'shortcut'
  check (via in ('shortcut', 'pc'));

alter table public.refresh_runs drop constraint if exists refresh_runs_phase_check;
alter table public.refresh_runs add constraint refresh_runs_phase_check
  check (phase in ('queued', 'running', 'list', 'camps', 'done', 'failed'));

-- คอมที่บ้านเช็กคำขอล่าสุดเมื่อไร (แถวเดียว) หน้าแอดมินใช้บอกว่าคอมเปิดอยู่ไหม
create table if not exists public.refresh_watcher (
  id int primary key default 1 check (id = 1),
  seen_at timestamptz not null default now()
);
alter table public.refresh_watcher enable row level security;
