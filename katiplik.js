// Kâtiplik Çalışma: 10 parmak dersleri, sınav provası (3 dk / 90 kelime) ve kişisel analiz.
// app.js, window.KPSS üzerinden yardımcıları (h, toast, getKatip, saveKatip) sağlar.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const api = () => window.KPSS;
  const h = (...a) => api().h(...a);
  const lower = (s) => s.toLocaleLowerCase("tr");
  const upperFirst = (w) => w.charAt(0).toLocaleUpperCase("tr") + w.slice(1);
  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fN = (n, d = 0) => Number(n).toLocaleString("tr-TR", { maximumFractionDigits: d });
  const fDT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const fD = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
  const EXAM_SEC = 180, EXAM_WORDS = 90;

  // ---------- klavye düzenleri ----------
  // parmak: 0 sol serçe, 1 sol yüzük, 2 sol orta, 3 sol işaret, 4 sağ işaret, 5 sağ orta, 6 sağ yüzük, 7 sağ serçe, 8 başparmak
  const PARMAK = ["sol serçe", "sol yüzük", "sol orta", "sol işaret", "sağ işaret", "sağ orta", "sağ yüzük", "sağ serçe", "başparmak"];
  const ROW_F = [0, 0, 1, 2, 3, 3, 4, 4, 5, 6, 7, 7, 7];
  const ROW_L = [0, 1, 2, 3, 3, 4, 4, 5, 6, 7, 7, 7];
  const LAYOUTS = {
    Q: {
      rows: [['"1234567890*-', ROW_F], ["qwertyuıopğü", ROW_L], ["asdfghjklşi,", ROW_L], ["zxcvbnmöç.", ROW_L.slice(0, 10)]],
      shift: { "!": "1", "'": "2", "^": "3", "+": "4", "%": "5", "&": "6", "/": "7", "(": "8", ")": "9", "=": "0", "?": "*", "_": "-", ";": ",", ":": "." },
      home: ["f", "j"],
    },
    F: {
      rows: [["+1234567890/-", ROW_F], ["fgğıodrnhpqw", ROW_L], ["uieaütkmlyşx", ROW_L], ["jövcçzsb.,", ROW_L.slice(0, 10)]],
      shift: { "*": "+", "!": "1", '"': "2", "^": "3", "$": "4", "%": "5", "&": "6", "'": "7", "(": "8", ")": "9", "=": "0", "?": "/", "_": "-", ":": ".", ";": "," },
      home: ["a", "k"],
    },
  };
  function keyInfo(layout) {
    const m = {};
    LAYOUTS[layout].rows.forEach(([keys, fingers], r) => [...keys].forEach((k, i) => { m[k] = { r, f: fingers[i] }; }));
    m[" "] = { r: 4, f: 8 };
    return m;
  }

  // ---------- dersler ----------
  const DERSLER = {
    Q: [
      { id: "q1", ad: "Temel sıra · sol el", yeni: "asdf", hedef: 60 },
      { id: "q2", ad: "Temel sıra · sağ el", yeni: "jklş", hedef: 60 },
      { id: "q3", ad: "G ve H", yeni: "gh", hedef: 70 },
      { id: "q4", ad: "İ ve virgül", yeni: "i,", hedef: 70 },
      { id: "q5", ad: "Üst sıra · E R U I", yeni: "eruı", hedef: 80 },
      { id: "q6", ad: "Üst sıra · T Y O", yeni: "tyo", hedef: 90 },
      { id: "q7", ad: "Üst sıra · Q W P Ğ Ü", yeni: "qwpğü", hedef: 90 },
      { id: "q8", ad: "Alt sıra · V B N M", yeni: "vbnm", hedef: 100 },
      { id: "q9", ad: "Alt sıra · Z X C Ö Ç ve nokta", yeni: "zxcöç.", hedef: 100 },
    ],
    F: [
      { id: "f1", ad: "Temel sıra · sol el", yeni: "uiea", hedef: 60 },
      { id: "f2", ad: "Temel sıra · sağ el", yeni: "kmly", hedef: 60 },
      { id: "f3", ad: "Ü T Ş", yeni: "ütş", hedef: 70 },
      { id: "f4", ad: "Üst sıra · I O D R", yeni: "ıodr", hedef: 80 },
      { id: "f5", ad: "Üst sıra · N H G Ğ", yeni: "nhgğ", hedef: 90 },
      { id: "f6", ad: "Alt sıra · C Ç Z S", yeni: "cçzs", hedef: 90 },
      { id: "f7", ad: "Alt sıra · J Ö V B, nokta ve virgül", yeni: "jövb.,", hedef: 100 },
      { id: "f8", ad: "Kenar tuşlar · F P", yeni: "fp", hedef: 100 },
    ],
  };
  const ILERI = [
    { id: "x1", ad: "Büyük harfler (Shift)", tip: "buyuk", hedef: 110 },
    { id: "x2", ad: "Rakamlar, tarihler, tutarlar", tip: "rakam", hedef: 90 },
    { id: "x3", ad: "Sık kullanılan kelimeler", tip: "kelime", hedef: 140 },
    { id: "x4", ad: "Adliye kelimeleri", tip: "adliye", hedef: 150 },
    { id: "x5", ad: "Tutanak cümleleri", tip: "cumle", hedef: 180 },
  ];
  const lessonsFor = (layout) => DERSLER[layout].map((d, i) => ({ ...d, sira: i })).concat(ILERI.map((d) => ({ ...d, sira: 99 })));

  const GENEL = ("ve bir bu da de için ile ama çok daha en gibi kadar sonra önce her şey ne var yok ben sen biz siz onlar gün yıl zaman iş ev el göz yol su yer kişi insan çocuk anne baba kardeş okul kitap kalem masa kapı oda şehir köy dağ deniz hava güneş sabah akşam gece hafta saat dakika iyi kötü güzel büyük küçük yeni eski uzun kısa hızlı yavaş doğru yanlış kolay zor açık kapalı sıcak soğuk beyaz siyah mavi yeşil sarı gelmek gitmek yapmak etmek olmak vermek almak bakmak görmek demek bilmek istemek çalışmak okumak yazmak dinlemek konuşmak anlamak düşünmek sevmek başlamak bitirmek beklemek aramak bulmak kalmak dönmek çıkmak girmek oturmak durmak sormak söylemek göstermek tutmak bırakmak yürümek gülmek uyumak yemek içmek alan konu soru cevap sınav puan ilan başvuru tarih sayfa metin harf kelime cümle klavye parmak hız dikkat emek başarı hedef plan ders not liste bilgi haber dünya ülke devlet halk kamu görev memur hizmet kurum ofis büro ekran dosya belge evrak imza mühür adres telefon ad soyad salı çarşamba perşembe cuma cumartesi pazar ocak şubat mart nisan mayıs haziran temmuz ağustos eylül ekim kasım aralık sağlık güven sabır özen düzen sıra özel genel resmi kayıt kart para ödeme fiyat sene dönem çağ esas ölçü öğrenci öğretmen gözlük çanta ağaç çiçek kuş balık şeker çay süt ekmek peynir").split(" ");
  const ADLIYE = ("mahkeme dava davacı davalı sanık tanık vekil avukat savcı hukuk kanun madde hak borç alacak icra haciz tebligat duruşma celse esas karar yargı zabıt tutanak dilekçe delil rapor bilirkişi keşif ifade beyan talep itiraz istinaf temyiz süre harç gider avans vezne adliye dosya evrak imza mühür müdürlük kalem tensip ihtar ihtarname tebliğ taraf yemin dinlenmek kabul ret red hüküm gerekçe kesinleşme tahliye kira tazminat faiz alacaklı borçlu yediemin muhtar nüsha suret ek dizi sayı tarih saat yargılama sulh asliye ceza ticaret aile iş idare vergi").split(" ");
  const ADLAR = ["Ankara", "İstanbul", "İzmir", "Bursa", "Konya", "Adana", "Türkiye", "Ayşe", "Mehmet", "Zeynep", "Emre", "Elif", "Kemal", "Deniz", "Selin", "Murat", "Hatice", "Osman", "Ümit", "Çağla", "Şule", "Özge", "Gökhan", "Işıl"];

  let hazir = null, hazirLoading = false;
  async function loadHazir() {
    if (hazir || hazirLoading) return;
    hazirLoading = true;
    try { const r = await fetch("katiplik-metinleri.json", { cache: "no-cache" }); const d = await r.json(); hazir = Array.isArray(d.metinler) ? d.metinler : []; }
    catch (e) { hazir = []; }
    hazirLoading = false;
    if (visible) render();
  }

  function allowedFor(layout, sira) {
    const set = new Set();
    DERSLER[layout].slice(0, sira + 1).forEach((d) => [...d.yeni].forEach((c) => set.add(c)));
    return set;
  }
  function makeText(ders, layout) {
    if (ders.tip === "kelime") return shuffle(GENEL.slice()).slice(0, 22).join(" ");
    if (ders.tip === "adliye") return shuffle(ADLIYE.slice()).slice(0, 20).join(" ");
    if (ders.tip === "buyuk") {
      const w = shuffle(GENEL.concat(ADLIYE)).slice(0, 10).map(upperFirst).concat(shuffle(ADLAR.slice()).slice(0, 8));
      return shuffle(w).join(" ") + ".";
    }
    if (ders.tip === "rakam") {
      const two = (n) => String(n).padStart(2, "0");
      const gen = [
        () => `${two(1 + rnd(28))}.${two(1 + rnd(12))}.20${26 + rnd(2)}`,
        () => `${two(8 + rnd(9))}.${pick(["00", "15", "30", "45"])}`,
        () => `No: ${1 + rnd(99)}`,
        () => `20${24 + rnd(3)}/${10 + rnd(990)}`,
        () => `${fN(100 + rnd(9900))},00 TL`,
        () => `${2 + rnd(5)} nüsha`,
        () => `0312 ${100 + rnd(899)} ${10 + rnd(89)} ${10 + rnd(89)}`,
        () => `${1 + rnd(30)} gün`,
      ];
      return Array.from({ length: 14 }, () => pick(gen)()).join(" ");
    }
    if (ders.tip === "cumle") {
      const src = (hazir || []).filter((m) => m && typeof m.metin === "string");
      if (!src.length) return shuffle(ADLIYE.slice()).slice(0, 20).join(" ");
      const sents = pick(src).metin.split(/(?<=\.)\s+/);
      const i = rnd(Math.max(1, sents.length - 1));
      let t = sents[i];
      if (t.length < 160 && sents[i + 1]) t += " " + sents[i + 1];
      return t.length > 300 ? t.slice(0, t.lastIndexOf(" ", 300)) : t;
    }
    // temel dersler: yeni harflerle tekrar, gerçek kelimeler ve harf grupları
    const allowed = allowedFor(layout, ders.sira);
    const letters = [...allowed].filter((c) => /\p{L}/u.test(c));
    const yeni = [...ders.yeni].filter((c) => /\p{L}/u.test(c));
    const punct = [...ders.yeni].filter((c) => ",.".includes(c));
    const real = GENEL.concat(ADLIYE).filter((w) => [...w].every((c) => allowed.has(c)));
    const realNew = real.filter((w) => [...w].some((c) => yeni.includes(c)));
    const tokens = yeni.map((c) => c.repeat(3));
    const used = {};
    const take = (arr) => { const w = pick(arr); if ((used[w] || 0) >= 2 || tokens[tokens.length - 1] === w) return false; used[w] = (used[w] || 0) + 1; tokens.push(w); return true; };
    let guard = 0;
    while (tokens.length < 22 && guard++ < 200) {
      const r = Math.random();
      if (realNew.length && r < 0.45) { if (take(realNew)) continue; }
      else if (real.length > 4 && r < 0.6) { if (take(real)) continue; }
      const len = 2 + rnd(3);
      let w = "";
      for (let k = 0; k < len; k++) w += Math.random() < 0.55 && yeni.length ? pick(yeni) : pick(letters);
      if (w !== tokens[tokens.length - 1]) tokens.push(w);
    }
    if (punct.length) for (let k = 3; k < tokens.length; k += 4) tokens[k] += pick(punct);
    return tokens.join(" ");
  }

  // ---------- durum ----------
  let visible = false, sub = "dersler", session = null, timer = null, showMetinForm = false;
  try { sub = localStorage.getItem("kpss-kt-sub") || "dersler"; } catch (e) {}
  const katip = () => api().getKatip();
  const layout = () => (katip().klavye === "F" ? "F" : "Q");

  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function endSession() { stopTimer(); session = null; }

  async function save() {
    try { await api().saveKatip(); }
    catch (e) { api().showState("Çalışma kaydedilemedi: " + (e?.message || "bağlantını kontrol et.")); }
  }
  function addErr(map, exp, got) {
    const k = `${exp}>${got}`;
    map[k] = (map[k] || 0) + 1;
  }
  const topMap = (m, n) => Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n));

  // ---------- ekran ----------
  function render() {
    if (!visible) return;
    const body = $("ktBody");
    document.querySelectorAll("#pgKatip .kt-tabs .tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.kt === sub)));
    if (sub === "dersler") body.replaceChildren(session && session.tur === "ders" ? lessonView() : lessonList());
    else if (sub === "sinav") body.replaceChildren(examView());
    else body.replaceChildren(analysisView());
    if (session && session.tur === "ders") setTimeout(() => $("ktKeys")?.focus(), 0);
  }

  // ---- ders listesi ----
  function lessonList() {
    const L = layout();
    const k = katip();
    const list = lessonsFor(L);
    const done = list.filter((d) => k.dersler[d.id]?.ok).length;
    const next = list.find((d) => !k.dersler[d.id]?.ok) || list[list.length - 1];
    return h("div", { class: "kt-wrap" },
      h("div", { class: "kt-head" },
        h("div", null,
          h("h3", null, "10 parmak dersleri"),
          h("p", { class: "hint" }, `Parmaklarını temel sıraya koy: sol işaret parmağın `, h("b", null, LAYOUTS[L].home[0].toLocaleUpperCase("tr")), `, sağ işaret parmağın `, h("b", null, LAYOUTS[L].home[1].toLocaleUpperCase("tr")),
            ` tuşunda (tuşlardaki küçük çıkıntıları hisset). Klavyeye bakmadan, ekrandaki klavyeye bakarak yaz.`)),
        h("div", { class: "kt-seg", role: "group", "aria-label": "Klavye türü" },
          h("span", null, "Klavyem"),
          ["Q", "F"].map((t) => h("button", { type: "button", "aria-pressed": String(L === t), onclick: () => { if (layout() !== t) { k.klavye = t; save(); render(); } } }, t + " klavye")))),
      h("div", { class: "kt-progress" },
        h("div", { class: "bar" }, h("i", { style: `width:${Math.round((done / list.length) * 100)}%` })),
        h("span", null, `${done} / ${list.length} ders tamam`),
        h("button", { class: "btn solid sm", type: "button", onclick: () => startLesson(next) }, done ? "Kaldığın yerden devam et" : "İlk derse başla")),
      h("ol", { class: "kt-lessons" }, list.map((d, i) => {
        const r = k.dersler[d.id];
        return h("li", { class: r?.ok ? "ok" : "" },
          h("button", { type: "button", onclick: () => startLesson(d) },
            h("span", { class: "n" }, r?.ok ? "✓" : String(i + 1)),
            h("span", { class: "t" }, h("b", null, d.ad), h("small", null, `hedef ${d.hedef} vuruş/dk · %95 doğruluk`)),
            h("span", { class: "s" }, r ? `en iyi ${fN(r.h)} vuruş/dk · %${fN(r.d)}` : "başlanmadı")));
      })),
      h("p", { class: "fine" }, "Bu bölüm bilgisayar klavyesi içindir. Telefonda çalışmaz. Klavyende Türkçe Q ya da F düzeni seçili olmalı."));
  }

  function startLesson(d) {
    endSession();
    const text = makeText(d, layout());
    session = { tur: "ders", ders: d, text, pos: 0, errs: 0, ok: 0, hk: {}, start: 0, wrongAt: -1, finished: false };
    sub = "dersler";
    render();
  }

  // ---- ders ekranı ----
  function lessonView() {
    const s = session, L = layout(), info = keyInfo(L);
    const chars = [...s.text];
    // Kelimeler satır sonunda bölünmesin: harfler kelime kutularına, boşluklar ayrı
    const charSpan = (c, i) => h("span", { class: "c" + (i < s.pos ? " d" : "") + (i === s.pos ? " cur" : "") + (i === s.wrongAt ? " bad" : "") + (c === " " ? " sp" : "") }, c);
    const parts = [];
    let word = null;
    chars.forEach((c, i) => {
      if (c === " ") { word = null; parts.push(charSpan(c, i)); }
      else { if (!word) { word = h("span", { class: "w" }); parts.push(word); } word.append(charSpan(c, i)); }
    });
    const textBox = h("div", { class: "kt-chars", id: "ktChars", "aria-label": "Yazılacak metin" }, parts);
    const next = chars[s.pos];
    const hint = next == null ? "" : fingerHint(next, info, L);
    const stats = lessonStats();
    return h("div", { class: "kt-wrap" },
      h("div", { class: "kt-head" },
        h("div", null, h("h3", null, s.ders.ad), h("p", { class: "hint" }, `Hedef: ${s.ders.hedef} vuruş/dk ve en az %95 doğruluk. Yanlış tuşta ilerlemez; doğru tuşa bas.`)),
        h("div", { class: "kt-actions" },
          h("button", { class: "btn sm", type: "button", onclick: () => startLesson(s.ders) }, "Yeni metin"),
          h("button", { class: "btn ghost sm", type: "button", onclick: () => { endSession(); render(); } }, "Derslere dön"))),
      h("div", { class: "kt-stats" },
        stat("Süre", fmtSec(stats.sec), "ktSn"), stat("Hız", `${fN(stats.kpm)} vuruş/dk`, "ktKpm"),
        stat("Doğruluk", `%${fN(stats.acc)}`, "ktAcc"), stat("Hata", fN(s.errs), "ktErr")),
      h("div", { class: "kt-type", id: "ktKeys", tabindex: "0", role: "textbox", "aria-label": "Buraya tıklayıp yazmaya başla",
        onkeydown: onLessonKey, onclick: (e) => e.currentTarget.focus() },
        textBox,
        h("p", { class: "kt-finger", id: "ktFinger" }, s.finished ? "" : hint),
        h("p", { class: "kt-focus" }, "Yazmak için buraya tıkla")),
      keyboardView(L, info, next),
      s.finished ? lessonResult() : null);
  }

  function fingerHint(c, info, L) {
    if (c === " ") return "Boşluk: başparmak";
    const base = info[lower(c)] ? lower(c) : LAYOUTS[L].shift[c];
    if (!base || !info[base]) return `“${c}” tuşu`;
    const f = info[base].f;
    const needShift = c !== base;
    return `“${c}”: ${PARMAK[f]} parmak` + (needShift ? ` + ${f <= 3 ? "sağ" : "sol"} Shift` : "");
  }

  function keyboardView(L, info, next) {
    let target = null, shiftSide = null;
    if (next != null) {
      if (next === " ") target = " ";
      else {
        const base = info[lower(next)] ? lower(next) : LAYOUTS[L].shift[next];
        if (base) { target = base; if (next !== base) shiftSide = info[base].f <= 3 ? "R" : "L"; }
      }
    }
    const home = LAYOUTS[L].home;
    const rowEls = LAYOUTS[L].rows.map(([keys, fingers], r) => h("div", { class: "kr r" + r },
      r === 3 ? h("span", { class: "key wide fx" + (shiftSide === "L" ? " next" : "") }, "Shift") : null,
      [...keys].map((k, i) => h("span", { class: `key p${fingers[i] <= 3 ? fingers[i] : 7 - fingers[i]}` + (k === target ? " next" : "") + (home.includes(k) ? " home" : "") }, k.toLocaleUpperCase("tr"))),
      r === 3 ? h("span", { class: "key wide fx" + (shiftSide === "R" ? " next" : "") }, "Shift") : null));
    rowEls.push(h("div", { class: "kr r4" }, h("span", { class: "key space p4" + (target === " " ? " next" : "") }, "boşluk")));
    return h("div", { class: "kt-kb", "aria-hidden": "true" }, rowEls,
      h("div", { class: "kt-legend" }, ["serçe", "yüzük", "orta", "işaret", "başparmak"].map((n, i) => h("span", null, h("i", { class: "p" + i }), n))));
  }

  function lessonStats() {
    const s = session;
    const sec = s.start ? ((s.end || performance.now()) - s.start) / 1000 : 0;
    const kpm = sec > 0 ? (s.ok / sec) * 60 : 0;
    const tot = s.ok + s.errs;
    return { sec, kpm, acc: tot ? (s.ok / tot) * 100 : 100 };
  }

  function onLessonKey(e) {
    const s = session;
    if (!s || s.finished || e.ctrlKey || e.metaKey || (e.altKey && e.key.length !== 1)) return;
    if (e.key === "Tab" || e.key === "Escape") return;
    const key = e.key;
    if (key.length !== 1) { if (key !== "Shift" && key !== "Dead" && key !== "CapsLock") e.preventDefault(); return; }
    e.preventDefault();
    const chars = [...s.text];
    const exp = chars[s.pos];
    if (!s.start) {
      s.start = performance.now();
      timer = setInterval(() => updateLessonStats(), 500);
    }
    if (key === exp) {
      s.ok++; s.pos++; s.wrongAt = -1;
      if (s.pos >= chars.length) return finishLesson();
    } else {
      s.errs++; s.wrongAt = s.pos;
      addErr(s.hk, exp === " " ? "␣" : exp, key === " " ? "␣" : key);
    }
    paintLesson();
  }

  function paintLesson() {
    const s = session, box = $("ktChars");
    if (!box) return;
    const spans = box.querySelectorAll(".c");
    for (let i = Math.max(0, s.pos - 2); i < Math.min(spans.length, s.pos + 2); i++) {
      spans[i].classList.toggle("d", i < s.pos);
      spans[i].classList.toggle("cur", i === s.pos);
      spans[i].classList.toggle("bad", i === s.wrongAt);
    }
    const info = keyInfo(layout());
    const next = [...s.text][s.pos];
    $("ktFinger").textContent = fingerHint(next, info, layout());
    const kb = document.querySelector(".kt-kb");
    if (kb) kb.replaceWith(keyboardView(layout(), info, next));
    spans[s.pos]?.scrollIntoView({ block: "nearest" });
    updateLessonStats();
  }
  function updateLessonStats() {
    if (!session || session.tur !== "ders" || !$("ktSn")) return;
    const st = lessonStats();
    $("ktSn").textContent = fmtSec(st.sec);
    $("ktKpm").textContent = `${fN(st.kpm)} vuruş/dk`;
    $("ktAcc").textContent = `%${fN(st.acc)}`;
    $("ktErr").textContent = fN(session.errs);
  }

  async function finishLesson() {
    const s = session;
    stopTimer();
    s.end = performance.now();
    s.finished = true;
    const st = lessonStats();
    const passed = st.acc >= 95 && st.kpm >= s.ders.hedef;
    s.result = { ...st, passed };
    const k = katip();
    const prev = k.dersler[s.ders.id];
    k.dersler[s.ders.id] = { h: Math.round(Math.max(prev?.h || 0, st.kpm)), d: Math.round(Math.max(prev?.d || 0, st.acc)), n: (prev?.n || 0) + 1, ok: !!(prev?.ok || passed) };
    k.dersGecmis.push({ z: new Date().toISOString(), id: s.ders.id, h: Math.round(st.kpm), d: Math.round(st.acc), hk: topMap(s.hk, 10) });
    render();
    await save();
  }

  function lessonResult() {
    const s = session, r = s.result;
    const list = lessonsFor(layout());
    const idx = list.findIndex((d) => d.id === s.ders.id);
    const nextL = list[idx + 1];
    const weak = Object.entries(topMap(s.hk, 4)).map(([k, n]) => { const [a, b] = k.split(">"); return `${a} yerine ${b} (${n})`; });
    return h("div", { class: "kt-result " + (r.passed ? "pass" : "") },
      h("h4", null, r.passed ? "Ders tamam!" : "Biraz daha çalış"),
      h("p", null, `${fN(r.kpm)} vuruş/dk · %${fN(r.acc)} doğruluk · ${fmtSec(r.sec)}. `,
        r.passed ? "Hedefi geçtin." : r.acc < 95 ? "Önce doğruluğa odaklan: yavaş ama hatasız yaz, hız kendiliğinden gelir." : `Hız hedefi ${s.ders.hedef} vuruş/dk. Aynı dersi bir kez daha dene.`),
      weak.length ? h("p", { class: "hint" }, "Karıştırdıkların: " + weak.join(", ")) : null,
      h("div", { class: "kt-actions" },
        h("button", { class: "btn" + (r.passed ? "" : " solid"), type: "button", onclick: () => startLesson(s.ders) }, "Tekrar"),
        r.passed && nextL ? h("button", { class: "btn solid", type: "button", onclick: () => startLesson(nextL) }, "Sonraki ders: " + nextL.ad) : null));
  }

  // ---- sınav provası ----
  function allTexts() {
    const k = katip();
    return { hazir: (hazir || []).filter((m) => m && m.id && m.metin), benim: (k.metinler || []).filter((m) => m && m.id && m.metin) };
  }
  function examView() {
    const { hazir: hz, benim } = allTexts();
    let secId = null; try { secId = localStorage.getItem("kpss-kt-metin"); } catch (e) {}
    const all = hz.concat(benim);
    const cur = all.find((m) => m.id === secId) || all[0];
    let sure = EXAM_SEC; try { sure = +localStorage.getItem("kpss-kt-sure") || EXAM_SEC; } catch (e) {}
    let geri = true; try { geri = localStorage.getItem("kpss-kt-geri") !== "0"; } catch (e) {}
    if (!hazir) return h("p", { class: "state" }, "Metinler yükleniyor…");
    if (!cur) return h("div", { class: "empty" }, h("strong", null, "Metin yok"), h("span", null, "Bir metin ekleyerek başla."), h("button", { class: "btn solid", type: "button", onclick: () => { showMetinForm = true; render(); } }, "Metin ekle"));
    const active = session && session.tur === "sinav" && session.metin.id === cur.id ? session : null;
    const words = cur.metin.trim().split(/\s+/);

    const sel = h("select", { id: "ktMetin", "aria-label": "Metin", onchange: (e) => { try { localStorage.setItem("kpss-kt-metin", e.target.value); } catch (x) {} endSession(); render(); } },
      h("optgroup", { label: "Hazır metinler" }, hz.map((m) => opt(m.id, `${m.ad}${m.zorluk ? " · " + m.zorluk : ""}`, m.id === cur.id))),
      benim.length ? h("optgroup", { label: "Eklediğim metinler" }, benim.map((m) => opt(m.id, m.ad, m.id === cur.id))) : null);
    const sureSel = h("select", { id: "ktSure", "aria-label": "Süre", onchange: (e) => { try { localStorage.setItem("kpss-kt-sure", e.target.value); } catch (x) {} endSession(); render(); } },
      [[180, "3 dakika (sınav)"], [60, "1 dakika"], [300, "5 dakika"]].map(([v, t]) => opt(String(v), t, v === sure)));
    const geriCb = h("input", { type: "checkbox", id: "ktGeri", onchange: (e) => { try { localStorage.setItem("kpss-kt-geri", e.target.checked ? "1" : "0"); } catch (x) {} } });
    geriCb.checked = geri;

    const textBox = h("div", { class: "kt-words", id: "ktWords" }, words.map((w, i) => h("span", { class: i === 0 ? "cur" : "" }, w)));
    const ta = h("textarea", { id: "ktInput", class: "kt-input", rows: "4", spellcheck: "false", autocomplete: "off", autocorrect: "off", autocapitalize: "off",
      placeholder: "Metni buraya yaz. İlk tuşa bastığında süre başlar.", oninput: onExamInput, onkeydown: onExamKey, onpaste: (e) => e.preventDefault(), ondrop: (e) => e.preventDefault() });
    if (active && active.finished) ta.disabled = true;
    const mine = benim.some((m) => m.id === cur.id);

    return h("div", { class: "kt-wrap" },
      h("div", { class: "kt-rule" }, h("b", null, "Sınav koşulu: "), `${EXAM_SEC / 60} dakikada en az ${EXAM_WORDS} kelimeyi yanlışsız yaz. Hatalı kelimeler sonuçtan düşülür. Sınav metinleri sınavdan en az bir hafta önce Adalet Bakanlığı'nın sitesinde yayımlanır; yayımlanınca `, h("button", { class: "linkbtn", type: "button", onclick: () => { showMetinForm = true; render(); } }, "buraya ekle"), " ve onlarla çalış."),
      h("div", { class: "kt-controls" },
        h("label", { class: "fld" }, h("span", null, "Metin"), sel),
        h("label", { class: "fld" }, h("span", null, "Süre"), sureSel),
        h("label", { class: "chk", for: "ktGeri" }, geriCb, "Geri silmeye izin ver"),
        h("button", { class: "btn sm", type: "button", onclick: () => { showMetinForm = true; render(); } }, "Metin ekle"),
        mine ? h("button", { class: "btn ghost sm", type: "button", onclick: () => removeText(cur) }, "Bu metni sil") : null),
      showMetinForm ? metinForm() : null,
      h("div", { class: "kt-stats" },
        stat("Kalan süre", fmtSec(sure), "ktLeft"), stat("Doğru kelime", "0", "ktD"), stat("Yanlış", "0", "ktY"), stat(`${EXAM_SEC / 60} dk tahmini`, "–", "ktEst")),
      textBox, ta,
      h("div", { class: "kt-actions" },
        h("button", { class: "btn", type: "button", onclick: () => finishExam(true) }, "Bitir"),
        h("button", { class: "btn ghost", type: "button", onclick: () => { endSession(); render(); setTimeout(() => $("ktInput")?.focus(), 0); } }, "Baştan başla")),
      h("div", { id: "ktSonuc" }, active && active.finished ? examResult(active) : null));
  }
  const opt = (v, t, sel) => { const o = h("option", { value: v }, t); if (sel) o.selected = true; return o; };
  const stat = (k, v, id) => h("div", { class: "st" }, h("span", null, k), h("b", { id }, v));
  const fmtSec = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

  function currentExamText() {
    const id = $("ktMetin")?.value;
    const { hazir: hz, benim } = allTexts();
    return hz.concat(benim).find((m) => m.id === id);
  }
  function onExamKey(e) {
    if ((e.key === "Backspace" || e.key === "Delete") && !$("ktGeri")?.checked) e.preventDefault();
  }
  function scoreExam(targetWords, value, final) {
    const typed = value.split(/\s+/).filter(Boolean);
    const endsSpace = /\s$/.test(value);
    const complete = final ? typed.length : (endsSpace ? typed.length : Math.max(0, typed.length - 1));
    let d = 0, y = 0;
    const status = [];
    const hk = {}, hw = [];
    for (let i = 0; i < complete; i++) {
      const t = typed[i], w = targetWords[i];
      if (w === undefined) { y++; status.push("bad"); continue; }
      if (t === w) { d++; status.push("ok"); }
      else {
        // son kelime eksik kaldıysa (süre doldu) yanlış sayma
        if (final && i === typed.length - 1 && !endsSpace && w.startsWith(t)) { status.push(""); continue; }
        y++; status.push("bad");
        if (final) {
          hw.push(w);
          const n = Math.max(t.length, w.length);
          let c = 0;
          for (let j = 0; j < n && c < 3; j++) if (t[j] !== w[j]) { addErr(hk, w[j] || "∅", t[j] || "∅"); c++; }
        }
      }
    }
    return { d, y, status, cur: complete, hk, hw };
  }
  function onExamInput(e) {
    const m = currentExamText();
    if (!m) return;
    const words = m.metin.trim().split(/\s+/);
    if (!session || session.tur !== "sinav" || session.metin.id !== m.id) {
      let sure = EXAM_SEC; try { sure = +localStorage.getItem("kpss-kt-sure") || EXAM_SEC; } catch (x) {}
      endSession();
      session = { tur: "sinav", metin: m, words, sure, start: performance.now(), finished: false };
      timer = setInterval(tickExam, 250);
    }
    if (session.finished) return;
    const r = scoreExam(words, e.target.value, false);
    const spans = $("ktWords").children;
    for (let i = 0; i < spans.length; i++) {
      spans[i].className = i < r.cur ? r.status[i] : i === r.cur ? "cur" : "";
    }
    spans[r.cur]?.scrollIntoView({ block: "nearest" });
    $("ktD").textContent = fN(r.d); $("ktY").textContent = fN(r.y);
    const sec = (performance.now() - session.start) / 1000;
    if (sec > 5) $("ktEst").textContent = `${fN((r.d / sec) * EXAM_SEC)} kelime`;
    if (r.cur >= words.length) finishExam(false);
  }
  function tickExam() {
    if (!session || session.tur !== "sinav" || session.finished) return stopTimer();
    const left = session.sure - (performance.now() - session.start) / 1000;
    if ($("ktLeft")) $("ktLeft").textContent = fmtSec(left);
    if (left <= 0) finishExam(false);
  }
  async function finishExam(manual) {
    const s = session;
    if (!s || s.tur !== "sinav" || s.finished) { if (manual) api().toast("Önce yazmaya başla", null); return; }
    stopTimer();
    s.finished = true;
    const sec = Math.min(s.sure, (performance.now() - s.start) / 1000);
    const value = $("ktInput")?.value || "";
    const r = scoreExam(s.words, value, true);
    if ($("ktInput")) $("ktInput").disabled = true;
    s.result = { sec, ...r };
    if (sec >= 20 && r.d + r.y > 0) {
      const k = katip();
      k.sonuclar.push({ z: new Date().toISOString(), m: s.metin.id, ma: s.metin.ad, sure: s.sure, sn: Math.round(sec), d: r.d, y: r.y, hk: topMap(r.hk, 10), hw: r.hw.slice(0, 8) });
      s.saved = true;
      save();
    }
    $("ktSonuc")?.replaceChildren(examResult(s));
    $("ktSonuc")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function examResult(s) {
    const r = s.result;
    const d3 = r.sec > 0 ? Math.round((r.d / r.sec) * EXAM_SEC) : 0;
    const net = r.d - r.y;
    const isExam = s.sure === EXAM_SEC;
    const pass = (isExam ? r.d : d3) >= EXAM_WORDS && r.y === 0;
    const near = (isExam ? r.d : d3) >= EXAM_WORDS;
    let msg;
    if (pass) msg = `Sınav ölçüsünü geçtin: ${EXAM_SEC / 60} dakikada ${isExam ? r.d : d3} kelime, hatasız.`;
    else if (near) msg = `${EXAM_WORDS} kelimeyi geçtin ama ${r.y} hatan var. Sınavda hatalar düşülür; netin ${net}. Biraz yavaşlayıp hatasız yazmaya çalış.`;
    else msg = `Hedefe ${EXAM_WORDS - (isExam ? r.d : d3)} kelime kaldı. ${r.y ? `${r.y} hatalı kelime var. ` : ""}Düzenli çalışmayla bu fark kapanır.`;
    const early = isExam && r.sec < EXAM_SEC - 1;
    return h("div", { class: "kt-result " + (pass ? "pass" : "") },
      h("h4", null, `${r.d} doğru · ${r.y} yanlış · net ${net}`),
      h("p", null, msg, !isExam || early ? ` (${fmtSec(r.sec)} sürede yazdın; bu hızla ${EXAM_SEC / 60} dakikada yaklaşık ${d3} kelime eder.)` : ""),
      r.hw.length ? h("p", { class: "hint" }, "Yanlış yazdığın kelimeler: " + r.hw.slice(0, 8).join(", ")) : null,
      s.saved ? h("p", { class: "fine" }, "Sonuç analizine kaydedildi.") : h("p", { class: "fine" }, "20 saniyeden kısa denemeler kaydedilmez."));
  }

  // ---- metin ekleme ----
  function metinForm() {
    const ad = h("input", { id: "ktAd", placeholder: "Ör. 2026 Adalet Bakanlığı sınav metni 1", maxlength: "80" });
    const tx = h("textarea", { id: "ktTx", rows: "6", placeholder: "Metni buraya yapıştır…" });
    const err = h("p", { class: "err", hidden: true });
    return h("form", { class: "kt-form", onsubmit: async (e) => {
      e.preventDefault();
      const a = ad.value.trim(), t = tx.value.replace(/\s+/g, " ").trim();
      const wc = t ? t.split(" ").length : 0;
      if (!a || wc < 30) { err.textContent = "Bir ad yaz ve en az 30 kelimelik bir metin yapıştır."; err.hidden = false; return; }
      const k = katip();
      if ((k.metinler || []).length >= 30) { err.textContent = "En fazla 30 metin ekleyebilirsin; eskilerden birini sil."; err.hidden = false; return; }
      const m = { id: "u" + Date.now().toString(36), ad: a.slice(0, 80), metin: t.slice(0, 6000) };
      k.metinler.push(m);
      try { localStorage.setItem("kpss-kt-metin", m.id); } catch (x) {}
      showMetinForm = false; endSession(); render();
      await save();
      api().toast("Metin eklendi", null);
    } },
      h("div", { class: "field s6" }, h("label", { for: "ktAd" }, "Metnin adı"), ad),
      h("div", { class: "field s6" }, h("label", { for: "ktTx" }, "Metin"), tx, h("span", { class: "help" }, "Adalet Bakanlığı'nın yayımladığı sınav metinlerini aynen yapıştır. Yalnızca sen görürsün.")),
      err,
      h("div", { class: "kt-actions" }, h("button", { class: "btn solid sm", type: "submit" }, "Kaydet"), h("button", { class: "btn ghost sm", type: "button", onclick: () => { showMetinForm = false; render(); } }, "Vazgeç")));
  }
  async function removeText(m) {
    const k = katip();
    k.metinler = (k.metinler || []).filter((x) => x.id !== m.id);
    try { localStorage.removeItem("kpss-kt-metin"); } catch (x) {}
    endSession(); render();
    await save();
    api().toast(`“${m.ad}” silindi`, null);
  }

  // ---- analiz ----
  function analysisView() {
    const k = katip();
    const res = (k.sonuclar || []).filter((r) => r && typeof r.d === "number");
    const d3 = (r) => (r.sn > 0 ? Math.round((r.d / r.sn) * EXAM_SEC) : 0);
    const exam3 = res.filter((r) => r.sure === EXAM_SEC);
    const best = res.length ? Math.max(...res.map((r) => (r.sure === EXAM_SEC ? r.d : d3(r)))) : null;
    const last5 = res.slice(-5);
    const avg5 = last5.length ? Math.round(last5.reduce((s, r) => s + (r.sure === EXAM_SEC ? r.d : d3(r)), 0) / last5.length) : null;
    const err5 = last5.length ? (last5.reduce((s, r) => s + r.y, 0) / last5.length) : null;
    const list = lessonsFor(layout());
    const doneN = list.filter((d) => k.dersler[d.id]?.ok).length;
    const lessons = (k.dersGecmis || []).filter((x) => x && typeof x.h === "number");
    const bestKpm = lessons.length ? Math.max(...lessons.map((x) => x.h)) : null;

    // zayıf harfler: son 30 ders + son 20 prova
    const agg = {};
    lessons.slice(-30).concat(res.slice(-20)).forEach((x) => Object.entries(x.hk || {}).forEach(([key, n]) => {
      const [e, g] = key.split(">");
      if (!e || e === "∅") return; // fazladan yazılan harfler bir tuş zayıflığı değil
      agg[e] = agg[e] || { n: 0, g: {} };
      agg[e].n += n; agg[e].g[g] = (agg[e].g[g] || 0) + n;
    }));
    const weak = Object.entries(agg).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
    const wordAgg = {};
    res.slice(-20).forEach((r) => (r.hw || []).forEach((w) => { wordAgg[w] = (wordAgg[w] || 0) + 1; }));
    const weakWords = Object.entries(wordAgg).sort((a, b) => b[1] - a[1]).slice(0, 10);

    const tips = [];
    if (!res.length && !lessons.length) tips.push("Henüz çalışma yok. 10 parmak derslerinin ilkinden başla; her gün 15–20 dakika yeterli.");
    if (doneN < list.length && doneN < 9) tips.push(`10 parmak derslerinde ${doneN}/${list.length} ders tamam. Temel dersleri bitirmeden hız çalışması yapma; yanlış alışkanlık sonradan zor düzelir.`);
    if (avg5 != null && avg5 < 60) tips.push("Son denemelerinde ortalama 60 kelimenin altındasın. Önce dersleri tamamla, sonra her gün en az iki sınav provası yap.");
    if (avg5 != null && avg5 >= 60 && avg5 < EXAM_WORDS) tips.push(`Ortalaman ${avg5}; hedefe ${EXAM_WORDS - avg5} kelime var. 1 dakikalık kısa provalarla tempo çalış, ardından 3 dakikalık prova yap.`);
    if (err5 != null && err5 >= 3) tips.push(`Denemelerde ortalama ${fN(err5, 1)} hatan var. Sınavda hatalar düşüldüğü için hızdan önce doğruluğa odaklan.`);
    if (avg5 != null && avg5 >= EXAM_WORDS && (err5 ?? 0) < 1) tips.push("Sınav temposundasın. Bakanlık metinlerini yayımladığında onları ekleyip her gün prova et.");
    const ii = weak.find(([e]) => e === "ı" || e === "i");
    if (ii) tips.push("ı ile i'yi karıştırıyorsun. Bu harfler Türkçe metinlerde çok sık geçer; ilgili dersi tekrar et.");
    if (weak.some(([e]) => /[A-ZÇĞİÖŞÜ]/.test(e))) tips.push("Büyük harflerde zorlanıyorsun: Shift'e karşı eldeki serçe parmakla bas. “Büyük harfler” dersini tekrar et.");
    if (weak.some(([e]) => /\d/.test(e))) tips.push("Rakamlarda hata yapıyorsun. Tutanaklarda tarih ve dosya numarası çok geçer; “Rakamlar” dersini tekrar et.");

    return h("div", { class: "kt-wrap" },
      h("div", { class: "kt-tiles" },
        tile("En iyi sonuç", best != null ? `${best} kelime` : "—", `${EXAM_SEC / 60} dakikada doğru kelime`),
        tile("Son 5 ortalama", avg5 != null ? `${avg5} kelime` : "—", avg5 != null ? (avg5 >= EXAM_WORDS ? "hedefin üstünde" : `hedefe ${EXAM_WORDS - avg5} kelime`) : `hedef ${EXAM_WORDS}`),
        tile("Ortalama hata", err5 != null ? fN(err5, 1) : "—", "son 5 provada, kelime"),
        tile("10 parmak", `${doneN}/${list.length}`, bestKpm ? `en hızlı ${bestKpm} vuruş/dk` : "ders tamamlandı")),
      h("section", { class: "kt-card" }, h("h4", null, `Sınav provaları · ${EXAM_SEC / 60} dakikada doğru kelime`), chart(res, d3)),
      h("div", { class: "kt-two" },
        h("section", { class: "kt-card" }, h("h4", null, "En çok karıştırdığın harfler"),
          weak.length ? h("ul", { class: "kt-weak" }, weak.map(([e, v]) => {
            const g = Object.entries(v.g).sort((a, b) => b[1] - a[1])[0];
            return h("li", null, h("span", { class: "key" }, e === "␣" ? "boşluk" : e), h("span", null, `${v.n} hata`, g ? h("small", null, ` · çoğunlukla “${g[0] === "␣" ? "boşluk" : g[0]}” yazmışsın`) : null));
          })) : h("p", { class: "hint" }, "Yeterli veri yok. Biraz ders ve prova yapınca burada görünecek.")),
        h("section", { class: "kt-card" }, h("h4", null, "Sık yanlış yazdığın kelimeler"),
          weakWords.length ? h("p", { class: "kt-wordlist" }, weakWords.map(([w, n]) => h("span", null, w, h("small", null, ` ×${n}`)))) : h("p", { class: "hint" }, "Henüz yanlış kelime kaydı yok."))),
      tips.length ? h("section", { class: "kt-card tips" }, h("h4", null, "Sana önerilerim"), h("ul", null, tips.map((t) => h("li", null, t)))) : null,
      res.length ? h("section", { class: "kt-card" }, h("h4", null, "Son provalar"),
        h("div", { class: "kt-table" }, h("table", null,
          h("thead", null, h("tr", null, ["Tarih", "Metin", "Süre", "Doğru", "Yanlış", "Net", `${EXAM_SEC / 60} dk karşılığı`].map((t) => h("th", null, t)))),
          h("tbody", null, res.slice(-12).reverse().map((r) => h("tr", null,
            h("td", null, fDT.format(new Date(r.z))), h("td", null, r.ma || "—"), h("td", null, fmtSec(r.sn)),
            h("td", null, String(r.d)), h("td", null, String(r.y)), h("td", null, String(r.d - r.y)), h("td", null, String(r.sure === EXAM_SEC ? r.d : d3(r))))))))) : null);
  }
  const tile = (k, v, s) => h("div", { class: "kt-tile" }, h("span", null, k), h("b", null, v), h("small", null, s));

  function chart(res, d3) {
    const pts = res.slice(-30).map((r) => ({ v: r.sure === EXAM_SEC ? r.d : d3(r), r }));
    if (pts.length < 2) return h("p", { class: "hint" }, "Grafik için en az 2 sınav provası yap.");
    const W = Math.round(Math.max(320, Math.min(640, (window.innerWidth || 640) - 70))), H = W < 480 ? 200 : 220, L = 34, R = 14, T = 14, B = 26;
    const maxV = Math.max(120, ...pts.map((p) => p.v)) ;
    const top = Math.ceil(maxV / 30) * 30;
    const x = (i) => L + (i * (W - L - R)) / (pts.length - 1);
    const y = (v) => T + (1 - v / top) * (H - T - B);
    const ns = "http://www.w3.org/2000/svg";
    const el = (tag, attrs, txt) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (txt != null) e.textContent = txt; return e; };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "kt-chart", role: "img", "aria-label": `Son ${pts.length} provada doğru kelime sayısı; hedef ${EXAM_WORDS}` });
    for (let v = 0; v <= top; v += 30) {
      svg.append(el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "grid" }));
      svg.append(el("text", { x: L - 6, y: y(v) + 4, class: "ax", "text-anchor": "end" }, String(v)));
    }
    svg.append(el("line", { x1: L, x2: W - R, y1: y(EXAM_WORDS), y2: y(EXAM_WORDS), class: "target" }));
    svg.append(el("text", { x: W - R, y: y(EXAM_WORDS) - 6, class: "ax tl", "text-anchor": "end" }, `hedef ${EXAM_WORDS}`));
    svg.append(el("path", { d: pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" "), class: "line" }));
    const tip = h("div", { class: "kt-tip", hidden: true });
    pts.forEach((p, i) => {
      const last = i === pts.length - 1;
      svg.append(el("circle", { cx: x(i), cy: y(p.v), r: last ? 5 : 4, class: "dot" + (last ? " last" : "") }));
      const hit = el("circle", { cx: x(i), cy: y(p.v), r: 14, class: "hit", tabindex: "0" });
      const show = () => {
        tip.textContent = `${fD.format(new Date(p.r.z))} · ${p.v} doğru, ${p.r.y} yanlış` + (p.r.sure !== EXAM_SEC ? ` (${fmtSec(p.r.sn)} sürede)` : "");
        tip.hidden = false;
        tip.style.left = `${Math.min(80, Math.max(20, (x(i) / W) * 100))}%`; tip.style.top = `${(y(p.v) / H) * 100}%`;
      };
      hit.addEventListener("mouseenter", show); hit.addEventListener("focus", show);
      hit.addEventListener("mouseleave", () => (tip.hidden = true)); hit.addEventListener("blur", () => (tip.hidden = true));
      svg.append(hit);
    });
    const lastP = pts[pts.length - 1];
    svg.append(el("text", { x: x(pts.length - 1) - 8, y: y(lastP.v) - 10, class: "ax lv", "text-anchor": "end" }, String(lastP.v)));
    return h("div", { class: "kt-chartwrap" }, svg, tip);
  }

  // ---------- dışa açık ----------
  window.Katiplik = {
    show() { visible = true; loadHazir(); render(); },
    hide() { visible = false; endSession(); },
    reset() { endSession(); showMetinForm = false; },
    setSub(s) { if (s === sub) return; sub = s; try { localStorage.setItem("kpss-kt-sub", s); } catch (e) {} if (session && session.tur === "ders" && s !== "dersler") endSession(); if (session && session.tur === "sinav" && s !== "sinav") endSession(); render(); },
  };
})();
