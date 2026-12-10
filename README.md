# KPSS İlan Defteri

KPSS ilanlarının son başvuru tarihlerini, başvurduğun ve başvurmadığın ilanları,
başvuru adımlarını takip eden küçük bir web sitesi. Her kullanıcı e-posta ve şifreyle
hesap açar ve yalnızca kendi ilanlarını görür.

- Site: düz HTML/CSS/JS (derleme adımı yok) → **Vercel**
- Giriş + veritabanı: **Supabase** (ücretsiz plan yeterli)

## Kurulum (bir kerelik, ~10 dakika)

### 1. Supabase projesi
1. <https://supabase.com> → ücretsiz hesap aç → **New project**.
2. Proje açılınca soldan **SQL Editor** → **New query** → `supabase/schema.sql`
   dosyasının içeriğini yapıştır → **Run**.
3. **Project Settings → API** sayfasından iki değeri al:
   - `Project URL`
   - `anon` `public` anahtarı
4. Bu değerleri `config.js` dosyasına yaz ve kaydet.
   (`service_role` anahtarını asla yazma.)

### 2. Vercel'e yayınla
1. Bu depoyu GitHub'a gönder (zaten oradaysa geç).
2. <https://vercel.com> → **Add New → Project** → bu depoyu seç.
3. Framework Preset: **Other**. Build komutu ve çıktı klasörü boş kalsın → **Deploy**.
4. Vercel sana `https://...vercel.app` gibi bir adres verir.

### 3. Supabase'e site adresini tanıt
**Authentication → URL Configuration**:
- **Site URL**: Vercel adresin (örn. `https://kpss-ilan-defteri.vercel.app`)
- **Redirect URLs**: aynı adresi ekle.

Bu ayar, onay e-postasındaki ve şifre sıfırlama e-postasındaki bağlantıların
senin sitene dönmesini sağlar.

### İsteğe bağlı
- **E-posta onayını kapatmak**: Authentication → Providers → Email → "Confirm email"
  kapatılırsa arkadaşların hesap açar açmaz girebilir.
- Supabase'in ücretsiz e-posta gönderimi saatte birkaç e-postayla sınırlıdır; çok
  kişi aynı anda kayıt olacaksa onayı kapatmak işini kolaylaştırır.
- Ücretsiz Supabase projeleri bir hafta hiç kullanılmazsa duraklatılır; panelden
  tek tıkla yeniden başlatılır, veriler silinmez.

## Dosyalar
| Dosya | Ne işe yarar |
|---|---|
| `index.html` | Sayfa yapısı (giriş ekranı + uygulama) |
| `style.css` | Tasarım: duvar takvimi (açık/koyu tema, telefon ve bilgisayar) |
| `app.js` | Giriş, ilan ekleme/düzenleme, takvim, geri sayımlar |
| `parse.js` | Yapıştırılan ilan metninden tarih, puan türü vb. çıkarır |
| `manifest.webmanifest`, `icons/` | Telefona uygulama olarak ekleme |
| `claude-verileri.json` | "Claude Verileri" sayfasındaki, herkesin gördüğü ilan özetleri |
| `katiplik.js` | Kâtiplik sayfası: 10 parmak dersleri (Q/F), sınav provası (3 dk / 90 kelime), analiz |
| `katiplik-metinleri.json` | Sınav provası için hazır adliye metinleri (Claude yazdı, bilgiler hayalî) |
| `config.js` | Supabase adresi, anahtarı ve Telegram bot adı |
| `api/` | Sunucu tarafı (Vercel): Telegram botu ve her sabahki hatırlatma kontrolü |
| `supabase/telegram.sql` | Telegram bağlantı ve bildirim tabloları |
| `yonetim.js`, `supabase/yonetici.sql`, `supabase/yonetici-ek.sql`, `api/yonetim.js` | Yalnızca yöneticinin gördüğü Yönetim sayfası: üyeler, mesaj, ban, son IP/cihaz |
| `supabase/schema.sql` | Veritabanı tabloları ve güvenlik kuralları |

## Claude Verileri sayfası
Sitedeki **Claude Verileri** sekmesi `claude-verileri.json` dosyasını okur; giriş yapan her üye
aynı ilanları görür ve beğendiğini **Defterime ekle** ile kendi listesine alır. Yeni ilan eklemek için
bu dosyaya `ilanlar` listesine bir kayıt eklenir ve GitHub'a gönderilir; Vercel siteyi kendiliğinden günceller.

