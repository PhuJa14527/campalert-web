import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { spawn } from "node:child_process";
import {
  bookmarkCamps,
  daysUntil,
  deadlineCamps,
  infoEmbed,
  linkRow,
  loadCamps,
  matchesField,
  messageBody,
  messagePayload,
  newCamps,
  notificationKey,
  siteButton,
  todayISO,
} from "./notify.mjs";
import {
  deleteDbUser,
  hasDb,
  loadDbBookmarks,
  loadDbLineUsers,
  loadDbUsers,
  saveDbUser,
  setDbLineFriend,
} from "./db.mjs";
import { LineQuotaError, flexMessages, hasLine, lineFriendStatus, pushCamps } from "./line.mjs";
import {
  getUserSettings,
  loadSettings,
  loadSnapshot,
  removeUser,
  saveSettings,
  saveSnapshot,
  upsertUser,
} from "./store.mjs";

const CHECK_EVERY_MS = 30 * 60 * 1000;
const REFRESH_HOURS = Number(process.env.REFRESH_HOURS ?? 24);
const DRY_RUN = process.argv.includes("--dry-run");

const modeLabel = { new: "ค่ายใหม่", deadline: "ใกล้ปิดรับสมัคร", both: "ค่ายใหม่ + ใกล้ปิดรับสมัคร" };

function summaryLines(settings) {
  const lines = [
    `🔔 โหมด: ${modeLabel[settings.mode] ?? settings.mode}`,
    `🏷️ สายที่สนใจ: ${settings.field ?? "ทั้งหมด"}`,
    `⏰ แจ้งล่วงหน้า: ${settings.advance ?? 3} วัน ก่อนปิดรับ`,
  ];
  if (settings.bookmarks?.length) {
    lines.push(`⭐ ค่ายที่มาร์กไว้: ${settings.bookmarks.length} ค่าย (จะเตือนก่อนถึงวันจัดด้วย)`);
  }
  return lines;
}

// ปุ่ม "ตั้งค่าบนเว็บ" ใต้ข้อความตอบคำสั่ง (มีเฉพาะเมื่อตั้ง SITE_URL)
const siteRow = () => linkRow([siteButton("ตั้งค่าบนเว็บ")]);

// แจ้งผู้ใช้ที่ตั้งผ่านบอทอย่างเดียวว่าเก็บอะไร และลบได้อย่างไร (PDPA)
function privacyNote() {
  const site = process.env.SITE_URL?.replace(/\/$/, "");
  const policy = site ? ` อ่านนโยบาย: ${site}/privacy` : "";
  return `เก็บแค่รหัส Discord กับการตั้งค่านี้ เพื่อส่งแจ้งเตือน · /stop เพื่อลบ${policy}`;
}

async function refreshData() {
  if (REFRESH_HOURS <= 0) return;
  await new Promise((resolve) => {
    const child = spawn(process.execPath, ["scripts/fetch-camphub.mjs"], {
      stdio: "ignore",
    });
    child.on("exit", resolve);
    child.on("error", resolve);
  });
}

// รวมค่ายที่จะต้องแจ้งให้ผู้ใช้คนหนึ่ง ณ รอบนี้
function pendingFor(settings, camps, newbieIds, today) {
  const sent = settings.sent ?? {};
  const pending = [];

  if (settings.mode === "new" || settings.mode === "both") {
    for (const camp of camps) {
      if (!newbieIds.has(camp.id)) continue;
      if (!matchesField(camp, settings.field)) continue;
      const key = notificationKey(camp.id, "new");
      if (sent[key]) continue;
      pending.push({ camp, reason: "new", advance: 0, key });
    }
  }

  if (settings.mode === "deadline" || settings.mode === "both") {
    const advance = settings.advance ?? 3;
    for (const camp of deadlineCamps(camps, advance, today)) {
      if (!matchesField(camp, settings.field)) continue;
      const key = notificationKey(camp.id, "deadline");
      if (sent[key]) continue;
      pending.push({ camp, reason: "deadline", advance, key });
    }
  }

  // ค่ายที่มาร์กไว้บนเว็บ แจ้งเตือนแม้จะไม่ได้อยู่ในสายที่เลือก
  const advance = settings.advance ?? 3;
  for (const camp of bookmarkCamps(camps, settings.bookmarks, advance, today)) {
    const key = notificationKey(camp.id, "bookmark");
    if (sent[key]) continue;
    pending.push({ camp, reason: "bookmark", advance: daysUntil(camp.startDate, today), key });
  }

  return pending;
}

