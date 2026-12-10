// Sunucu tarafı ortak yardımcılar (Vercel; "_" ile başlayan dosyalar adres olmaz).
// Gerekli ortam değişkenleri (Vercel > Settings > Environment Variables):
//   TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, SUPABASE_SECRET_KEY, CRON_SECRET
//   isteğe bağlı: SUPABASE_URL, SITE_URL
"use strict";

const SUPABASE_URL = process.env.SUPABASE_URL || "https://fjnhwiqnbjrwzucalucr.supabase.co";

// Supabase REST çağrısı, gizli anahtarla (RLS'yi aşar; yalnızca sunucuda kullanılır)
async function sb(path, { method = "GET", body, prefer } = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY tanımlı değil");
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`; // eski service_role anahtarı
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

// Supabase Auth yönetici API'si (ban vb.) ve giriş yapan kişinin doğrulanması
async function authApi(path, { method = "GET", body, bearer } = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY tanımlı değil");
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  else if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) { const e = new Error(`Auth ${r.status}: ${text.slice(0, 200)}`); e.status = r.status; throw e; }
  return text ? JSON.parse(text) : null;
}

async function tg(method, body) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN tanımlı değil");
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j;
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// İstanbul saatine göre bugünden itibaren gün ofsetli tarih (YYYY-AA-GG)
function istDate(offsetDays = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(Date.now() + offsetDays * 864e5));
}
const fLong = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
const trDate = (iso) => (iso ? fLong.format(new Date(iso + "T00:00:00Z")) : "");
const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);

const siteUrl = (req) => (process.env.SITE_URL || (req && req.headers && req.headers.host ? `https://${req.headers.host}` : "")).replace(/\/$/, "");

// Telegram içinde siteyi açan "mini uygulama" düğmesi (ilan ekleme formu)
const formButton = (site, text = "📝 Formla ilan ekle") => (site ? { inline_keyboard: [[{ text, web_app: { url: `${site}/?tg=1#ekle` } }]] } : undefined);

// "✓ Başvurdum" düğmeleri (her ilan için bir satır; callback_data: "b:<ilan-id>")
const kisa = (s, n = 28) => { s = String(s || "İlan"); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
function basvurdumKlavye(ilanlar) {
  const uniq = [...new Map(ilanlar.map((x) => [x.id, x])).values()].slice(0, 10);
  if (!uniq.length) return undefined;
  return { inline_keyboard: uniq.map((x) => [{ text: uniq.length === 1 ? "✓ Başvurdum" : `✓ Başvurdum · ${kisa(x.kadro)}`, callback_data: `b:${x.id}` }]) };
}

module.exports = { sb, tg, authApi, esc, istDate, trDate, daysBetween, siteUrl, formButton, basvurdumKlavye, kisa };
