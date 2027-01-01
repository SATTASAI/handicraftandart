// ถ่ายภาพหน้าจอสำหรับคู่มือ: npm run build && node --no-warnings dev/manual-shots.mjs → public/manual-img/
// รันโค้ดจริงกับฐานจำลองในหน่วยความจำ ไม่ต่อ Google Drive ชื่อทั้งหมดเป็นชื่อสมมติ ภาพบัตรเป็นภาพเปล่า
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import worker from "../server/index.js";
import { openBrowser, serve, assetsFrom, memoryD1, MOBILE } from "./manual-shots-lib.mjs";

const ROOT = new URL("..", import.meta.url).pathname, PORT = 8806, BASE = `http://localhost:${PORT}`;
const db = new DatabaseSync(":memory:");
for (const f of readdirSync(ROOT + "migrations").filter((f) => f.endsWith(".sql")).sort()) db.exec(readFileSync(`${ROOT}migrations/${f}`, "utf8"));
const files = assetsFrom(ROOT + "dist"); // หน้าเดียว (SPA): ไม่พบไฟล์ให้ส่ง index.html
const env = { DB: memoryD1(db), ASSETS: { async fetch(r) { const a = await files.fetch(r); return a.status === 404 ? files.fetch(new Request(BASE + "/index.html")) : a; } } };
const server = await serve((r, c) => worker.fetch(r, env, c), PORT);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKD0AAAAASUVORK5CYII=", "base64");
const api = async (path, data, cookie = "") => {
  const raw = Buffer.isBuffer(data), r = await fetch(`${BASE}/api${path}`, { method: data ? "POST" : "GET", headers: { Cookie: cookie, Origin: BASE, ...(data ? { "Content-Type": raw ? "image/png" : "application/json" } : {}) }, body: raw ? data : data && JSON.stringify(data) });
  const b = await r.json(); if (!r.ok) throw new Error(path + " " + JSON.stringify(b)); return { ...b, cookie: r.headers.get("set-cookie")?.split(";")[0] };
};
const signup = (id, name, roles) => api("/signup", { name, school: "โรงเรียนตัวอย่าง", email: `${id}@example.test`, password: "manual-shots-only-2026", roles });
const admin = await signup("admin", "ผู้จัดตัวอย่าง", ["coach"]), coach = await signup("coach", "ครูตัวอย่าง หนึ่ง", ["coach"]), judge = await signup("judge", "กรรมการตัวอย่าง", ["judge"]);
const comp = (await api("/admin/competitions", { title: "การวาดภาพระบายสี", grade_label: "ป.4–6", min_students: 1, max_students: 2, description: "ตัวอย่างสำหรับคู่มือ" }, admin.cookie)).id;
const team = async (name) => (await api("/registrations", { competition_id: comp, request_id: crypto.randomUUID(), students: [{ first_name: name, last_name: "ตัวอย่าง", grade: "ป.4", school: "โรงเรียนตัวอย่าง", document_id: (await api("/registration-documents", PNG, coach.cookie)).id }] }, coach.cookie)).registration.id;
const one = await team("หนึ่ง"), two = await team("สอง");
await api(`/admin/registrations/${one}/review`, { revision: 1, status: "approved" }, admin.cookie);
await api("/admin/judges", { competition_id: comp, judge_id: judge.user.id, assigned: true }, admin.cookie);
const b = await openBrowser(ROOT + "public/manual-img");
const open = async (who, tab, vp = MOBILE) => { const [name, value] = who.cookie.split(/=(.*)/s); const p = await b.page(vp, [{ name, value, url: BASE }]); await p.goto(`${BASE}/dashboard#${tab}`); await p.waitForTimeout(1300); return p; };
let p = await open(coach, "competitions"); const q = p.getByPlaceholder("ชื่อรายการ / ประเภทความพิการ"); await q.fill("การวาดภาพระบายสี"); await p.waitForTimeout(700);
await p.evaluate(() => { document.activeElement.blur(); }); await p.getByText("ลงทะเบียนนักเรียน").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await p.mouse.wheel(0, 60);
await b.shot(p, "competitions", [p.getByRole("button", { name: /template/ }), p.getByText("เกณฑ์การตัดสินและเอกสารต้นฉบับ").first(), p.getByRole("button", { name: "ลงทะเบียนนักเรียน" }).first(), p.getByRole("button", { name: "นำเข้า xlsx" }).first()]);
const TALL = { width: 390, height: 1120 }, plain = () => p.evaluate(() => { document.querySelector(".bottom-nav").style.display = "none"; }); // จอยาวพิเศษ ซ่อนแถบเมนูล่าง ให้เห็นฟอร์มครบในภาพเดียว
p = await open(coach, "competitions", TALL); await plain(); await p.getByPlaceholder("ชื่อรายการ / ประเภทความพิการ").fill("การวาดภาพระบายสี"); await p.waitForTimeout(700);
await p.getByRole("button", { name: "ลงทะเบียนนักเรียน" }).first().click(); await p.waitForTimeout(900);
const f = p.locator("main input"); for (const [n, v] of [[0, "หนึ่ง"], [1, "ตัวอย่าง"], [2, "ป.4"]]) await f.nth(n).fill(v);
const send = p.getByRole("button", { name: "ส่งให้ผู้จัดตรวจสอบ" }); await p.evaluate(() => document.activeElement.blur()); await send.evaluate((e) => e.scrollIntoView({ block: "end" })); await p.mouse.wheel(0, 40);
await b.shot(p, "register", [f.nth(0), p.locator('main input[type="file"]').first(), p.getByRole("button", { name: /เพิ่มนักเรียน/ }), send]);
p = await open(admin, "review", TALL); await plain(); await p.getByRole("button", { name: "ดูข้อมูลและเอกสาร" }).first().click(); await p.waitForTimeout(900);
const ok = p.getByRole("button", { name: "ยืนยันการลงทะเบียน" }); await ok.evaluate((e) => e.scrollIntoView({ block: "end" })); await p.mouse.wheel(0, 40);
await b.shot(p, "review", [p.getByText("เปิดภาพเต็มเพื่อตรวจเอกสาร").first(), p.locator("main textarea").first(), ok, p.getByRole("button", { name: "ส่งกลับให้แก้ไข" })]);
p = await open(judge, "judging"); await p.getByRole("button", { name: "การวาดภาพระบายสี" }).first().click(); await p.waitForTimeout(900); await p.locator('main input[type="number"]').first().fill("85"); await p.evaluate(() => document.activeElement.blur());
await b.shot(p, "score", [p.locator('main input[type="number"]').first(), p.getByRole("button", { name: "บันทึกคะแนน" }).first()]);
await b.close(); server.close();
