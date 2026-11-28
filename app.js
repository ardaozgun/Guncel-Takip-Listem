(() => {
  "use strict";

  const TURLER = ["P3", "P93", "P94", "P10", "P48", "P121", "KPSS-B", "Diğer"];
  const DURUMLAR = [
    ["takipte", "Başvurmadım"], ["basvurdum", "Başvurdum"], ["sinav", "Sınav / mülakat"],
    ["kazandim", "Kazandım"], ["olmadi", "Olmadı"], ["vazgectim", "Vazgeçtim"],
  ];
  const DURUM_AD = Object.fromEntries(DURUMLAR);
  const APPLIED = new Set(["basvurdum", "sinav", "kazandim", "olmadi"]);
  const $ = (id) => document.getElementById(id);

  // ---------- Supabase ----------
  const cfg = window.KPSS_CONFIG || {};
  const configured = cfg.supabaseUrl && cfg.supabaseAnonKey && !/BURAYA/.test(cfg.supabaseUrl + cfg.supabaseAnonKey);
  const sb = configured && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  let user = null, items = [], scores = {}, loaded = false, query = "", editingId = null, dayFilter = null;
  let cvData = null, cvLoading = false;
  let hiddenCv = new Set(), showHidden = false;
  let isAdmin = false; // Supabase'deki yoneticiler tablosuna göre
  let okunan = new Set(); // kapatılan yönetici mesajları
  // Kâtiplik çalışması: klavye türü, ders sonuçları, sınav provaları, eklenen metinler
  const emptyKatip = () => ({ klavye: null, dersler: {}, dersGecmis: [], sonuclar: [], metinler: [] });
  let katip = emptyKatip();
  function normKatip(k) {
    const e = emptyKatip();
    if (!k || typeof k !== "object") return e;
    return {
      klavye: k.klavye === "F" || k.klavye === "Q" ? k.klavye : null,
      dersler: k.dersler && typeof k.dersler === "object" ? k.dersler : {},
      dersGecmis: Array.isArray(k.dersGecmis) ? k.dersGecmis : [],
      sonuclar: Array.isArray(k.sonuclar) ? k.sonuclar : [],
      metinler: Array.isArray(k.metinler) ? k.metinler : [],
    };
  } // üyenin Claude Verileri'nden kaldırdığı ilanlar
  const openRows = new Set();
  let view = "yapilacak";
  try { view = localStorage.getItem("kpss-view") || "yapilacak"; } catch (e) {}
  if (!["yapilacak", "basvurdum", "arsiv", "tumu"].includes(view)) view = "yapilacak";
  const now0 = new Date();
  let calMonth = new Date(now0.getFullYear(), now0.getMonth(), 1);

  // ---------- yardımcılar ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
    return el;
  }
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parse = (s) => { if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const daysLeft = (s) => { const d = parse(s); return d ? Math.round((d - today()) / 86400000) : null; };
  const fMon = new Intl.DateTimeFormat("tr-TR", { month: "short" });
  const fMonLong = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric" });
  const fWd = new Intl.DateTimeFormat("tr-TR", { weekday: "short" });
  const fWdLong = new Intl.DateTimeFormat("tr-TR", { weekday: "long" });
  const fLong = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long" });
  const fDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  const fDM = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" });
  const fShort = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
  const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const fN = (n) => n.toLocaleString("tr-TR", { maximumFractionDigits: 3 });
  const safeUrl = (u) => (typeof u === "string" && /^https:\/\//i.test(u.trim())) ? u.trim() : null;
  const durumOf = (it) => DURUM_AD[it.durum] ? it.durum : "takipte";
  const isOpen = (it) => { const d = daysLeft(it.sonBasvuru); return d == null || d >= 0; };
  const steps = (it) => Array.isArray(it.adimlar) ? it.adimlar.filter((s) => s && typeof s.t === "string") : [];
  const byDeadline = (a, b) => (a.sonBasvuru || "9999").localeCompare(b.sonBasvuru || "9999");

  // Başvuru penceresi: açılış günü 00:00, son gün 23:59
  const openAt = (it) => { const d = parse(it.baslangic); return d ? d.getTime() : null; };
  const endAt = (it) => { const d = parse(it.sonBasvuru); return d ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59).getTime() : null; };
  const notYetOpen = (it) => { const o = openAt(it); return o != null && o > Date.now(); };
  function cdText(target) {
    const ms = target - Date.now();
    if (ms <= 0) return null;
    const d = Math.floor(ms / 864e5), hh = Math.floor((ms % 864e5) / 36e5), mm = Math.floor((ms % 36e5) / 6e4);
    return d >= 1 ? `${d} gün ${hh} sa` : hh >= 1 ? `${hh} sa ${mm} dk` : `${mm} dk`;
  }
  const monAbbr = (d) => fMon.format(d).replace(".", "");

  function leaf(date, tone, extra, label) {
    if (!date && label) extra = (extra ? extra + " " : "") + "none";
    return h("div", { class: "leaf" + (tone ? " " + tone : "") + (extra ? " " + extra : ""), "aria-hidden": "true" },
      h("span", { class: "lm" }, date ? monAbbr(date) : "—"),
      h("span", { class: "ld" }, date ? date.getDate() : "?"),
      h("span", { class: "lw" }, label || (date ? fWd.format(date).replace(".", "") : "")));
  }
  // Solda her zaman başvuru başlangıcı; girilmemişse boş yaprak ("başlangıç yok"), son gün sağdaki sayaçta
  function leafDate(x) {
    const b = parse(x.baslangic);
    return b ? { date: b, label: "başlangıç" } : { date: null, label: "başlangıç" };
  }
  const dateTitle = (x) => [parse(x.baslangic) ? "Başvuru başlangıcı: " + fDate.format(parse(x.baslangic)) : null,
    parse(x.sonBasvuru) ? "Son başvuru: " + fDate.format(parse(x.sonBasvuru)) : null].filter(Boolean).join(" · ");

  // DB satırı <-> uygulama nesnesi
  const MAP = { sonBasvuru: "son_basvuru", puanTuru: "puan_turu", minPuan: "min_puan", basvuruTarihi: "basvuru_tarihi", not: "notlar",
    kurum: "kurum", kadro: "kadro", baslangic: "baslangic", kontenjan: "kontenjan", sehir: "sehir", egitim: "egitim", durum: "durum", link: "link", adimlar: "adimlar" };
  function toRow(obj) {
    const r = {};
    for (const [k, v] of Object.entries(obj)) if (MAP[k]) r[MAP[k]] = v;
    r.updated_at = new Date().toISOString();
    return r;
  }
  function fromRow(r) {
    const it = { id: r.id, eklenme: r.created_at };
    for (const [k, col] of Object.entries(MAP)) it[k] = r[col] ?? null;
    return it;
  }

  function paintToday() {
    const t = today();
    for (const [m, d, w] of [["tM", "tD", "tW"], ["pM", "pD", "pW"]]) {
      if ($(m)) { $(m).textContent = monAbbr(t); $(d).textContent = t.getDate(); $(w).textContent = fWdLong.format(t); }
    }
    $("todayTxt").textContent = fLong.format(t);
  }
  paintToday();

  // ---------- sınıflama ----------
  function buckets() {
    const todo = [], applied = [], missed = [];
    for (const it of items) {
      const s = durumOf(it);
      if (APPLIED.has(s)) applied.push(it);
      else if (s === "vazgectim" || !isOpen(it)) missed.push(it);
      else todo.push(it);
    }
    return { todo, applied, missed };
  }
  function matches(it) {
    if (dayFilter && it.sonBasvuru !== dayFilter && it.baslangic !== dayFilter) return false;
    const q = query.trim().toLocaleLowerCase("tr");
    if (!q) return true;
    return [it.kurum, it.kadro, it.sehir, it.puanTuru, it.not].filter(Boolean).join(" ").toLocaleLowerCase("tr").includes(q);
  }
  function groupsFor(b) {
    if (dayFilter) return [{ title: "", cls: "", items: items.slice().sort(byDeadline) }];
    if (view === "yapilacak") {
      const g = [
        { title: "Son 3 gün", cls: "g-red", items: [] },
        { title: "Bu hafta", cls: "", items: [] },
        { title: "Bu ay", cls: "", items: [] },
        { title: "Daha ileride", cls: "", items: [] },
        { title: "Başvurusu henüz açılmadı", cls: "", items: [] },
      ];
      for (const it of b.todo) {
        if (notYetOpen(it)) { g[4].items.push(it); continue; }
        const d = daysLeft(it.sonBasvuru);
        (d == null ? g[3] : d <= 3 ? g[0] : d <= 7 ? g[1] : d <= 31 ? g[2] : g[3]).items.push(it);
      }
      g.slice(0, 4).forEach((x) => x.items.sort(byDeadline));
      g[4].items.sort((a, c) => openAt(a) - openAt(c));
      return g;
    }
    if (view === "basvurdum") {
      const order = [["sinav", "Sınav / mülakat aşamasında"], ["basvurdum", "Sonuç bekleniyor"], ["kazandim", "Kazandıklarım"], ["olmadi", "Olmayanlar"]];
      return order.map(([s, title]) => ({ title, cls: "", items: b.applied.filter((i) => durumOf(i) === s).sort((x, y) => (y.basvuruTarihi || "").localeCompare(x.basvuruTarihi || "")) }));
    }
    if (view === "arsiv") {
      return [
        { title: "Süresi geçti, başvurmadım", cls: "", items: b.missed.filter((i) => durumOf(i) !== "vazgectim").sort((a, c) => byDeadline(c, a)) },
        { title: "Vazgeçtiklerim", cls: "", items: b.missed.filter((i) => durumOf(i) === "vazgectim").sort((a, c) => byDeadline(c, a)) },
      ];
    }
    const all = items.slice().sort((a, c) => { const oa = isOpen(a), oc = isOpen(c); return oa !== oc ? (oa ? -1 : 1) : oa ? byDeadline(a, c) : byDeadline(c, a); });
    return [{ title: "", cls: "", items: all }];
  }

  // ---------- çizim ----------
  function render() {
    if (!loaded) return;
    renderClaude();
    const b = buckets();
    $("cYap").textContent = b.todo.length || "";
    $("cBas").textContent = b.applied.length || "";
    $("cArs").textContent = b.missed.length || "";
    $("cTum").textContent = items.length || "";
    document.querySelectorAll("#pgDefter .bar .tab").forEach((t) => t.setAttribute("aria-selected", String(!dayFilter && t.dataset.v === view)));
    renderToday(b.todo);
    renderCal();

    $("dayChip").hidden = !dayFilter;
    if (dayFilter) $("dayChipTxt").replaceChildren(h("b", null, fLong.format(parse(dayFilter))), " gününe ait ilanlar");

    const wrap = $("groups");
    if (!items.length) {
      wrap.replaceChildren(h("div", { class: "empty" },
        h("strong", null, "Defterin boş"),
        h("span", null, "Takip ettiğin ilk ilanı ekle. İlan yazısını yapıştırırsan tarihler ve puan türü kendiliğinden dolar."),
        h("button", { class: "btn solid", type: "button", onclick: () => openForm(null) }, "+ İlk ilanı ekle")));
      return;
    }
    const gs = groupsFor(b).map((g) => ({ ...g, items: g.items.filter(matches) })).filter((g) => g.items.length);
    if (!gs.length) {
      const msg = dayFilter ? ["O gün için ilan yok", "Takvimden başka bir gün seç."]
        : query ? ["Aramana uyan ilan yok", "Başka bir kelime dene ya da aramayı temizle."]
        : view === "yapilacak" ? ["Bekleyen başvurun yok", "Açık ilanların hepsine başvurmuşsun. Yeni bir ilan bulduğunda ekle."]
        : view === "basvurdum" ? ["Henüz başvuru işaretlemedin", "Başvurduğun ilanda “Başvurdum” düğmesine bastığında burada görünür."]
        : ["Kaçırdığın ilan yok", "Süresi başvurmadan dolan ilanlar burada toplanır."];
      wrap.replaceChildren(h("div", { class: "empty" }, h("strong", null, msg[0]), h("span", null, msg[1])));
      return;
    }
    wrap.replaceChildren(...gs.map((g) => h("section", { class: "group " + g.cls },
      g.title ? h("h3", null, g.title, h("span", { class: "c" }, g.items.length)) : null,
      h("div", { class: "rows" }, g.items.map(row)))));
  }

  function renderToday(todo) {
    const box = $("todayBox");
    const opened = todo.filter((i) => !notYetOpen(i) && daysLeft(i.sonBasvuru) != null);
    const lastDay = opened.filter((i) => daysLeft(i.sonBasvuru) === 0);
    const week = opened.filter((i) => daysLeft(i.sonBasvuru) <= 7);
    const opensToday = todo.filter((i) => i.baslangic && daysLeft(i.baslangic) === 0);
    $("tLeaf").className = "leaf big" + (lastDay.length ? " red" : "");

    let head;
    if (!items.length) head = h("h2", null, "Hoş geldin. İlk ilanını ekleyince burada ne zaman ne yapman gerektiği yazacak.");
    else if (lastDay.length) head = h("h2", null, "Bugün ", h("em", null, `${lastDay.length} ilanın son günü`), ". Henüz başvurmadın.");
    else if (week.length) head = h("h2", null, `Bu hafta ${week.length} ilanın başvurusu bitiyor.`);
    else if (opened.length) head = h("h2", null, "Bu hafta biten ilan yok. Acele etmen gereken bir şey görünmüyor.");
    else head = h("h2", null, "Şu an başvurusu açık, bekleyen ilanın yok.");

    const kids = [head];
    if (opensToday.length) kids.push(h("div", { class: "nextline" }, h("span", { class: "k" }, "Bugün açılan başvuru"), h("span", { class: "t" }, opensToday.map((i) => i.kadro).join(", "))));
    const next = opened.slice().sort(byDeadline)[0];
    if (next) {
      const d = daysLeft(next.sonBasvuru);
      kids.push(h("div", { class: "nextline" },
        h("span", { class: "k" }, "Sıradaki son tarih"),
        h("span", { class: "t" }, next.kadro || "Kadro yok"),
        h("span", { class: "s" }, [next.kurum, fDM.format(parse(next.sonBasvuru))].filter(Boolean).join(" · ") + " · bitişe ",
          h("b", { class: d <= 3 ? "red" : null, "data-cd": String(endAt(next)) }, cdText(endAt(next)) || "–")),
        h("button", { class: "btn solid", type: "button", onclick: () => setStatus(next, "basvurdum") }, "Başvurdum")));
    } else {
      const up = todo.filter(notYetOpen).sort((a, c) => openAt(a) - openAt(c))[0];
      if (up) kids.push(h("div", { class: "nextline" },
        h("span", { class: "k" }, "Sıradaki açılış"),
        h("span", { class: "t" }, up.kadro || "Kadro yok"),
        h("span", { class: "s" }, [up.kurum, fDM.format(parse(up.baslangic))].filter(Boolean).join(" · ") + " · açılışa ",
          h("b", { "data-cd": String(openAt(up)) }, cdText(openAt(up)) || "–"))));
    }
    box.replaceChildren(...kids);
  }

  function renderCal() {
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    const marks = {};
    const add = (key, cls) => { (marks[key] = marks[key] || new Set()).add(cls); };
    for (const it of items) {
      const s = durumOf(it);
      if (it.sonBasvuru) add(it.sonBasvuru, APPLIED.has(s) || s === "vazgectim" ? "a" : "d");
      if (it.baslangic && s === "takipte") add(it.baslangic, "o");
    }
    const first = new Date(y, m, 1);
    const lead = (first.getDay() + 6) % 7; // haftayı pazartesi başlat
    const days = new Date(y, m + 1, 0).getDate();
    const tISO = iso(today());
    const cells = [];
    ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"].forEach((w, i) => cells.push(h("span", { class: "wd" + (i === 6 ? " sun" : "") }, w)));
    for (let i = 0; i < lead; i++) cells.push(h("span", { class: "day out" }));
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m, d), key = iso(date);
      const mk = marks[key];
      const cls = ["day"];
      if (date.getDay() === 0) cls.push("sun");
      if (key < tISO) cls.push("past");
      if (key === tISO) cls.push("today");
      if (key === dayFilter) cls.push("sel");
      const label = fDate.format(date) + (mk ? ": " + [mk.has("d") && "son başvuru", mk.has("o") && "başvuru açılışı", mk.has("a") && "başvurulmuş ilan"].filter(Boolean).join(", ") : "");
      cells.push(h("button", { class: cls.join(" "), type: "button", "aria-label": label, "aria-pressed": String(key === dayFilter),
        onclick: () => { dayFilter = dayFilter === key ? null : key; render(); } },
        String(d), mk ? h("span", { class: "dots" }, ["d", "o", "a"].filter((c) => mk.has(c)).map((c) => h("i", { class: c === "d" ? null : c }))) : null));
    }
    $("cal").replaceChildren(
      h("div", { class: "cal-head" },
        h("button", { type: "button", "aria-label": "Önceki ay", onclick: () => { calMonth = new Date(y, m - 1, 1); renderCal(); } }, "‹"),
        h("b", null, fMonLong.format(first)),
        h("button", { type: "button", "aria-label": "Sonraki ay", onclick: () => { calMonth = new Date(y, m + 1, 1); renderCal(); } }, "›")),
      h("div", { class: "cal-grid" }, cells),
      h("div", { class: "cal-key" },
        h("span", null, h("i"), "son başvuru"), h("span", null, h("i", { class: "o" }), "açılış"), h("span", null, h("i", { class: "a" }), "başvurulmuş")));
  }

  function row(it) {
    const s = durumOf(it);
    const d = daysLeft(it.sonBasvuru);
    const open = openRows.has(it.id);
    const st = steps(it);
    const done = st.filter((x) => x.ok).length;
    const waiting = s === "takipte" && notYetOpen(it);
    const ld = leafDate(it);

    const meta = [];
    if (it.puanTuru) meta.push(it.puanTuru + (num(it.minPuan) != null ? " · taban " + fN(num(it.minPuan)) : ""));
    if (num(it.kontenjan) != null) meta.push(`${num(it.kontenjan)} kişi`);
    if (it.egitim) meta.push(it.egitim);
    if (st.length) meta.push(`adımlar ${done}/${st.length}`);
    const mine = it.puanTuru ? num(scores[it.puanTuru]) : null, min = num(it.minPuan);
    const fit = mine != null && min != null ? (mine >= min ? h("span", { class: "fit" }, "puanın yetiyor") : h("span", { class: "nofit" }, `${fN(min - mine)} puan eksik`)) : null;
    const metaEl = meta.length || fit ? h("div", { class: "meta" }, meta.join(" · "), meta.length && fit ? " · " : null, fit) : null;

    let tone = "", side;
    if (waiting) {
      tone = "blue";
      side = [h("span", { class: "cd blue" }, h("small", null, "açılışa"), h("span", { "data-cd": String(openAt(it)) }, cdText(openAt(it)) || "–"))];
    } else if (s === "takipte" && isOpen(it)) {
      tone = d != null && d <= 3 ? "red" : "";
      const c = d != null && d <= 3 ? "cd red" : d != null && d <= 7 ? "cd amber" : "cd";
      side = [h("span", { class: c }, h("small", null, "bitişe"), h("span", { "data-cd": endAt(it) != null ? String(endAt(it)) : null }, endAt(it) != null ? (cdText(endAt(it)) || "–") : "tarih yok")),
        h("button", { class: "btn sm", type: "button", onclick: (e) => { e.stopPropagation(); setStatus(it, "basvurdum"); } }, "Başvurdum")];
    } else if (s === "takipte") {
      side = [h("span", { class: "status" }, "Kaçırıldı")];
    } else {
      side = [h("span", { class: "status s-" + s }, s === "basvurdum" && parse(it.basvuruTarihi) ? `Başvuruldu · ${fShort.format(parse(it.basvuruTarihi))}` : DURUM_AD[s])];
    }
    const dim = s !== "takipte" || !isOpen(it);

    const toggle = () => { openRows.has(it.id) ? openRows.delete(it.id) : openRows.add(it.id); render(); };
    const r = h("div", { class: "row", role: "button", tabindex: "0", "aria-expanded": String(open), onclick: toggle,
      title: dateTitle(it) || null,
      onkeydown: (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); toggle(); } } },
      leaf(ld.date, tone, dim ? "dim" : "", ld.label),
      h("div", { class: "main" },
        h("div", { class: "title" }, it.kadro || "Kadro belirtilmedi"),
        h("div", { class: "org" }, [it.kurum, it.sehir].filter(Boolean).join(" · ") || "Kurum belirtilmedi"),
        metaEl),
      h("div", { class: "side" }, side));

    return h("div", { class: "item" + (open ? " open" : "") + (APPLIED.has(s) ? " applied" : "") }, r, open ? detail(it) : null);
  }

  function detail(it) {
    const st = steps(it);
    const facts = [
      ["Başvuru açılışı", parse(it.baslangic) ? fDate.format(parse(it.baslangic)) : null],
      ["Son başvuru", parse(it.sonBasvuru) ? fDate.format(parse(it.sonBasvuru)) : null],
      ["Başvurduğun tarih", parse(it.basvuruTarihi) ? fDate.format(parse(it.basvuruTarihi)) : null],
      ["Senin puanın", it.puanTuru && num(scores[it.puanTuru]) != null ? `${it.puanTuru}: ${fN(num(scores[it.puanTuru]))}` : null],
    ].filter((x) => x[1]);
    const link = safeUrl(it.link);
    const sel = h("select", { "aria-label": "Durum", onchange: (e) => setStatus(it, e.target.value) },
      DURUMLAR.map(([v, t]) => { const o = h("option", { value: v }, t); if (v === durumOf(it)) o.selected = true; return o; }));
    return h("div", { class: "detail" },
      !parse(it.baslangic) ? h("p", { class: "hint" }, "Başvuru başlangıç tarihi girilmemiş. ", h("button", { class: "linkbtn", type: "button", onclick: () => openForm(it) }, "Düzenle'den ekle")) : null,
      facts.length ? h("dl", { class: "dl" }, facts.map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, v)))) : null,
      st.length ? h("div", { class: "steps" }, h("div", { class: "lbl" }, "Başvuru adımları"),
        st.map((x, i) => {
          const id = `st-${it.id}-${i}`;
          const cb = h("input", { type: "checkbox", id }); cb.checked = !!x.ok;
          cb.addEventListener("change", () => toggleStep(it, i, cb.checked));
          return h("label", { class: "step" + (x.ok ? " done" : ""), for: id }, cb, h("span", null, x.t));
        })) : null,
      it.not ? h("p", { class: "note" }, it.not) : null,
      h("div", { class: "dactions" }, sel,
        h("button", { class: "btn", type: "button", onclick: () => openForm(it) }, "Düzenle"),
        link ? h("a", { class: "ext", href: link, target: "_blank", rel: "noopener" }, "İlanı aç ↗") : null));
  }

  // ---------- Claude Verileri ----------
  async function loadCv() {
    if (cvLoading) return;
    cvLoading = true;
    try {
      const res = await fetch("claude-verileri.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(res.status);
      const d = await res.json();
      cvData = { ilanlar: Array.isArray(d.ilanlar) ? d.ilanlar : [], guncelleme: d.guncelleme || null };
    } catch (e) { cvData = { ilanlar: [], hata: true }; }
    cvLoading = false;
    renderClaude();
  }

  const cvKey = (x) => "ilan no " + (x.ilanNo || x.id);
  const inDefter = (x) => items.some((i) => (i.not || "").includes(cvKey(x)) || (i.kurum === x.kurum && i.kadro === x.kadro && i.sonBasvuru === x.sonBasvuru));
  const list = (arr) => (Array.isArray(arr) ? arr.filter((v) => typeof v === "string" && v.trim()) : []);

  function renderClaude() {
    const box = $("cvList");
    const everything = cvData ? cvData.ilanlar : [];
    const all = everything.filter((x) => !hiddenCv.has(x.id || x.ilanNo));
    const gizli = everything.filter((x) => hiddenCv.has(x.id || x.ilanNo));
    const openN = all.filter((x) => isOpen({ sonBasvuru: x.sonBasvuru })).length;
    $("cCv").textContent = openN || "";
    if ($("pgClaude").hidden) return;
    if (!cvData) { box.replaceChildren(h("p", { class: "state" }, "İlanlar yükleniyor…")); return; }
    if (cvData.hata) { box.replaceChildren(h("div", { class: "empty" }, h("strong", null, "İlanlar yüklenemedi"), h("span", null, "Bağlantını kontrol edip sayfayı yenile."))); return; }
    const sorted = all.slice().sort((a, b) => {
      const oa = isOpen({ sonBasvuru: a.sonBasvuru }), ob = isOpen({ sonBasvuru: b.sonBasvuru });
      return oa !== ob ? (oa ? -1 : 1) : byDeadline(a, b);
    });
    const kids = sorted.map(cvCard);
    if (!all.length) kids.push(h("div", { class: "empty" },
      h("strong", null, gizli.length ? "Bütün ilanları listenden kaldırdın" : "Henüz ilan yok"),
      h("span", null, gizli.length ? "Kaldırdıklarını aşağıdan geri getirebilirsin." : "Yeni ilanlar eklendikçe burada görünecek.")));
    if (gizli.length) {
      kids.push(h("div", { class: "cv-hidden" },
        h("button", { class: "linkbtn", type: "button", "aria-expanded": String(showHidden), onclick: () => { showHidden = !showHidden; renderClaude(); } },
          `Kaldırdığın ilanlar (${gizli.length}) · ${showHidden ? "gizle" : "göster"}`),
        showHidden ? h("ul", null, gizli.map((x) => h("li", null,
          h("span", null, h("b", null, x.kadro || "İlan"), " · ", x.kurum || ""),
          h("button", { class: "btn sm", type: "button", onclick: () => setHidden(x, false) }, "Geri getir")))) : null));
    }
    box.replaceChildren(...kids);
  }

  function cvCard(x) {
    const pseudo = { sonBasvuru: x.sonBasvuru, baslangic: x.baslangic };
    const open = isOpen(pseudo), waiting = notYetOpen(pseudo);
    const d = daysLeft(x.sonBasvuru);
    const ld = leafDate(x);
    const tone = !open ? "" : waiting ? "blue" : d != null && d <= 3 ? "red" : "";
    const puanlar = Array.isArray(x.puanlar) ? x.puanlar.filter((p) => p && p.tur) : [];

    let cd;
    if (!open) cd = h("span", { class: "status" }, "Süresi doldu");
    else if (waiting) cd = h("span", { class: "cd blue" }, h("small", null, "açılışa"), h("span", { "data-cd": String(openAt(pseudo)) }, cdText(openAt(pseudo)) || "–"));
    else cd = h("span", { class: "cd" + (d <= 3 ? " red" : d <= 7 ? " amber" : "") }, h("small", null, "bitişe"), h("span", { "data-cd": String(endAt(pseudo)) }, cdText(endAt(pseudo)) || "–"));
    const added = inDefter(x);
    const act = h("div", { class: "cv-act" }, cd,
      added ? h("span", { class: "added" }, "✓ Defterinde")
        : open ? h("button", { class: "btn solid sm", type: "button", onclick: (e) => addToDefter(x, e.currentTarget) }, "Defterime ekle") : null,
      h("button", { class: "btn ghost sm", type: "button", title: "Şartları sağlamıyorsan bu ilanı yalnızca kendi listenden kaldır", onclick: () => setHidden(x, true) }, "Listemden kaldır"));

    // Puan bilgisi + üyenin kendi puanı
    const puanDd = h("dd", null, puanlar.map((p) => `${p.tur} ≥ ${fN(num(p.min) ?? 0)}`).join(" · ") || "—",
      puanlar.map((p) => {
        const mine = num(scores[p.tur]);
        const kim = p.kim ? h("small", null, `${p.tur}: ${p.kim}`) : null;
        const fit = mine != null && num(p.min) != null
          ? h("small", { class: mine >= num(p.min) ? "fit" : "nofit" }, mine >= num(p.min) ? `Senin ${p.tur} puanın ${fN(mine)}: yetiyor` : `Senin ${p.tur} puanın ${fN(mine)}: ${fN(num(p.min) - mine)} eksik`)
          : null;
        return [kim, fit];
      }));
    const facts = [
      ["Başvuru açılışı", parse(x.baslangic) ? fLong.format(parse(x.baslangic)) : null],
      ["Son başvuru", parse(x.sonBasvuru) ? fLong.format(parse(x.sonBasvuru)) : null],
      ["Kontenjan", x.kontenjan ? `${x.kontenjan} asıl` + (x.yedek ? ` + ${x.yedek} yedek` : "") : null],
      ["Öğrenim", x.egitim],
      ["Seçim", x.usul],
      ["Çalışma şekli", x.istihdam],
      ["Görev yeri", x.yer],
      ["İlan numarası", x.ilanNo],
    ].filter((f) => f[1]);

    const sec = (title, arr, ordered) => list(arr).length ? h("section", null, h("h4", null, title), h(ordered ? "ol" : "ul", null, list(arr).map((t) => h("li", null, t)))) : null;
    const links = Array.isArray(x.linkler) ? x.linkler.filter((l) => l && safeUrl(l.url)) : [];

    return h("article", { class: "cv" + (open ? "" : " past") },
      h("div", { class: "cv-top" },
        h("div", { title: dateTitle(x) || null }, leaf(ld.date, tone, open ? "" : "dim", ld.label)),
        h("div", { style: "min-width:0" },
          h("div", { class: "org" }, [x.kurum, x.birim].filter(Boolean).join(" · ")),
          h("h3", null, x.kadro || "Kadro belirtilmedi"),
          h("div", { class: "meta" }, [x.yer ? x.yer.split("—")[0].trim() : x.sehir, x.kontenjan ? `${x.kontenjan} kişi` : null, x.istihdam, x.kpssYili ? `${x.kpssYili} KPSS` : null].filter(Boolean).join(" · "))),
        act),
      x.isTanimi ? h("p", { class: "cv-what" }, x.isTanimi) : null,
      h("dl", { class: "cv-facts" },
        h("div", null, h("dt", null, "Puan türü ve taban"), puanDd),
        facts.map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, v)))),
      h("div", { class: "cv-body" },
        h("div", null, sec("Kimler başvurabilir?", x.kimler)),
        h("div", null, sec("Nasıl seçiliyor?", x.secim), sec("Nasıl başvurulur?", x.basvuru, true))),
      list(x.dikkat).length ? h("div", { class: "cv-warn" }, h("h4", null, "Dikkat"), h("ul", null, list(x.dikkat).map((t) => h("li", null, t)))) : null,
      h("div", { class: "cv-foot" },
        h("div", { class: "links" }, links.map((l) => h("a", { href: safeUrl(l.url), target: "_blank", rel: "noopener" }, (l.ad || "Bağlantı") + " ↗"))),
        h("span", null, "Claude'un özeti" + (x.kaynak ? ` · kaynak: ${x.kaynak}` : "") + (parse(x.eklenme) ? ` · ${fDate.format(parse(x.eklenme))}` : "") + ". Başvurmadan önce resmi ilanı oku.")));
  }

  async function addToDefter(x, btn) {
    const puanlar = Array.isArray(x.puanlar) ? x.puanlar : [];
    const p = puanlar.find((q) => num(scores[q.tur]) != null) || puanlar[0] || {};
    const notes = [
      x.isTanimi,
      list(x.kimler).length ? "Kimler başvurabilir:\n" + list(x.kimler).map((t) => "• " + t).join("\n") : null,
      list(x.secim).length ? "Seçim:\n" + list(x.secim).map((t) => "• " + t).join("\n") : null,
      list(x.dikkat).length ? "Dikkat:\n" + list(x.dikkat).map((t) => "• " + t).join("\n") : null,
      puanlar.length > 1 ? "Puan türleri: " + puanlar.map((q) => `${q.tur} (${q.kim || ""}) ≥ ${q.min}`).join(", ") : null,
      cvKey(x),
    ].filter(Boolean).join("\n\n");
    const data = {
      kurum: x.kurum, kadro: x.kadro, sonBasvuru: x.sonBasvuru, baslangic: x.baslangic || null,
      puanTuru: TURLER.includes(p.tur) ? p.tur : null, minPuan: num(p.min), kontenjan: num(x.kontenjan),
      sehir: x.sehir || null, egitim: ["Ortaöğretim", "Ön lisans", "Lisans"].includes(p.egitimSecim) ? p.egitimSecim : null,
      durum: "takipte", link: (Array.isArray(x.linkler) && x.linkler[0] && safeUrl(x.linkler[0].url)) || null,
      not: notes, adimlar: list(x.adimlar).map((t) => ({ t, ok: false })), basvuruTarihi: null,
    };
    if (btn) btn.disabled = true;
    try {
      await insertItem(data);
      toast(`“${x.kisa || x.kadro}” defterine eklendi`, null);
    } catch (e) {
      if (btn) btn.disabled = false;
      showState("Deftere eklenemedi: " + (e?.message || "bağlantını kontrol et."));
    }
  }

  // Puanlar ve kaldırılan ilanlar aynı satırda (puanlar tablosu) saklanır
  async function saveUserData() {
    // listeler sınırsız büyümesin
    katip.dersGecmis = katip.dersGecmis.slice(-150);
    katip.sonuclar = katip.sonuclar.slice(-200);
    const { error } = await sb.from("puanlar").upsert({ user_id: user.id, data: { ...scores, gizliIlanlar: [...hiddenCv], katiplik: katip, okunanMesajlar: [...okunan].slice(-200) }, updated_at: new Date().toISOString() });
    if (error) throw error;
  }
  async function setHidden(x, hide) {
    const id = x.id || x.ilanNo;
    if (!id) return;
    hide ? hiddenCv.add(id) : hiddenCv.delete(id);
    renderClaude();
    try {
      await saveUserData();
      if (hide) toast(`“${x.kisa || x.kadro}” listenden kaldırıldı`, () => setHidden(x, false));
      else toast(`“${x.kisa || x.kadro}” listene geri geldi`, null);
    } catch (e) {
      hide ? hiddenCv.delete(id) : hiddenCv.add(id);
      renderClaude();
      showState("Kaydedilemedi: " + (e?.message || "bağlantını kontrol et."));
    }
  }

  // ---------- yöneticiden gelen mesajlar ----------
  async function loadMesajlar() {
    const { data, error } = await sb.from("mesajlar").select("id, metin, created_at, alici").order("created_at", { ascending: false }).limit(20);
    const box = $("mesajKutusu");
    if (error || !Array.isArray(data)) { box.hidden = true; return; } // tablo yoksa sessiz geç
    const yeni = data.filter((m) => !okunan.has(m.id));
    box.hidden = !yeni.length;
    box.replaceChildren(...yeni.map((m) => h("div", { class: "mesaj", role: "status" },
      h("div", { class: "mesaj-t" },
        h("small", null, "Yöneticiden mesaj · " + new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(m.created_at))),
        h("p", null, m.metin)),
      h("button", { class: "btn sm", type: "button", onclick: async () => {
        okunan.add(m.id); loadMesajlar();
        try { await saveUserData(); } catch (e) { /* bir sonraki kayıtta yazılır */ }
      } }, "Tamam"))));
  }

  // ---------- sayfa geçişi ----------
  function route() {
    if (location.hash === "#ekle") {
      history.replaceState(null, "", location.pathname + location.search + "#defterim");
      setTimeout(() => openForm(null), 0);
    }
    const pg = location.hash === "#claude-verileri" ? "claude" : location.hash === "#katiplik" ? "katip" : location.hash === "#yonetim" && isAdmin ? "yonetim" : "defter";
    $("pgDefter").hidden = pg !== "defter";
    $("pgClaude").hidden = pg !== "claude";
    $("pgKatip").hidden = pg !== "katip";
    $("pgYonetim").hidden = pg !== "yonetim";
    if (window.Yonetim) { if (pg === "yonetim") window.Yonetim.show(); else window.Yonetim.hide(); }
    if (window.Katiplik) { if (pg === "katip") window.Katiplik.show(); else window.Katiplik.hide(); }
    document.querySelectorAll(".pages a").forEach((a) => { if (a.dataset.page === pg) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (pg === "claude") { if (!cvData) loadCv(); renderClaude(); }
  }
  window.addEventListener("hashchange", route);
  document.querySelectorAll("#pgKatip .kt-tabs .tab").forEach((t) => t.addEventListener("click", () => window.Katiplik && window.Katiplik.setSub(t.dataset.kt)));

  // katiplik.js için yardımcılar
  window.KPSS = {
    h, toast, showState,
    getKatip: () => katip,
    saveKatip: () => saveUserData(),
    sb,
    userId: () => (user ? user.id : null),
  };

  // ---------- veri ----------
  function showState(t) { $("state").textContent = t || ""; }
  function replaceLocal(it) { const i = items.findIndex((x) => x.id === it.id); if (i >= 0) items[i] = it; else items.push(it); }

  async function loadAll(silent) {
    if (!silent) showState("");
    const [a, b] = await Promise.all([
      sb.from("ilanlar").select("*").order("son_basvuru", { ascending: true }),
      sb.from("puanlar").select("data").maybeSingle(),
    ]);
    if (a.error) { showState("İlanlar yüklenemedi: " + a.error.message); return; }
    items = (a.data || []).map(fromRow);
    const ayar = (b.data && b.data.data) || {};
    hiddenCv = new Set(Array.isArray(ayar.gizliIlanlar) ? ayar.gizliIlanlar.filter((v) => typeof v === "string") : []);
    katip = normKatip(ayar.katiplik);
    okunan = new Set(Array.isArray(ayar.okunanMesajlar) ? ayar.okunanMesajlar.filter((v) => typeof v === "string") : []);
    scores = { ...ayar }; delete scores.gizliIlanlar; delete scores.katiplik; delete scores.okunanMesajlar;
    loaded = true;
    render();
    if (!$("pgKatip").hidden && window.Katiplik) window.Katiplik.show();
    loadMesajlar();
  }
  async function patchItem(id, patch) {
    const { data, error } = await sb.from("ilanlar").update(toRow(patch)).eq("id", id).select().single();
    if (error) throw error;
    replaceLocal(fromRow(data)); render();
  }
  async function insertItem(obj) {
    const { data, error } = await sb.from("ilanlar").insert(toRow(obj)).select().single();
    if (error) throw error;
    const it = fromRow(data); items.push(it); render(); return it;
  }
  async function deleteItem(id) {
    const { error } = await sb.from("ilanlar").delete().eq("id", id);
    if (error) throw error;
    items = items.filter((x) => x.id !== id); openRows.delete(id); render();
  }

  let toastTimer = null, undoFn = null;
  function toast(msg, undo) {
    $("toastMsg").textContent = msg; undoFn = undo; $("toastUndo").hidden = !undo; $("toast").hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => ($("toast").hidden = true), 6000);
  }
  $("toastUndo").addEventListener("click", () => { $("toast").hidden = true; const fn = undoFn; undoFn = null; fn && fn(); });

  async function setStatus(it, durum) {
    const prev = { durum: durumOf(it), basvuruTarihi: it.basvuruTarihi ?? null };
    const patch = { durum };
    if (durum === "takipte") patch.basvuruTarihi = null;
    else if (APPLIED.has(durum) && !it.basvuruTarihi) patch.basvuruTarihi = iso(today());
    try {
      await patchItem(it.id, patch);
      if (durum !== prev.durum) toast(durum === "basvurdum" ? `“${it.kadro}” başvuruldu olarak işaretlendi` : `Durum: ${DURUM_AD[durum]}`,
        () => patchItem(it.id, prev).catch(() => showState("Geri alınamadı, durumu elle değiştir.")));
    } catch (e) { showState("Kaydedilemedi. Bağlantını kontrol edip tekrar dene."); render(); }
  }
  async function toggleStep(it, i, ok) {
    const st = steps(it).map((x, j) => ({ t: x.t, ok: j === i ? ok : !!x.ok }));
    try { await patchItem(it.id, { adimlar: st }); }
    catch (e) { showState("Adım kaydedilemedi, tekrar dene."); render(); }
  }

  // ---------- pencereler ----------
  const f = (id) => $(id);
  TURLER.forEach((t) => f("fTur").append(h("option", { value: t }, t)));
  DURUMLAR.forEach(([v, t]) => f("fDurum").append(h("option", { value: v }, t)));
  const openOv = (id) => { $(id).hidden = false; };
  const closeOv = (id) => { $(id).hidden = true; };
  document.querySelectorAll(".overlay").forEach((ov) => ov.addEventListener("click", (e) => {
    if (e.target === ov || e.target.closest("[data-close]")) closeOv(ov.id);
  }));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".overlay").forEach((o) => (o.hidden = true)); });

  function clearFilled() { document.querySelectorAll("#form .field.filled").forEach((x) => x.classList.remove("filled")); }

  function openForm(it) {
    editingId = it ? it.id : null;
    $("formTitle").textContent = it ? "İlanı düzenle" : "Yeni ilan";
    f("fKadro").value = it?.kadro || ""; f("fKurum").value = it?.kurum || "";
    f("fSon").value = it?.sonBasvuru || ""; f("fBas").value = it?.baslangic || "";
    f("fTur").value = it?.puanTuru || ""; f("fMin").value = it?.minPuan ?? "";
    f("fKont").value = it?.kontenjan ?? ""; f("fSehir").value = it?.sehir || "";
    f("fEgitim").value = it?.egitim || ""; f("fDurum").value = it ? durumOf(it) : "takipte";
    f("fLink").value = it?.link || ""; f("fNot").value = it?.not || "";
    f("fAdim").value = it ? steps(it).map((x) => x.t).join("\n") : "";
    f("fPaste").value = ""; $("parseMsg").textContent = ""; $("parseMsg").className = "";
    $("pasteBox").hidden = !!it; $("pasteBox").open = false;
    clearFilled();
    $("formErr").hidden = true;
    const del = $("btnDel"); del.hidden = !it; del.classList.remove("armed"); del.textContent = "Sil";
    openOv("ovForm");
    setTimeout(() => f("fKadro").focus(), 30);
  }

  // İlan metninden doldur
  const PARSE_TO_FIELD = { kadro: "fKadro", kurum: "fKurum", baslangic: "fBas", sonBasvuru: "fSon", puanTuru: "fTur", minPuan: "fMin", kontenjan: "fKont", sehir: "fSehir", egitim: "fEgitim", link: "fLink" };
  $("btnParse").addEventListener("click", () => {
    const text = f("fPaste").value;
    const msg = $("parseMsg");
    if (!text.trim()) { msg.textContent = "Önce ilan metnini yapıştır."; msg.className = "err"; return; }
    const r = (window.parseIlan && window.parseIlan(text)) || {};
    clearFilled();
    let n = 0;
    for (const [k, id] of Object.entries(PARSE_TO_FIELD)) {
      if (r[k] == null || r[k] === "") continue;
      f(id).value = r[k]; n++;
      f(id).closest(".field").classList.add("filled");
    }
    // Şartlar, kadrolar, özet → Notlar; istenen belgeler → Başvuru adımları
    const notes = window.parseIlanNotes ? window.parseIlanNotes(r) : "";
    if (notes) {
      const cur = f("fNot").value.trim();
      f("fNot").value = cur ? cur + "\n\n" + notes : notes;
      f("fNot").closest(".field").classList.add("filled");
    }
    const stepList = window.parseIlanSteps ? window.parseIlanSteps(r) : [];
    let addedSteps = 0;
    if (stepList.length && !f("fAdim").value.trim()) {
      f("fAdim").value = stepList.join("\n"); addedSteps = stepList.length;
      f("fAdim").closest(".field").classList.add("filled");
    }
    const extra = [];
    if (r.sartlar && r.sartlar.length) extra.push(`${r.sartlar.length} şart notlara yazıldı`);
    if (addedSteps) extra.push(`${addedSteps} madde başvuru adımlarına eklendi`);
    if (n || extra.length) {
      msg.textContent = [n ? `${n} alan dolduruldu` : null, ...extra].filter(Boolean).join(", ") + ". Mavi alanları ilanla karşılaştırıp kontrol et."
        + (r.sonBasvuru ? "" : " Son başvuru tarihini bulamadım, elle gir.");
      msg.className = "ok";
    } else { msg.textContent = "Metinde tanıdığım bir bilgi bulamadım. Alanları elle doldur."; msg.className = "err"; }
  });

  $("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("formErr");
    const kurum = f("fKurum").value.trim(), kadro = f("fKadro").value.trim(), son = f("fSon").value;
    if (!kadro || !kurum || !son) { err.textContent = "Kadro, kurum ve son başvuru tarihini doldur."; err.hidden = false; return; }
    const bas = f("fBas").value;
    if (bas && bas > son) { err.textContent = "Başvuru başlangıcı, son başvuru tarihinden sonra olamaz."; err.hidden = false; return; }
    const link = f("fLink").value.trim();
    if (link && !/^https:\/\//i.test(link)) { err.textContent = "Bağlantı https:// ile başlamalı."; err.hidden = false; return; }
    const old = items.find((i) => i.id === editingId);
    const oldSteps = old ? steps(old) : [];
    const adimlar = f("fAdim").value.split("\n").map((t) => t.trim()).filter(Boolean)
      .map((t) => ({ t, ok: !!oldSteps.find((x) => x.t === t && x.ok) }));
    const durum = f("fDurum").value;
    const kont = num(f("fKont").value);
    const data = {
      kurum, kadro, sonBasvuru: son, baslangic: bas || null,
      puanTuru: f("fTur").value || null, minPuan: num(f("fMin").value), kontenjan: kont == null ? null : Math.round(kont),
      sehir: f("fSehir").value.trim() || null, egitim: f("fEgitim").value || null,
      durum, link: link || null, not: f("fNot").value.trim() || null, adimlar,
      basvuruTarihi: durum === "takipte" ? null : (old?.basvuruTarihi || (APPLIED.has(durum) ? iso(today()) : null)),
    };
    $("btnSave").disabled = true;
    try {
      if (editingId) await patchItem(editingId, data);
      else await insertItem(data);
      closeOv("ovForm");
      toast(editingId ? "Değişiklikler kaydedildi" : "İlan deftere eklendi", null);
    } catch (ex) {
      err.textContent = "Kaydedilemedi: " + (ex?.message || "bağlantını kontrol edip tekrar dene.");
      err.hidden = false;
    } finally { $("btnSave").disabled = false; }
  });

  $("btnDel").addEventListener("click", async () => {
    const b = $("btnDel");
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "Emin misin? Sil"; return; }
    const old = items.find((i) => i.id === editingId);
    try {
      await deleteItem(editingId); closeOv("ovForm");
      if (old) toast("İlan silindi", () => insertItem(old).catch(() => showState("Geri alınamadı.")));
    } catch (e) { $("formErr").textContent = "Silinemedi, tekrar dene."; $("formErr").hidden = false; }
  });

  // ---------- puanlar ----------
  const SCORE_TURLER = TURLER.filter((t) => t !== "Diğer");
  SCORE_TURLER.forEach((t) => $("scoreFields").append(h("div", { class: "field" },
    h("label", { for: "sc-" + t }, t),
    h("input", { id: "sc-" + t, type: "number", step: "0.00001", min: "0", max: "100", inputmode: "decimal", placeholder: "—" }))));
  $("btnScores").addEventListener("click", () => { closeOv("ovAcc"); SCORE_TURLER.forEach((t) => ($("sc-" + t).value = scores[t] ?? "")); openOv("ovScores"); });
  $("scoreForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {};
    SCORE_TURLER.forEach((t) => { const n = num($("sc-" + t).value); if (n != null) data[t] = n; });
    const prev = scores;
    scores = data;
    try { await saveUserData(); }
    catch (err) { scores = prev; showState("Puanlar kaydedilemedi: " + (err?.message || "")); return; }
    closeOv("ovScores"); render(); toast("Puanların kaydedildi", null);
  });

  // ---------- hesap / telefona ekle ----------
  let installEvt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
  const standalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  $("btnAcc").addEventListener("click", () => {
    $("installHelp").hidden = true;
    $("btnInstall").hidden = standalone();
    openOv("ovAcc");
    renderTelegram();
  });

  // ---------- Telegram bağlantısı ----------
  const tgBot = (cfg.telegramBot || "").replace(/^@/, "").trim();
  let tgPending = null; // bağlanmak için oluşturulan son kod
  async function renderTelegram() {
    const box = $("tgBox");
    if (!tgBot || !/^[A-Za-z0-9_]{5,32}$/.test(tgBot)) { box.hidden = true; return; }
    box.hidden = false;
    const durum = $("tgDurum"), act = $("tgAct");
    const { data, error } = await sb.from("telegram").select("chat_id, ad, bagli_tarih").maybeSingle();
    if (error) { durum.textContent = "Telegram bilgisi alınamadı: " + error.message; act.replaceChildren(); return; }
    if (data && data.chat_id) {
      tgPending = null;
      durum.replaceChildren(h("b", null, "Bağlı ✓ "), (data.ad ? data.ad + " · " : "") + "başvurunun açıldığı gün, son güne 3 gün kala ve son gün mesaj gelir.");
      act.replaceChildren(h("button", { class: "btn ghost sm", type: "button", onclick: unlinkTelegram }, "Bağlantıyı kaldır"));
    } else if (tgPending) {
      durum.replaceChildren("Telegram'da açılan sohbette ", h("b", null, "BAŞLAT"), "'a bas, sonra buraya dönüp durumu yenile.");
      act.replaceChildren(
        h("a", { class: "btn solid sm", href: `https://t.me/${tgBot}?start=${tgPending}`, target: "_blank", rel: "noopener" }, "Telegram'da aç ↗"),
        h("button", { class: "btn sm", type: "button", onclick: renderTelegram }, "Durumu yenile"));
    } else {
      durum.textContent = "Bağlarsan, başvurmadığın ilanlar için başvurunun açıldığı gün, son güne 3 gün kala ve son gün Telegram'dan mesaj alırsın.";
      act.replaceChildren(h("button", { class: "btn solid sm", type: "button", onclick: linkTelegram }, "Telegram'ı bağla"));
    }
  }
  async function linkTelegram() {
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const rnd = new Uint8Array(24); crypto.getRandomValues(rnd);
    const kod = [...rnd].map((b) => abc[b % abc.length]).join("");
    const { error } = await sb.from("telegram").upsert({ user_id: user.id, kod }, { onConflict: "user_id" });
    if (error) { $("tgDurum").textContent = "Bağlantı kodu oluşturulamadı: " + error.message; return; }
    tgPending = kod;
    renderTelegram();
  }
  async function unlinkTelegram() {
    const { error } = await sb.from("telegram").delete().eq("user_id", user.id);
    if (error) { $("tgDurum").textContent = "Kaldırılamadı: " + error.message; return; }
    tgPending = null; toast("Telegram bağlantısı kaldırıldı", null); renderTelegram();
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && tgPending && !$("ovAcc").hidden) renderTelegram(); });
  $("btnInstall").addEventListener("click", async () => {
    if (installEvt) {
      installEvt.prompt();
      const r = await installEvt.userChoice.catch(() => null);
      installEvt = null;
      if (r && r.outcome === "accepted") { closeOv("ovAcc"); toast("Uygulama ana ekranına eklendi", null); }
      return;
    }
    $("installHelp").hidden = false;
  });
  $("btnOut").addEventListener("click", async () => { closeOv("ovAcc"); await sb.auth.signOut(); });

  // ---------- canlı geri sayım ----------
  let lastDayKey = iso(today());
  setInterval(() => {
    if (!loaded || $("app").hidden) return;
    if (iso(today()) !== lastDayKey) { lastDayKey = iso(today()); paintToday(); render(); return; }
    let crossed = false;
    document.querySelectorAll("[data-cd]").forEach((el) => {
      const t = cdText(Number(el.dataset.cd));
      if (t == null) crossed = true; else if (el.textContent !== t) el.textContent = t;
    });
    if (crossed) render();
  }, 30000);

  // ---------- gezinme ----------
  document.querySelectorAll("#pgDefter .bar .tab").forEach((t) => t.addEventListener("click", () => {
    view = t.dataset.v; dayFilter = null; try { localStorage.setItem("kpss-view", view); } catch (e) {}
    render();
  }));
  $("dayClear").addEventListener("click", () => { dayFilter = null; render(); });
  $("q").addEventListener("input", (e) => { query = e.target.value; render(); });
  $("btnAdd").addEventListener("click", () => openForm(null));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && user) loadAll(true); });

  // ---------- giriş ----------
  let mode = "login";
  const authMsg = (t, bad) => { const m = $("authMsg"); m.textContent = t; m.className = "msg" + (bad ? " bad" : ""); m.hidden = !t; };
  const TR_ERR = [
    [/invalid login credentials/i, "E-posta ya da şifre hatalı."],
    [/email not confirmed/i, "E-postanı henüz onaylamadın. Gelen kutundaki (ve spam klasöründeki) onay bağlantısına tıkla."],
    [/already registered|already been registered/i, "Bu e-postayla zaten bir hesap var. Giriş yap sekmesini kullan."],
    [/at least 6|password should be/i, "Şifre en az 6 karakter olmalı."],
    [/rate limit|too many/i, "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene."],
    [/invalid.*email|unable to validate email/i, "Geçerli bir e-posta adresi yaz."],
    [/failed to fetch|network/i, "Sunucuya ulaşılamadı. İnternet bağlantını kontrol et."],
    [/banned/i, "Bu hesap site yöneticisi tarafından engellendi."],
  ];
  const trErr = (e) => { const m = String(e?.message || e || ""); const hit = TR_ERR.find(([re]) => re.test(m)); return hit ? hit[1] : (m || "Bir şeyler ters gitti, tekrar dene."); };

  function setMode(m) {
    mode = m;
    document.querySelectorAll("#authTabs .tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.mode === m)));
    $("authSubmit").textContent = m === "login" ? "Giriş yap" : "Hesap oluştur";
    $("aPass").autocomplete = m === "login" ? "current-password" : "new-password";
    $("forgot").hidden = m !== "login";
    authMsg("");
  }
  document.querySelectorAll("#authTabs .tab").forEach((t) => t.addEventListener("click", () => setMode(t.dataset.mode)));

  $("authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("aEmail").value.trim(), password = $("aPass").value;
    if (!email || !password) { authMsg("E-posta ve şifreni yaz.", true); return; }
    if (mode === "signup" && password.length < 8) { authMsg("Şifre en az 8 karakter olmalı.", true); return; }
    const btn = $("authSubmit"); btn.disabled = true;
    try {
      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) authMsg("Hesabın oluşturuldu. " + email + " adresine gelen onay bağlantısına tıkla, sonra buradan giriş yap.");
      }
    } catch (ex) { authMsg(trErr(ex), true); }
    finally { btn.disabled = false; }
  });

  $("forgot").addEventListener("click", async () => {
    const email = $("aEmail").value.trim();
    if (!email) { authMsg("Önce e-posta adresini yaz, sonra “Şifremi unuttum”a bas.", true); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    authMsg(error ? trErr(error) : "Şifre sıfırlama bağlantısı " + email + " adresine gönderildi.", !!error);
  });

  let recovering = false;
  $("resetForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = $("rPass").value;
    const m = $("resetMsg");
    if (password.length < 8) { m.textContent = "Şifre en az 8 karakter olmalı."; m.className = "msg bad"; m.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password });
    if (error) { m.textContent = trErr(error); m.className = "msg bad"; m.hidden = false; return; }
    recovering = false;
    $("resetForm").hidden = true; $("authForm").hidden = false;
    const { data } = await sb.auth.getSession();
    if (data.session) enterApp(data.session);
  });

  function showAuth() {
    user = null; items = []; scores = {}; loaded = false; openRows.clear(); dayFilter = null; hiddenCv = new Set(); showHidden = false;
    katip = emptyKatip(); if (window.Katiplik) window.Katiplik.reset();
    isAdmin = false; $("navYonetim").hidden = true; if (window.Yonetim) window.Yonetim.reset();
    document.documentElement.classList.remove("has-session");
    $("app").hidden = true; $("auth").hidden = false;
  }
  function showRecovery() {
    document.documentElement.classList.remove("has-session");
    $("app").hidden = true; $("auth").hidden = false;
    $("authForm").hidden = true; $("authTabs").hidden = true; $("resetForm").hidden = false;
    setTimeout(() => $("rPass").focus(), 30);
  }
  function enterApp(session) {
    if (user && user.id === session.user.id && !$("app").hidden) return;
    user = session.user;
    $("authTabs").hidden = false;
    $("who").textContent = user.email ? "Giriş yapılan hesap: " + user.email : "";
    $("auth").hidden = true; $("app").hidden = false;
    route();
    loadAll(false);
    loadCv();
    // Yönetici mi? (yonetici.sql çalıştırılmadıysa sessizce geçer)
    sb.rpc("yonetici_mi").then(({ data }) => {
      isAdmin = data === true;
      $("navYonetim").hidden = !isAdmin;
      if (location.hash === "#yonetim") route();
    }, () => {});
  }

  if (!sb) {
    document.documentElement.classList.remove("has-session");
    $("auth").hidden = false;
    $("authSubmit").disabled = true; $("forgot").hidden = true;
    authMsg(window.supabase ? "Site henüz ayarlanmamış: config.js dosyasına Supabase adresini ve anahtarını yaz (README'ye bak)."
      : "Giriş sistemi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.", true);
    return;
  }
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") { recovering = true; showRecovery(); return; }
    if (recovering && event !== "SIGNED_OUT") return;
    setTimeout(() => { if (session) enterApp(session); else showAuth(); }, 0);
  });
})();
