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

  let visible = false, rows = null, loading = false, err = null, open = null;
  const detail = {};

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
      h("thead", null, h("tr", null, ["Üye", "Kayıt", "Son giriş", "İlanlar", "Telegram", "KPSS puanları", "Kâtiplik"].map((t) => h("th", null, t)))),
      h("tbody", null, rows.flatMap((r) => {
        const isOpen = open === r.user_id;
        const puan = Object.entries(r.puanlar || {}).filter(([, v]) => num(v) != null).map(([k, v]) => `${k} ${num(v).toLocaleString("tr-TR")}`).join(" · ") || "—";
        const toggle = () => { open = isOpen ? null : r.user_id; if (open && !detail[open]) loadDetail(open); else render(); };
        const tr = h("tr", { class: "yn-row" + (isOpen ? " open" : "") },
          h("td", null, h("button", { class: "yn-user", type: "button", "aria-expanded": String(isOpen), onclick: toggle },
            h("span", { class: "chev", "aria-hidden": "true" }, isOpen ? "▾" : "▸"), r.email || "—", r.user_id === me ? h("small", null, " (sen)") : null)),
          h("td", null, r.kayit ? fD.format(date(r.kayit)) : "—"),
          h("td", null, r.son_giris ? fDT.format(date(r.son_giris)) : "hiç"),
          h("td", null, h("b", null, String(r.ilan_toplam || 0)), h("small", null, ` · ${r.ilan_acik || 0} açık · ${r.ilan_basvurulan || 0} başvurulan`)),
          h("td", null, r.telegram_bagli ? `✓ ${r.telegram_ad || ""}` : "—"),
          h("td", null, puan),
          h("td", null, r.katip_deneme || r.katip_ders ? `${r.katip_ders || 0}/14 ders · ${r.katip_deneme || 0} prova` + (r.katip_en_iyi != null ? ` · en iyi ${r.katip_en_iyi}` : "") : "—"));
        if (!isOpen) return [tr];
        return [tr, h("tr", { class: "yn-detail" }, h("td", { colspan: "7" }, detailView(r.user_id)))];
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
            h("button", { class: "btn sm", type: "button", onclick: () => { Object.keys(detail).forEach((k) => delete detail[k]); load(); }, disabled: loading || null }, loading ? "Yükleniyor…" : "Yenile")),
          h("div", { class: "kt-table" }, table),
          h("p", { class: "fine" }, "Bir üyeye tıklayınca ilanları açılır. Bu sayfayı yalnızca yöneticiler görür; şifreler hiçbir yerde görünmez."))));
  }
  const tile = (k, v, s) => h("div", { class: "kt-tile" }, h("span", null, k), h("b", null, v), h("small", null, s));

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
