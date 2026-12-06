// ส่งแจ้งเตือนเข้า LINE ผ่าน Messaging API ของ LINE Official Account (push message)
// แพ็กเกจฟรีส่งได้ 300 ข้อความต่อเดือน นับ 1 ต่อผู้รับ 1 คนต่อการ push 1 ครั้ง
// เลยรวมค่ายทั้งหมดของคนหนึ่งในรอบนั้นเป็นการ์ดเลื่อนข้าง (carousel) แล้ว push ครั้งเดียว

import { DEADLINE_LABEL, EMBED_COLOR, EVENT_LABEL, campDates, cut, formatDay, validUrl } from "./notify.mjs";

const API = "https://api.line.me/v2/bot";
const TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const SITE_URL = process.env.SITE_URL;

// สีเขียวเดียวกับ embed ใน Discord
const GREEN = `#${EMBED_COLOR.toString(16).padStart(6, "0")}`;
const MAX_BUBBLES = 12; // ต่อ carousel
const MAX_MESSAGES = 5; // ต่อการ push 1 ครั้ง

export function hasLine() {
  return Boolean(TOKEN);
}

export class LineQuotaError extends Error {}

async function lineApi(path, init = {}) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
}

// true = เป็นเพื่อนกับ OA, false = ยังไม่เพิ่มหรือบล็อกไว้, null = เช็คไม่ได้
export async function lineFriendStatus(lineUserId) {
  const res = await lineApi(`/profile/${encodeURIComponent(lineUserId)}`);
  if (res.ok) return true;
  if (res.status === 404) return false;
  return null;
}

function reasonText(reason, advance) {
  if (reason === "deadline") return `⏰ ปิดรับสมัครในอีก ${advance} วัน`;
  if (reason === "bookmark") {
    return advance <= 0 ? "⭐ ค่ายที่คุณมาร์กไว้ เริ่มจัดวันนี้" : `⭐ ค่ายที่คุณมาร์กไว้ เริ่มจัดอีก ${advance} วัน`;
  }
  return "🆕 ค่ายใหม่เพิ่งเปิดรับสมัคร";
}

function row(icon, value, label) {
  return {
    type: "box",
    layout: "baseline",
    spacing: "sm",
    contents: [
      { type: "text", text: icon, size: "sm", flex: 0 },
      label
        ? {
            type: "text",
            size: "sm",
            wrap: true,
            flex: 1,
            contents: [
              { type: "span", text: `${label}: `, weight: "bold", color: "#27272a" },
              { type: "span", text: value, color: "#52525b" },
            ],
          }
        : { type: "text", text: value, size: "sm", color: "#52525b", wrap: true, flex: 1 },
    ],
  };
}

function uriButton(label, url, primary) {
  const uri = validUrl(url);
  if (!uri || uri.length > 1000) return null;
  return {
    type: "button",
    style: primary ? "primary" : "link",
    color: primary ? GREEN : undefined,
    height: "sm",
    action: { type: "uri", label, uri },
  };
}

// การ์ด 1 ค่าย: หัวเขียว + รายละเอียด + ปุ่มลิงก์
export function campBubble(camp, reason, advance) {
  const rows = [
    row("🏷️", cut(`${camp.type} · ${camp.field}`, 80)),
    row("📅", campDates(camp), EVENT_LABEL),
    row("📝", camp.deadline ? formatDay(camp.deadline) : "ไม่ระบุ", DEADLINE_LABEL),
    row("📍", cut(camp.location || "ไม่ระบุสถานที่", 120)),
    row("💰", cut(camp.fee || "ไม่ระบุค่าใช้จ่าย", 80)),
  ];

  const buttons = [
    uriButton("ดูบน CAMPHUB", camp.sourceUrl, true),
    SITE_URL ? uriButton("เปิดบนเว็บ CampAlert", SITE_URL, false) : null,
  ].filter(Boolean);

  return {
    type: "bubble",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: GREEN,
      paddingAll: "12px",
      contents: [
        { type: "text", text: reasonText(reason, advance), color: "#ffffff", weight: "bold", size: "sm", wrap: true },
      ],
    },
    body: {
      type: "box",
      layout: "vertical",
      spacing: "sm",
      contents: [
        { type: "text", text: cut(`🏕️ ${camp.title}`, 200), weight: "bold", size: "md", wrap: true, maxLines: 4 },
        { type: "separator", margin: "md" },
        { type: "box", layout: "vertical", spacing: "xs", margin: "md", contents: rows },
        {
          type: "text",
          text: "ข้อมูลจาก CAMPHUB ตรวจสอบกับผู้จัดก่อนสมัคร",
          size: "xxs",
          color: "#a1a1aa",
          wrap: true,
          margin: "md",
        },
      ],
    },
    ...(buttons.length
      ? { footer: { type: "box", layout: "vertical", spacing: "xs", contents: buttons } }
      : {}),
  };
}

// แปลงรายการค่ายเป็นข้อความ Flex (แบ่งเป็นชุดละไม่เกิน 12 การ์ด)
export function flexMessages(items) {
  const bubbles = items.map((item) => campBubble(item.camp, item.reason, item.advance));
  const messages = [];
  for (let i = 0; i < bubbles.length; i += MAX_BUBBLES) {
    const chunk = bubbles.slice(i, i + MAX_BUBBLES);
    const count = items.length;
    const altText =
      count === 1
        ? cut(`CampAlert: ${items[0].camp.title}`, 400)
        : `CampAlert: ${count} ค่ายที่น่าสนใจ`;
    messages.push({
      type: "flex",
      altText,
      contents: chunk.length === 1 ? chunk[0] : { type: "carousel", contents: chunk },
    });
  }
  return messages;
}

// ส่งให้ผู้ใช้ 1 คน คืนจำนวนรายการที่ส่งสำเร็จ (ส่งเป็นชุด ชุดไหนพังจะหยุดตรงนั้น)
export async function pushCamps(lineUserId, items) {
  const messages = flexMessages(items);
  for (let i = 0; i < messages.length; i += MAX_MESSAGES) {
    const res = await lineApi("/message/push", {
      method: "POST",
      body: JSON.stringify({ to: lineUserId, messages: messages.slice(i, i + MAX_MESSAGES) }),
    });
    if (res.status === 429) {
      throw new LineQuotaError(`LINE ตอบ 429 (โควต้าเดือนนี้หมดหรือส่งถี่เกินไป): ${(await res.text()).slice(0, 200)}`);
    }
    if (!res.ok) throw new Error(`LINE ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}
