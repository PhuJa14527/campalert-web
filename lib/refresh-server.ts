// ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น: รอบรีเฟรชที่ iPad ดึงหน้า CAMPHUB แล้วส่งมาให้เว็บ
//
// คำสั่งลัดใน iPad ใช้ลิงก์เดียวทั้งรอบ /api/refresh/<รหัสรอบ> (ไม่ต้องต่อข้อความใน Shortcuts)
// - GET ครั้งที่ 1 ได้หน้า list ของ CAMPHUB, ครั้งที่ 2 ได้หน้าค่ายที่เจอใน list (บรรทัดละ 1 URL)
// - POST ส่ง HTML ของหน้าที่ดึงมาทีละหน้า ตามลำดับรายการที่เพิ่งได้ไป เว็บแยกข้อมูลเก็บไว้
// - GET ครั้งที่ 3 รวมเป็น data/camps.json แล้ว commit ขึ้น GitHub ให้ Vercel deploy คืนข้อความผลลัพธ์
// (ยังรองรับแบบเดิม /urls, /page?url=, /finish ด้วย)
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { ServerSupabaseConfig } from "@/lib/supabase-server";
import {
  BASE,
  LIST_PAGES,
  campFromPage,
  dataFile,
  parseCampPage,
  parseListing,
  shrankTooMuch,
  sortCamps,
  stillOpen,
  todayISO,
} from "@/scripts/camphub-core.mjs";
import { publishCampsFile } from "@/lib/github-server";

/** รหัสรอบใช้ได้ 2 ชั่วโมง พอสำหรับดึงหลายร้อยหน้าบน iPad */
const RUN_TTL_MS = 2 * 60 * 60 * 1000;

export type RefreshRun = {
  id: string;
  phase: "queued" | "running" | "list" | "camps" | "done" | "failed";
  /** shortcut = iPad ดึงเอง, pc = รอคอมที่บ้านดึง (scripts/refresh-watch.mjs) */
  via: "shortcut" | "pc";
  message: string | null;
  pr_url: string | null;
  camp_count: number | null;
  gets: number;
  urls: string[] | null;
  cursor: number;
  created_at: string;
  finished_at: string | null;
};

type ListItem = { url: string; title: string; slugs: string[] };

