// hr-clock — שעון הנוכחות של הנהלה רוחנית: ההחתמה נכתבת רק כאן (hr_clock), במפתח השירות.
// המחתים — לפי הסשן שלו (jwt); ודיווח על רב אחר — בסיסמה של אותו רב, נבדקת כמו בכניסה (hr-auth) ונספרת באותה נעילה.
// המיקום נבדק כאן מול clock_cfg (מרכז · רדיוס · דיוק מרבי); החתמה שלא עברה נרשמת גם היא (ok=false והסיבה), עם ההערה.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGINS = ["https://ygtotlrl-lab.github.io"];
const CTX = "hanhala-ruchanit/hr_users/v1/";
const ITER = 100000;
const LOCK_MAX = 5, LOCK_MS = 15 * 60 * 1000;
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
// המשתמש המחובר — מהכתובת הפנימית שבסשן (hr-<client_id>@…)
async function callerUid(jwt: string) {
  if (!jwt) return null;
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return null;
  const m = String(data.user.email || "").match(/^hr-([a-z0-9-]+)@/);
  if (!m) return null;
  const { data: us } = await admin.from("hr_users").select("client_id").eq("active", true);
  const u = (us || []).find((x) => String(x.client_id).toLowerCase().replace(/[^a-z0-9-]/g, "") === m[1]);
  return u ? String(u.client_id) : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  const org = req.headers.get("origin") || "";
  if (org && !ORIGINS.includes(org) && !org.startsWith("http://localhost") && !org.startsWith("http://127.0.0.1")) return out(req, { ok: false, why: "origin" }, 403);
  if (req.method !== "POST") return out(req, { ok: false, why: "method" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return out(req, { ok: false, why: "body" }, 400); }
  try {
    const device = typeof b.device === "string" ? b.device.slice(0, 80) : "";
    const by = await callerUid(typeof b.jwt === "string" ? b.jwt : "");
    if (!by) return out(req, { ok: false, why: "session" }, 401);
    let target = by;
    const id = typeof b.id === "string" ? b.id.trim() : "", password = typeof b.password === "string" ? b.password : "";
    if (id && id !== by) {
      if (!password || password.length > 200 || id.length > 80) return out(req, { ok: false, why: "args" }, 400);
      const { data: u, error } = await admin.from("hr_users").select("client_id,active,pass_salt,pass_fp").eq("client_id", id).maybeSingle();
      if (error) throw error;
      if (!u || u.active !== true) return out(req, { ok: false, why: "nouser" }, 401);
      if (!u.pass_salt || !u.pass_fp) return out(req, { ok: false, why: "nofp" }, 401);
      const [isLocked, got] = await Promise.all([locked(u.client_id), fp(password, u.pass_salt)]);
      if (isLocked) return out(req, { ok: false, why: "locked", logged: await logFail("clock_locked", id, device, u.client_id) }, 429);
      if (got !== u.pass_fp) return out(req, { ok: false, why: "bad", logged: await logFail("clock_wrong_credentials_online", id, device, u.client_id) }, 401);
      target = u.client_id;
    }
    const kind = b.kind === "out" ? "out" : b.kind === "in" ? "in" : "";
    if (!kind) return out(req, { ok: false, why: "args" }, 400);
    const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
    const lat = num(b.lat), lng = num(b.lng), acc = num(b.acc);
    const note = typeof b.note === "string" ? b.note.trim().slice(0, 300) : "";
    const { data: cr } = await admin.from("hr_settings").select("value").eq("key", "clock_cfg").maybeSingle();
    let cfg: unknown = cr ? cr.value : null;
    if (typeof cfg === "string") { try { cfg = JSON.parse(cfg); } catch { cfg = null; } }
    const g = (cfg || {}) as Record<string, number>;
    const radius = Number(g.radius) || 150, maxAcc = Number(g.acc) || 100;
    let dist: number | null = null, why: string | null = null;
    if (lat === null || lng === null) why = "noloc";
    else {
      dist = isFinite(Number(g.lat)) && isFinite(Number(g.lng)) ? distM(lat, lng, Number(g.lat), Number(g.lng)) : null;
      if (acc !== null && acc > maxAcc) why = "acc";
      else if (dist === null || dist > radius) why = "far";
    }
    const row = { client_id: crypto.randomUUID(), user_key: target, by_key: by, kind, at: new Date().toISOString(),
      lat, lng, acc, dist, ok: !why, why, note: note || null, device: device || null };
    const w = await admin.from("hr_clock").insert(row);
    if (w.error) throw w.error;
    return out(req, { ok: true, row, radius, maxAcc });
  } catch (e) {
    console.error("[hr-clock]", e);
    return out(req, { ok: false, why: "server" }, 500);
  }
});
