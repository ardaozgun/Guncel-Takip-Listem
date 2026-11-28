// Yönetici işlemleri: üye banlama / ban kaldırma ve mesaj gönderme.
// İstek: POST, Authorization: Bearer <giriş yapan yöneticinin oturum anahtarı>
//   { islem: "ban" | "unban", hedef: "<uye-id>" }
//   { islem: "mesaj", hedef: "<uye-id>" | null (herkese), metin: "...", telegram: true|false }
"use strict";
const { sb, tg, authApi, esc, siteUrl } = require("./_lib");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ hata: "Yalnızca POST" });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ hata: "Giriş gerekli" });
  try {
    // 1) İsteği yapan kim? 2) Yönetici mi?
    let me;
    try { me = await authApi("user", { bearer: token }); } catch (e) { return res.status(401).json({ hata: "Oturum geçersiz, yeniden giriş yap" }); }
    const adm = await sb(`yoneticiler?user_id=eq.${me.id}&select=user_id`);
    if (!adm.length) return res.status(403).json({ hata: "Bu işlem yalnızca yönetici içindir" });

    const b = req.body || {};
    const hedef = b.hedef == null ? null : String(b.hedef);
    if (hedef !== null && !UUID.test(hedef)) return res.status(400).json({ hata: "Geçersiz üye" });

    if (b.islem === "ban" || b.islem === "unban") {
      if (!hedef) return res.status(400).json({ hata: "Üye seçilmedi" });
      if (hedef === me.id) return res.status(400).json({ hata: "Kendini banlayamazsın" });
      const hedefAdm = await sb(`yoneticiler?user_id=eq.${hedef}&select=user_id`);
      if (hedefAdm.length) return res.status(400).json({ hata: "Bir yöneticiyi banlayamazsın" });
      await authApi(`admin/users/${hedef}`, { method: "PUT", body: { ban_duration: b.islem === "ban" ? "876000h" : "none" } });
      if (b.islem === "ban") {
        // banlı üyeye Telegram hatırlatması gitmesin
        await sb(`telegram?user_id=eq.${hedef}`, { method: "PATCH", body: { chat_id: null } }).catch(() => {});
      }
      return res.status(200).json({ tamam: true, islem: b.islem });
    }

    if (b.islem === "mesaj") {
      const metin = String(b.metin || "").trim();
      if (!metin || metin.length > 2000) return res.status(400).json({ hata: "Mesaj 1–2000 karakter olmalı" });
      await sb("mesajlar", { method: "POST", body: { alici: hedef, metin, gonderen: me.id } });
      let telegram = 0;
      if (b.telegram) {
        const links = await sb(hedef ? `telegram?user_id=eq.${hedef}&chat_id=not.is.null&select=chat_id` : "telegram?chat_id=not.is.null&select=chat_id");
        const site = siteUrl(req);
        for (const l of links) {
          try {
            await tg("sendMessage", { chat_id: l.chat_id, text: `📣 <b>İlan Defteri yöneticisinden mesaj</b>\n\n${esc(metin)}` + (site ? `\n\n${site}` : ""), parse_mode: "HTML", disable_web_page_preview: true });
            telegram++;
          } catch (e) { console.error("telegram mesajı gitmedi", e.message); }
        }
      }
      return res.status(200).json({ tamam: true, telegram });
    }

    return res.status(400).json({ hata: "Bilinmeyen işlem" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ hata: e.message });
  }
};