export function adminDb(config: ServerSupabaseConfig) {
  return createClient(config.supabaseUrl, config.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
type Db = ReturnType<typeof adminDb>;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createRun(db: Db, userId: string) {
  const token = randomBytes(24).toString("base64url");
  const { data, error } = await db
    .from("refresh_runs")
    .insert({ token_hash: hashToken(token), created_by: userId, via: "shortcut" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id as string, token };
}

/** ขอให้คอมที่บ้านรีเฟรช ถ้ามีคำขอค้างอยู่แล้วใช้อันเดิม (กดหลายครั้งก็รันรอบเดียว) */
export async function queuePcRun(db: Db, userId: string) {
  const { data: existing } = await db
    .from("refresh_runs")
    .select("id")
    .eq("via", "pc")
    .in("phase", ["queued", "running"])
    .limit(1);
  if (existing?.length) return;
  const { error } = await db.from("refresh_runs").insert({
    // ไม่มีใครใช้รหัสนี้ แต่คอลัมน์บังคับให้มี
    token_hash: hashToken(randomBytes(24).toString("base64url")),
    created_by: userId,
    via: "pc",
    phase: "queued",
  });
  if (error) throw new Error(error.message);
}

/** คอมที่บ้านเช็กคำขอล่าสุดเมื่อไร (null = ยังไม่เคยตั้ง) */
export async function watcherSeenAt(db: Db) {
  const { data } = await db.from("refresh_watcher").select("seen_at").eq("id", 1).maybeSingle();
  return (data?.seen_at as string | undefined) ?? null;
}

const RUN_COLUMNS =
  "id, phase, via, message, pr_url, camp_count, gets, urls, cursor, created_at, finished_at";

export async function runByToken(db: Db, token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const { data } = await db
    .from("refresh_runs")
    .select(RUN_COLUMNS)
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  const run = data as RefreshRun | null;
  if (!run) return null;
  if (Date.now() - new Date(run.created_at).getTime() > RUN_TTL_MS) return null;
  return run;
}

export async function latestRun(db: Db) {
  const { data } = await db
    .from("refresh_runs")
    .select(RUN_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data as RefreshRun | null;
}

export async function pageCounts(db: Db, runId: string) {
  const { data } = await db.from("refresh_pages").select("kind, ok").eq("run_id", runId);
  const rows = (data ?? []) as { kind: string; ok: boolean }[];
  const count = (kind: string, ok?: boolean) =>
    rows.filter((row) => row.kind === kind && (ok === undefined || row.ok === ok)).length;
  return {
    listPages: count("list"),
    listOk: count("list", true),
    campPages: count("camp"),
    campOk: count("camp", true),
  };
}

const LIST_URLS = LIST_PAGES.map((path: string) => BASE + path);
const LIST_URL_SET = new Set(LIST_URLS);

async function listItems(db: Db, runId: string) {
  const { data } = await db
    .from("refresh_pages")
    .select("url, data")
    .eq("run_id", runId)
    .eq("kind", "list")
    .eq("ok", true);
  const byUrl = new Map((data ?? []).map((row) => [row.url as string, row.data as ListItem[]]));
  // เรียงตามลำดับหน้า list เหมือนสคริปต์ในคอม ค่ายที่ซ้ำกันใช้อันที่เจอก่อน
  const collect = new Map<string, ListItem>();
  for (const url of LIST_URLS) {
    for (const item of byUrl.get(url) ?? []) {
      if (!collect.has(item.url)) collect.set(item.url, item);
    }
  }
  return collect;
}

/** ครั้งแรกคืนหน้า list ครั้งต่อไปคืนหน้าค่ายที่เจอใน list (บรรทัดละ 1 URL) */
export async function nextUrls(db: Db, run: RefreshRun) {
  if (run.phase === "list") {
    await db.from("refresh_runs").update({ phase: "camps" }).eq("id", run.id);
    return LIST_URLS;
  }
  if (run.phase === "camps") return [...(await listItems(db, run.id)).keys()];
  return [];
}

/**
 * GET ของลิงก์รอบ: ครั้งที่ 1 คืนหน้า list ครั้งที่ 2 คืนหน้าค่าย ครั้งต่อไปจบรอบ
 * จำรายการที่ส่งไปไว้ เพื่อให้ POST ถัดไปจับคู่ HTML กับหน้าได้ตามลำดับ
 */
export async function step(db: Db, run: RefreshRun) {
  const { data } = await db
    .from("refresh_runs")
    .update({ gets: run.gets + 1 })
    .eq("id", run.id)
    .eq("gets", run.gets)
    .select("id");
  // มีคำขอซ้อนกันมา (ไม่ควรเกิดเพราะคำสั่งลัดทำทีละขั้น) ให้ลองใหม่
  if (!data?.length) return { kind: "busy" as const };

  if (run.gets >= 2) return { kind: "finish" as const, result: await finish(db, run) };
  const urls = await nextUrls(db, run);
  await db.from("refresh_runs").update({ urls, cursor: 0 }).eq("id", run.id);
  return { kind: "urls" as const, urls };
}

/** POST ที่ไม่บอก url: ใช้หน้าถัดไปตามลำดับรายการที่ส่งไปล่าสุด */
export async function claimNextUrl(db: Db, run: RefreshRun) {
  const urls = run.urls ?? [];
  if (run.cursor >= urls.length) return null;
  const { data } = await db
    .from("refresh_runs")
    .update({ cursor: run.cursor + 1 })
    .eq("id", run.id)
    .eq("cursor", run.cursor)
    .select("id");
  return data?.length ? urls[run.cursor] : null;
}

// Cloudflare ตอบหน้า "Just a moment..." แทนหน้าจริงเมื่อบล็อก
function blocked(html: string) {
  return html.length < 2000 || /<title>Just a moment|cf-chl-|challenge-platform/i.test(html);
}

export function isCamphubUrl(url: string) {
  return /^https:\/\/www\.camphub\.in\.th\/[a-z0-9\-/]*$/i.test(url);
}

export async function savePage(db: Db, run: RefreshRun, url: string, html: string) {
  const kind = LIST_URL_SET.has(url) ? "list" : "camp";
  let ok = !blocked(html);
  let data: unknown = null;
  if (ok && kind === "list") {
    data = parseListing(html);
    ok = (data as ListItem[]).length > 0;
  } else if (ok) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { facts, ...details } = parseCampPage(html);
    data = details;
  }
  const { error } = await db
    .from("refresh_pages")
    .upsert({ run_id: run.id, url, kind, ok, data, received_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  return ok;
}

async function finishRun(db: Db, run: RefreshRun, fields: Partial<RefreshRun>) {
  await db
    .from("refresh_runs")
    .update({ ...fields, finished_at: new Date().toISOString() })
    .eq("id", run.id);
  // ข้อมูลรายหน้าใช้แค่ระหว่างรอบ ลบทิ้งเมื่อจบ
  await db.from("refresh_pages").delete().eq("run_id", run.id);
}

/** รวมข้อมูลทั้งรอบเป็น camps.json แล้วส่งขึ้น GitHub คืนข้อความให้คำสั่งลัดโชว์ */
export async function finish(db: Db, run: RefreshRun): Promise<{ ok: boolean; message: string }> {
  if (run.phase === "done" || run.phase === "failed") {
    return { ok: run.phase === "done", message: run.message ?? "รอบนี้จบไปแล้ว" };
  }

  const fail = async (message: string) => {
    await finishRun(db, run, { phase: "failed", message });
    return { ok: false, message };
  };

  const counts = await pageCounts(db, run.id);
  if (counts.listOk === 0) {
    return fail(
      counts.listPages === 0
        ? "ไม่ได้รับหน้าจาก CAMPHUB เลย ลองกดรีเฟรชใหม่"
        : "CAMPHUB ไม่ยอมให้ดึงหน้า list (อาจโดน Cloudflare บล็อก) ลองใหม่อีกครั้งผ่าน Wi-Fi บ้าน",
    );
  }

  const collect = await listItems(db, run.id);
  const { data } = await db
    .from("refresh_pages")
    .select("url, data")
    .eq("run_id", run.id)
    .eq("kind", "camp")
    .eq("ok", true);
  const details = new Map((data ?? []).map((row) => [row.url as string, row.data]));

  const today = todayISO();
  const known = new Set<string>();
  const camps = [];
  for (const item of collect.values()) {
    const detail = details.get(item.url);
    if (!detail || !stillOpen(detail, today)) continue;
    const camp = campFromPage(item, detail);
    if (known.has(camp.id)) continue;
    known.add(camp.id);
    camps.push(camp);
  }
  sortCamps(camps);

  try {
    const result = await publishCampsFile(dataFile(camps, collect.size), (previousCount) =>
      shrankTooMuch(previousCount, camps.length),
    );
    if (result.status === "shrank") {
      return fail(
        `รอบนี้ได้ ${camps.length} ค่าย น้อยกว่าเดิม (${result.previousCount}) เกิน 30% จึงไม่เขียนทับ ` +
          `(ได้หน้าค่าย ${counts.campOk}/${collect.size}) ลองใหม่อีกครั้ง`,
      );
    }
    const message =
      result.status === "merged"
        ? `อัปเดต ${camps.length} ค่ายแล้ว เว็บจะขึ้นข้อมูลใหม่ในไม่กี่นาที`
        : `ได้ ${camps.length} ค่าย แต่ merge ไม่ผ่าน PR ยังเปิดรอไว้: ${result.prUrl}`;
    await finishRun(db, run, {
      phase: result.status === "merged" ? "done" : "failed",
      message,
      pr_url: result.prUrl,
      camp_count: camps.length,
    });
    return { ok: result.status === "merged", message };
  } catch (error) {
    console.error("ส่งข้อมูลขึ้น GitHub ไม่สำเร็จ:", error instanceof Error ? error.message : error);
    return fail("ส่งข้อมูลขึ้น GitHub ไม่สำเร็จ (เช็ก GITHUB_TOKEN ใน Vercel)");
  }
}
