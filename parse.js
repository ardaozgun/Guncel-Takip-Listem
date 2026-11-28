// İlan metninden alanları tahmin eder. Yalnızca öneri üretir; kullanıcı formda kontrol eder.
(function (root) {
  "use strict";

  const AYLAR = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];
  const AYLAR_AD = AYLAR.map((a) => a.charAt(0).toLocaleUpperCase("tr") + a.slice(1));
  const ILLER = ["Adana", "Adıyaman", "Afyonkarahisar", "Ağrı", "Aksaray", "Amasya", "Ankara", "Antalya", "Ardahan", "Artvin", "Aydın",
    "Balıkesir", "Bartın", "Batman", "Bayburt", "Bilecik", "Bingöl", "Bitlis", "Bolu", "Burdur", "Bursa", "Çanakkale", "Çankırı", "Çorum",
    "Denizli", "Diyarbakır", "Düzce", "Edirne", "Elazığ", "Erzincan", "Erzurum", "Eskişehir", "Gaziantep", "Giresun", "Gümüşhane", "Hakkari",
    "Hatay", "Iğdır", "Isparta", "İstanbul", "İzmir", "Kahramanmaraş", "Karabük", "Karaman", "Kars", "Kastamonu", "Kayseri", "Kırıkkale",
    "Kırklareli", "Kırşehir", "Kilis", "Kocaeli", "Konya", "Kütahya", "Malatya", "Manisa", "Mardin", "Mersin", "Muğla", "Muş", "Nevşehir",
    "Niğde", "Ordu", "Osmaniye", "Rize", "Sakarya", "Samsun", "Siirt", "Sinop", "Sivas", "Şanlıurfa", "Şırnak", "Tekirdağ", "Tokat",
    "Trabzon", "Tunceli", "Uşak", "Van", "Yalova", "Yozgat", "Zonguldak"];
  // Yaygın kamu unvanları. Uzunlar önce gelmese de çakışmada uzun olan kazanır.
  const KADROLAR = ["Zabıt Kâtibi", "Zabıt Katibi", "İnfaz ve Koruma Memuru", "İnfaz Koruma Memuru", "Koruma ve Güvenlik Görevlisi",
    "Veri Hazırlama ve Kontrol İşletmeni", "Büro Personeli", "Destek Personeli", "Mübaşir", "Bilgisayar İşletmeni", "Memur", "Şef",
    "Sözleşmeli Bilişim Personeli", "Bilişim Personeli",
    "Gelir Uzman Yardımcısı", "Vergi Müfettiş Yardımcısı", "Sosyal Güvenlik Denetmen Yardımcısı", "Uzman Yardımcısı", "Denetçi Yardımcısı",
    "Müfettiş Yardımcısı", "Kontrolör Yardımcısı", "Hemşire", "Ebe", "Sağlık Teknikeri", "Sağlık Teknisyeni", "Sağlık Memuru", "Tekniker", "Teknisyen",
    "Laborant", "Veteriner Hekim", "Ziraat Mühendisi", "Orman Muhafaza Memuru", "Mühendis", "Mimar", "Avukat", "Psikolog", "Sosyal Çalışmacı",
    "Çocuk Gelişimcisi", "Diyetisyen", "Fizyoterapist", "Eczacı", "Biyolog", "Kimyager", "İstatistikçi", "Programcı", "Çözümleyici",
    "Kütüphaneci", "Arşivci", "Tercüman", "Şoför", "Hizmetli", "Aşçı", "Bekçi", "Güvenlik Görevlisi", "İtfaiye Eri", "Zabıta Memuru",
    "Öğretmen", "Uzman Erbaş", "Polis Memuru", "Kâtip", "Sekreter"];
  const KURUM_SON = "(?:Bakanlığı|Başkanlığı|Genel Müdürlüğü|Müdürlüğü|Üniversitesi|Rektörlüğü|Belediyesi|Belediye Başkanlığı|Kurumu|Valiliği|Kaymakamlığı|Ajansı|Kurulu|Enstitüsü|Hastanesi|Bankası|Daire Başkanlığı)";

  const lower = (s) => s.toLocaleLowerCase("tr");
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const valid = (y, m, d) => y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
  const trDate = (isoStr) => { const [y, m, d] = isoStr.split("-").map(Number); return `${d} ${AYLAR_AD[m - 1]} ${y}`; };
  const lastIdx = (s, re) => { let m, last = -1; const g = new RegExp(re.source, "g"); while ((m = g.exec(s))) last = m.index; return last; };
  const SMALL = new Set(["ve", "veya", "ile", "ya", "da", "de"]);
  const titleTr = (s) => lower(s.trim()).replace(/(^|[\s(\/-])(\p{L})(\p{L}*)/gu, (all, sep, c, rest) => sep + (SMALL.has(c + rest) && sep === " " ? c : c.toLocaleUpperCase("tr")) + rest);
  // Kariyer Kapısı ilan sonundaki "POZİSYON: ...", "KONTENJAN: 5" gibi satırlar
  function keyValues(t) {
    const kv = {};
    for (const line of t.split("\n")) {
      const m = line.match(/^\s*([A-Za-zÇĞİÖŞÜçğıöşü /]{3,40}?)\s*:\s*(\S.{0,160})$/u);
      if (!m) continue;
      const k = lower(m[1]).replace(/\s+/g, " ").trim();
      if (!(k in kv)) kv[k] = m[2].trim();
    }
    return kv;
  }
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

  // ---------- tarihler ----------
  function findDates(text) {
    const out = [];
    let m;
    const reNum = /(\d{1,2})[./-](\d{1,2})[./-](\d{4})/g;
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

  const RE_SON = /(son\s+başvuru|son\s+gün|bitiş|sona\s+er)/;
  const RE_BAS = /(başlangıç|başlama|başlayacak|başlayıp|ilk\s+gün)/;
  const RE_SINAV = /(sınav|mülakat|sözlü|yazılı|uygulamalı|görüşme)/;

  function datesFrom(text) {
    const L = lower(text);
    const dates = findDates(text);
    const res = {};
    if (!dates.length) return res;
    // Sınav / mülakat tarihi
    for (const dt of dates) {
      const before = L.slice(Math.max(0, dt.i - 80), dt.i), after = L.slice(dt.end, dt.end + 40);
      const s = Math.max(lastIdx(before, RE_SINAV), RE_SINAV.test(after) ? before.length : -1);
      if (s >= 0 && s >= lastIdx(before, RE_SON) && s >= lastIdx(before, RE_BAS) && !/başvuru/.test(before.slice(Math.max(0, s - 5)))) { dt.sinav = true; if (!res.sinavTarihi) res.sinavTarihi = dt.iso; }
    }
    // "01.12.2026 - 10.12.2026 tarihleri arasında"
    for (let k = 0; k < dates.length - 1; k++) {
      const gap = L.slice(dates[k].end, dates[k + 1].i).replace(/saat\s*\d{1,2}[:.]\d{2}/g, "");
      if (/^\s*(?:[-–—]|ile|ila)\s*$/.test(gap)) {
        const ctx = L.slice(Math.max(0, dates[k].i - 120), dates[k + 1].end + 60);
        if (/başvuru|basvuru|müracaat|ilan/.test(ctx) && dates[k].iso <= dates[k + 1].iso && !dates[k].sinav) {
          res.baslangic = dates[k].iso; res.sonBasvuru = dates[k + 1].iso; return res;
        }
      }
    }
    for (const dt of dates) {
      if (dt.sinav) continue;
      const before = L.slice(Math.max(0, dt.i - 70), dt.i);
      const after = L.slice(dt.end, dt.end + 40);
      const pSon = Math.max(lastIdx(before, RE_SON), /(tarihine\s+kadar|tarihinde\s+sona|kadar\s+yapıl)/.test(after) ? before.length : -1);
      const pBas = Math.max(lastIdx(before, RE_BAS), /(tarihinde\s+başla|itibaren)/.test(after) ? before.length : -1);
      if (pSon >= 0 && pSon >= pBas && !res.sonBasvuru) res.sonBasvuru = dt.iso;
      else if (pBas >= 0 && !res.baslangic) res.baslangic = dt.iso;
    }
    if (!res.sonBasvuru) {
      const later = dates.filter((x) => !x.sinav && (!res.baslangic || x.iso > res.baslangic)).map((x) => x.iso).sort();
      if (later.length) res.sonBasvuru = later[later.length - 1];
    }
    if (res.baslangic && res.sonBasvuru && res.baslangic > res.sonBasvuru) delete res.baslangic;
    return res;
  }

  // ---------- kadrolar ----------
  function findKadrolar(t) {
    const L = lower(t);
    const hits = [];
    for (const name of KADROLAR) {
      const n = lower(name);
      let i = L.indexOf(n);
      while (i >= 0) {
        const pre = i > 0 ? L[i - 1] : " ";
        const rest = L.slice(i + n.length, i + n.length + 3);
        // kelime sınırı: arkasından harf gelmesin (yalnızca tek harfli iyelik eki olabilir: "Memuru")
        const boundaryOk = !/\p{L}/u.test(pre) && (/^(?!\p{L})/u.test(rest) || /^[uıiü](?!\p{L})/u.test(rest));
        if (boundaryOk) hits.push({ name: name.replace("Katibi", "Kâtibi"), i, end: i + n.length });
        i = L.indexOf(n, i + 1);
      }
    }
    // Çakışanlardan uzun olanı tut ("Memur" < "Zabıta Memuru")
    hits.sort((a, b) => (b.end - b.i) - (a.end - a.i));
    const kept = [];
    for (const hit of hits) if (!kept.some((k) => hit.i < k.end && k.i < hit.end)) kept.push(hit);
    kept.sort((a, b) => a.i - b.i);
    const out = [];
    for (const k of kept) {
      let o = out.find((x) => x.ad === k.name);
      if (!o) { o = { ad: k.name, sayi: null }; out.push(o); }
      if (o.sayi == null) {
        const before = L.slice(Math.max(0, k.i - 24), k.i);
        const after = L.slice(k.end, k.end + 40).split("\n")[0];
        const b = before.match(/(\d{1,4})\s*(?:\([^)]{1,30}\)\s*)?(?:adet|kişi|kadro|sözleşmeli|kişilik)?\s*$/);
        const a = after.match(/^[^\d\n]{0,25}?(\d{1,4})\s*(?:adet|kişi|kadro|\(|$)/);
        const n = b ? +b[1] : a ? +a[1] : null;
        if (n && n < 10000 && !(b && /\d{4}$/.test(before.trim()) && n > 1900)) o.sayi = n;
      }
    }
    if (!out.length) {
      // "Ankara Adliyesi Destek Elemanı alımı" → "Destek Elemanı"
      const m = t.match(/((?:[A-ZÇĞİÖŞÜ][\p{L}âÂ]+\s+){1,4})(?:kadrosuna|kadroları|pozisyonuna|pozisyonları|unvanlı|alımı|alım\s+ilanı)/u);
      if (m) {
        const words = m[1].trim().split(/\s+/).filter((w) => !ILLER.includes(w) && !/(lığı|liği|luğu|lüğü|Adliyesi|Belediyesi|Üniversitesi|Kurumu|Müdürlüğü|Başkanlığı|Bakanlığı|Yılı|İlanı|Sürekli|Geçici|İşçi)$/u.test(w) && !/^\d/.test(w));
        if (words.length) out.push({ ad: words.join(" "), sayi: null });
      }
    }
    return out;
  }

  // ---------- şartlar ve belgeler ----------
  const MARKER = /^\s*(?:[a-zçğıöşü]\s*[).-]|\(?\d{1,2}\s*[).-]|\([a-zçğıöşü\d]{1,3}\)|[IVX]{1,4}\s*[.)-]|[-•*–·▪●○✓►]|[A-ZÇĞİÖŞÜ]\s*[).-])\s*/iu;
  const RE_H_SART = /(başvuru|genel|özel|aranan|adaylarda\s+aranan|katılma|alım|alıma|sınava|ortak)\s*(şart|koşul|nitelik)|^(şartlar|nitelikler|aranan\s+nitelikler|başvuru\s+şartları)/;
  const RE_H_BELGE = /(istenen|istenilen|gerekli|ibraz\s+edilecek|teslim\s+edilecek|yüklenecek|başvuruda\s+istenen)\s*(belge|evrak|doküman)|^(belgeler|evraklar)\b/;
  const RE_H_OTHER = /^(başvuru\s*(şekli|yeri|tarihi|tarihleri|zamanı|süresi|usulü|yöntemi)|başvurular|sınav|değerlendirme|duyuru|diğer|açıklama|iletişim|kadro|pozisyon|tarihler|ilan\s|atama|sonuç|itiraz|uyarı|önemli|not\b|notlar|ücret|görev\s+yeri|kontenjan)/;
  const RE_REQ = /(olmak|olması|mezun|yaşını|doldurmamış|doldurmuş|sahip|almış|bulunmamak|kazanmış|taşımak|yapmış|muaf|belgesine|sertifika|deneyim|tecrübe)/;

  function sections(t) {
    const lines = t.split("\n").map((s) => s.replace(/\s+/g, " ").trim());
    const out = { sart: [], belge: [] };
    let cur = null;
    for (const raw of lines) {
      if (!raw) continue;
      const stripped = raw.replace(MARKER, "").trim();
      const sl = lower(stripped).replace(/[:.]+$/, "");
      const short = stripped.length <= 70;
      const upperish = /\p{Lu}/u.test(stripped) && stripped === stripped.toLocaleUpperCase("tr") && /\p{L}{3}/u.test(stripped);
      const isHeader = short && !/[,;]$/.test(stripped) && (upperish || /:$/.test(stripped) || RE_H_SART.test(sl) || RE_H_BELGE.test(sl) || RE_H_OTHER.test(sl)) && !RE_REQ.test(sl.replace(/şart|koşul|nitelik/g, ""));
      if (isHeader) {
        cur = RE_H_BELGE.test(sl) ? "belge" : RE_H_SART.test(sl) ? "sart" : null;
        continue;
      }
      if (!cur) continue;
      // Bölüm başlıksız biterse: tarih/başvuru cümlesi gelince bölümü kapat
      if (/^başvurular\b|tarihleri\s+arasında|tarihine\s+kadar/.test(sl) || (cur === "belge" && /\d{1,2}[./]\d{1,2}[./]\d{4}/.test(sl))) { cur = null; continue; }
      const item = stripped.replace(/[,;.]+$/, "").trim();
      if (!item) continue;
      const list = out[cur];
      if (/^[a-zçğıöşü]/.test(item) && !MARKER.test(raw) && list.length) list[list.length - 1] += " " + item;
      else list.push(item);
    }
    return out;
  }

  function fallbackSartlar(t) {
    const parts = t.split(/\n|(?<=[.;])\s+(?=\p{Lu})/u).map((s) => s.replace(MARKER, "").replace(/\s+/g, " ").trim());
    const out = [];
    for (const p of parts) {
      const pl = lower(p);
      if (p.length < 15 || p.length > 260) continue;
      if (!RE_REQ.test(pl)) continue;
      if (/başvurular\s|tarihleri\s+arasında|tarihine\s+kadar|e-devlet\s+üzerinden|adresinden/.test(pl)) continue;
      out.push(p.replace(/[,;.]+$/, ""));
      if (out.length >= 8) break;
    }
    return out;
  }

  function facts(t) {
    const L = lower(t);
    const f = {};
    const y = L.match(/(20\d{2})\s*(?:yılı\s*)?kpss/) || L.match(/kpss\s*[-(]?\s*(20\d{2})/)
      || L.match(/(20\d{2})\s*yılında\s*(?:gerçekleştirilen|yapılan|yapılmış)\s*kamu\s*personeli\s*seçme/);
    if (y) f.kpssYili = y[1];
    const yas = L.match(/(\d{2})\s*yaşını\s*(?:doldurmamış|bitirmemiş|tamamlamamış|geçmemiş)/);
    if (yas) f.yas = +yas[1];
    const eh = t.match(/\b(A2|A1|B1|C1|D1|BE|CE|[ABCDEFGM])\s*sınıfı?\s*(?:sürücü|ehliyet)/i);
    if (eh) f.ehliyet = eh[1].toUpperCase();
    const cn = L.match(/(?:sadece|yalnızca)\s+(erkek|kadın)/);
    if (cn) f.cinsiyet = cn[1];
    if (/sınav\s*yapılmaksızın|puan\s*üstünlüğü/.test(L)) f.usul = "sınav yok, KPSS puan sırasıyla";
    else if (/sözlü\s*sınav|mülakat/.test(L)) f.usul = "sözlü sınav / mülakat var";
    const ist = L.match(/(4\s*\/\s*b|4\s*\/\s*c|4\s*\/\s*d)\b/);
    if (ist && /sözleşmeli|4\s*\/\s*b/.test(L)) f.istihdam = ist[1].replace(/\s/g, "").toUpperCase() + (/4\/b/.test(ist[1].replace(/\s/g, "")) ? " sözleşmeli" : "");
    const no = t.match(/\bILN\d{5,}\b/);
    if (no) f.ilanNo = no[0];
    const tur = [...new Set((t.match(/\bP\s?(?:3|93|94|10|48|121)\b/g) || []).map((x) => x.replace(/\s/g, "")))];
    if (tur.length > 1) f.puanTurleri = tur;
    if (/e-?devlet/.test(L)) f.nerede = "e-Devlet";
    else if (/kariyer\s*kapısı/.test(L)) f.nerede = "Kariyer Kapısı";
    else if (/şahsen|elden|posta\s+yoluyla|kargo/.test(L)) f.nerede = "şahsen / posta ile";
    return f;
  }

  function parseIlan(text) {
    const t = String(text || "").replace(/\r/g, "").replace(/ /g, " ");
    const L = lower(t);
    const r = { ...datesFrom(t) };

    const p = t.match(/KPSS\s*[-_ ]?\s*P\s*(3|93|94|10|48|121)\b/i) || t.match(/\bP\s?(3|93|94|10|48|121)\b/);
    if (p) r.puanTuru = "P" + p[1];
    else if (/kpss\s*\(?b\)?\s*grubu|kpss-?b\b/i.test(t)) r.puanTuru = "KPSS-B";

    const tb = L.match(/(?:taban\s+puan[ıi]?|asgari\s+puan|en\s+az|minimum|en\s+düşük)[^0-9\n]{0,40}(\d{2,3}(?:[.,]\d+)?)/)
      || L.match(/p\s?(?:3|93|94|10|48|121)\s*(?:puan[ıi]?\s*(?:türünden)?)?\s*(?:en\s+az\s+)?(\d{2}(?:[.,]\d+)?)\s*(?:ve\s+üzeri|puan)/);
    if (tb) { const n = parseFloat(tb[1].replace(",", ".")); if (n >= 40 && n <= 100) r.minPuan = n; }

    const kv = keyValues(t);
    r.kadrolar = findKadrolar(t);
    const poz = kv["pozisyon"] || kv["unvan"] || kv["kadro unvanı"] || kv["kadro"];
    if (poz && poz.length <= 90) r.kadrolar = [{ ad: titleTr(poz), sayi: null }];
    if (r.kadrolar.length) r.kadro = r.kadrolar[0].ad;
    const toplam = r.kadrolar.reduce((s, k) => s + (k.sayi || 0), 0);
    const kt = L.match(/toplam\s+(\d{1,5})\s*(?:\([^)]{1,30}\)\s*)?(?:adet|kişi|kadro|personel)/)
      || L.match(/(\d{1,5})\s*(?:\([^)]{1,30}\)\s*)?(?:adet|kişi|kişilik)\b/) || L.match(/kontenjan[ıi]?\s*[:\-]?\s*(\d{1,5})/);
    if (kt) { const n = parseInt(kt[1], 10); if (n > 0 && n < 100000) r.kontenjan = n; }
    if (r.kadrolar.length === 1 && r.kadrolar[0].sayi) r.kontenjan = r.kadrolar[0].sayi;
    const kvK = parseInt(kv["kontenjan"] || kv["kontenjan sayısı"] || kv["alınacak personel sayısı"] || "", 10);
    if (kvK > 0) { r.kontenjan = kvK; if (r.kadrolar.length === 1) r.kadrolar[0].sayi = kvK; }
    else if (r.kadrolar.length > 1 && toplam && !/toplam/.test(L)) r.kontenjan = toplam;

    const kr1 = t.match(new RegExp(`((?:T\\.[ \\t]*C\\.[ \\t]*)?(?:[A-ZÇĞİÖŞÜ][\\wçğıöşüÇĞİÖŞÜâÂ.'-]*[ \\t]+){0,6}${KURUM_SON})`, "u"));
    const kr2 = t.match(new RegExp(`((?:[A-ZÇĞİÖŞÜÂ]{2,}[ \\t]+){0,6}${KURUM_SON.toLocaleUpperCase("tr")})`, "u"));
    const kr = [kr1, kr2].filter(Boolean).sort((a, b) => a.index - b.index)[0];
    if (kr) {
      let k = kr[1].replace(/^T\.\s*C\.\s*/i, "").replace(/\s+/g, " ").trim();
      if (k === k.toLocaleUpperCase("tr")) k = k.toLocaleLowerCase("tr").replace(/(^|\s)(\S)/g, (_, s, c) => s + c.toLocaleUpperCase("tr"));
      if (k.length <= 90) r.kurum = k;
    }

    const ogr = lower(kv["öğrenim durumu"] || kv["öğrenim düzeyi"] || kv["eğitim durumu"] || "") || L;
    const has = { "Ön lisans": /ön\s*lisans|önlisans/.test(ogr), "Lisans": /(^|[^n]\s|[^ö]n?)\blisans\b|fakülte|4\s*yıllık/.test(ogr.replace(/ön\s*lisans/g, "")), "Ortaöğretim": /ortaöğretim|lise\b/.test(ogr) };
    // Birden fazla öğrenim düzeyi varsa puan türüne uyanı seç (P94 → ortaöğretim, P93 → ön lisans, P3 → lisans)
    const byTur = { P94: "Ortaöğretim", P93: "Ön lisans", P3: "Lisans" }[r.puanTuru];
    if (byTur && has[byTur]) r.egitim = byTur;
    else r.egitim = ["Ön lisans", "Lisans", "Ortaöğretim"].find((k) => has[k]) || undefined;
    if (!r.egitim) delete r.egitim;

    for (const il of ILLER) {
      if (new RegExp(`(^|[^\\p{L}])${il}($|[^\\p{L}])`, "u").test(t) || new RegExp(`(^|[^\\p{L}])${il.toLocaleUpperCase("tr")}($|[^\\p{L}])`, "u").test(t)) { r.sehir = il; break; }
    }

    const u = t.match(/https:\/\/[^\s"'<>)]+/);
    if (u) r.link = u[0].replace(/[.,;]+$/, "");

    const sec = sections(t);
    r.sartlar = (sec.sart.length ? sec.sart : fallbackSartlar(t)).slice(0, 12).map((s) => clip(s, 220));
    r.belgeler = sec.belge.slice(0, 15).map((s) => clip(s, 140));
    r.ozet = facts(t);
    return r;
  }

  // Notlar alanına yazılacak okunur metin
  function notesFrom(r) {
    const lines = [];
    if (r.kadrolar && r.kadrolar.length > 1) lines.push("Kadrolar: " + r.kadrolar.map((k) => k.ad + (k.sayi ? ` (${k.sayi})` : "")).join(", "));
    const o = r.ozet || {}, oz = [];
    if (o.istihdam) oz.push(o.istihdam);
    if (o.kpssYili) oz.push(`${o.kpssYili} KPSS`);
    if (o.puanTurleri) oz.push(`puan türü ${o.puanTurleri.join(" / ")}`);
    if (o.usul) oz.push(o.usul);
    if (o.yas) oz.push(`yaş sınırı ${o.yas}`);
    if (o.ehliyet) oz.push(`${o.ehliyet} sınıfı ehliyet`);
    if (o.cinsiyet) oz.push(`yalnızca ${o.cinsiyet} adaylar`);
    if (o.nerede) oz.push(`başvuru: ${o.nerede}`);
    if (o.ilanNo) oz.push(`ilan no ${o.ilanNo}`);
    if (oz.length) lines.push("Özet: " + oz.join(" · "));
    if (r.sinavTarihi) lines.push("Sınav / mülakat: " + trDate(r.sinavTarihi));
    if (r.sartlar && r.sartlar.length) {
      if (lines.length) lines.push("");
      lines.push("Aranan şartlar:");
      r.sartlar.forEach((s) => lines.push("• " + s));
    }
    return lines.join("\n");
  }

  function stepsFrom(r) {
    const s = (r.belgeler || []).slice();
    const where = r.ozet && r.ozet.nerede;
    if (s.length || where) s.push(where ? (where.startsWith("şahsen") ? "Başvuruyu şahsen / posta ile yap" : `Başvuruyu ${where} üzerinden tamamla`) : "Başvuruyu tamamla");
    return s;
  }

  root.parseIlan = parseIlan;
  root.parseIlanNotes = notesFrom;
  root.parseIlanSteps = stepsFrom;
  if (typeof module !== "undefined") module.exports = { parseIlan, notesFrom, stepsFrom };
})(typeof window !== "undefined" ? window : globalThis);