function pruneSent(sent, camps) {
  const ids = new Set(camps.map((camp) => camp.id));
  const next = {};
  for (const [key, value] of Object.entries(sent ?? {})) {
    if (ids.has(key.split(":")[0])) next[key] = value;
  }
  return next;
}

let client = null;

async function runNotifications() {
  const camps = await loadCamps();
  const snapshot = await loadSnapshot();
  const firstRun = !Array.isArray(snapshot.knownIds);
  const newbieIds = new Set(newCamps(camps, snapshot.knownIds ?? []).map((camp) => camp.id));

  await saveSnapshot({ knownIds: camps.map((camp) => camp.id), updatedAt: new Date().toISOString() });

  if (firstRun) {
    console.log(`รอบแรก: จำค่าย ${camps.length} รายการไว้เป็นฐาน ไม่แจ้งย้อนหลัง`);
    return;
  }

  const settings = await loadSettings();
  const users = await usersWithDb(settings);
  const today = todayISO();

  for (const [userId, user] of Object.entries(users)) {
    // ปิดช่องทาง Discord ไว้ในหน้าตั้งค่าบนเว็บ
    if (user.discordEnabled === false) continue;
    const pending = pendingFor(user, camps, newbieIds, today);
    if (pending.length === 0) continue;

    for (const item of pending) {
      const payload = messagePayload(item.camp, item.reason, item.advance);
      try {
        const discordUser = await client.users.fetch(userId);
        await discordUser.send(payload);
        user.sent = { ...(user.sent ?? {}), [item.key]: new Date().toISOString() };
        console.log(`แจ้ง ${userId}: ${item.camp.title} (${item.reason})`);
      } catch (error) {
        console.log(`ส่ง DM ให้ ${userId} ไม่ได้: ${error.message}`);
      }
    }

    user.sent = pruneSent(user.sent, camps);
    // เก็บสถานะ "แจ้งไปแล้ว" ไว้ในเครื่อง ส่วนค่าตั้งอ่านจากฐานข้อมูลทุกครั้ง
    settings.users[userId] = { ...(settings.users[userId] ?? {}), sent: user.sent };
    await saveSettings(settings);
  }

  await runLineNotifications(camps, newbieIds, today, settings).catch((error) =>
    console.log("ส่ง LINE รอบนี้ไม่สำเร็จ:", error.message),
  );
}

