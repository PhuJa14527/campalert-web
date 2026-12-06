import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// BOT_DATA_DIR ใช้ชี้ไปที่ volume ของ host (เช่น /data บน Railway) ให้ข้อมูลอยู่รอดตอน deploy ใหม่
// ถ้าไม่ตั้ง ใช้ bot/data/ ในเครื่องเหมือนเดิม
const DATA_DIR = process.env.BOT_DATA_DIR || fileURLToPath(new URL("./data/", import.meta.url));
const SETTINGS_FILE = join(DATA_DIR, "settings.json");
const SNAPSHOT_FILE = join(DATA_DIR, "snapshot.json");

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2) + "\n", "utf8");
}

export async function loadSettings() {
  const settings = await readJson(SETTINGS_FILE, { users: {} });
  // ไฟล์เก่าเคยเก็บชื่อผู้ใช้ Discord ไว้ ไม่จำเป็นต่อการแจ้งเตือน (PDPA: เก็บเท่าที่จำเป็น)
  for (const user of Object.values(settings.users ?? {})) delete user.name;
  return settings;
}

export async function saveSettings(settings) {
  await writeJson(SETTINGS_FILE, settings);
}

export function getUserSettings(settings, userId) {
  return settings.users[userId] ?? null;
}

export async function upsertUser(settings, userId, config) {
  settings.users[userId] = {
    ...settings.users[userId],
    ...config,
    updatedAt: new Date().toISOString(),
  };
  await saveSettings(settings);
  return settings.users[userId];
}

export async function removeUser(settings, userId) {
  delete settings.users[userId];
  await saveSettings(settings);
}

export async function loadSnapshot() {
  return readJson(SNAPSHOT_FILE, { knownIds: null });
}

export async function saveSnapshot(snapshot) {
  await writeJson(SNAPSHOT_FILE, snapshot);
}
