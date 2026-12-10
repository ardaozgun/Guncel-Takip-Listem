// Telegram botuna gelen mesajlar: /start <kod> (hesabı bağlar), /durum, /iptal
"use strict";
const { sb, tg, esc, istDate, trDate, daysBetween, siteUrl, formButton, basvurdumKlavye, kisa } = require("./_lib");
const { parseIlan, notesFrom, stepsFrom } = require("../parse.js");

const TURLER = ["P3", "P93", "P94", "P10", "P48", "P121", "KPSS-B", "Diğer"];
const EGITIM = ["Ortaöğretim", "Ön lisans", "Lisans"];
const KAYNAK = "Telegram'dan eklendi.";
const isoOk = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
const fromTr = (s) => { const m = String(s || "").trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/); if (!m) return isoOk(String(s || "").trim()) ? String(s).trim() : null; const d = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; return isoOk(d) ? d : null; };
const clip = (v, n) => (v == null ? null : String(v).slice(0, n));

const YARDIM = "Merhaba! Ben KPSS İlan Defteri'nin botuyum.\n\n" +
  "Hesabını bağlamak için sitede <b>Hesabım → Telegram'ı bağla</b>'ya bas.\n\n" +
  "<b>İlan eklemek için</b> ilan metnini buraya yapıştır ya da bir kanaldaki ilanı bana ilet; defterine eklerim. Kısa yol:\n" +
  "<code>/ekle Zabıt Kâtibi | Adalet Bakanlığı | 14.12.2026</code>\n(isteğe bağlı 4. bölüm: başvuru başlangıcı)\n\n" +
  "/durum · yaklaşan son başvuruların\n/sil · son eklediğin ilanı geri al\n/iptal · bildirimleri durdur";

const DURUM_AD = { takipte: "Başvurmadım", basvurdum: "Başvurdum", sinav: "Sınav / mülakat", kazandim: "Kazandım", olmadi: "Olmadı", vazgectim: "Vazgeçtim" };

// "✓ Başvurdum" düğmesine basıldı: ilanı başvuruldu olarak işaretle, düğmeyi güncelle
async function handleCallback(cq) {
  const answer = (text) => tg("answerCallbackQuery", { callback_query_id: cq.id, text }).catch(() => {});
  const msg = cq.message;
  const m = String(cq.data || "").match(/^(b|ok):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  if (!msg || !msg.chat || msg.chat.type !== "private" || !m) return answer("Bu düğme artık geçerli değil.");
  const chatId = Number(msg.chat.id);
  if (!Number.isSafeInteger(chatId)) return answer("Bu düğme artık geçerli değil.");
  const links = await sb(`telegram?chat_id=eq.${chatId}&select=user_id`);
  if (!links.length) return answer("Bu sohbet bir hesaba bağlı değil.");
  const ids = links.map((l) => l.user_id).join(",");
  const id = m[2];
  const rows = await sb(`ilanlar?id=eq.${id}&user_id=in.(${ids})&select=id,kadro,durum`);
  let label;
  if (!rows.length) {
    await answer("Bu ilan defterinde yok (silinmiş olabilir).");
    label = "🗑 İlan silinmiş";
  } else if (rows[0].durum === "takipte") {
    await sb(`ilanlar?id=eq.${id}&user_id=in.(${ids})&durum=eq.takipte`, { method: "PATCH",
      body: { durum: "basvurdum", basvuru_tarihi: istDate(0), updated_at: new Date().toISOString() } });
    await answer("✓ Başvuruldu olarak işaretlendi. Bu ilan için artık hatırlatma gelmeyecek.");
    label = `✅ Başvuruldu · ${kisa(rows[0].kadro)}`;
  } else {
    await answer(`Bu ilan zaten işaretli: ${DURUM_AD[rows[0].durum] || rows[0].durum}`);
    label = `✅ ${DURUM_AD[rows[0].durum] || "İşaretli"} · ${kisa(rows[0].kadro)}`;
  }
  // mesajdaki düğmeyi güncelle (diğer düğmeler olduğu gibi kalır)
  const kb = msg.reply_markup && msg.reply_markup.inline_keyboard;
  if (Array.isArray(kb)) {
    const next = kb.map((row) => row.map((b) => (b.callback_data === `b:${id}` || b.callback_data === `ok:${id}` ? { text: label, callback_data: `ok:${id}` } : b)));
    await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: msg.message_id, reply_markup: { inline_keyboard: next } }).catch(() => {});
  }
}

