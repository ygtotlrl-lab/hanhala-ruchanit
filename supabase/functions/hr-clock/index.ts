// hr-clock — שעון הנוכחות של הנהלה רוחנית: ההחתמה נכתבת רק כאן (hr_clock), במפתח השירות.
// המחתים — לפי הסשן שלו (jwt); ודיווח על רב אחר — בסיסמה של אותו רב, נבדקת כמו בכניסה (hr-auth) ונספרת באותה נעילה.
// המיקום נבדק כאן מול clock_cfg (מרכז · רדיוס · דיוק מרבי), והסטייה של המיקום לטובת המחתים; החתמה שלא עברה נרשמת גם היא (ok=false והסיבה), עם ההערה.
// אותה החתמה תקינה בתוך דקה, בלי הערה ובלי קובץ — לחיצה כפולה: השורה שכבר נרשמה · a=remote — ניסיון שנחסם, ומי שהחתים בחר לשלוח אותו בכל זאת: החתמה מרחוק (remote), שנספרת ומסומנת.
// a=peek — בדיקת הסיסמה של רב אחר וההחתמות שלו ב-36 השעות האחרונות, בלי לכתוב · a=file — קישור חתום לשעה לקובץ מצורף (לבעליו, למי שדיווח ולמנהל), ו-GET a=raw — הקובץ עצמו.
// החתמה שנרשמה בלי רשת (offline_at — השעה בטלפון, qid — המזהה שלה בתור): נרשמת בשעה שלה ומסומנת offline; אותו qid פעמיים — שורה אחת.
// ודיווח על רב אחר בלי רשת (local) — הסיסמה שלו נבדקה בטלפון מול הטביעה שבו, כמו הכניסה בלי רשת; נרשם בלי סיסמה ומסומן local_auth.
// כל החתמה שנספרת — תקינה, או מרחוק כשנשלחה בכל זאת — התראה למי שסומן «מקבל התראות» (sh-gate): השם, כניסה או יציאה והשעה; והערה או קובץ בלי החתמה (kind=note) — השם והשעה בלבד, בלי הנוסח.
// קבצים מצורפים (אישור מחלה וכד׳) — בתקן המאגר הפרטי, כמו בשער hr-gate: תחת clock/<המשתמש>/, נתיב חדש לכל קובץ, עד 15MB.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { decodeBase64 } from "jsr:@std/encoding@1/base64";