// LINE: เงื่อนไขเดียวกับ Discord แต่รวมทุกค่ายของคนหนึ่งเป็นข้อความเดียว (ประหยัดโควต้า)
// สถานะ "แจ้งไปแล้ว" เก็บแยกจาก Discord ที่ settings.line[user id ของเว็บ]
async function runLineNotifications(camps, newbieIds, today, settings) {
  if (!hasLine()) return;
  const lineUsers = await loadDbLineUsers();
  settings.line ??= {};
  // ลบสถานะของคนที่เลิกเชื่อม LINE / ปิด LINE / ลบบัญชีไปแล้ว ไม่เก็บไว้เกินจำเป็น
  const activeLine = new Set(lineUsers.map((user) => user.userId));
  for (const userId of Object.keys(settings.line)) {
    if (!activeLine.has(userId)) delete settings.line[userId];
  }
  console.log(`LINE: ตรวจ ${lineUsers.length} คนที่เชื่อม LINE และเปิดช่องทางไว้`);

  for (const user of lineUsers) {
    const state = settings.line[user.userId] ?? {};
    // ค่ายใหม่นับว่า "ใหม่" แค่รอบเดียว ถ้ารอบนั้นส่ง LINE ไม่สำเร็จ จำไว้ส่งรอบหน้า (retryNew)
    const newIds = new Set([...newbieIds, ...(state.retryNew ?? [])]);
    const pending = pendingFor({ ...user, sent: state.sent }, camps, newIds, today);
    const failed = async () => {
      const retryNew = pending.filter((item) => item.reason === "new").map((item) => item.camp.id);
      settings.line[user.userId] = { ...state, retryNew };
      await saveSettings(settings);
    };
    if (pending.length === 0) continue;

    // ยังไม่เป็นเพื่อนกับ OA = ส่งไม่ถึง เช็คก่อนจะได้ไม่เปลืองโควต้า และอัปเดตสถานะให้หน้าเว็บ
    const friend = await lineFriendStatus(user.lineUserId).catch(() => null);
    if (friend !== null && friend !== user.isFriend) {
      await setDbLineFriend(user.userId, friend).catch(() => {});
    }
    if (friend === false) {
      console.log(`ข้าม LINE ${user.userId}: ยังไม่ได้เพิ่ม CampAlert เป็นเพื่อน`);
      await failed();
      continue;
    }

    try {
      await pushCamps(user.lineUserId, pending);
    } catch (error) {
      console.log(`ส่ง LINE ให้ ${user.userId} ไม่ได้: ${error.message}`);
      await failed();
      if (error instanceof LineQuotaError) return;
      continue;
    }

    const now = new Date().toISOString();
    const sent = { ...(state.sent ?? {}) };
    for (const item of pending) sent[item.key] = now;
    settings.line[user.userId] = { sent: pruneSent(sent, camps) };
    await saveSettings(settings);
    console.log(`แจ้ง LINE ${user.userId}: ${pending.length} ค่าย`);
  }
}

// รวมการตั้งค่าจากฐานข้อมูล (ตั้งบนเว็บ) ทับค่าที่ตั้งผ่านคำสั่ง Discord
async function usersWithDb(settings) {
  let dbOk = hasDb();
  const [dbUsers, dbBookmarks] = await Promise.all([
    loadDbUsers().catch((error) => {
      dbOk = false;
      console.log("อ่านการตั้งค่าจากฐานข้อมูลไม่ได้ ใช้ค่าในเครื่องแทน:", error.message);
      return {};
    }),
    loadDbBookmarks().catch(() => {
      dbOk = false;
      return {};
    }),
  ]);

  // แถวในเครื่องที่มีแค่ "แจ้งไปแล้ว" ของผู้ใช้เว็บ (ไม่มี mode = ไม่ได้ตั้งผ่าน /notify)
  // ถ้าผู้ใช้ลบบัญชีหรือเลิกตั้งค่าไปแล้ว ลบทิ้งด้วย ไม่เก็บรหัส Discord ไว้เกินจำเป็น
  if (dbOk) {
    let pruned = false;
    for (const [discordId, user] of Object.entries(settings.users)) {
      if (user.mode || dbUsers[discordId] || dbBookmarks[discordId]?.length) continue;
      delete settings.users[discordId];
      pruned = true;
    }
    if (pruned) await saveSettings(settings);
  }

  const users = { ...settings.users };

  for (const [discordId, config] of Object.entries(dbUsers)) {
    users[discordId] = {
      ...(users[discordId] ?? {}),
      ...config,
      sent: users[discordId]?.sent ?? {},
    };
  }

  // มีค่ายที่มาร์กอย่างเดียวก็แจ้งได้ ไม่ต้องตั้งค่าโหมดก่อน
  for (const [discordId, campIds] of Object.entries(dbBookmarks)) {
    if (campIds.length === 0) continue;
    users[discordId] = {
      ...(users[discordId] ?? { mode: "new", field: "ทั้งหมด", advance: 3 }),
      bookmarks: campIds,
      sent: users[discordId]?.sent ?? {},
    };
  }

  return users;
}

