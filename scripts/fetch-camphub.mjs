// ดึงข้อมูลค่ายจากหน้าเว็บสาธารณะของ CAMPHUB (camphub.in.th)
//
// วิธีที่ใช้: ขอหน้า HTML สาธารณะแบบอ่านอย่างเดียว ไม่ได้ล็อกอิน ไม่ได้ใช้ API ลับ
// 1) ไล่หน้า list สาธารณะ (หน้าแรก + หน้าหมวดหมู่/รูปแบบค่าย) เพื่อเก็บลิงก์ค่าย
//    การ์ดใน HTML มี class บอกหมวด เช่น category-skills-workshop, category-engineer
// 2) เปิดหน้าค่ายทีละหน้า เว้นจังหวะ เพื่ออ่านกล่องข้อมูลที่เว็บใช้แสดงผล (class="chv2")
//    ซึ่งมี data-regto (วันปิดรับสมัคร), data-evlast (วันสุดท้ายของกิจกรรม)
//    และบรรทัดข้อมูล เช่น "จัดเมื่อไหร่", "จัดที่ไหน", "ค่าใช้จ่าย", "รับจำนวน"
// 3) เก็บเฉพาะข้อมูลที่ต้องใช้แสดงผล ไม่ได้คัดลอกบทความหรือรูปภาพ
//    และใส่เครดิตพร้อมลิงก์กลับไปเสมอ
//
// หลักปฏิบัติ: เว้นจังหวะระหว่างการขอหน้าเว็บ ไม่ยิงรัว (ค่าเริ่มต้น 350ms)
// ถ้าจะใช้เชิงพาณิชย์หรือดึงข้อมูลจำนวนมาก ควรขออนุญาต CAMPHUB ก่อน
//
// รันด้วย: npm run fetch:camphub  (ตั้งค่า CAMPHUB_DELAY_MS เพื่อปรับจังหวะได้)

import { writeFile, mkdir, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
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
} from "./camphub-core.mjs";

const DELAY = Number(process.env.CAMPHUB_DELAY_MS ?? 350);

async function fetchText(url, attempt = 0) {
  try {
    const res = await fetch(url, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; SeedStackStudentProject/1.0; +https://campalert-puri-z.vercel.app)",
        accept: "text/html",
      },
    });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return await res.text();
  } catch (error) {
    // เน็ตสะดุดบ่อย ลองซ้ำอีก 2 ครั้งก่อนยอมแพ้
    if (attempt >= 2) throw error;
    await sleep(700 * (attempt + 1));
    return fetchText(url, attempt + 1);
  }
}

async function main() {
  const collect = new Map();

  for (const path of LIST_PAGES) {
    try {
      const html = await fetchText(BASE + path);
      for (const item of parseListing(html)) {
        if (!collect.has(item.url)) collect.set(item.url, item);
      }
      console.log("list", path, "→ รวม", collect.size);
    } catch (error) {
      console.log("ข้าม list", path, error.message);
    }
    await sleep(DELAY);
  }

  const known = new Set();
  const camps = [];
  const today = todayISO();
  let index = 0;
  let noEventDate = 0;
  const skipped = [];

  for (const item of collect.values()) {
    index += 1;
    try {
      const html = await fetchText(item.url);
      const { facts, ...details } = parseCampPage(html);

      // ต้องรู้ "วันจัดค่าย" จริง ๆ เพราะปฏิทินโชว์วันจัด ไม่ใช่วันปิดรับสมัคร
      // ถ้าอ่านไม่ได้ ยังเก็บค่ายไว้ในรายการ แต่จะไม่ขึ้นปฏิทิน
      if (!details.startDate) {
        noEventDate += 1;
        if (skipped.length < 80) {
          skipped.push({
            url: item.url,
            dateText: details.dateText,
            factKeys: Object.keys(facts),
            facts: facts,
          });
        }
      }

      // เก็บเฉพาะค่ายที่ยังเปิดรับสมัครเท่านั้น
      if (!stillOpen(details, today)) continue;

      const camp = campFromPage(item, details);
      if (known.has(camp.id)) continue;
      known.add(camp.id);
      camps.push(camp);
      console.log(`[${index}/${collect.size}] ok ${item.title.slice(0, 40)}`);
    } catch (error) {
      console.log(`[${index}/${collect.size}] ข้าม`, item.url, error.message);
    }
    await sleep(DELAY);
  }

  if (noEventDate > 0) {
    console.log(
      `อ่านวันจัดไม่ได้ ${noEventDate} รายการ (ยังอยู่ในรายการ แต่ไม่ขึ้นปฏิทิน)`,
    );
    await mkdir(new URL("../logs/", import.meta.url), { recursive: true });
    await writeFile(
      new URL("../logs/skipped-no-date.json", import.meta.url),
      JSON.stringify({ checkedAt: new Date().toISOString(), count: noEventDate, samples: skipped }, null, 2) + "\n",
      "utf8",
    );
    console.log("เก็บตัวอย่างที่อ่านไม่ได้ไว้ที่ logs/skipped-no-date.json");
  }

  sortCamps(camps);

  await mkdir(new URL("../data/", import.meta.url), { recursive: true });

  // กันข้อมูลแย่ทับของดี: ถ้ารอบนี้ได้ค่ายน้อยกว่ารอบก่อนมาก (เช่นเน็ตหลุดครึ่งทาง)
  // ให้เก็บไฟล์เดิมไว้แล้วแจ้ง error เพื่อให้รอบถัดไปลองใหม่
  let previousCount = 0;
  try {
    const previous = JSON.parse(
      await readFile(new URL("../data/camps.json", import.meta.url), "utf8"),
    );
    previousCount = previous.camps?.length ?? 0;
  } catch {
    previousCount = 0;
  }

  if (shrankTooMuch(previousCount, camps.length)) {
    console.log(
      `ยกเลิก: รอบนี้ได้ ${camps.length} ค่าย น้อยกว่ารอบก่อน (${previousCount}) เกิน 30% จึงไม่เขียนทับ`,
    );
    process.exit(2);
  }

  await writeFile(
    new URL("../data/camps.json", import.meta.url),
    JSON.stringify(dataFile(camps, collect.size), null, 2) + "\n",
    "utf8",
  );

  console.log(`บันทึก ${camps.length} ค่าย จากลิงก์ที่พบ ${collect.size} รายการ`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
