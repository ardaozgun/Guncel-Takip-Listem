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

  let user = null, items = [], scores = {}, loaded = false, query = "", editingId = null;
  const openRows = new Set();
  let view = "yapilacak";
  try { view = localStorage.getItem("kpss-view") || "yapilacak"; } catch (e) {}

  // ---------- helpers ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
    return el;
  }
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parse = (s) => { if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const daysLeft = (s) => { const d = parse(s); return d ? Math.round((d - today()) / 86400000) : null; };
  const fMon = new Intl.DateTimeFormat("tr-TR", { month: "short" });
  const fLong = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long" });
  const fDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });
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
  const leftText = (d) => d == null ? "tarih yok" : d < 0 ? `${-d} gün önce` : d === 0 ? "bugün son" : d === 1 ? "yarın son" : `${d} gün`;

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

  $("today").textContent = "Bugün " + fLong.format(today());

  // ---------- classify ----------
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
    const q = query.trim().toLocaleLowerCase("tr");
    if (!q) return true;
    return [it.kurum, it.kadro, it.sehir, it.puanTuru, it.not].filter(Boolean).join(" ").toLocaleLowerCase("tr").includes(q);
  }
  function groupsFor(b) {
    if (view === "yapilacak") {
      const g = [
        { title: "Son 3 gün", cls: "g-urgent", items: [] },
        { title: "Bu hafta", cls: "g-warn", items: [] },
        { title: "Bu ay", cls: "", items: [] },
        { title: "Daha ileride", cls: "", items: [] },
      ];
      for (const it of b.todo) {
        const d = daysLeft(it.sonBasvuru);
        (d == null ? g[3] : d <= 3 ? g[0] : d <= 7 ? g[1] : d <= 31 ? g[2] : g[3]).items.push(it);
      }
      g.forEach((x) => x.items.sort(byDeadline));
      return g;
    }
    if (view === "basvurdum") {
      const order = [["sinav", "Sınav / mülakat aşamasında", "g-warn"], ["basvurdum", "Sonuç bekleniyor", ""], ["kazandim", "Kazandıklarım", "g-ok"], ["olmadi", "Olmayanlar", ""]];
      return order.map(([s, title, cls]) => ({ title, cls, items: b.applied.filter((i) => durumOf(i) === s).sort((x, y) => (y.basvuruTarihi || "").localeCompare(x.basvuruTarihi || "")) }));
    }
    if (view === "arsiv") {
      return [
        { title: "Süresi geçti, başvurmadım", cls: "", items: b.missed.filter((i) => durumOf(i) !== "vazgectim").sort((a, c) => byDeadline(c, a)) },
        { title: "Vazgeçtiklerim", cls: "", items: b.missed.filter((i) => durumOf(i) === "vazgectim").sort((a, c) => byDeadline(c, a)) },
      ];
    }
    const all = items.slice().sort((a, c) => { const oa = isOpen(a), oc = isOpen(c); return oa !== oc ? (oa ? -1 : 1) : oa ? byDeadline(a, c) : byDeadline(c, a); });
    return [{ title: "Tüm ilanlar", cls: "", items: all }];
  }

  // ---------- render ----------
  function render() {
    if (!loaded) return;
    const b = buckets();
    $("cYap").textContent = b.todo.length || "";
    $("cBas").textContent = b.applied.length || "";
    $("cArs").textContent = b.missed.length || "";
    $("cTum").textContent = items.length || "";
    document.querySelectorAll("#app .tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.v === view)));
    renderNext(b.todo);

    const wrap = $("groups");
    if (!items.length) {
      wrap.replaceChildren(h("div", { class: "empty" },
        h("strong", null, "Henüz ilan eklemedin"),
        h("span", null, "Takip ettiğin ilk ilanı ekle. Son başvuruya kaç gün kaldığını ve başvurup başvurmadığını burada görürsün."),
        h("button", { class: "btn primary", type: "button", onclick: () => openForm(null) }, "+ İlk ilanı ekle")));
      return;
    }
    const gs = groupsFor(b).map((g) => ({ ...g, items: g.items.filter(matches) })).filter((g) => g.items.length);
    if (!gs.length) {
      const msg = query ? ["Aramana uyan ilan yok", "Başka bir kelime dene ya da aramayı temizle."]
        : view === "yapilacak" ? ["Bekleyen başvurun yok", "Açık ilanların hepsine başvurmuşsun. Yeni bir ilan bulduğunda ekle."]
        : view === "basvurdum" ? ["Henüz başvuru işaretlemedin", "Başvurduğun ilanda “Başvurdum” düğmesine bastığında burada görünür."]
        : ["Kaçırdığın ilan yok", "Süresi başvurmadan dolan ilanlar burada toplanır."];
      wrap.replaceChildren(h("div", { class: "empty" }, h("strong", null, msg[0]), h("span", null, msg[1])));
      return;
    }
    wrap.replaceChildren(...gs.map((g) => h("section", { class: "group " + g.cls },
      view !== "tumu" ? h("h2", null, h("span", { class: "dot" }), g.title, h("span", { class: "c" }, g.items.length)) : null,
      h("div", { class: "rows" }, g.items.map(row)))));
  }

  function renderNext(todo) {
    const box = $("next");
    const opened = todo.filter((i) => !notYetOpen(i));
    const next = opened.filter((i) => daysLeft(i.sonBasvuru) != null).sort(byDeadline)[0];
    box.className = "next";
    const upcoming = todo.filter(notYetOpen).sort((a, b) => openAt(a) - openAt(b))[0];
    if (!next && upcoming) {
      box.replaceChildren(
        h("div", { class: "big" }, h("b", null, Math.max(0, daysLeft(upcoming.baslangic))), h("small", null, "gün")),
        h("div", null,
          h("div", { class: "eyebrow" }, "Sıradaki başvuru açılışı"),
          h("div", { class: "what" }, upcoming.kadro || "Kadro yok"),
          h("div", { class: "sub" }, [upcoming.kurum, fLong.format(parse(upcoming.baslangic)) + " açılıyor"].filter(Boolean).join(" · "))));
      return;
    }
    if (!next) {
      box.replaceChildren(h("div", { class: "calm" }, items.length
        ? h("span", null, h("b", null, "Bekleyen başvurun yok. "), "Yeni bir ilan gördüğünde eklemeyi unutma.")
        : h("span", null, h("b", null, "Hoş geldin. "), "İlk ilanını eklediğinde son başvurusu en yakın olan burada görünür.")));
      return;
    }
    const d = daysLeft(next.sonBasvuru);
    if (d <= 3) box.classList.add("hot");
    const others = opened.filter((i) => i !== next && daysLeft(i.sonBasvuru) != null && daysLeft(i.sonBasvuru) <= 7).length;
    box.replaceChildren(
      h("div", { class: "big" }, h("b", null, d), h("small", null, d === 0 ? "gün · bugün son" : "gün")),
      h("div", null,
        h("div", { class: "eyebrow" }, "Sıradaki son tarih"),
        h("div", { class: "what" }, next.kadro || "Kadro yok"),
        h("div", { class: "sub" }, [next.kurum, fLong.format(parse(next.sonBasvuru))].filter(Boolean).join(" · ") + (others ? ` · bu hafta ${others} ilan daha var` : ""))),
      h("button", { class: "btn primary", type: "button", onclick: () => setStatus(next, "basvurdum") }, "Başvurdum"));
  }

  function row(it) {
    const s = durumOf(it);
    const d = daysLeft(it.sonBasvuru);
    const date = parse(it.sonBasvuru);
    const open = openRows.has(it.id);
    const st = steps(it);
    const done = st.filter((x) => x.ok).length;

    const tags = [];
    if (it.puanTuru) tags.push(h("span", { class: "tag" }, it.puanTuru + (num(it.minPuan) != null ? " ≥ " + fN(num(it.minPuan)) : "")));
    const mine = it.puanTuru ? num(scores[it.puanTuru]) : null, min = num(it.minPuan);
    if (mine != null && min != null) tags.push(h("span", { class: "tag " + (mine >= min ? "fit" : "nofit") }, mine >= min ? "Puanın yetiyor" : `${fN(min - mine)} puan eksik`));
    if (num(it.kontenjan) != null) tags.push(h("span", { class: "tag" }, `${num(it.kontenjan)} kişi`));
    if (it.egitim) tags.push(h("span", { class: "tag" }, it.egitim));
    if (st.length) tags.push(h("span", { class: "tag" + (done === st.length ? " steps-done" : "") }, `Adımlar ${done}/${st.length}`));

    const waiting = notYetOpen(it);
    const shown = waiting ? parse(it.baslangic) : date;
    let side;
    const cd = (label, target, cls) => h("span", { class: cls },
      h("small", null, label), h("span", { "data-cd": target != null ? String(target) : null }, target != null ? (cdText(target) || "–") : "tarih yok"));
    if (s === "takipte" && waiting) {
      side = [cd("Açılışa", openAt(it), "left soon")];
    } else if (s === "takipte" && isOpen(it)) {
      const lc = d != null && d <= 3 ? "left urgent" : d != null && d <= 7 ? "left warn" : "left";
      side = [cd("Bitişe", endAt(it), lc),
        h("button", { class: "btn do", type: "button", onclick: (e) => { e.stopPropagation(); setStatus(it, "basvurdum"); } }, "Başvurdum")];
    } else if (s === "takipte") {
      side = [h("span", { class: "pill" }, "Kaçırıldı")];
    } else {
      side = [h("span", { class: "pill p-" + s }, s === "basvurdum" && parse(it.basvuruTarihi) ? `Başvuruldu · ${fShort.format(parse(it.basvuruTarihi))}` : DURUM_AD[s])];
    }

    const toggle = () => { openRows.has(it.id) ? openRows.delete(it.id) : openRows.add(it.id); render(); };
    const r = h("div", { class: "row", role: "button", tabindex: "0", "aria-expanded": String(open), onclick: toggle,
      onkeydown: (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); toggle(); } } },
      h("div", { class: "when" + (waiting ? " opening" : ""), title: shown ? (waiting ? "Başvuru açılışı: " : "Son başvuru: ") + fDate.format(shown) : "" },
        h("span", { class: "k" }, waiting ? "Açılış" : "Son gün"),
        h("span", { class: "d" }, shown ? shown.getDate() : "–"),
        h("span", { class: "m" }, shown ? fMon.format(shown) : "")),
      h("div", { class: "main" },
        h("div", { class: "title" }, it.kadro || "Kadro belirtilmedi"),
        h("div", { class: "org" }, [it.kurum, it.sehir].filter(Boolean).join(" · ") || "Kurum belirtilmedi"),
        tags.length ? h("div", { class: "tags" }, tags) : null),
      h("div", { class: "side" }, side, h("span", { class: "chev", "aria-hidden": "true" }, "▶")));

    return h("div", { class: "item" + (open ? " open" : "") }, r, open ? detail(it) : null);
  }

  function detail(it) {
    const st = steps(it);
    const facts = [
      ["Son başvuru", parse(it.sonBasvuru) ? fDate.format(parse(it.sonBasvuru)) : null],
      ["Başvuru başlangıcı", parse(it.baslangic) ? fDate.format(parse(it.baslangic)) : null],
      ["Başvurduğun tarih", parse(it.basvuruTarihi) ? fDate.format(parse(it.basvuruTarihi)) : null],
      ["Senin puanın", it.puanTuru && num(scores[it.puanTuru]) != null ? `${it.puanTuru}: ${fN(num(scores[it.puanTuru]))}` : null],
    ].filter((f) => f[1]);
    const link = safeUrl(it.link);
    const sel = h("select", { "aria-label": "Durum", onchange: (e) => setStatus(it, e.target.value) },
      DURUMLAR.map(([v, t]) => { const o = h("option", { value: v }, t); if (v === durumOf(it)) o.selected = true; return o; }));
    return h("div", { class: "detail" },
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

  // ---------- data ----------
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
    scores = (b.data && b.data.data) || {};
    loaded = true;
    render();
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
  $("toastUndo").addEventListener("click", () => { $("toast").hidden = true; const f = undoFn; undoFn = null; f && f(); });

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

  // ---------- form ----------
  const f = (id) => $(id);
  TURLER.forEach((t) => f("fTur").append(h("option", { value: t }, t)));
  DURUMLAR.forEach(([v, t]) => f("fDurum").append(h("option", { value: v }, t)));

  const openOv = (id) => { $(id).hidden = false; };
  const closeOv = (id) => { $(id).hidden = true; };
  document.querySelectorAll(".overlay").forEach((ov) => ov.addEventListener("click", (e) => {
    if (e.target === ov || e.target.closest("[data-close]")) closeOv(ov.id);
  }));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".overlay").forEach((o) => (o.hidden = true)); });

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
    $("formErr").hidden = true;
    const del = $("btnDel"); del.hidden = !it; del.classList.remove("armed"); del.textContent = "Sil";
    openOv("ovForm");
    setTimeout(() => f("fKadro").focus(), 30);
  }

  $("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("formErr");
    const kurum = f("fKurum").value.trim(), kadro = f("fKadro").value.trim(), son = f("fSon").value;
    if (!kadro || !kurum || !son) { err.textContent = "Kadro, kurum ve son başvuru tarihini doldur."; err.hidden = false; return; }
    const link = f("fLink").value.trim();
    if (link && !/^https:\/\//i.test(link)) { err.textContent = "Bağlantı https:// ile başlamalı."; err.hidden = false; return; }
    const old = items.find((i) => i.id === editingId);
    const oldSteps = old ? steps(old) : [];
    const adimlar = f("fAdim").value.split("\n").map((t) => t.trim()).filter(Boolean)
      .map((t) => ({ t, ok: !!oldSteps.find((x) => x.t === t && x.ok) }));
    const durum = f("fDurum").value;
    const kont = num(f("fKont").value);
    const data = {
      kurum, kadro, sonBasvuru: son, baslangic: f("fBas").value || null,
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
      toast(editingId ? "Değişiklikler kaydedildi" : "İlan eklendi", null);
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

  // ---------- scores ----------
  const SCORE_TURLER = TURLER.filter((t) => t !== "Diğer");
  SCORE_TURLER.forEach((t) => $("scoreFields").append(h("div", { class: "field" },
    h("label", { for: "sc-" + t }, t),
    h("input", { id: "sc-" + t, type: "number", step: "0.00001", min: "0", max: "100", inputmode: "decimal", placeholder: "—" }))));
  $("btnScores").addEventListener("click", () => { SCORE_TURLER.forEach((t) => ($("sc-" + t).value = scores[t] ?? "")); openOv("ovScores"); });
  $("scoreForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {};
    SCORE_TURLER.forEach((t) => { const n = num($("sc-" + t).value); if (n != null) data[t] = n; });
    const { error } = await sb.from("puanlar").upsert({ user_id: user.id, data, updated_at: new Date().toISOString() });
    if (error) { showState("Puanlar kaydedilemedi: " + error.message); return; }
    scores = data; closeOv("ovScores"); render(); toast("Puanların kaydedildi", null);
  });

  // ---------- canlı geri sayım ----------
  setInterval(() => {
    if (!loaded || $("app").hidden) return;
    let crossed = false;
    document.querySelectorAll("[data-cd]").forEach((el) => {
      const t = cdText(Number(el.dataset.cd));
      if (t == null) crossed = true; else if (el.textContent !== t) el.textContent = t;
    });
    if (crossed) render();
  }, 30000);

  // ---------- nav ----------
  document.querySelectorAll("#app .tab").forEach((t) => t.addEventListener("click", () => {
    view = t.dataset.v; try { localStorage.setItem("kpss-view", view); } catch (e) {}
    render();
  }));
  $("q").addEventListener("input", (e) => { query = e.target.value; render(); });
  $("btnAdd").addEventListener("click", () => openForm(null));
  $("btnOut").addEventListener("click", async () => { await sb.auth.signOut(); });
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
    if (mode === "signup" && password.length < 6) { authMsg("Şifre en az 6 karakter olmalı.", true); return; }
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

  $("resetForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = $("rPass").value;
    const m = $("resetMsg");
    if (password.length < 6) { m.textContent = "Şifre en az 6 karakter olmalı."; m.className = "msg bad"; m.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password });
    if (error) { m.textContent = trErr(error); m.className = "msg bad"; m.hidden = false; return; }
    $("resetForm").hidden = true; $("authForm").hidden = false;
    const { data } = await sb.auth.getSession();
    if (data.session) enterApp(data.session);
  });

  function showAuth() {
    user = null; items = []; scores = {}; loaded = false; openRows.clear();
    $("app").hidden = true; $("auth").hidden = false;
  }
  function showRecovery() {
    $("app").hidden = true; $("auth").hidden = false;
    $("authForm").hidden = true; $("authTabs").hidden = true; $("resetForm").hidden = false;
    setTimeout(() => $("rPass").focus(), 30);
  }
  function enterApp(session) {
    if (user && user.id === session.user.id && !$("app").hidden) return;
    user = session.user;
    $("authTabs").hidden = false;
    $("who").textContent = user.email || "";
    $("auth").hidden = true; $("app").hidden = false;
    loadAll(false);
  }

  if (!sb) {
    $("auth").hidden = false;
    $("authSubmit").disabled = true; $("forgot").hidden = true;
    authMsg(window.supabase ? "Site henüz ayarlanmamış: config.js dosyasına Supabase adresini ve anahtarını yaz (README'ye bak)."
      : "Giriş sistemi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.", true);
    return;
  }
  let recovering = false;
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") { recovering = true; showRecovery(); return; }
    if (recovering && event !== "SIGNED_OUT") return;
    // Supabase çağrılarını bu geri çağırmanın dışında yap
    setTimeout(() => { if (session) enterApp(session); else showAuth(); }, 0);
  });
  $("resetForm").addEventListener("submit", () => { recovering = false; }, true);
})();