**Kural:** Bu sayfaya yalnızca ortaöğretim (lise) mezunlarına ait bilgiler yazılır (ör. P94). İlan metnindeki
ön lisans ve lisans şartları, puan türleri (P93, P3 vb.) ve açıklamaları eklenmez.

## Kâtiplik sayfası
Zabıt kâtipliği uygulamalı sınavına hazırlık: 3 dakikada en az 90 kelimeyi yanlışsız yazmak.
- **10 Parmak Dersleri:** Q veya F klavye için sıralı dersler; ekrandaki klavye basılacak tuşu ve parmağı gösterir.
- **Sınav Provası:** Hazır metinler ya da üyenin eklediği resmi metinlerle 1/3/5 dakikalık prova; kelime kelime değerlendirme.
- **Analizim:** Prova grafiği, en çok karıştırılan harfler, sık yanlış kelimeler ve öneriler.
Sonuçlar her üyenin kendi hesabında (`puanlar` satırındaki `katiplik` alanı) saklanır.

## Telegram hatırlatmaları
Başvurmadığın ilanlar için başvurunun **açıldığı gün**, son güne **3 gün kala** ve **son gün** Telegram'dan
mesaj gelir (her sabah 09.00–10.00 arası). Bot komutları: `/durum`, `/ekle`, `/sil`, `/iptal`.
Hatırlatmalarda ve `/durum` listesinde her ilanın altında **✓ Başvurdum** düğmesi vardır; basılınca ilan
sitede de "Başvurdum" olur ve bir daha hatırlatılmaz.

**Telegram'dan ilan ekleme:** İlan metnini bota yapıştır ya da bir kanaldaki ilanı ilet; bot `parse.js` ile
alanları çıkarıp ilanı deftere ekler (notlara "Telegram'dan eklendi." yazılır). Kısa yol:
`/ekle Kadro | Kurum | 14.12.2026 | 01.12.2026` (son bölüm isteğe bağlı başlangıç). `/sil` son 3 saatte
Telegram'dan eklenen son ilanı siler.

Kurulum (bir kez):
1. Supabase SQL Editor'da `supabase/telegram.sql` dosyasını çalıştır.
2. Telegram'da **@BotFather** → `/newbot` → bot adı ve `...bot` ile biten kullanıcı adı → verdiği **token**'ı kopyala.
3. Supabase → Project Settings → API Keys → **Secret keys → New secret key** (ör. `telegram`) → kopyala.
4. Vercel → proje → Settings → **Environment Variables**:
   `TELEGRAM_BOT_TOKEN`, `SUPABASE_SECRET_KEY`, `TELEGRAM_WEBHOOK_SECRET` ve `CRON_SECRET`
   (son ikisi: kendi uydurduğun, en az 20 karakterlik harf/rakam/`-`/`_` dizileri), `SITE_URL` (ör. `https://...vercel.app`).
   Sonra Deployments → son yayın → **Redeploy**.
5. Tarayıcıda bir kez aç: `https://SITEN/api/telegram-kurulum?anahtar=TELEGRAM_WEBHOOK_SECRET` → "Tamam ✓ Bot hazır".
6. `config.js` içindeki `telegramBot` alanına botun kullanıcı adını yaz (ör. `KpssIlanDefteriBot`).
7. Sitede **Hesabım → Telegram'ı bağla**.

Gizli anahtarlar (token, secret key) yalnızca Vercel'e girilir; koda ve sohbetlere yazılmaz.

## Yönetim sayfası
`supabase/yonetici.sql` çalıştırıldıktan ve yönetici hesabı `yoneticiler` tablosuna eklendikten sonra
o hesapta **Yönetim** sekmesi görünür: üyeler, kayıt/son giriş, ilan sayıları, Telegram, puanlar, kâtiplik.
Veriler yalnızca yöneticinin çağırabildiği `yonetici_ozet` / `yonetici_ilanlar` fonksiyonlarından gelir;
diğer üyelerin RLS kuralları değişmez.

`supabase/yonetici-ek.sql` ile ek olarak: üyelere (tek tek ya da herkese) mesaj — sitede kutu olarak, istenirse
Telegram'dan da —, üye banlama / ban kaldırma (`/api/yonetim`, yönetici doğrulamalı) ve her üyenin son giriş
IP adresi ile cihazı (Supabase'in oturum kayıtlarından).

## Yerelde denemek
```bash
python3 -m http.server 8000
```
Sonra tarayıcıda `http://localhost:8000` aç (Supabase'de Redirect URLs'e bu adresi de ekle).
