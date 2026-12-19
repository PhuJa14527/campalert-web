// คอมที่บ้านเช็กว่าแอดมินกดรีเฟรชจากเว็บไหม ถ้ามีก็รัน scripts/daily-refresh.ps1 ให้ทันที
// Task Scheduler เรียกไฟล์นี้ทุก 5 นาที (ตั้งด้วย scripts/setup-watch-task.ps1)
//
// ต้องมีใน .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (ตัวเดียวกับที่บอทใช้)
// รันเอง: node --env-file-if-exists=.env.local scripts/refresh-watch.mjs

import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("ไม่มี NEXT_PUBLIC_SUPABASE_URL หรือ SUPABASE_SERVICE_ROLE_KEY ใน .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

// บอกหน้าแอดมินว่าคอมเครื่องนี้เปิดอยู่
await db.from("refresh_watcher").upsert({ id: 1, seen_at: new Date().toISOString() });

const { data: queued } = await db
  .from("refresh_runs")
  .select("id")
  .eq("via", "pc")
  .eq("phase", "queued")
  .order("created_at", { ascending: true });
if (!queued?.length) process.exit(0);

// รับงานไว้ก่อน กันรันซ้อนถ้ามีอีกรอบมาพร้อมกัน (กดหลายครั้งก็รันรอบเดียว)
const ids = queued.map((row) => row.id);
const { data: claimed } = await db
  .from("refresh_runs")
  .update({ phase: "running" })
  .in("id", ids)
  .eq("phase", "queued")
  .select("id");
if (!claimed?.length) process.exit(0);
const claimedIds = claimed.map((row) => row.id);

console.log("แอดมินขอรีเฟรช เริ่มรัน daily-refresh.ps1");
const result = spawnSync(
  "powershell.exe",
  ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts\\daily-refresh.ps1"],
  { stdio: "inherit", timeout: 60 * 60 * 1000 },
);

// ใช้บรรทัดท้าย ๆ ของ log เป็นข้อความผลลัพธ์ที่หน้าแอดมิน
let lastLine = "";
try {
  const log = (await readFile("logs/refresh.log", "utf8")).trim().split(/\r?\n/);
  lastLine = log.filter((line) => line.startsWith("[")).at(-1) ?? "";
} catch {
  lastLine = "";
}
const ok = result.status === 0;
const message = ok
  ? `คอมที่บ้านรีเฟรชเสร็จแล้ว ${lastLine}`.trim()
  : `คอมที่บ้านรีเฟรชไม่สำเร็จ (exit ${result.status ?? "timeout"}) ${lastLine}`.trim();

await db
  .from("refresh_runs")
  .update({ phase: ok ? "done" : "failed", message, finished_at: new Date().toISOString() })
  .in("id", claimedIds);
console.log(message);
process.exit(ok ? 0 : 1);
