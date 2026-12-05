// อ่าน/เขียนการตั้งค่าจาก Supabase ให้บอทกับเว็บใช้ค่าเดียวกัน
// ใช้ service_role key ฝั่งเซิร์ฟเวอร์เท่านั้น (ไม่ส่งไปเบราว์เซอร์)

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function hasDb() {
  return Boolean(url && key);
}

async function rest(path, init = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

// Supabase ส่งกลับไม่เกิน 1000 แถวต่อครั้ง เลยต้องดึงทีละหน้าจนครบ
const PAGE_SIZE = 1000;

async function restAll(path, order) {
  const out = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const rows =
      (await rest(`${path}&order=${order}&limit=${PAGE_SIZE}&offset=${offset}`)) ?? [];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) return out;
  }
}

// ถ้าส่ง discordId มา จะดึงเฉพาะของคนนั้น (ใช้ตอนผู้ใช้พิมพ์คำสั่ง)
async function loadProfiles(discordId) {
  const filter = discordId
    ? `discord_id=eq.${encodeURIComponent(discordId)}`
    : "discord_id=not.is.null";
  return restAll(`profiles?select=id,discord_id&${filter}`, "id");
}

function userFilter(profiles) {
  return `user_id=in.(${profiles.map((row) => row.id).join(",")})`;
}

async function userIdForDiscord(discordId) {
  const rows = await rest(
    `profiles?discord_id=eq.${encodeURIComponent(discordId)}&select=id`,
  );
  return rows?.[0]?.id ?? null;
}

// อ่านการตั้งค่า ถ้ายังไม่ได้รัน migration ของ LINE (ไม่มีคอลัมน์ discord_enabled / line_enabled)
// จะอ่านแบบเดิมแทน บอทจะได้ไม่หยุดส่ง Discord
async function loadSettingsRows(filter) {
  const base = "notification_settings?select=user_id,mode,field,advance";
  try {
    return await restAll(`${base},discord_enabled,line_enabled${filter}`, "user_id");
  } catch (error) {
    if (!/discord_enabled|line_enabled/.test(error.message)) throw error;
    return restAll(`${base}${filter}`, "user_id");
  }
}

// คืนค่าเป็น { [discordId]: { mode, field, advance, discordEnabled } }
export async function loadDbUsers(discordId) {
  if (!hasDb()) return {};

  const profiles = await loadProfiles(discordId);
  if (discordId && profiles.length === 0) return {};
  const settings = await loadSettingsRows(discordId ? `&${userFilter(profiles)}` : "");

  const discordById = new Map((profiles ?? []).map((row) => [row.id, row.discord_id]));
  const users = {};

  for (const row of settings ?? []) {
    const discordId = discordById.get(row.user_id);
    if (!discordId) continue;
    users[discordId] = {
      mode: row.mode,
      field: row.field,
      advance: row.advance,
      discordEnabled: row.discord_enabled !== false,
      source: "db",
    };
  }

  return users;
}

// คืนค่าเป็น { [discordId]: [campId, ...] } สำหรับค่ายที่ผู้ใช้มาร์กบนเว็บ
export async function loadDbBookmarks(discordId) {
  if (!hasDb()) return {};

  const profiles = await loadProfiles(discordId);
  if (discordId && profiles.length === 0) return {};
  const rows = await restAll(
    `bookmarks?select=user_id,camp_id${discordId ? `&${userFilter(profiles)}` : ""}`,
    "user_id,camp_id",
  );

  const discordById = new Map((profiles ?? []).map((row) => [row.id, row.discord_id]));
  const out = {};

  for (const row of rows ?? []) {
    const discordId = discordById.get(row.user_id);
    if (!discordId) continue;
    (out[discordId] ??= []).push(row.camp_id);
  }

  return out;
}

// คืนค่า true ถ้าเขียนลงฐานข้อมูลได้ (แปลว่าผู้ใช้เคยล็อกอินเว็บ)
export async function saveDbUser(discordId, config) {
  if (!hasDb()) return false;
  const userId = await userIdForDiscord(discordId);
  if (!userId) return false;

  await rest("notification_settings", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      user_id: userId,
      mode: config.mode,
      field: config.field,
      advance: config.advance,
      updated_at: new Date().toISOString(),
    }),
  });

  return true;
}

export async function deleteDbUser(discordId) {
  if (!hasDb()) return false;
  const userId = await userIdForDiscord(discordId);
  if (!userId) return false;

  await rest(`notification_settings?user_id=eq.${userId}`, { method: "DELETE" });
  return true;
}

// ผู้ใช้ที่เชื่อม LINE ไว้ พร้อมการตั้งค่าและค่ายที่มาร์ก
// คืนค่าเป็น [{ userId, lineUserId, isFriend, mode, field, advance, bookmarks }]
export async function loadDbLineUsers() {
  if (!hasDb()) return [];

  let links;
  try {
    links = await restAll("line_links?select=user_id,line_user_id,is_friend", "user_id");
  } catch (error) {
    // ยังไม่ได้รัน migration ของ LINE
    if (/line_links/.test(error.message)) return [];
    throw error;
  }
  if (links.length === 0) return [];

  const filter = `&user_id=in.(${links.map((row) => row.user_id).join(",")})`;
  const [settings, bookmarks] = await Promise.all([
    loadSettingsRows(filter),
    restAll(`bookmarks?select=user_id,camp_id${filter}`, "user_id,camp_id"),
  ]);
  const settingsById = new Map(settings.map((row) => [row.user_id, row]));
  const bookmarksById = new Map();
  for (const row of bookmarks) {
    if (!bookmarksById.has(row.user_id)) bookmarksById.set(row.user_id, []);
    bookmarksById.get(row.user_id).push(row.camp_id);
  }

  const out = [];
  for (const link of links) {
    const config = settingsById.get(link.user_id);
    const campIds = bookmarksById.get(link.user_id) ?? [];
    // ไม่ได้ตั้งค่าและไม่ได้มาร์กค่ายไว้ = ยังไม่ได้ขอให้แจ้งอะไร
    if (!config && campIds.length === 0) continue;
    if (config?.line_enabled === false) continue;
    out.push({
      userId: link.user_id,
      lineUserId: link.line_user_id,
      isFriend: link.is_friend,
      // มีแค่ค่ายที่มาร์ก ไม่ได้ตั้งโหมด: ใช้ค่าเริ่มต้นเดียวกับ Discord
      mode: config?.mode ?? "new",
      field: config?.field ?? "ทั้งหมด",
      advance: config?.advance ?? 3,
      bookmarks: campIds,
    });
  }
  return out;
}

export async function setDbLineFriend(userId, isFriend) {
  if (!hasDb()) return;
  await rest(`line_links?user_id=eq.${userId}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ is_friend: isFriend }),
  });
}
