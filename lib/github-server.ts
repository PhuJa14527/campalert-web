// ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น: เขียน data/camps.json ขึ้น GitHub แล้ว merge เข้า master
// ทำแบบเดียวกับ scripts/daily-refresh.ps1 คือ master ต้องแก้ผ่าน PR
// จึงอัปเดต branch data-refresh แล้วเปิด PR และ merge ให้ Vercel deploy เอง
//
// ต้องตั้ง env ใน Vercel:
// - GITHUB_TOKEN  fine-grained token ของ repo นี้ สิทธิ์ Contents + Pull requests แบบ Read and write
// - GITHUB_REPO   (ไม่ตั้งก็ได้) ค่าเริ่มต้น PhuJa14527/campalert-web

const BRANCH = "data-refresh";
const BASE_BRANCH = "master";
const FILE = "data/camps.json";

function repo() {
  return process.env.GITHUB_REPO || "PhuJa14527/campalert-web";
}

async function gh(path: string, init: RequestInit = {}) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("ยังไม่ได้ตั้ง GITHUB_TOKEN");
  return fetch(`https://api.github.com/repos/${repo()}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });
}

async function ghJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await gh(path, init);
  if (!res.ok) throw new Error(`GitHub ${res.status} ${path} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

function bangkokDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

export type PublishResult =
  | { status: "shrank"; previousCount: number }
  | { status: "merged" | "open"; prUrl: string };

export async function publishCampsFile(
  file: object,
  shrank: (previousCount: number) => boolean,
): Promise<PublishResult> {
  // 1) ให้ branch data-refresh เริ่มจาก master ล่าสุด (ทับของรอบก่อนที่อาจค้างอยู่)
  const master = await ghJson<{ object: { sha: string } }>(`/git/ref/heads/${BASE_BRANCH}`);
  const sha = master.object.sha;
  const moved = await gh(`/git/refs/heads/${BRANCH}`, {
    method: "PATCH",
    body: JSON.stringify({ sha, force: true }),
  });
  if (!moved.ok) {
    await ghJson(`/git/refs`, {
      method: "POST",
      body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha }),
    });
  }

  // 2) อ่านไฟล์เดิม เพื่อเช็กว่ารอบนี้ค่ายหายไปเยอะผิดปกติไหม
  const current = await ghJson<{ sha: string; content?: string; download_url?: string }>(
    `/contents/${FILE}?ref=${BRANCH}`,
  );
  let previousCount = 0;
  try {
    const text = current.content
      ? Buffer.from(current.content, "base64").toString("utf8")
      : await (await fetch(current.download_url as string, { cache: "no-store" })).text();
    previousCount = (JSON.parse(text) as { camps?: unknown[] }).camps?.length ?? 0;
  } catch {
    previousCount = 0;
  }
  if (shrank(previousCount)) return { status: "shrank", previousCount };

  // 3) commit ไฟล์ใหม่
  const today = bangkokDate();
  await ghJson(`/contents/${FILE}`, {
    method: "PUT",
    body: JSON.stringify({
      message: `รีเฟรชข้อมูล CAMPHUB ${today} (จากปุ่มแอดมิน)`,
      content: Buffer.from(JSON.stringify(file, null, 2) + "\n", "utf8").toString("base64"),
      sha: current.sha,
      branch: BRANCH,
    }),
  });

  // 4) ใช้ PR ที่เปิดค้างอยู่ ถ้าไม่มีเปิดใหม่
  const owner = repo().split("/")[0];
  const open = await ghJson<{ number: number; html_url: string }[]>(
    `/pulls?state=open&base=${BASE_BRANCH}&head=${encodeURIComponent(`${owner}:${BRANCH}`)}`,
  );
  const pr =
    open[0] ??
    (await ghJson<{ number: number; html_url: string }>(`/pulls`, {
      method: "POST",
      body: JSON.stringify({
        title: `รีเฟรชข้อมูล CAMPHUB ${today}`,
        head: BRANCH,
        base: BASE_BRANCH,
        body: "อัปเดต data/camps.json จากปุ่มรีเฟรชในหน้าแอดมิน (iPad ดึงข้อมูลผ่านคำสั่งลัด)",
      }),
    }));

  // 5) merge แบบ merge commit เหมือนสคริปต์ในคอม รอบหน้า git pull ในคอมจะไม่ชนกัน
  const merged = await gh(`/pulls/${pr.number}/merge`, {
    method: "PUT",
    body: JSON.stringify({ merge_method: "merge" }),
  });
  return { status: merged.ok ? "merged" : "open", prUrl: pr.html_url };
}
