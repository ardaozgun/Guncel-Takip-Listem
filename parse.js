// İlan metninden alanları tahmin eder. Yalnızca öneri üretir; kullanıcı formda kontrol eder.
(function (root) {
  "use strict";

  const AYLAR = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];
  const ILLER = ["Adana", "Adıyaman", "Afyonkarahisar", "Ağrı", "Aksaray", "Amasya", "Ankara", "Antalya", "Ardahan", "Artvin", "Aydın",
    "Balıkesir", "Bartın", "Batman", "Bayburt", "Bilecik", "Bingöl", "Bitlis", "Bolu", "Burdur", "Bursa", "Çanakkale", "Çankırı", "Çorum",
    "Denizli", "Diyarbakır", "Düzce", "Edirne", "Elazığ", "Erzincan", "Erzurum", "Eskişehir", "Gaziantep", "Giresun", "Gümüşhane", "Hakkari",
    "Hatay", "Iğdır", "Isparta", "İstanbul", "İzmir", "Kahramanmaraş", "Karabük", "Karaman", "Kars", "Kastamonu", "Kayseri", "Kırıkkale",
    "Kırklareli", "Kırşehir", "Kilis", "Kocaeli", "Konya", "Kütahya", "Malatya", "Manisa", "Mardin", "Mersin", "Muğla", "Muş", "Nevşehir",
    "Niğde", "Ordu", "Osmaniye", "Rize", "Sakarya", "Samsun", "Siirt", "Sinop", "Sivas", "Şanlıurfa", "Şırnak", "Tekirdağ", "Tokat",
    "Trabzon", "Tunceli", "Uşak", "Van", "Yalova", "Yozgat", "Zonguldak"];
  const KADROLAR = ["Zabıt Kâtibi", "Zabıt Katibi", "İnfaz ve Koruma Memuru", "İnfaz Koruma Memuru", "Koruma ve Güvenlik Görevlisi",
    "Veri Hazırlama ve Kontrol İşletmeni", "Büro Personeli", "Destek Personeli", "Mübaşir", "Bilgisayar İşletmeni", "Memur", "Şef",
    "Gelir Uzman Yardımcısı", "Vergi Müfettiş Yardımcısı", "Sosyal Güvenlik Denetmen Yardımcısı", "Uzman Yardımcısı", "Denetçi Yardımcısı",
    "Müfettiş Yardımcısı", "Kontrolör Yardımcısı", "Hemşire", "Ebe", "Sağlık Teknikeri", "Sağlık Memuru", "Tekniker", "Teknisyen",
    "Mühendis", "Mimar", "Avukat", "Psikolog", "Sosyal Çalışmacı", "Çocuk Gelişimcisi", "Diyetisyen", "Fizyoterapist", "Eczacı",
    "Biyolog", "Kimyager", "İstatistikçi", "Programcı", "Çözümleyici", "Kütüphaneci", "Arşivci", "Tercüman", "Şoför",
    "Hizmetli", "Aşçı", "Bekçi", "Güvenlik Görevlisi", "İtfaiye Eri", "Zabıta Memuru", "Öğretmen", "Uzman Erbaş", "Polis Memuru"];
  const KURUM_SON = "(?:Bakanlığı|Başkanlığı|Genel Müdürlüğü|Müdürlüğü|Üniversitesi|Rektörlüğü|Belediyesi|Belediye Başkanlığı|Kurumu|Valiliği|Kaymakamlığı|Ajansı|Kurulu|Enstitüsü|Hastanesi|Bankası|Daire Başkanlığı)";

  const lower = (s) => s.toLocaleLowerCase("tr");
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const valid = (y, m, d) => y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;

  function findDates(text) {
    const out = [];
    const reNum = /(\d{1,2})[./-](\d{1,2})[./-](\d{4})/g;
    let m;
    while ((m = reNum.exec(text))) {
      const d = +m[1], mo = +m[2], y = +m[3];
      if (valid(y, mo, d)) out.push({ iso: iso(y, mo, d), i: m.index, end: m.index + m[0].length });
    }
    const reTxt = new RegExp(`(\\d{1,2})\\s+(${AYLAR.join("|")})\\s+(\\d{4})`, "gi");
    while ((m = reTxt.exec(text))) {
      const d = +m[1], mo = AYLAR.indexOf(lower(m[2])) + 1, y = +m[3];
      if (valid(y, mo, d)) out.push({ iso: iso(y, mo, d), i: m.index, end: m.index + m[0].length });
    }
    return out.sort((a, b) => a.i - b.i);
  }

  function datesFrom(text) {
    const L = lower(text);
    const dates = findDates(text);
    if (!dates.length) return {};
    // "01.12.2026 - 10.12.2026" ya da "01.12.2026 ile 10.12.2026 tarihleri arasında"
    for (let k = 0; k < dates.length - 1; k++) {
      const gap = L.slice(dates[k].end, dates[k + 1].i);
      if (/^\s*(?:saat\s*\d{1,2}[:.]\d{2}\s*)?(?:[-–—]|ile|ila)\s*$/.test(gap)) {
        const ctx = L.slice(Math.max(0, dates[k].i - 120), dates[k + 1].end + 60);
        if (/başvuru|basvuru|müracaat/.test(ctx) && dates[k].iso <= dates[k + 1].iso) return { baslangic: dates[k].iso, sonBasvuru: dates[k + 1].iso };
      }
    }
    const res = {};
    for (const dt of dates) {
      const before = L.slice(Math.max(0, dt.i - 70), dt.i);
      const after = L.slice(dt.end, dt.end + 40);
      if (!res.sonBasvuru && (/(son\s+başvuru|son\s+gün|bitiş|sona\s+er)/.test(before) || /(tarihine\s+kadar|tarihinde\s+sona|kadar\s+yapıl)/.test(after))) res.sonBasvuru = dt.iso;
      else if (!res.baslangic && (/(başlangıç|başlama|başlayacak|başlayıp|ilk\s+gün)/.test(before) || /(tarihinde\s+başla|itibaren)/.test(after))) res.baslangic = dt.iso;
    }
    if (!res.sonBasvuru) {
      const later = dates.filter((x) => !res.baslangic || x.iso > res.baslangic).map((x) => x.iso).sort();
      if (later.length) res.sonBasvuru = later[later.length - 1];
    }
    if (res.baslangic && res.sonBasvuru && res.baslangic > res.sonBasvuru) delete res.baslangic;
    return res;
  }

  function parseIlan(text) {
    const t = String(text || "").replace(/\r/g, "");
    const L = lower(t);
    const r = { ...datesFrom(t) };

    const p = t.match(/KPSS\s*[-_ ]?\s*P\s*(3|93|94|10|48|121)\b/i) || t.match(/\bP\s?(3|93|94|10|48|121)\b/);
    if (p) r.puanTuru = "P" + p[1];
    else if (/kpss\s*\(?b\)?\s*grubu|kpss-?b\b/i.test(t)) r.puanTuru = "KPSS-B";

    const tb = L.match(/(?:taban\s+puan[ıi]?|asgari\s+puan|en\s+az|minimum|en\s+düşük)[^0-9\n]{0,40}(\d{2,3}(?:[.,]\d+)?)/)
      || L.match(/p\s?(?:3|93|94|10|48|121)\s*(?:puan\s*türünden)?\s*(?:en\s+az\s+)?(\d{2}(?:[.,]\d+)?)\s*(?:ve\s+üzeri|puan)/);
    if (tb) { const n = parseFloat(tb[1].replace(",", ".")); if (n >= 40 && n <= 100) r.minPuan = n; }

    const kt = L.match(/(?:toplam\s+)?(\d{1,5})\s*(?:\(\s*[a-zçğıöşü\s]+\)\s*)?(?:adet|kişi|kişilik|kadro|sözleşmeli|personel\s+alın)/)
      || L.match(/kontenjan[ıi]?\s*[:\-]?\s*(\d{1,5})/);
    if (kt) { const n = parseInt(kt[1], 10); if (n > 0 && n < 100000) r.kontenjan = n; }

    for (const k of KADROLAR) { if (L.includes(lower(k))) { r.kadro = k.replace("Katibi", "Kâtibi"); break; } }

    const kr = t.match(new RegExp(`((?:T\\.\\s*C\\.\\s*)?(?:[A-ZÇĞİÖŞÜ][\\wçğıöşüÇĞİÖŞÜâÂ.'-]*\\s+){0,6}${KURUM_SON})`, "u"))
      || t.match(new RegExp(`((?:[A-ZÇĞİÖŞÜ]{2,}[\\s]+){0,6}${KURUM_SON.toLocaleUpperCase("tr")})`, "u"));
    if (kr) {
      let k = kr[1].replace(/^T\.\s*C\.\s*/i, "").replace(/\s+/g, " ").trim();
      if (k === k.toLocaleUpperCase("tr")) k = k.toLocaleLowerCase("tr").replace(/(^|\s)(\S)/g, (_, s, c) => s + c.toLocaleUpperCase("tr"));
      if (k.length <= 90) r.kurum = k;
    }

    if (/ön\s*lisans|önlisans/.test(L)) r.egitim = "Ön lisans";
    else if (/\blisans\b|fakülte|4\s*yıllık/.test(L)) r.egitim = "Lisans";
    else if (/ortaöğretim|lise\b/.test(L)) r.egitim = "Ortaöğretim";

    for (const il of ILLER) { if (new RegExp(`(^|[^\\p{L}])${il}($|[^\\p{L}])`, "u").test(t) || new RegExp(`(^|[^\\p{L}])${il.toLocaleUpperCase("tr")}($|[^\\p{L}])`, "u").test(t)) { r.sehir = il; break; } }

    const u = t.match(/https:\/\/[^\s"'<>)]+/);
    if (u) r.link = u[0].replace(/[.,;]+$/, "");
    return r;
  }

  root.parseIlan = parseIlan;
  if (typeof module !== "undefined") module.exports = parseIlan;
})(typeof window !== "undefined" ? window : globalThis);
