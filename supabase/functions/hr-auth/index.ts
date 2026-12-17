// hr-auth — החשבון האישי במסד להנהלה רוחנית: שם משתמש וסיסמה נבדקים כאן, בשרת, מול הטביעה שב-hr_users
// (אותה גזירה כמו באפליקציה — PBKDF2, 100,000 סבבים, הקשר «hanhala-ruchanit/hr_users/v1/»),
// ובהצלחה — סשן Supabase אמיתי לאותו משתמש, ושורת המשתמש. הסיסמה אינה נשמרת בשום מקום.
// החשבון במסד — כתובת פנימית לכל משתמש (hr-<client_id>@…), נוצר בכניסה הראשונה, ובלי מייל אמיתי.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGINS = ["https://ygtotlrl-lab.github.io"];
const CTX = "hanhala-ruchanit/hr_users/v1/";
const ITER = 100000;
const DOMAIN = "users.hanhala-ruchanit.ygtotlrl-lab.github.io";
const COLS = "client_id,username,full_name,role,active,created_at,updated_at,pass_salt,pass_fp,pass_rev,sort,notify";
// נעילה: 5 ניסיונות שגויים למשתמש ב-15 דקות — מכאן ומשער הטפסים (hr-gate) כאחד
const LOCK_MAX = 5, LOCK_MS = 15 * 60 * 1000;
const URL_ = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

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
// כניסה שנכשלה נרשמת כאן, מיד — ללקוח שלא נכנס אין סשן, והיומן סגור בפניו
async function logFail(branch: string, typed: string, device: string, uid = "") {
  const { error } = await admin.from("sh_sync_log").insert({ device_id: device || null, user_name: null, action: "login_fail",
    key: branch, record_count: 0, details: { typed_username: typed, online: true, uid: uid || null } });
  if (error) { console.error("[hr-auth] log", error); return false; }
  return true;
}
async function locked(uid: string) {
  const since = new Date(Date.now() - LOCK_MS).toISOString();
  const { count, error } = await admin.from("sh_sync_log").select("id", { count: "exact", head: true })
    .eq("action", "login_fail").like("key", "%wrong_credentials%").eq("details->>uid", uid).gte("created_at", since);
  if (error) { console.error("[hr-auth] lock", error); return false; }
  return (count || 0) >= LOCK_MAX;
}
// ── הרשימה הלבנה (hr_devices) ──
// מכשיר שאינו מאושר מקבל את התשובה של סיסמה שגויה, ונרשם «ממתין» עם הכתובת, הספק והעיר; המנהל מאשר במסך המשתמשים.
// מכשיר מאושר מקבל מפתח בכניסה הראשונה (dkey, אחד למכשיר), ונשמר רק הגיבוב שלו; מכאן — כניסה בלי המפתח נדחית.
// מכשיר חסום (user_key '*') — לכל המשתמשים. כל ניסיון נרשם, וההתראה — לבעלים בלבד, דרך sh_alert.
async function sha(s: string) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))); }
function ipOf(req: Request) {
  return (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "").trim().slice(0, 64);
}
async function geo(ip: string) {
  if (!ip) return { org: "", city: "" };
  try {
    const r = await fetch("https://ipinfo.io/" + encodeURIComponent(ip) + "/json", { signal: AbortSignal.timeout(1500) });
    const j = await r.json();
    return { org: String(j.org || "").replace(/^AS\d+\s*/, "").slice(0, 80), city: String(j.city || "").slice(0, 60) };
  } catch { return { org: "", city: "" }; }
}
function devName(ua: string) {
  const os = /iPhone/.test(ua) ? "אייפון" : /iPad/.test(ua) ? "אייפד" : /Android/.test(ua) ? "אנדרואיד" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "אחר";
  const br = /; wv\)/.test(ua) ? "האפליקציה המותקנת" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "דפדפן";
  const m = ua.match(/;\s*(SM-[A-Z0-9]+)/);
  return br + " · " + os + (m ? " " + m[1] : "");
}
async function alertOwner(title: string, body: string, key: string) {
  const { error } = await admin.rpc("sh_alert", { p_app: "hanhala-ruchanit", p_title: title, p_body: body, p_key: key, p_quiet: "6 hours" });
  if (error) console.error("[hr-auth] alert", error);
}
type Gate = { ok: true; dkey?: string; keyHash?: string } | { ok: false; why: string };
// מה שאינו נדרש לתשובה — הספק והעיר, עדכון השורה וההתראה — רץ אחרי שהתשובה יצאה (waitUntil), ואינו מאט את הכניסה
function later(p: Promise<unknown>) {
  const q = p.catch((e) => console.error("[hr-auth] later", e));
  try { (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(q); } catch { /* */ }
}
async function deviceGate(req: Request, u: { client_id: string; full_name?: string; username?: string }, device: string, dkey: string | null): Promise<Gate> {
  const who = u.full_name || u.username || u.client_id;
  const ua = (req.headers.get("user-agent") || "").slice(0, 300), ip = ipOf(req);
  const name = devName(ua);
  // הספק והעיר, עדכון השורה והתראה לבעלים — ברקע
  const side = (patch: Record<string, unknown> | null, insert: Record<string, unknown> | null, alert: [string, string, string] | null) => later((async () => {
    const g = await geo(ip);
    const touch = { ua, ip, org: g.org, city: g.city, last_at: new Date().toISOString() };
    if (insert) await admin.from("hr_devices").insert({ ...insert, ...touch });
    if (patch) await admin.from("hr_devices").update({ ...patch, ...touch }).eq("device", device).eq("user_key", u.client_id);
    if (alert) await alertOwner(alert[0], alert[1] + " · " + ([g.org, g.city, ip].filter(Boolean).join(" · ")) + alert[2], alert[0] + ":" + device + ":" + u.client_id);
  })());
  if (!device) {
    side(null, null, ["כניסה בלי מזהה מכשיר", who + " · " + name, ""]);
    return { ok: false, why: "device_none" };
  }
  // שאילתה אחת: כל השורות של המכשיר — חסום, השורה של המשתמש, והמפתח שכבר נקבע למכשיר
  const { data: rows, error } = await admin.from("hr_devices").select("user_key,status,key_hash").eq("device", device);
  if (error) throw error;
  const all = rows || [];
  const blocked = all.find((x) => x.user_key === "*" && x.status === "blocked") || all.find((x) => x.user_key === u.client_id && x.status === "blocked");
  const mine = all.find((x) => x.user_key === u.client_id);
  if (blocked) {
    later((async () => { const g = await geo(ip); await admin.from("hr_devices").update({ ua, ip, org: g.org, city: g.city, last_at: new Date().toISOString() }).eq("device", device).eq("user_key", blocked.user_key);
      await alertOwner("ניסיון כניסה ממכשיר חסום", who + " · מכשיר " + device + " · " + name + " · " + [g.org, g.city, ip].filter(Boolean).join(" · "), "blk:" + device); })());
    return { ok: false, why: "device_blocked" };
  }
  if (!mine || mine.status !== "approved") {
    side(mine ? { devname: name } : null, mine ? null : { device, user_key: u.client_id, status: "pending", devname: name },
      ["מכשיר חדש ממתין לאישור", who + " · " + name, " — לאישור: הגדרות ← ניהול משתמשים"]);
    return { ok: false, why: "device_pending" };
  }
  // המפתח של המכשיר — אחד לכל המשתמשים שבו: גיבוב שכבר נקבע בשורה אחרת של אותו מכשיר מחייב גם כאן
  const known = mine.key_hash || (all.find((x) => x.key_hash) || {}).key_hash || null;
  if (known) {
    if (!dkey || (await sha(dkey)) !== known) {
      side({}, null, ["כניסה במזהה של מכשיר מאושר, בלי המפתח שלו", who + " · מכשיר " + device + " · " + name, ""]);
      return { ok: false, why: "device_key" };
    }
    side(mine.key_hash ? {} : { key_hash: known }, null, null);
    return { ok: true };
  }
  // כניסה ראשונה של מכשיר מאושר — המפתח נוצר כאן, והגיבוב נכתב לפני התשובה; לקוח ישן, שאינו שולח את השדה, ממשיך בלי מפתח עד שיתעדכן
  if (dkey === null) { side({}, null, null); return { ok: true }; }
  // הגיבוב נכתב רק אחרי שהסשן נוצר (ראו למטה) — כניסה שנכשלה אחרי השער אינה משאירה במסד מפתח שהמכשיר לא קיבל
  const fresh = hex(crypto.getRandomValues(new Uint8Array(32)));
  side({}, null, ["מכשיר מאושר קיבל מפתח", who + " · מכשיר " + device + " · " + name, ""]);
  return { ok: true, dkey: fresh, keyHash: await sha(fresh) };
}

// הסשן — קישור כניסה חד־פעמי שהשרת מממש מיד. שתי כניסות בו־זמנית של אותו משתמש מתנגשות (הקישור השני מבטל את הראשון),
// ולכן כשל במימוש — קישור חדש, עד שלוש פעמים
async function mintSession(email: string) {
  const pub = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
  let last: unknown = null;
  for (let i = 0; i < 3; i++) {
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (link.error) { last = link.error; continue; }
    const v = await pub.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
    if (!v.error && v.data.session) return v.data.session;
    last = v.error || new Error("no session");
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 350));
  }
  throw last;
}