const ORIGINS = ["https://ygtotlrl-lab.github.io"];
const CTX = "hanhala-ruchanit/hr_users/v1/";
const ITER = 100000;
const LOCK_MAX = 5, LOCK_MS = 15 * 60 * 1000;
const REPO = "ygtotlrl-lab/hanhala-ruchanit-files";
const GH = Deno.env.get("GITHUB_FILES_TOKEN") || "";
const MIME: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel" };
// כמו בשער hr-gate: עד 15MB לקובץ, נתיב חדש בכל העלאה, והפתיחה — קישור חתום לשעה
const FILE_MAX = 15 * 1024 * 1024, FILES_MAX = 4, LINK_MS = 60 * 60 * 1000;
const OFF_MAX_MS = 30 * 24 * 3600 * 1000, OFF_SKEW_MS = 5 * 60 * 1000, DUP_MS = 60 * 1000;
const QID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PATH_RE = /^clock\/[A-Za-z0-9_-]+\/[A-Za-z0-9-]+\.[a-z0-9]{1,5}$/;
const SIGN_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const URL_ = Deno.env.get("SUPABASE_URL") || "";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  return { "Access-Control-Allow-Origin": ORIGINS.includes(o) || o.startsWith("http://localhost") || o.startsWith("http://127.0.0.1") ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "content-type, authorization, apikey", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
}
function out(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}
function hex(b: Uint8Array) { return Array.from(b, (x) => (x + 0x100).toString(16).slice(1)).join(""); }
async function fp(pass: string, salt: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(CTX + salt), iterations: ITER, hash: "SHA-256" }, key, 256);
  return hex(new Uint8Array(bits));
}
// קריאה למסד — שגיאה נזרקת, והתשובה תקלה זמנית (500): קריאה שנכשלה אינה «אין שורה» ואינה סירוב.
async function must(q: PromiseLike<any>): Promise<any> {
  const r = await q;
  if (r.error) throw r.error;
  return r;
}
async function logFail(branch: string, typed: string, device: string, uid: string) {
  const { error } = await admin.from("sh_sync_log").insert({ device_id: device || null, user_name: null, action: "login_fail",
    key: branch, record_count: 0, details: { typed_username: typed, online: true, uid } });
  if (error) { console.error("[hr-clock] log", error); return false; }
  return true;
}
async function locked(uid: string) {
  const since = new Date(Date.now() - LOCK_MS).toISOString();
  const { count, error } = await admin.from("sh_sync_log").select("id", { count: "exact", head: true })
    .eq("action", "login_fail").like("key", "%wrong_credentials%").eq("details->>uid", uid).gte("created_at", since);
  if (error) { console.error("[hr-clock] lock", error); return false; }
  return (count || 0) >= LOCK_MAX;
}
function distM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
function ghUrl(path: string) { return "https://api.github.com/repos/" + REPO + "/contents/" + path.split("/").map(encodeURIComponent).join("/"); }
function ghHeaders(accept = "application/vnd.github+json") {
  return { Authorization: "Bearer " + GH, Accept: accept, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "hr-clock" };
}
// נתיב חדש בלבד (בלי sha — GitHub מסרב לדרוס); התנגשות של שתי כתיבות בו-זמנית (409) — עוד ניסיון
async function ghPut(path: string, b64: string, by: string) {
  const body = JSON.stringify({ message: "העלאה: " + path + (by ? " · " + by : ""), content: b64 });
  for (let i = 0; i < 4; i++) {
    const r = await fetch(ghUrl(path), { method: "PUT", headers: { ...ghHeaders(), "Content-Type": "application/json" }, body });
    if (r.status === 200 || r.status === 201) return true;
    if (r.status === 422) return false;
    if (r.status !== 409) { console.error("[hr-clock gh]", r.status, await r.text()); return false; }
    await new Promise((res) => setTimeout(res, 400 * (i + 1)));
  }
  return false;
}
async function sign(msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("hr-clock-link|" + SIGN_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg))));
}
function same(a: string, b: string) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
// הקישור החתום — הקובץ עצמו, בלי כניסה, עד שפג תוקפו
async function raw(req: Request) {
  const q = new URL(req.url).searchParams, path = q.get("p") || "", e = Number(q.get("e") || 0), s = q.get("s") || "";
  const txt = { ...cors(req), "Content-Type": "text/plain; charset=utf-8" };
  if (!PATH_RE.test(path) || !e || e < Date.now() || !same(s, await sign("raw|" + path + "|" + e))) return new Response("הקישור אינו תקף או שפג תוקפו", { status: 403, headers: txt });
  const r = await fetch(ghUrl(path), { headers: ghHeaders("application/vnd.github.raw") });
  if (!r.ok || !r.body) return new Response("הקובץ לא נמצא", { status: 404, headers: txt });
  const ext = (path.split(".").pop() || "").toLowerCase();
  return new Response(r.body, { headers: { ...cors(req), "Content-Type": MIME[ext] || "application/octet-stream",
    "Content-Disposition": 'inline; filename="' + path.split("/").pop() + '"', "Cache-Control": "private, max-age=3600" } });
}
// הסיסמה של רב אחר — כמו בכניסה, ונספרת באותה נעילה; מחזיר את המזהה או תשובה
async function verifyOther(req: Request, id: string, password: string, device: string): Promise<string | Response> {
  if (!password || password.length > 200 || id.length > 80) return out(req, { ok: false, why: "args" }, 400);
  const { data: u, error } = await admin.from("hr_users").select("client_id,active,pass_salt,pass_fp").eq("client_id", id).maybeSingle();
  if (error) throw error;
  if (!u || u.active !== true) return out(req, { ok: false, why: "nouser" }, 401);
  if (!u.pass_salt || !u.pass_fp) return out(req, { ok: false, why: "nofp" }, 401);
  const [isLocked, got] = await Promise.all([locked(u.client_id), fp(password, u.pass_salt)]);
  if (isLocked) return out(req, { ok: false, why: "locked", logged: await logFail("clock_locked", id, device, u.client_id) }, 429);
  if (got !== u.pass_fp) return out(req, { ok: false, why: "bad", logged: await logFail("clock_wrong_credentials_online", id, device, u.client_id) }, 401);
  return String(u.client_id);
}
// ברקע — המחתים אינו ממתין; תגית אחת לרב, כך שהחתמה חדשה מחליפה את ההתראה הקודמת שלו
const HM = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hour12: false });
function clockNotify(r: Record<string, any>) {
  const p = (async () => {
    const { data: us } = await admin.from("hr_users").select("client_id,full_name").in("client_id", [r.user_key, r.by_key]);
    const nm = (k: string) => { const u = (us || []).find((x) => String(x.client_id) === String(k)); return u && u.full_name ? String(u.full_name) : ""; };
    const tags = [r.remote ? "מרחוק" : "", r.offline ? "בלי רשת" : "", r.by_key !== r.user_key && nm(r.by_key) ? "דיווח: " + nm(r.by_key) : ""].filter(Boolean);
    await fetch(URL_ + "/functions/v1/sh-gate", { method: "POST",
      headers: { Authorization: "Bearer " + SIGN_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", app: "hanhala-ruchanit", tag: (r.kind === "note" ? "clock-note-" : "clock-") + r.user_key,
        title: "שעון נוכחות — " + (r.kind === "note" ? (r.note ? "הערה" : "קובץ") : r.kind === "out" ? "יציאה" : "כניסה"),
        body: (nm(r.user_key) || "רב") + " · " + HM.format(new Date(r.at)) + (tags.length ? " · " + tags.join(" · ") : "") }) });
  })().catch((e) => console.error("[hr-clock notify]", e));
  // @ts-ignore EdgeRuntime
  try { EdgeRuntime.waitUntil(p); } catch (_) { /* */ }
}
// המשתמש המחובר — מהכתובת הפנימית שבסשן (hr-<client_id>@…)
async function callerUid(jwt: string) {
  if (!jwt) return null;
  const { data, error } = await admin.auth.getUser(jwt);
  // שרת הכניסה לא ענה — תקלה, ולא «אין סשן»
  if (error && (!error.status || error.status >= 500)) throw error;
  if (error || !data.user) return null;
  const m = String(data.user.email || "").match(/^hr-([a-z0-9-]+)@/);
  if (!m) return null;
  const { data: us } = await must(admin.from("hr_users").select("client_id").eq("active", true));
  const u = (us || []).find((x) => String(x.client_id).toLowerCase().replace(/[^a-z0-9-]/g, "") === m[1]);
  return u ? String(u.client_id) : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method === "GET" && new URL(req.url).searchParams.get("a") === "raw") return raw(req);
  const org = req.headers.get("origin") || "";
  if (org && !ORIGINS.includes(org) && !org.startsWith("http://localhost") && !org.startsWith("http://127.0.0.1")) return out(req, { ok: false, why: "origin" }, 403);
  if (req.method !== "POST") return out(req, { ok: false, why: "method" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return out(req, { ok: false, why: "body" }, 400); }
  try {
    const device = typeof b.device === "string" ? b.device.slice(0, 80) : "";
    const by = await callerUid(typeof b.jwt === "string" ? b.jwt : "");
    if (!by) return out(req, { ok: false, why: "session" }, 401);
    // קובץ מצורף — לבעליו, למי שדיווח ולמנהל: קישור חתום לשעה, כמו בשער hr-gate
    if (b.a === "file") {
      const path = typeof b.path === "string" ? b.path : "";
      if (!PATH_RE.test(path)) return out(req, { ok: false, why: "args" }, 400);
      const { data: rows } = await must(admin.from("hr_clock").select("user_key,by_key").contains("files", [path]).limit(1));
      const row = (rows || [])[0];
      const { data: me } = await must(admin.from("hr_users").select("role").eq("client_id", by).maybeSingle());
      if (!row || (row.user_key !== by && row.by_key !== by && !(me && me.role === "admin"))) return out(req, { ok: false, why: "perm" }, 403);
      const e = Date.now() + LINK_MS;
      return out(req, { ok: true, url: URL_ + "/functions/v1/hr-clock?a=raw&p=" + encodeURIComponent(path) + "&e=" + e + "&s=" + (await sign("raw|" + path + "|" + e)) });
    }
    // החתמה מרחוק — הניסיון שנחסם, ומי שהחתים אותו בחר לשלוח בכל זאת
    if (b.a === "remote") {
      const cid = typeof b.cid === "string" ? b.cid : "";
      const w = await admin.from("hr_clock").update({ remote: true, updated_at: new Date().toISOString() })
        .eq("client_id", cid).eq("by_key", by).eq("ok", false).eq("deleted", false).select("*").maybeSingle();
      if (w.error) throw w.error;
      if (!w.data) return out(req, { ok: false, why: "args" }, 400);
      clockNotify(w.data);
      return out(req, { ok: true, row: w.data });
    }
    let target = by, localAuth = false;
    const id = typeof b.id === "string" ? b.id.trim() : "", password = typeof b.password === "string" ? b.password : "";
    if (id && id !== by) {
      if (b.local === true && !password && typeof b.offline_at === "number" && b.a !== "peek") {
        const { data: ou } = await must(admin.from("hr_users").select("client_id,active").eq("client_id", id).maybeSingle());
        if (!ou || ou.active !== true) return out(req, { ok: false, why: "nouser" }, 400);
        target = String(ou.client_id);
        localAuth = true;
      } else {
        const v = await verifyOther(req, id, password, device);
        if (typeof v !== "string") return v;
        target = v;
      }
    }
    // בדיקת הסיסמה וההחתמות ב-36 השעות האחרונות (גם משמרת שהתחילה אתמול) — בלי לכתוב
    if (b.a === "peek") {
      const { data: rows } = await must(admin.from("hr_clock").select("kind,at,ok,remote").eq("user_key", target).eq("deleted", false)
        .gte("at", new Date(Date.now() - 36 * 3600 * 1000).toISOString()).order("at"));
      return out(req, { ok: true, rows: rows || [] });
    }
    const kind = b.kind === "out" ? "out" : b.kind === "in" ? "in" : b.kind === "note" ? "note" : "";
    if (!kind) return out(req, { ok: false, why: "args" }, 400);
    // בלי רשת — השעה מהטלפון, בטווח סביר; ואותה החתמה שנשלחה שוב — השורה שכבר נרשמה
    const offAt = typeof b.offline_at === "number" && isFinite(b.offline_at) ? b.offline_at : null;
    if (offAt !== null && (offAt > Date.now() + OFF_SKEW_MS || offAt < Date.now() - OFF_MAX_MS)) return out(req, { ok: false, why: "stale" }, 400);
    const qid = typeof b.qid === "string" && QID_RE.test(b.qid) ? b.qid : "";
    if (qid) {
      const { data: had } = await must(admin.from("hr_clock").select("*").eq("client_id", qid).maybeSingle());
      if (had) {
        if (had.user_key !== target) return out(req, { ok: false, why: "args" }, 400);
        return out(req, { ok: true, row: had });
      }
    }
    const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
    const lat = num(b.lat), lng = num(b.lng), acc = num(b.acc);
    const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";
    // הערה או קובץ בלי החתמה — בלי מיקום, ורק כשיש מה לרשום
    const plain = kind === "note";
    if (plain && !note && !(Array.isArray(b.files) && b.files.length)) return out(req, { ok: false, why: "args" }, 400);
    const { data: cr } = await must(admin.from("hr_settings").select("value").eq("key", "clock_cfg").maybeSingle());
    let cfg: unknown = cr ? cr.value : null;
    if (typeof cfg === "string") { try { cfg = JSON.parse(cfg); } catch { cfg = null; } }
    const g = (cfg || {}) as Record<string, number>;
    const radius = Number(g.radius) || 150, maxAcc = Number(g.acc) || 100;
    let dist: number | null = null, why: string | null = null;
    if (plain) { /* אין מה לבדוק */ }
    else if (lat === null || lng === null) why = "noloc";
    else {
      dist = isFinite(Number(g.lat)) && isFinite(Number(g.lng)) ? distM(lat, lng, Number(g.lat), Number(g.lng)) : null;
      if (acc !== null && acc > maxAcc) why = "acc";
      // הסטייה של המיקום לטובת המחתים — אולי עמד בתוך הטווח
      else if (dist === null || dist - (acc ?? 0) > radius) why = "far";
    }
    const at = new Date(offAt ?? Date.now());
    // לחיצה כפולה — אותה החתמה תקינה בתוך דקה, בלי הערה ובלי קובץ: השורה שכבר נרשמה
    if (!why && !note && !(Array.isArray(b.files) && b.files.length)) {
      const { data: dup } = await must(admin.from("hr_clock").select("*").eq("user_key", target).eq("kind", kind).eq("ok", true).eq("deleted", false)
        .gte("at", new Date(at.getTime() - DUP_MS).toISOString()).lte("at", new Date(at.getTime() + DUP_MS).toISOString()).limit(1));
      if (dup && dup.length) return out(req, { ok: true, row: dup[0], radius, maxAcc });
    }
    // הקבצים — לפני השורה, כדי שהשורה תישא את הנתיבים
    const { data: bu } = await must(admin.from("hr_users").select("full_name").eq("client_id", by).maybeSingle());
    const byName = bu && bu.full_name ? String(bu.full_name) : by;
    const files: string[] = [];
    const fin = Array.isArray(b.files) ? b.files.slice(0, FILES_MAX) : [];
    for (const f of fin as Record<string, unknown>[]) {
      const ext = String(f.ext || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
      const b64 = typeof f.b64 === "string" ? f.b64 : "";
      if (!MIME[ext] || !b64 || b64.length * 0.75 > FILE_MAX) return out(req, { ok: false, why: "file" }, 400);
      try { decodeBase64(b64); } catch { return out(req, { ok: false, why: "file" }, 400); }
      const path = "clock/" + String(target).replace(/[^A-Za-z0-9_-]/g, "") + "/" + crypto.randomUUID() + "." + ext;
      if (!(await ghPut(path, b64, byName))) return out(req, { ok: false, why: "upload" }, 502);
      files.push(path);
    }
    const row = { client_id: qid || crypto.randomUUID(), user_key: target, by_key: by, kind, at: at.toISOString(),
      lat: plain ? null : lat, lng: plain ? null : lng, acc: plain ? null : acc, dist, ok: !why, why, note: note || null, device: device || null, files, offline: offAt !== null, local_auth: localAuth };
    const w = await admin.from("hr_clock").insert(row);
    if (w.error) throw w.error;
    if (row.ok) clockNotify(row);
    return out(req, { ok: true, row, radius, maxAcc });
  } catch (e) {
    console.error("[hr-clock]", e);
    return out(req, { ok: false, why: "server" }, 500);
  }
});