async function userFor(chatId) {
  const links = await sb(`telegram?chat_id=eq.${chatId}&select=user_id`);
  return links.length ? links[0].user_id : null;
}

// Ayrıştırılmış alanlardan ilan satırı oluşturur ve ekler
async function addIlan(userId, f, extra) {
  const row = {
    user_id: userId,
    kurum: clip(f.kurum, 160), kadro: clip(f.kadro, 160),
    son_basvuru: f.sonBasvuru, baslangic: isoOk(f.baslangic) && f.baslangic <= f.sonBasvuru ? f.baslangic : null,
    puan_turu: TURLER.includes(f.puanTuru) ? f.puanTuru : null,
    min_puan: typeof f.minPuan === "number" && f.minPuan > 0 && f.minPuan <= 100 ? f.minPuan : null,
    kontenjan: Number.isInteger(f.kontenjan) && f.kontenjan > 0 ? f.kontenjan : null,
    sehir: clip(f.sehir, 60), egitim: EGITIM.includes(f.egitim) ? f.egitim : null,
    link: typeof f.link === "string" && /^https:\/\//i.test(f.link) ? clip(f.link, 500) : null,
    durum: "takipte",
    notlar: [KAYNAK, extra && extra.notlar].filter(Boolean).join("\n\n").slice(0, 8000),
    adimlar: ((extra && extra.adimlar) || []).slice(0, 20).map((t) => ({ t: String(t).slice(0, 200), ok: false })),
  };
  const dup = await sb(`ilanlar?user_id=eq.${userId}&kurum=eq.${encodeURIComponent(row.kurum)}&kadro=eq.${encodeURIComponent(row.kadro)}&son_basvuru=eq.${row.son_basvuru}&select=id`);
  if (dup.length) return { dup: true, row };
  const ins = await sb("ilanlar", { method: "POST", body: row, prefer: "return=representation" });
  return { row: (ins && ins[0]) || row };
}

