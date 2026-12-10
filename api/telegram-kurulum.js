// Bir kez açılır: Telegram'a botun mesajlarını bu siteye göndermesini söyler.
// Adres: https://SITEN/api/telegram-kurulum?anahtar=TELEGRAM_WEBHOOK_SECRET
"use strict";
const { tg, siteUrl } = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || (req.query || {}).anahtar !== secret) return res.status(401).send("Anahtar hatalı. Adresin sonuna ?anahtar=TELEGRAM_WEBHOOK_SECRET değerini ekle.");
  try {
    const site = siteUrl(req);
    await tg("setWebhook", { url: `${site}/api/telegram-webhook`, secret_token: secret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
    await tg("setMyCommands", { commands: [{ command: "durum", description: "Yaklaşan son başvurularım" }, { command: "ekle", description: "İlan ekle: Kadro | Kurum | 14.12.2026" }, { command: "sil", description: "Telegram'dan son eklediğim ilanı sil" }, { command: "iptal", description: "Bildirimleri durdur" }] });
    // Sohbetin sol altındaki menü düğmesi: siteyi (ilan ekleme formunu) Telegram içinde açar
    await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "İlan Defteri", web_app: { url: `${site}/?tg=1#ekle` } } });
    const me = await tg("getMe", {});
    return res.status(200).send(`Tamam ✓ Bot hazır: @${me.result.username}\nMesajlar ${site}/api/telegram-webhook adresine gelecek.\nŞimdi sitede Hesabım → Telegram'ı bağla'ya bas.`);
  } catch (e) {
    return res.status(500).send("Kurulum başarısız: " + e.message);
  }
};
