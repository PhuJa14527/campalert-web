# บอท Discord แจ้งเตือนค่าย (CampAlert)

บอทนี้ส่งข้อความส่วนตัว (DM) ให้แต่ละคนตามที่ตัวเองตั้งไว้ ไม่ใช่ยิงทุกค่ายใส่ทุกคน

## ตั้งค่าครั้งเดียว (ทำเองในเบราว์เซอร์)

1. เปิด https://discord.com/developers/applications → **New Application** → ตั้งชื่อ เช่น CampAlert → Create
2. แท็บ **General Information** → คัดลอก **Application ID**
3. แท็บ **Bot** → กด **Reset Token** → คัดลอก token (เห็นครั้งเดียว ถ้าหายให้ reset ใหม่)
4. แท็บ **Installation** → เลือก **Guild Install** → scopes: `bot` + `applications.commands` → คัดลอก install link ไปเปิดในเบราว์เซอร์ แล้วเลือกเซิร์ฟเวอร์ของคุณ
5. เปิด Developer Mode ใน Discord (User Settings → Advanced → Developer Mode) → คลิกขวาที่ชื่อเซิร์ฟเวอร์ → **Copy Server ID**
6. เปิดไฟล์ `.env.local` แล้วเติมค่าเอง (ห้ามส่งค่าเหล่านี้ในแชต)
   ```
   DISCORD_BOT_TOKEN=...
   DISCORD_CLIENT_ID=...
   DISCORD_GUILD_ID=...
   ```
   `DISCORD_GUILD_ID` ใส่หรือไม่ก็ได้ ถ้าใส่คำสั่งจะขึ้นทันที ถ้าไม่ใส่ต้องรอประมาณ 1 ชั่วโมง

## รันบอท

```
npm run bot:register   # ลงทะเบียนคำสั่ง (ทำครั้งเดียว หรือเมื่อแก้คำสั่ง)
npm run bot            # เปิดบอทค้างไว้
```

ถ้าอยากดูก่อนว่าจะส่งอะไร โดยไม่ส่งจริง: `npm run bot:dry`

## คำสั่งใน Discord

- `/notify mode:<ค่ายใหม่ | ใกล้ปิดรับสมัคร | ทั้งสองอย่าง> field:<สายค่าย> advance:<1-14>`
- `/settings` ดูการตั้งค่าตัวเอง (รวมจำนวนค่ายที่มาร์กไว้บนเว็บ)
- `/stop` ปิดการแจ้งเตือน (ลบค่าที่ผูกกับบัญชีเว็บด้วย)

แต่ละคนตั้งเองได้ ไม่กระทบคนอื่น

## ค่ายที่มาร์กไว้ (⭐) แจ้งเตือนยังไง

กดดาวในเว็บแล้ว บอทจะ DM เตือน **ก่อนถึงวันจัดค่าย** ตามจำนวนวันที่ตั้งไว้ (ค่าเดียวกับ "แจ้งล่วงหน้าก่อนปิดรับ")
แม้ค่ายนั้นจะไม่ได้อยู่ในสายที่เลือก เพราะถือว่าคุณสนใจค่ายนั้นเป็นพิเศษ

## ข้อมูลเก็บที่ไหน

- `bot/data/settings.json` การตั้งค่าของแต่ละคนที่ตั้งผ่านคำสั่ง Discord (อยู่ในเครื่อง ไม่ขึ้น git) และสถานะ "แจ้งไปแล้ว" กันส่งซ้ำ
- `bot/data/snapshot.json` รายชื่อค่ายรอบก่อน ใช้หาว่ามีค่ายใหม่ไหม
- **Supabase** การตั้งค่าที่ผู้ใช้ตั้งบนเว็บ และค่ายที่มาร์กไว้ (ถ้าเคยล็อกอินเว็บ บอทจะอ่านค่านี้ทับค่าในเครื่อง)

## คำถามที่พบบ่อย

- ตั้งบนเว็บแล้วบอทเห็นไหม: เห็น บอทอ่านจาก Supabase ทุกครั้งที่ตรวจ (ทุก 30 นาที)
- ตั้งใน Discord กับบนเว็บจะชนกันไหม: ถ้าเคยล็อกอินเว็บ `/notify` จะเขียนลงฐานข้อมูลให้อัตโนมัติ ค่าเดียวกันทั้งสองที่

## รันบนคลาวด์ (Railway) ให้แจ้งเตือนได้แม้ปิดคอม

ในโปรเจกต์มีไฟล์พร้อมแล้ว: `Dockerfile.bot` (อิมเมจของบอท) และ `railway.json` (บอก Railway ให้ใช้ Dockerfile นี้
และ deploy ใหม่เฉพาะเมื่อโค้ดบอทเปลี่ยน ไม่ใช่ทุกครั้งที่ข้อมูลค่ายอัปเดต)

