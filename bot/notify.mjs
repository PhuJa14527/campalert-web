import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const CAMPS_FILE = new URL("../data/camps.json", import.meta.url);

// ถ้าตั้ง CAMPS_URL บอทจะอ่านข้อมูลค่ายจาก URL นี้ทุกรอบ (เช่นไฟล์ data/camps.json บน GitHub)
// บอทบน host จะได้ข้อมูลล่าสุดที่คอมเครื่องหลัก push ขึ้นไปทุกวัน โดยไม่ต้อง deploy ใหม่
// ถ้าดึงไม่ได้ จะใช้ไฟล์ในเครื่องแทน
const CAMPS_URL = process.env.CAMPS_URL;

async function fetchRemoteCamps() {
  const res = await fetch(CAMPS_URL, {
    headers: { "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await res.json();
  if (!Array.isArray(raw.camps)) throw new Error("ไม่มีรายการ camps ในไฟล์");
  return raw.camps;
}

export async function loadCamps() {
  if (CAMPS_URL) {
    try {
      return await fetchRemoteCamps();
    } catch (error) {
      console.log(`ดึงข้อมูลค่ายจาก CAMPS_URL ไม่ได้ (${error.message}) ใช้ไฟล์ในเครื่องแทน`);
    }
  }
  const raw = JSON.parse(await readFile(CAMPS_FILE, "utf8"));
  return raw.camps ?? [];
}

export function todayISO() {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date());
}

export function addDaysISO(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// ค่ายที่ปิดรับสมัครอีก advance วันพอดี (ยังไม่ปิด)
export function deadlineCamps(camps, advance, today) {
  const target = addDaysISO(today, advance);
  return camps.filter((camp) => camp.deadline === target);
}

// ค่ายที่ผู้ใช้มาร์กไว้ และจะเริ่มจัดภายใน advance วันข้างหน้า
export function bookmarkCamps(camps, campIds, advance, today) {
  if (!campIds || campIds.length === 0) return [];
  const ids = new Set(campIds);
  const until = addDaysISO(today, advance);
  return camps.filter(
    (camp) =>
      ids.has(camp.id) &&
      camp.startDate &&
      camp.startDate >= today &&
      camp.startDate <= until,
  );
}

// จำนวนวันจากวันนี้ถึงวันเริ่มค่าย
export function daysUntil(startDate, today) {
  const diff = Date.parse(`${startDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(diff / 86400000);
}

// เทียบรายการค่ายกับ snapshot เดิม เพื่อหาค่ายที่เพิ่งเพิ่มเข้ามา
export function newCamps(camps, knownIds) {
  const known = new Set(knownIds);
  return camps.filter((camp) => !known.has(camp.id));
}

export function matchesField(camp, field) {
  return !field || field === "ทั้งหมด" || camp.field === field;
}

export function shouldNotify(settings, camp) {
  if (!matchesField(camp, settings.field)) return false;
  return settings.mode === "both" || settings.mode === "new" || settings.mode === "deadline";
}

export function notificationKey(campId, reason) {
  return `${campId}:${reason}`;
}

const thaiDate = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Bangkok",
});

export function formatDay(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return thaiDate.format(new Date(Date.UTC(year, month - 1, day, 12)));
}

// ป้ายกำกับวันที่ ใช้ให้ตรงกันทั้ง Discord, LINE และเว็บ จะได้ไม่สับสนว่าเป็นวันจัดหรือวันปิดรับสมัคร
export const EVENT_LABEL = "วันจัดค่าย";
export const DEADLINE_LABEL = "วันปิดรับสมัคร";

export function campDates(camp) {
  if (!camp.startDate || !camp.endDate) return "ยังไม่ระบุ";
  return camp.startDate === camp.endDate
    ? formatDay(camp.startDate)
    : `${formatDay(camp.startDate)} - ${formatDay(camp.endDate)}`;
}

// บรรทัดหัวข้อของแต่ละเหตุผลที่แจ้ง
function reasonLine(camp, reason, advance) {
  if (reason === "deadline") {
    return `⏰ **ปิดรับสมัครในอีก ${advance} วัน**`;
  }
  if (reason === "bookmark") {
    return advance <= 0
      ? "⭐ **ค่ายที่คุณมาร์กไว้ เริ่มจัดวันนี้**"
      : `⭐ **ค่ายที่คุณมาร์กไว้ เริ่มจัดอีก ${advance} วัน**`;
  }
  return "🆕 **ค่ายใหม่เพิ่งเปิดรับสมัคร**";
}

// ข้อความแบบตัวอักษรล้วน ใช้ตอน --dry-run
export function messageBody(camp, reason, advance) {
  const lines = [
    `**${camp.title}**`,
    `${camp.type} · ${camp.field}`,
    `📅 ${EVENT_LABEL}: ${campDates(camp)}`,
    `📝 ${DEADLINE_LABEL}: ${camp.deadline ? formatDay(camp.deadline) : "ไม่ระบุ"}`,
    `📍 ${camp.location || "ไม่ระบุสถานที่"}`,
    `ค่าใช้จ่าย ${camp.fee || "ไม่ระบุ"}`,
  ];
  if (reason === "deadline") lines.push(`⏰ ปิดรับสมัครในอีก ${advance} วัน`);
  if (reason === "bookmark") {
    lines.push(
      advance <= 0
        ? "⭐ ค่ายที่คุณมาร์กไว้ เริ่มจัดวันนี้"
        : `⭐ ค่ายที่คุณมาร์กไว้ เริ่มจัดอีก ${advance} วัน`,
    );
  }
  lines.push(`ข้อมูลจาก CAMPHUB: ${camp.sourceUrl}`);
  return lines.join("\n");
}

// ---------- ข้อความแบบ embed (กรอบมีแถบสีเขียว + ปุ่มลิงก์) ----------

// สีเขียวเดียวกับธีมเว็บ (emerald-500)
export const EMBED_COLOR = 0x27935d;

// ถ้าตั้ง SITE_URL (เช่น https://campalert.vercel.app) จะมีปุ่ม "เปิดบนเว็บ" ใต้ข้อความ
const SITE_URL = process.env.SITE_URL;

export function cut(text, max) {
  const value = String(text ?? "");
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

// Discord ไม่ยอมส่งข้อความทั้งก้อนถ้า URL ของปุ่มไม่ถูกต้อง เลยกรองไว้ก่อน
export function validUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

function linkButton(label, emoji, url) {
  const href = validUrl(url);
  return href ? { type: 2, style: 5, label, emoji: { name: emoji }, url: href } : null;
}

// แถวปุ่มลิงก์ (ไม่ใส่ปุ่มที่ไม่มี URL) คืน [] ถ้าไม่มีปุ่มเลย
export function linkRow(buttons) {
  const list = buttons.filter(Boolean);
  return list.length ? [{ type: 1, components: list }] : [];
}

export function siteButton(label = "เปิดบนเว็บ") {
  return SITE_URL ? linkButton(label, "🌐", SITE_URL) : null;
}

export function campEmbed(camp, reason, advance) {
  const lines = [
    reasonLine(camp, reason, advance),
    "",
    `🏷️ ${camp.type} · ${camp.field}`,
    `📅 **${EVENT_LABEL}:** ${campDates(camp)}`,
    `📝 **${DEADLINE_LABEL}:** ${camp.deadline ? formatDay(camp.deadline) : "ไม่ระบุ"}`,
    `📍 ${cut(camp.location || "ไม่ระบุสถานที่", 120)}`,
    `💰 ${cut(camp.fee || "ไม่ระบุค่าใช้จ่าย", 80)}`,
  ];
  return {
    color: EMBED_COLOR,
    title: cut(`🏕️ ${camp.title}`, 256),
    url: validUrl(camp.sourceUrl) ?? undefined,
    description: lines.join("\n"),
    footer: { text: "CampAlert · ข้อมูลจาก CAMPHUB ตรวจสอบกับผู้จัดก่อนสมัคร" },
  };
}

// payload สำหรับ user.send() : embed 1 อัน + ปุ่ม เปิดบนเว็บ / ดูบน CAMPHUB
export function messagePayload(camp, reason, advance) {
  return {
    embeds: [campEmbed(camp, reason, advance)],
    components: linkRow([siteButton(), linkButton("ดูบน CAMPHUB", "🔗", camp.sourceUrl)]),
  };
}

// embed สั้นๆ สำหรับตอบคำสั่ง
export function infoEmbed(title, lines, footer) {
  return {
    color: EMBED_COLOR,
    title: cut(title, 256),
    description: lines.join("\n"),
    ...(footer ? { footer: { text: footer } } : {}),
  };
}

export function botDataDir() {
  return fileURLToPath(new URL("./data/", import.meta.url));
}
