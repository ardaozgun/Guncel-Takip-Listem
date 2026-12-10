// Her sabah Vercel tarafından çağrılır: bugün açılan, 3 gün kalan ve son günü olan ilanlar için mesaj atar.
"use strict";
const { sb, tg, esc, istDate, trDate, daysBetween, siteUrl, basvurdumKlavye } = require("./_lib");

const BASLIK = { acilis: "📬 Başvurusu bugün açıldı", uc_gun: "⏰ Son başvuruya 3 gün kaldı", son_gun: "🔴 Bugün son gün" };
const SIRA = ["son_gun", "uc_gun", "acilis"];

module.exports = async (req, res) => {
  const cron = process.env.CRON_SECRET;
  if (!cron || req.headers.authorization !== `Bearer ${cron}`) return res.status(401).json({ hata: "yetkisiz" });
  try {
    const d0 = istDate(0), d3 = istDate(3);
    const links = await sb("telegram?chat_id=not.is.null&select=user_id,chat_id");
    if (!links.length) return res.status(200).json({ gun: d0, gonderilen: 0 });
    const ids = [...new Set(links.map((l) => l.user_id))].join(",");
    const ilanlar = await sb(`ilanlar?select=id,user_id,kadro,kurum,baslangic,son_basvuru&durum=eq.takipte&user_id=in.(${ids})` +
      `&or=(baslangic.eq.${d0},son_basvuru.eq.${d0},son_basvuru.eq.${d3})`);

    const byUser = {};
    for (const it of ilanlar) {
      const turler = [];
      if (it.son_basvuru === d0) turler.push("son_gun");
      else if (it.son_basvuru === d3) turler.push("uc_gun");
      if (it.baslangic === d0) turler.push("acilis");
      for (const tur of turler) {
        // aynı hatırlatma bir kez gider (yeniden çalışırsa tekrar etmez)
        const ins = await sb("telegram_bildirim", { method: "POST", body: { ilan_id: it.id, tur, gun: d0 }, prefer: "resolution=ignore-duplicates,return=representation" });
        if (ins && ins.length) (byUser[it.user_id] = byUser[it.user_id] || []).push({ ...it, tur });
      }
    }

    let gonderilen = 0;
    const site = siteUrl(req);
    for (const l of links) {
      const list = byUser[l.user_id];
      if (!list) continue;
      const parts = SIRA.filter((t) => list.some((x) => x.tur === t)).map((t) =>
        `<b>${BASLIK[t]}</b>\n` + list.filter((x) => x.tur === t).map((x) => {
          const kalan = daysBetween(d0, x.son_basvuru);
          return `• <b>${esc(x.kadro)}</b> · ${esc(x.kurum)}\n   son gün ${esc(trDate(x.son_basvuru))}${t === "acilis" ? ` (${kalan} gün var)` : ""}`;
        }).join("\n"));
      const text = parts.join("\n\n") + "\n\nBaşvurduysan aşağıdaki düğmeye bas (ya da sitede “Başvurdum”a); bu ilan için bir daha hatırlatmam." + (site ? `\n${site}` : "");
      try { await tg("sendMessage", { chat_id: l.chat_id, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: basvurdumKlavye(list) }); gonderilen++; }
      catch (e) { console.error("gönderilemedi", l.user_id, e.message); }
    }
    return res.status(200).json({ gun: d0, gonderilen });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ hata: e.message });
  }
};