async function startScheduler() {
  await runNotifications().catch((error) => console.log("ตรวจรอบแรกไม่สำเร็จ:", error.message));
  setInterval(() => {
    runNotifications().catch((error) => console.log("ตรวจรอบถัดไปไม่สำเร็จ:", error.message));
  }, CHECK_EVERY_MS).unref();

  if (REFRESH_HOURS > 0) {
    setInterval(() => {
      refreshData().catch(() => {});
    }, REFRESH_HOURS * 60 * 60 * 1000).unref();
  }
}

async function handleCommand(interaction) {
  // Discord ให้เวลาตอบแค่ 3 วินาที แต่คำสั่งต้องอ่าน Supabase / ไฟล์ค่ายก่อน
  // เลยรับคำสั่งไว้ก่อน (ขึ้น "กำลังคิด...") แล้วค่อยส่งผลตามด้วย editReply
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const settings = await loadSettings();

  if (interaction.commandName === "notify") {
    const mode = interaction.options.getString("mode", true);
    const field = interaction.options.getString("field") ?? "ทั้งหมด";
    const advance = interaction.options.getInteger("advance") ?? 3;

    // ถ้าผู้ใช้เคยล็อกอินเว็บไว้ เก็บลงฐานข้อมูลเพื่อให้เว็บเห็นค่าเดียวกัน
    const savedToDb = await saveDbUser(interaction.user.id, { mode, field, advance }).catch(
      () => false,
    );

    const user = savedToDb
      ? { mode, field, advance }
      : await upsertUser(settings, interaction.user.id, {
          mode,
          field,
          advance,
          sent: settings.users[interaction.user.id]?.sent ?? {},
        });

    let dmNote = "📨 ส่งตัวอย่างการแจ้งเตือนไปใน DM แล้ว";
    try {
      // ตัวอย่างจากค่ายจริงที่ตรงกับสายที่เลือก ให้เห็นว่าการแจ้งเตือนหน้าตาแบบไหน
      const camps = await loadCamps().catch(() => []);
      const sample =
        camps.find((camp) => camp.deadline && matchesField(camp, field)) ?? camps[0];
      const embeds = [
        infoEmbed("✅ ตั้งค่าการแจ้งเตือน CampAlert แล้ว", [
          ...summaryLines(user),
          "",
          sample ? "👇 การแจ้งเตือนจะหน้าตาแบบนี้" : "บอทจะส่งการแจ้งเตือนมาใน DM นี้",
        ]),
      ];
      const sampleReason = mode === "deadline" ? "deadline" : "new";
      const sampleMessage = sample ? messagePayload(sample, sampleReason, advance) : null;
      if (sampleMessage) embeds.push(...sampleMessage.embeds);
      await interaction.user.send({ embeds, components: sampleMessage?.components ?? [] });
    } catch {
      dmNote =
        "⚠️ ส่ง DM ไม่ได้ ลองเปิด Privacy Settings → Direct Messages ของเซิร์ฟเวอร์นี้ให้อนุญาต";
    }

    await interaction.editReply({
      embeds: [
        infoEmbed(
          "✅ ตั้งค่าแล้ว",
          [...summaryLines(user), "", dmNote],
          savedToDb
            ? "บันทึกในบัญชีเว็บแล้ว ดูได้ที่หน้า ตั้งค่าการแจ้งเตือน"
            : privacyNote(),
        ),
      ],
      components: siteRow(),
    });
    return;
  }

  if (interaction.commandName === "settings") {
    const [dbUsers, dbBookmarks] = await Promise.all([
      loadDbUsers(interaction.user.id).catch(() => ({})),
      loadDbBookmarks(interaction.user.id).catch(() => ({})),
    ]);
    const bookmarks = dbBookmarks[interaction.user.id] ?? [];
    const base = dbUsers[interaction.user.id] ?? getUserSettings(settings, interaction.user.id);
    const user = base ? { ...base, bookmarks } : null;
    await interaction.editReply({
      embeds: [
        user
          ? infoEmbed("⚙️ การตั้งค่าของคุณ", summaryLines(user), "เปลี่ยนได้ด้วย /notify")
          : infoEmbed("⚙️ ยังไม่ได้ตั้งค่า", ["พิมพ์ /notify เพื่อเลือกว่าจะให้แจ้งเรื่องอะไร"]),
      ],
      components: siteRow(),
    });
    return;
  }

  if (interaction.commandName === "stop") {
    // ลบค่าที่ตั้งบนเว็บด้วย จะได้ไม่มี DM ตามมาอีก
    const savedToDb = await deleteDbUser(interaction.user.id).catch(() => false);
    await removeUser(settings, interaction.user.id);
    await interaction.editReply({
      embeds: [
        infoEmbed(
          "🔕 ปิดการแจ้งเตือนทั้งหมดแล้ว",
          ["พิมพ์ /notify เมื่ออยากเปิดอีกครั้ง"],
          savedToDb ? "ลบการตั้งค่าที่ผูกกับบัญชีเว็บแล้ว" : undefined,
        ),
      ],
    });
  }
}

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN;

  if (DRY_RUN) {
    const camps = await loadCamps();
    const today = todayISO();
    console.log(`ทดลองโหมดไม่ส่งจริง · ค่าย ${camps.length} รายการ · วันนี้ ${today}`);
    for (const camp of deadlineCamps(camps, 7, today)) {
      console.log("\n--- ใกล้ปิดรับ (7 วัน) ---");
      console.log(messageBody(camp, "deadline", 7));
    }
    console.log("\n--- ตัวอย่างค่ายใหม่ ---");
    console.log(messageBody(camps[camps.length - 1], "new", 0));
    console.log("\n--- payload ที่ส่งจริง (embed + ปุ่ม) ---");
    console.log(JSON.stringify(messagePayload(camps[camps.length - 1], "new", 0), null, 2));
    console.log("\n--- ข้อความ LINE (Flex Message) ---");
    const lineSample = [
      { camp: camps[camps.length - 1], reason: "new", advance: 0 },
      ...deadlineCamps(camps, 7, today).slice(0, 2).map((camp) => ({ camp, reason: "deadline", advance: 7 })),
    ];
    console.log(JSON.stringify(flexMessages(lineSample), null, 2));
    return;
  }

  if (!token) {
    console.error(
      "ยังไม่ได้ใส่ DISCORD_BOT_TOKEN (ในเครื่องใส่ใน .env.local ถ้ารันบน host ใส่ใน Variables ของ host)\nสร้างบอทที่ https://discord.com/developers/applications แล้วคัดลอก token มาใส่เอง",
    );
    process.exit(1);
  }

  client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, (readyClient) => {
    console.log(`บอทออนไลน์แล้ว: ${readyClient.user.tag}`);
    console.log(
      hasLine()
        ? "LINE: เปิดใช้งาน (มี LINE_CHANNEL_ACCESS_TOKEN)"
        : "LINE: ปิดอยู่ ไม่มี LINE_CHANNEL_ACCESS_TOKEN ใน Variables ของ service นี้",
    );
    startScheduler();
  });

  client.on(Events.InteractionCreate, (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    handleCommand(interaction).catch((error) => {
      console.log("จัดการคำสั่งไม่สำเร็จ:", error.message);
      if (!interaction.isRepliable()) return;
      const reply = { content: "เกิดข้อผิดพลาด ลองอีกครั้ง" };
      const send = interaction.deferred || interaction.replied
        ? interaction.editReply(reply)
        : interaction.reply({ ...reply, flags: MessageFlags.Ephemeral });
      send.catch(() => {});
    });
  });

  // host จะส่ง SIGTERM ตอน deploy ใหม่หรือหยุดบอท ปิดการเชื่อมต่อ Discord ให้เรียบร้อยก่อนออก
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.once(signal, () => {
      console.log(`ได้รับ ${signal} กำลังปิดบอท`);
      client.destroy().finally(() => process.exit(0));
    });
  }

  await client.login(token);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
