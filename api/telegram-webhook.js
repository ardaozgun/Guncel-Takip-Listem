// Telegram botuna gelen mesajlar: /start <kod> (hesabı bağlar), /durum, /iptal
"use strict";
const { sb, tg, esc, istDate, trDate, daysBetween, siteUrl } = require("./_lib");

const YARDIM = "Merhaba! Ben KPSS İlan Defteri'nin hatırlatma botuyum.\n\n" +
  "Hesabını bağlamak için sitede <b>Hesabım → Telegram'ı bağla</b>'ya bas.\n\n" +
  "/durum · yaklaşan son başvuruların\n/iptal · bildirimleri durdur";

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("ok");
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers["x-telegram-bot-api-secret-token"] !== secret) return res.status(401).send("yetkisiz");

  const msg = (req.body || {}).message;
  if (!msg || typeof msg.text !== "string" || !msg.chat) return res.status(200).send("ok");
  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const reply = (t) => tg("sendMessage", { chat_id: chatId, text: t, parse_mode: "HTML", disable_web_page_preview: true });

  try {
    if (text.startsWith("/start")) {
      const kod = (text.split(/\s+/)[1] || "").trim();
      if (!/^[A-Za-z0-9_-]{12,64}$/.test(kod)) { await reply(YARDIM); return res.status(200).send("ok"); }
      const rows = await sb(`telegram?kod=eq.${encodeURIComponent(kod)}&select=user_id`);
      if (!rows.length) {
        await reply("Bu bağlantı kodu geçersiz ya da süresi dolmuş. Sitede <b>Hesabım → Telegram'ı bağla</b>'ya yeniden bas.");
      } else {
        await sb(`telegram?user_id=eq.${rows[0].user_id}`, {
          method: "PATCH",
          body: { chat_id: chatId, ad: (msg.from && msg.from.first_name) || null, bagli_tarih: new Date().toISOString(), kod: null },
        });
        await reply("Bağlandı ✓\n\nBaşvurmadığın ilanlar için sana şu günlerde mesaj atacağım:\n" +
          "• başvuru <b>açıldığı gün</b>\n• son güne <b>3 gün kala</b>\n• <b>son gün</b>\n\nMesajlar her sabah 09.00–10.00 arasında gelir. /durum yazarak yaklaşan son başvurularını görebilirsin.");
      }
    } else if (text.startsWith("/durum")) {
      const links = await sb(`telegram?chat_id=eq.${chatId}&select=user_id`);
      if (!links.length) { await reply("Bu sohbet bir hesaba bağlı değil. Sitede <b>Hesabım → Telegram'ı bağla</b>'ya bas."); return res.status(200).send("ok"); }
      const today = istDate(0);
      const ids = links.map((l) => l.user_id).join(",");
      const list = await sb(`ilanlar?select=kadro,kurum,baslangic,son_basvuru&durum=eq.takipte&user_id=in.(${ids})&son_basvuru=gte.${today}&order=son_basvuru.asc&limit=8`);
      if (!list.length) await reply("Başvurmadığın açık ilan yok 👌");
      else await reply("<b>Yaklaşan son başvurular</b>\n\n" + list.map((it) => {
        const d = daysBetween(today, it.son_basvuru);
        const acil = it.baslangic && it.baslangic > today ? ` · ${esc(trDate(it.baslangic))} açılıyor` : "";
        return `• <b>${esc(it.kadro)}</b> · ${esc(it.kurum)}\n   son gün ${esc(trDate(it.son_basvuru))} (${d === 0 ? "bugün" : d + " gün"})${acil}`;
      }).join("\n") + (siteUrl(req) ? `\n\n${siteUrl(req)}` : ""));
    } else if (text.startsWith("/iptal")) {
      await sb(`telegram?chat_id=eq.${chatId}`, { method: "PATCH", body: { chat_id: null } });
      await reply("Bildirimler durduruldu. Yeniden açmak için sitede <b>Hesabım → Telegram'ı bağla</b>'ya bas.");
    } else {
      await reply(YARDIM);
    }
  } catch (e) {
    console.error(e);
  }
  return res.status(200).send("ok");
};