function addedText(row, extraInfo, site) {
  const today = istDate(0);
  const kalan = daysBetween(today, row.son_basvuru);
  const lines = [`✓ <b>Defterine eklendi</b>`, `<b>${esc(row.kadro)}</b> · ${esc(row.kurum)}`];
  lines.push(row.baslangic ? `Başvuru: ${esc(trDate(row.baslangic))} – ${esc(trDate(row.son_basvuru))}` : `Son başvuru: ${esc(trDate(row.son_basvuru))}`);
  lines.push(kalan < 0 ? "⚠️ Bu ilanın son başvuru tarihi geçmiş." : kalan === 0 ? "🔴 Bugün son gün!" : `${kalan} gün var.`);
  const meta = [row.puan_turu && (row.puan_turu + (row.min_puan != null ? ` ≥ ${String(row.min_puan).replace(".", ",")}` : "")), row.kontenjan && `${row.kontenjan} kişi`, row.sehir, row.egitim].filter(Boolean);
  if (meta.length) lines.push(esc(meta.join(" · ")));
  if (extraInfo) lines.push(esc(extraInfo));
  lines.push("", "Yanlışsa /sil yaz; düzeltmeyi sitede yapabilirsin." + (site ? `\n${site}` : ""));
  return lines.join("\n");
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("ok");
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers["x-telegram-bot-api-secret-token"] !== secret) return res.status(401).send("yetkisiz");

  const cq = (req.body || {}).callback_query;
  if (cq) {
    try { await handleCallback(cq); } catch (e) { console.error(e); try { await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Bir şeyler ters gitti, sitede işaretle." }); } catch (x) {} }
    return res.status(200).send("ok");
  }

  const msg = (req.body || {}).message;
  const raw = msg && (typeof msg.text === "string" ? msg.text : typeof msg.caption === "string" ? msg.caption : null);
  if (!msg || raw == null || !msg.chat || msg.chat.type !== "private") return res.status(200).send("ok");
  const chatId = Number(msg.chat.id);
  if (!Number.isSafeInteger(chatId)) return res.status(200).send("ok");
  const text = raw.trim();
  const reply = (t, withForm, markup) => tg("sendMessage", { chat_id: chatId, text: t, parse_mode: "HTML", disable_web_page_preview: true,
    reply_markup: markup || (withForm ? formButton(siteUrl(req)) : undefined) });

  try {
    if (text.startsWith("/start")) {
      const kod = (text.split(/\s+/)[1] || "").trim();
      if (!/^[A-Za-z0-9_-]{12,64}$/.test(kod)) { await reply(YARDIM, true); return res.status(200).send("ok"); }
      const rows = await sb(`telegram?kod=eq.${encodeURIComponent(kod)}&select=user_id`);
      if (!rows.length) {
        await reply("Bu bağlantı kodu geçersiz ya da süresi dolmuş. Sitede <b>Hesabım → Telegram'ı bağla</b>'ya yeniden bas.");
      } else {
        await sb(`telegram?user_id=eq.${rows[0].user_id}`, {
          method: "PATCH",
          body: { chat_id: chatId, ad: (msg.from && msg.from.first_name) || null, bagli_tarih: new Date().toISOString(), kod: null },
        });
        await reply("Bağlandı ✓\n\nBaşvurmadığın ilanlar için sana şu günlerde mesaj atacağım:\n" +
          "• başvuru <b>açıldığı gün</b>\n• son güne <b>3 gün kala</b>\n• <b>son gün</b>\n\nMesajlar her sabah 09.00–10.00 arasında gelir. /durum yazarak yaklaşan son başvurularını görebilirsin.\n\n" +
          "İlan eklemek için metni buraya yapıştır ya da aşağıdaki düğmeyle formu aç (ilk açışta siteye bir kez giriş yaparsın).", true);
      }
    } else if (text.startsWith("/durum")) {
      const links = await sb(`telegram?chat_id=eq.${chatId}&select=user_id`);
      if (!links.length) { await reply("Bu sohbet bir hesaba bağlı değil. Sitede <b>Hesabım → Telegram'ı bağla</b>'ya bas."); return res.status(200).send("ok"); }
      const today = istDate(0);
      const ids = links.map((l) => l.user_id).join(",");
      const list = await sb(`ilanlar?select=id,kadro,kurum,baslangic,son_basvuru&durum=eq.takipte&user_id=in.(${ids})&son_basvuru=gte.${today}&order=son_basvuru.asc&limit=8`);
      if (!list.length) await reply("Başvurmadığın açık ilan yok 👌");
      else await reply("<b>Yaklaşan son başvurular</b>\n\n" + list.map((it) => {
        const d = daysBetween(today, it.son_basvuru);
        const acil = it.baslangic && it.baslangic > today ? ` · ${esc(trDate(it.baslangic))} açılıyor` : "";
        return `• <b>${esc(it.kadro)}</b> · ${esc(it.kurum)}\n   son gün ${esc(trDate(it.son_basvuru))} (${d === 0 ? "bugün" : d + " gün"})${acil}`;
      }).join("\n") + "\n\nBaşvurduğun varsa aşağıdan işaretle:" + (siteUrl(req) ? `\n${siteUrl(req)}` : ""), false, basvurdumKlavye(list));
    } else if (text.startsWith("/iptal")) {
      await sb(`telegram?chat_id=eq.${chatId}`, { method: "PATCH", body: { chat_id: null } });
      await reply("Bildirimler durduruldu. Yeniden açmak için sitede <b>Hesabım → Telegram'ı bağla</b>'ya bas.");
    } else if (text.startsWith("/sil")) {
      const uid = await userFor(chatId);
      if (!uid) { await reply("Bu sohbet bir hesaba bağlı değil. Sitede <b>Hesabım → Telegram'ı bağla</b>'ya bas."); return res.status(200).send("ok"); }
      const since = new Date(Date.now() - 3 * 3600e3).toISOString();
      const last = await sb(`ilanlar?user_id=eq.${uid}&created_at=gte.${encodeURIComponent(since)}&notlar=like.${encodeURIComponent(KAYNAK + "*")}&order=created_at.desc&limit=1&select=id,kadro,kurum`);
      if (!last.length) await reply("Son 3 saatte Telegram'dan eklediğin bir ilan yok. Silmek istediğin ilanı sitede açıp <b>Düzenle → Sil</b>'e bas.");
      else { await sb(`ilanlar?id=eq.${last[0].id}&user_id=eq.${uid}`, { method: "DELETE" }); await reply(`Silindi: <b>${esc(last[0].kadro)}</b> · ${esc(last[0].kurum)}`); }
    } else if (text.startsWith("/ekle")) {
      const uid = await userFor(chatId);
      if (!uid) { await reply("Önce hesabını bağla: sitede <b>Hesabım → Telegram'ı bağla</b>."); return res.status(200).send("ok"); }
      const parts = text.replace(/^\/ekle(@\w+)?/i, "").split("|").map((x) => x.trim());
      const [kadro, kurum, son, bas] = parts;
      const sonIso = fromTr(son), basIso = bas ? fromTr(bas) : null;
      if (!kadro || !kurum || !sonIso || (bas && !basIso)) {
        await reply("Kalıp şöyle olmalı:\n<code>/ekle Kadro | Kurum | son başvuru</code>\nÖrnek: <code>/ekle Zabıt Kâtibi | Adalet Bakanlığı | 14.12.2026</code>\nİstersen sona başvuru başlangıcını ekle: <code>| 01.12.2026</code>");
      } else {
        const r = await addIlan(uid, { kadro, kurum, sonBasvuru: sonIso, baslangic: basIso }, null);
        await reply(r.dup ? "Bu ilan zaten defterinde." : addedText(r.row, null, siteUrl(req)));
      }
    } else if (text.length >= 60 || /\d{1,2}[./-]\d{1,2}[./-]\d{4}/.test(text)) {
      // İlan metni: yapıştırılmış ya da kanaldan iletilmiş
      const uid = await userFor(chatId);
      if (!uid) { await reply("İlan eklemek için önce hesabını bağla: sitede <b>Hesabım → Telegram'ı bağla</b>."); return res.status(200).send("ok"); }
      const p = parseIlan(text);
      const eksik = [!p.kadro && "kadro", !p.kurum && "kurum", !p.sonBasvuru && "son başvuru tarihi"].filter(Boolean);
      if (eksik.length) {
        await reply(`Bu metinde şunları bulamadım: <b>${eksik.join(", ")}</b>.\n\nİlanın tamamını gönder, kısa yolu kullan:\n<code>/ekle Kadro | Kurum | 14.12.2026</code>\nya da formla ekle:`, true);
      } else {
        const notlar = notesFrom(p);
        const adimlar = stepsFrom(p);
        const info = [p.sartlar && p.sartlar.length ? `${p.sartlar.length} şart notlara yazıldı` : null, adimlar.length ? `${adimlar.length} başvuru adımı eklendi` : null].filter(Boolean).join(", ");
        const r = await addIlan(uid, p, { notlar, adimlar });
        await reply(r.dup ? `Bu ilan zaten defterinde: <b>${esc(p.kadro)}</b> · ${esc(p.kurum)}` : addedText(r.row, info ? info + "." : null, siteUrl(req)));
      }
    } else {
      await reply(YARDIM, true);
    }
  } catch (e) {
    console.error(e);
    try { await reply("Bir şeyler ters gitti, ilan eklenemedi. Biraz sonra tekrar dene ya da sitede ekle."); } catch (x) {}
  }
  return res.status(200).send("ok");
};