function emailOf(id: string) { return "hr-" + String(id).toLowerCase().replace(/[^a-z0-9-]/g, "") + "@" + DOMAIN; }

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  // רק מהאפליקציה — דף שמעתיק אותה מכתובת אחרת אינו מקבל כניסה
  const org = req.headers.get("origin") || "";
  if (org && !ORIGINS.includes(org) && !org.startsWith("http://localhost") && !org.startsWith("http://127.0.0.1")) return out(req, { ok: false, why: "origin" }, 403);
  if (req.method !== "POST") return out(req, { ok: false, why: "method" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return out(req, { ok: false, why: "body" }, 400); }
  // לפי שם המשתמש (כניסה), או לפי המזהה (החלפת משתמש)
  const username = typeof b.username === "string" ? b.username.trim() : "", id = typeof b.id === "string" ? b.id.trim() : "";
  const password = typeof b.password === "string" ? b.password : "";
  const device = typeof b.device === "string" ? b.device.slice(0, 80) : "";
  const dkey = typeof b.dkey === "string" ? b.dkey.slice(0, 128) : null;
  const pre = id ? "switch_" : "", typed = id || username;
  if ((!username && !id) || !password || username.length > 100 || id.length > 80 || password.length > 200) return out(req, { ok: false, why: "args" }, 400);
  try {
    const q = admin.from("hr_users").select(COLS);
    const { data: u, error } = await (id ? q.eq("client_id", id) : q.eq("username", username)).maybeSingle();
    if (error) throw error;
    // תשובות סמכותיות, נבדלות: אין משתמש פעיל כזה · אין לו טביעה · הסיסמה אינה תואמת
    if (!u || u.active !== true) return out(req, { ok: false, why: "nouser", logged: await logFail(pre + "wrong_credentials_online", typed, device) }, 401);
    if (!u.pass_salt || !u.pass_fp) return out(req, { ok: false, why: "nofp", logged: await logFail(pre + "no_fp_online", typed, device) }, 401);
    const [isLocked, got] = await Promise.all([locked(u.client_id), fp(password, u.pass_salt)]);
    if (isLocked) return out(req, { ok: false, why: "locked", logged: await logFail(pre + "locked", typed, device, u.client_id) }, 429);
    if (got !== u.pass_fp) return out(req, { ok: false, why: "bad", logged: await logFail(pre + "wrong_credentials_online", typed, device, u.client_id) }, 401);
    // בדיקת סיסמה בלבד (הסיסמה הנוכחית בשינוי סיסמה) — בלי סשן
    if (b.check === true) return out(req, { ok: true });
    // מכשיר שאינו ברשימה הלבנה — התשובה של סיסמה שגויה, בלי רמז; הסיבה — ביומן ובהתראה לבעלים
    const gate = await deviceGate(req, u, device, dkey);
    if (!gate.ok) return out(req, { ok: false, why: "bad", logged: await logFail(pre + gate.why, typed, device, u.client_id) }, 401);
    const email = emailOf(u.client_id);
    // המשתמש הפנימי נוצר רק כשאין עדיין — בכל כניסה אחרת זו הייתה קריאה מיותרת לשרת
    let s;
    try { s = await mintSession(email); }
    catch (e) {
      // משתמש פנימי חדש — האישור להרשמה בטבלה שרק מפתח השירות כותב בה (sh_signup_allow), לשתי דקות; שומר ההרשמה בודק אותה
      const allow = await admin.from("sh_signup_allow").upsert({ email, until: new Date(Date.now() + 120000).toISOString() });
      if (allow.error) throw allow.error;
      try {
        const made = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { hr_uid: u.client_id } });
        if (made.error && !/already|registered|exists/i.test(made.error.message)) throw made.error;
      } finally { await admin.from("sh_signup_allow").delete().eq("email", email); }
      s = await mintSession(email);
    }
    if (gate.keyHash) {
      const w = await admin.from("hr_devices").update({ key_hash: gate.keyHash }).eq("device", device).eq("user_key", u.client_id);
      if (w.error) throw w.error;
    }
    return out(req, { ok: true, user: u, dkey: gate.dkey || undefined, session: { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at } });
  } catch (e) {
    console.error("[hr-auth]", e);
    return out(req, { ok: false, why: "server" }, 500);
  }
});