### ค่าใช้จ่าย

Railway แผน Free ให้เครดิต $5 ต่อเดือน ไม่ต้องใช้บัตร (ดู https://docs.railway.com/pricing/plans)
บอทนี้ใช้ RAM ประมาณ 100 MB และแทบไม่ใช้ CPU จึงน่าจะอยู่ในเครดิตฟรี ให้ดูยอดใช้จริงในหน้า Usage หลังรันไป 2-3 วัน

### ขั้นตอน (ทำครั้งเดียวในเบราว์เซอร์)

1. สมัคร/ล็อกอิน https://railway.com ด้วยบัญชี GitHub
2. **New Project → Deploy from GitHub repo** → เลือก `campalert-web`
   Railway จะเห็น `railway.json` แล้ว build ด้วย `Dockerfile.bot` เอง (ไม่ได้ build เว็บ เว็บยังอยู่บน Vercel เหมือนเดิม)
3. คลิกที่ service → แท็บ **Variables** → ใส่ค่าตามตารางด้านล่าง (ห้ามส่งค่าเหล่านี้ในแชต)
4. คลิกขวาที่ service (หรือกด ⌘K / Ctrl+K) → **Attach Volume** → Mount path: `/data`
   สำคัญ: ถ้าไม่มี volume ทุกครั้งที่ deploy ใหม่บอทจะลืมว่าแจ้งใครไปแล้ว อาจ DM ซ้ำ และลืมการตั้งค่าที่ตั้งผ่าน `/notify` (คนที่ไม่ได้ล็อกอินเว็บ)
5. แท็บ **Settings** → ตรวจว่า **Serverless / App Sleeping** ปิดอยู่ (บอทต้องออนไลน์ตลอด)
6. แท็บ **Deployments** → ดู log ต้องเห็น `บอทออนไลน์แล้ว: ...`
7. **ปิดบอทในคอม** (หยุด `npm run bot`) ไม่งั้นจะมี 2 ตัวแจ้งซ้ำกัน

### Variables ที่ต้องตั้ง

| ชื่อ | ต้องใส่ไหม | ค่า |
| --- | --- | --- |
| `DISCORD_BOT_TOKEN` | ต้องใส่ | token ของบอท (ค่าเดียวกับใน `.env.local`) |
| `NEXT_PUBLIC_SUPABASE_URL` | ควรใส่ | URL ของ Supabase (ค่าเดียวกับใน `.env.local`) ถ้าไม่ใส่บอทจะไม่เห็นการตั้งค่าและค่ายที่มาร์กบนเว็บ |
| `SUPABASE_SERVICE_ROLE_KEY` | ควรใส่ | service_role key ของ Supabase (ค่าเดียวกับใน `.env.local`) |
| `SITE_URL` | ไม่บังคับ | URL ของเว็บ CampAlert (เช่น `https://ชื่อเว็บ.vercel.app`) ถ้าใส่ ข้อความแจ้งเตือนจะมีปุ่ม 🌐 เปิดบนเว็บ เพิ่มจากปุ่ม 🔗 ดูบน CAMPHUB |
| `LINE_CHANNEL_ACCESS_TOKEN` | ไม่บังคับ | Channel access token (long-lived) ของ Messaging API channel ใน LINE Developers Console ถ้าใส่ บอทจะส่งแจ้งเตือนเข้า LINE ให้คนที่เชื่อม LINE ในหน้าตั้งค่าบนเว็บด้วย |

ค่าที่ตั้งไว้ให้แล้วใน `Dockerfile.bot` (ไม่ต้องใส่ เว้นแต่อยากเปลี่ยน):

| ชื่อ | ค่าเริ่มต้น | ใช้ทำอะไร |
| --- | --- | --- |
| `CAMPS_URL` | `data/camps.json` บน GitHub (branch master) | บอทอ่านข้อมูลค่ายจากที่นี่ทุกรอบ จึงได้ข้อมูลใหม่ทันทีที่คอม push โดยไม่ต้อง deploy ใหม่ ถ้าดึงไม่ได้จะใช้ไฟล์ที่ติดมากับอิมเมจ |
| `BOT_DATA_DIR` | `/data` | โฟลเดอร์เก็บ `settings.json` และ `snapshot.json` ต้องตรงกับ mount path ของ volume |
| `REFRESH_HOURS` | `0` | ไม่ให้บอทดึง CAMPHUB เอง เพราะ CAMPHUB บล็อก IP ของคลาวด์ (ดูหมายเหตุใน `scripts/daily-refresh.ps1`) |

`DISCORD_CLIENT_ID` และ `DISCORD_GUILD_ID` ไม่ต้องใส่บน Railway ใช้แค่ตอน `npm run bot:register` ในเครื่อง

### ตอนย้ายครั้งแรก

- รอบแรกบน Railway บอทจะ "จำค่ายทั้งหมดเป็นฐาน" ไม่แจ้งย้อนหลัง ค่ายใหม่จะเริ่มแจ้งตั้งแต่รอบที่ข้อมูลอัปเดตถัดไป
- คนที่ตั้งค่าผ่านเว็บ: ไม่ต้องทำอะไร บอทอ่านจาก Supabase
- คนที่ตั้งผ่าน `/notify` อย่างเดียว (ไม่เคยล็อกอินเว็บ): ค่าอยู่ใน `bot/data/settings.json` ในคอม ไม่ได้ย้ายไปด้วย ให้พิมพ์ `/notify` ใหม่อีกครั้ง

### ทดสอบอิมเมจในเครื่อง (ไม่บังคับ ต้องมี Docker)

```
docker build -f Dockerfile.bot -t campalert-bot .
docker run --rm --env-file .env.local -v campalert-bot-data:/data campalert-bot
```

## ข้อจำกัดตอนนี้

- ถ้ายังรันในคอม บอทต้องเปิดค้างไว้ (คอมเปิด + `npm run bot` รันอยู่) ย้ายขึ้น Railway ตามหัวข้อด้านบนเพื่อแก้ข้อนี้
- ข้อมูลค่ายยังถูกดึงวันละครั้งด้วย Windows Task Scheduler ในคอมเครื่องหลัก (`scripts/daily-refresh.ps1`) เพราะ CAMPHUB บล็อก IP คลาวด์
  วันที่คอมปิด ข้อมูลจะไม่อัปเดต บอทบน Railway ยังทำงานและเตือนเรื่องวันปิดรับ/ค่ายที่มาร์กจากข้อมูลล่าสุดที่มี แต่จะไม่เห็นค่ายใหม่จนกว่าคอมจะ push รอบถัดไป
- รันในคอม: บอทตั้ง `REFRESH_HOURS=0` ไว้ใน `.env.local` ไม่ดึง CAMPHUB ซ้ำ ให้ `git pull` เอาข้อมูลล่าสุดก่อนเปิดบอท

## แจ้งเตือนทาง LINE

บอทตัวเดียวกันส่งเข้า LINE ได้ด้วย ผ่าน LINE Official Account CampAlert (Messaging API แบบ push) ไม่ใช้ LINE Notify ที่ปิดบริการแล้ว

- ผู้ใช้กด "เชื่อม LINE" ในหน้า `/settings` → ยืนยันใน LINE Login → ระบบชวนเพิ่ม OA เป็นเพื่อน → เว็บเก็บ LINE userId ในตาราง `line_links`
- เงื่อนไขเดียวกับ Discord (โหมด สาย วันแจ้งล่วงหน้า ค่ายที่มาร์ก) เปิด/ปิดแต่ละช่องทางได้ในหน้าตั้งค่า
- ทุกรอบ (30 นาที) รวมค่ายของแต่ละคนเป็นการ์ดเลื่อนข้างข้อความเดียว เพราะแพ็กเกจฟรีส่งได้ 300 ข้อความต่อเดือน (นับต่อคนต่อการส่ง)
- ก่อนส่งเช็คว่าเป็นเพื่อนกับ OA อยู่ไหม ถ้าไม่เป็น (ยังไม่เพิ่มหรือบล็อก) จะข้ามไม่เปลืองโควต้า
- สถานะ "แจ้งไปแล้ว" ของ LINE เก็บแยกจาก Discord ใน `settings.json` หัวข้อ `line`
- ถ้าโควต้าเดือนนั้นหมด LINE ตอบ 429 บอทจะหยุดส่ง LINE รอบนั้นแล้วลองใหม่รอบถัดไป ค่ายที่ยังไม่ได้ส่งจะไม่ถูกจำว่าส่งแล้ว

ตั้งค่า (ทำครั้งเดียว ห้ามวางคีย์ในแชต)

1. LINE Official Account Manager: สร้าง OA → Settings → Messaging API → Enable (สร้าง Provider) และปิด Auto-response / Greeting
2. LINE Developers Console (Provider เดียวกัน): ออก Channel access token (long-lived) ใส่ Railway เป็น `LINE_CHANNEL_ACCESS_TOKEN`
3. สร้าง channel แบบ LINE Login (Web app) ใน Provider เดียวกัน → Callback URL `https://<เว็บ>/api/line/callback` → Linked LINE Official Account เลือก OA → Publish
4. Vercel: `LINE_LOGIN_CHANNEL_ID`, `LINE_LOGIN_CHANNEL_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` (และ `NEXT_PUBLIC_LINE_OA_ID` ถ้า OA ไม่ใช่ `@437igild`)
5. Supabase: รัน `supabase/migrations/20261205_line_alerts.sql`
