// Yönetim sayfası: yalnızca yöneticiye görünür. Veriler Supabase'deki yonetici_ozet / yonetici_ilanlar
// fonksiyonlarından gelir; bu fonksiyonlar yönetici olmayan herkese "yetkisiz" döner.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const api = () => window.KPSS;
  const h = (...a) => api().h(...a);
  const fD = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });
  const fDT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const fShort = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
  const DURUM = { takipte: "Başvurmadı", basvurdum: "Başvurdu", sinav: "Sınav / mülakat", kazandim: "Kazandı", olmadi: "Olmadı", vazgectim: "Vazgeçti" };
  const date = (s) => (s ? new Date(s) : null);
  const isoDate = (s) => { if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

  let visible = false, rows = null, loading = false, err = null, open = null, herkeseAcik = false;
  const detail = {};
  const armed = {}; // ban onayı bekleyen üyeler

  // Kısa cihaz adı: "Android · Chrome", "iPhone · Safari", "Windows · Edge"
  function cihaz(ua) {
    if (!ua) return null;
    const os = /iPhone|iPad/.test(ua) ? (/iPad/.test(ua) ? "iPad" : "iPhone") : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Cihaz";
    const br = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Telegram/.test(ua) ? "Telegram" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "tarayıcı";
    return `${os} · ${br}`;
  }

  // Sunucudaki yönetici işlemi (ban, mesaj)
  async function islem(body) {
    const { data } = await api().sb.auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) throw new Error("Oturum bulunamadı, yeniden giriş yap");
    const r = await fetch("/api/yonetim", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.hata || `Sunucu hatası (${r.status})`);
    return j;
  }

  async function load() {
    loading = true; err = null; render();
    const { data, error } = await api().sb.rpc("yonetici_ozet");
    loading = false;
    if (error) err = /yetkisiz/i.test(error.message) ? "Bu sayfayı yalnızca yönetici görebilir." : error.message;
    else rows = Array.isArray(data) ? data : [];
    render();
  }
  async function loadDetail(uid) {
    detail[uid] = { loading: true }; render();
    const { data, error } = await api().sb.rpc("yonetici_ilanlar", { hedef: uid });
    detail[uid] = error ? { err: error.message } : { list: Array.isArray(data) ? data : [] };
    render();
  }

  function render() {
    if (!visible) return;
    const body = $("ynBody");
    if (err) { body.replaceChildren(h("div", { class: "empty" }, h("strong", null, "Veriler alınamadı"), h("span", null, err))); return; }
    if (!rows) { body.replaceChildren(h("p", { class: "state" }, "Üyeler yükleniyor…")); return; }
    const me = api().userId();
    const now = Date.now();
    const ilanToplam = rows.reduce((s, r) => s + (r.ilan_toplam || 0), 0);
    const tgN = rows.filter((r) => r.telegram_bagli).length;
    const aktif7 = rows.filter((r) => r.son_giris && now - date(r.son_giris).getTime() < 7 * 864e5).length;

    const table = h("table", null,
      h("thead", null, h("tr", null, ["Üye", "Kayıt", "Son giriş", "Son IP · cihaz", "İlanlar", "Telegram", "KPSS puanları", "Kâtiplik"].map((t) => h("th", null, t)))),
      h("tbody", null, rows.flatMap((r) => {
        const isOpen = open === r.user_id;
        const puan = Object.entries(r.puanlar || {}).filter(([, v]) => num(v) != null).map(([k, v]) => `${k} ${num(v).toLocaleString("tr-TR")}`).join(" · ") || "—";
        const toggle = () => { open = isOpen ? null : r.user_id; if (open && !detail[open]) loadDetail(open); else render(); };
        const tr = h("tr", { class: "yn-row" + (isOpen ? " open" : "") },
          h("td", null, h("button", { class: "yn-user", type: "button", "aria-expanded": String(isOpen), onclick: toggle },
            h("span", { class: "chev", "aria-hidden": "true" }, isOpen ? "▾" : "▸"), r.email || "—", r.user_id === me ? h("small", null, " (sen)") : null,
            r.banli ? h("span", { class: "yn-ban" }, "banlı") : null)),
          h("td", null, r.kayit ? fD.format(date(r.kayit)) : "—"),
          h("td", null, r.son_giris ? fDT.format(date(r.son_giris)) : "hiç"),
          h("td", null, r.son_ip ? h("span", null, h("code", null, r.son_ip), h("small", null, " " + (cihaz(r.son_cihaz) || ""))) : "—"),
          h("td", null, h("b", null, String(r.ilan_toplam || 0)), h("small", null, ` · ${r.ilan_acik || 0} açık · ${r.ilan_basvurulan || 0} başvurulan`)),
          h("td", null, r.telegram_bagli ? `✓ ${r.telegram_ad || ""}` : "—"),
          h("td", null, puan),
          h("td", null, r.katip_deneme || r.katip_ders ? `${r.katip_ders || 0}/14 ders · ${r.katip_deneme || 0} prova` + (r.katip_en_iyi != null ? ` · en iyi ${r.katip_en_iyi}` : "") : "—"));
        if (!isOpen) return [tr];
        return [tr, h("tr", { class: "yn-detail" }, h("td", { colspan: "8" }, actionsView(r, me), detailView(r.user_id)))];
      })));

    body.replaceChildren(
      h("div", { class: "kt-wrap" },
        h("div", { class: "kt-tiles" },
          tile("Üye", String(rows.length), "kayıtlı hesap"),
          tile("Toplam ilan", String(ilanToplam), "bütün defterlerde"),
          tile("Telegram", String(tgN), "bağlı üye"),
          tile("Son 7 gün", String(aktif7), "giriş yapan üye")),
        h("section", { class: "kt-card" },
          h("div", { class: "yn-head" }, h("h4", null, "Üyeler"),
            h("div", { class: "kt-actions" },
              h("button", { class: "btn sm", type: "button", onclick: () => { herkeseAcik = !herkeseAcik; render(); } }, herkeseAcik ? "Vazgeç" : "Herkese mesaj gönder"),
              h("button", { class: "btn sm", type: "button", onclick: () => { Object.keys(detail).forEach((k) => delete detail[k]); load(); }, disabled: loading || null }, loading ? "Yükleniyor…" : "Yenile"))),
          herkeseAcik ? mesajForm(null, rows.some((x) => x.telegram_bagli)) : null,
          h("div", { class: "kt-table" }, table),
          h("p", { class: "fine" }, "Bir üyeye tıklayınca mesaj, ban ve ilanları açılır. IP adresi yaklaşık konumu (şehir, internet sağlayıcısı) gösterir, ev adresini göstermez. Bu sayfayı yalnızca yöneticiler görür; şifreler hiçbir yerde görünmez."))));
  }
  const tile = (k, v, s) => h("div", { class: "kt-tile" }, h("span", null, k), h("b", null, v), h("small", null, s));

  function mesajForm(r, tgVar) {
    const id = r ? r.user_id : "herkes";
    const ta = h("textarea", { id: "ynMsg-" + id, rows: "3", maxlength: "2000", placeholder: r ? `${r.email} adlı üyeye mesajın…` : "Bütün üyelere gidecek mesajın…" });
    const cb = h("input", { type: "checkbox", id: "ynTg-" + id });
    cb.checked = !!tgVar;
    const out = h("p", { class: "hint" });
    const btn = h("button", { class: "btn solid sm", type: "submit" }, r ? "Gönder" : "Herkese gönder");
    return h("form", { class: "yn-form", onsubmit: async (e) => {
      e.preventDefault();
      const metin = ta.value.trim();
      if (!metin) { out.textContent = "Önce mesajını yaz."; return; }
      btn.disabled = true; out.textContent = "Gönderiliyor…";
      try {
        const j = await islem({ islem: "mesaj", hedef: r ? r.user_id : null, metin, telegram: cb.checked });
        ta.value = "";
        out.textContent = "Gönderildi ✓ Sitede görünecek" + (cb.checked ? ` · Telegram: ${j.telegram} kişi` : "") + ".";
        api().toast("Mesaj gönderildi", null);
      } catch (x) { out.textContent = "Gönderilemedi: " + x.message; }
      btn.disabled = false;
    } },
      h("label", { for: "ynMsg-" + id, class: "lbl" }, r ? "Bu üyeye mesaj" : "Herkese mesaj"),
      ta,
      h("div", { class: "kt-actions" }, btn,
        tgVar ? h("label", { class: "chk", for: "ynTg-" + id }, cb, r ? "Telegram'dan da gönder" : "Telegram'ı bağlı olanlara da gönder") : null),
      out);
  }

  function actionsView(r, me) {
    if (r.user_id === me) return h("p", { class: "hint" }, "Bu senin hesabın.");
    const banBtn = h("button", { class: "btn sm danger" + (armed[r.user_id] ? " armed" : ""), type: "button", onclick: async () => {
      if (!r.banli && !armed[r.user_id]) { armed[r.user_id] = true; render(); return; }
      delete armed[r.user_id];
      banBtn.disabled = true;
      try {
        await islem({ islem: r.banli ? "unban" : "ban", hedef: r.user_id });
        r.banli = !r.banli;
        api().toast(r.banli ? `${r.email} banlandı` : `${r.email} banı kaldırıldı`, null);
      } catch (x) { api().toast("İşlem yapılamadı: " + x.message, null); }
      render();
    } }, r.banli ? "Banı kaldır" : armed[r.user_id] ? "Emin misin? Banla" : "Banla");
    return h("div", { class: "yn-actions" },
      mesajForm(r, r.telegram_bagli),
      h("div", { class: "yn-ban-box" },
        banBtn,
        h("p", { class: "fine" }, r.banli ? "Bu üye siteye giremiyor." : "Banlanan üye siteye giriş yapamaz; Telegram hatırlatmaları da durur. Açık oturumu en geç 1 saat içinde kapanır.")));
  }

  function detailView(uid) {
    const d = detail[uid];
    if (!d || d.loading) return h("p", { class: "hint" }, "İlanlar yükleniyor…");
    if (d.err) return h("p", { class: "err" }, "İlanlar alınamadı: " + d.err);
    if (!d.list.length) return h("p", { class: "hint" }, "Bu üyenin defterinde ilan yok.");
    return h("ul", { class: "yn-ilanlar" }, d.list.map((it) => {
      const bas = isoDate(it.baslangic), son = isoDate(it.son_basvuru);
      return h("li", null,
        h("span", { class: "t" }, h("b", null, it.kadro || "—"), " · ", it.kurum || "—"),
        h("span", { class: "d" }, [bas ? fShort.format(bas) : "?", son ? fShort.format(son) : "?"].join(" – ")),
        h("span", { class: "s s-" + (it.durum || "takipte") }, DURUM[it.durum] || it.durum || "—"));
    }));
  }

  window.Yonetim = {
    show() { visible = true; if (!rows && !loading) load(); else render(); },
    hide() { visible = false; },
    reset() { rows = null; err = null; open = null; Object.keys(detail).forEach((k) => delete detail[k]); },
  };
})();
