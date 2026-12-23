import { useState } from "react";
import { Boxes, Tags, ScanBarcode, Building2, CheckSquare, Pencil, Check, Plus, Tag } from "lucide-react";
import { apiPost, formatNumber } from "../lib/api";
import { StatusPill } from "../components/StatusPill";
import { Heading, PanelTitle, Pending, Reveal, money, useRemote } from "../components/UI";
import { BulkLabelModal } from "../components/BarcodeLabel";

const TABS = [
  { key: "turler", label: "Türler", icon: Boxes },
  { key: "tarifeler", label: "Tarifeler", icon: Tags },
  { key: "envanter", label: "Toplu Barkod", icon: ScanBarcode },
  { key: "bayiler", label: "Bayiler", icon: Building2 },
  { key: "mutabakat", label: "Mutabakat", icon: CheckSquare },
];

const config = {
  turler: {
    title: "Ambalaj türleri",
    newTitle: "Yeni tür",
    endpoint: "tur-ekle",
    id: "TurID",
    initial: {
      tur_adi: "",
      kategori: "Kasa",
      takip_modu: "SERI",
      max_dongu: "",
      iade_suresi_gun: "30",
      ilk_fiyat: "",
      depo_stok_adet: "0",
    },
    edit: (t) => ({
      tur_adi: t.TurAdi,
      max_dongu: t.MaxDongu ?? "",
      iade_suresi_gun: t.IadeSuresiGun,
      depo_stok_adet: t.DepoStokAdet ?? 0,
    }),
    headers: ["Tür / Kategori", "Takip", "+Döngü", "+İade", "+Fiyat"],
    cells: (t) => [
      <>
        {t.TurAdi}
        <small>{t.Kategori}</small>
      </>,
      <StatusPill status={t.TakipModu} />,
      t.MaxDongu || "∞",
      t.IadeSuresiGun + " gün",
      money(t.GuncelFiyat),
    ],
  },
  tarifeler: {
    title: "Tarife geçmişi",
    newTitle: "Yeni tarife",
    endpoint: "tarife-ekle",
    id: "TarifeID",
    initial: { tur_id: "", yeni_tutar: "", baslangic: "" },
    headers: ["Tür", "+Depozito", "+Geçerlilik başlangıcı"],
    cells: (t) => [t.TurAdi, money(t.DepozitoTutari), t.GecerlilikBaslangic?.slice(0, 10)],
  },
  envanter: {
    newTitle: "Toplu barkod oluştur",
    endpoint: "envanter-toplu-ekle",
    initial: { tur_id: "", onek: "KSA", baslangic_no: "801", adet: "10" },
  },
  bayiler: {
    title: "Bayi listesi",
    newTitle: "Yeni bayi",
    endpoint: "bayi-ekle",
    id: "BayiID",
    initial: {
      bayi_kodu: "",
      unvan: "",
      vergi_no: "",
      sehir: "",
      adres: "",
      telefon: "",
      depozito_limiti: "100000",
    },
    edit: (b) => ({
      unvan: b.Unvan,
      sehir: b.Sehir ?? "",
      adres: b.Adres ?? "",
      telefon: b.Telefon ?? "",
      depozito_limiti: b.DepozitoLimiti ?? 0,
      aktif: !!b.Aktif,
    }),
    headers: ["Bayi", "+Bakiye", "+Limit", "Durum"],
    cells: (b) => [
      <>
        {b.Unvan}
        <small>
          {b.BayiKodu} · {b.Sehir}
        </small>
      </>,
      money(b.GuncelBakiyeTL),
      money(b.DepozitoLimiti),
      <StatusPill status={b.Aktif ? "Depoda" : "Hurda"} label={b.Aktif ? "Aktif" : "Pasif"} />,
    ],
  },
  mutabakat: {
    title: "Depozito mutabakatı",
    id: "BayiID",
    headers: ["Bayi", "+Bayi bakiyesi", "+Defter toplamı", "+Fark", "+Adet", "Sonuç"],
    cells: (m) => [
      m.Unvan,
      money(m.BayiBakiyesiTL),
      money(m.DefterToplamiTL),
      <span className={Number(m.FarkTL) ? "text-rose-300" : ""}>{money(m.FarkTL)}</span>,
      formatNumber(m.DefterAdet),
      <StatusPill status={m.Sonuc === "UYUMLU" ? "UYUMLU" : "Kayip"} label={m.Sonuc} />,
    ],
  },
};

function Preview({ form, types, toast }) {
  const [bulkOpen, setBulkOpen] = useState(false);
  const count = Number(form.adet);
  const code = (i) =>
    form.onek.trim().toUpperCase() + "-" + String(Number(form.baslangic_no) + i).padStart(6, "0");
  const valid =
    form.onek.trim() &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= 500 &&
    Number.isInteger(Number(form.baslangic_no)) &&
    Number(form.baslangic_no) >= 1;
  return (
    <Reveal className="panel">
      <PanelTitle title="Barkod önizlemesi" subtitle="Yalnızca daha önce kullanılmamış barkodlar eklenir.">
        <button type="button" className="btn text-xs" onClick={() => setBulkOpen(true)}>
          <Tag size={14} /> Mevcut Etiketleri Yazdır
        </button>
      </PanelTitle>
      {valid ? (
        <div className="preview">
          <ScanBarcode size={62} />
          <p>{types.find((t) => String(t.TurID) === String(form.tur_id))?.TurAdi}</p>
          <strong>{code(0)}</strong>
          <span>—</span>
          <strong>{code(count - 1)}</strong>
          <b>{count} barkod</b>
        </div>
      ) : (
        <p className="empty">Önek, başlangıç ve adedi kontrol edin.</p>
      )}
      <BulkLabelModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        initialFilters={{ tur_id: form.tur_id || "" }}
        turler={types}
        toast={toast}
      />
    </Reveal>
  );
}

function Definitions({ tab, data, load, toast }) {
  const def = config[tab];
  const types = data.turler.filter((t) => tab !== "envanter" || t.TakipModu === "SERI");
  const initial = () =>
    def.initial?.tur_id === "" ? { ...def.initial, tur_id: types[0]?.TurID || "" } : def.initial;
  const [form, setForm] = useState(initial);
  const [row, setRow] = useState(null);
  const [busy, setBusy] = useState(false);
  const rows = data[tab] || [];
  const count = rows.filter((m) => m.Sonuc === "UYUMLU").length;
  const mode = row?.TakipModu || form?.takip_modu;
  function reset() {
    setRow(null);
    setForm(initial());
  }
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const endpoint = row
      ? (tab === "turler" ? "tur-guncelle/" : "bayi-guncelle/") + row[def.id]
      : def.endpoint;
    const payload = { ...form };
    if (tab === "turler" && mode !== "ADET") delete payload.depo_stok_adet;
    try {
      const res = await apiPost("/api/tanim/" + endpoint, payload);
      toast(res.mesaj);
      if (tab === "envanter")
        setForm({ ...form, baslangic_no: Number(form.baslangic_no) + Number(form.adet) });
      else reset();
      await load();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }
  function field(key, label, { options, optional, ...props } = {}) {
    const bind = {
      value: form[key] ?? "",
      required: !optional,
      onChange: (e) => setForm({ ...form, [key]: e.target.value }),
    };
    return (
      <label>
        {label}
        {options ? (
          <select {...bind}>
            {options.map((t) => (
              <option key={t.TurID ?? t} value={t.TurID ?? t}>
                {t.TurAdi ?? t}
              </option>
            ))}
          </select>
        ) : (
          <input {...bind} {...props} />
        )}
      </label>
    );
  }
  const number = { type: "number", min: 1 };
  const price = { type: "number", min: 0, step: ".01" };
  return (
    <div className={tab === "mutabakat" ? "stack" : "split definitions"}>
      {form && (
        <Reveal className="panel">
          <form id="edit" onSubmit={save}>
            <PanelTitle
              title={row ? (tab === "turler" ? "Türü düzenle" : "Bayiyi düzenle") : def.newTitle}
              subtitle={row && (row.BayiKodu || row.Kategori + " · " + mode)}
            />
            <fieldset disabled={busy} className="editor">
              {tab === "turler" && (
                <>
                  {field("tur_adi", "Tür adı", { placeholder: "Plastik kasa" })}
                  {!row && (
                    <div className="fields">
                      {field("kategori", "Kategori", { options: ["Kasa", "Damacana", "Varil", "Palet"] })}
                      {field("takip_modu", "Takip modu", { options: ["SERI", "ADET"] })}
                    </div>
                  )}
                  <div className="fields">
                    {field("max_dongu", "Maks. döngü", {
                      ...number,
                      optional: true,
                      placeholder: "Sınırsız",
                    })}
                    {field("iade_suresi_gun", "İade süresi (gün)", number)}
                  </div>
                  {mode === "ADET" && field("depo_stok_adet", "Depo stoku", { type: "number", min: 0 })}
                  {!row && field("ilk_fiyat", "İlk fiyat (₺)", { ...price, optional: true })}
                </>
              )}
              {tab === "bayiler" && (
                <>
                  {!row && (
                    <div className="fields">
                      {field("bayi_kodu", "Bayi kodu", { className: "font-mono" })}
                      {field("vergi_no", "Vergi no", {
                        pattern: "[0-9]{10}",
                        maxLength: 10,
                        className: "font-mono",
                      })}
                    </div>
                  )}
                  {field("unvan", "Unvan")}
                  <div className="fields">
                    {field("sehir", "Şehir", { optional: true })}
                    {field("telefon", "Telefon", { optional: true, type: "tel" })}
                  </div>
                  {field("adres", "Adres", { optional: true })}
                  {field("depozito_limiti", "Depozito limiti (₺)", price)}
                  {row && (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={form.aktif}
                        onChange={(e) => setForm({ ...form, aktif: e.target.checked })}
                      />
                      Aktif bayi
                    </label>
                  )}
                </>
              )}
              {(tab === "tarifeler" || tab === "envanter") &&
                field("tur_id", "Ambalaj türü", { options: types })}
              {tab === "tarifeler" && (
                <>
                  {field("yeni_tutar", "Yeni tutar (₺)", { ...price, min: 0.01 })}
                  {field("baslangic", "Başlangıç tarihi", { type: "date" })}
                </>
              )}
              {tab === "envanter" && (
                <>
                  {field("onek", "Önek", { className: "font-mono" })}
                  {field("baslangic_no", "Başlangıç no", number)}
                  {field("adet", "Adet (1–500)", { ...number, max: 500 })}
                </>
              )}
              <div className="fields">
                {row && (
                  <button type="button" className="btn" onClick={reset}>
                    Vazgeç
                  </button>
                )}
                <button className="btn primary flex-1">
                  {row ? <Check size={16} /> : <Plus size={16} />}
                  {row ? "Değişiklikleri kaydet" : tab === "envanter" ? "Oluştur" : "Kaydet"}
                </button>
              </div>
            </fieldset>
          </form>
        </Reveal>
      )}
      {tab === "envanter" ? (
        <Preview {...{ form, types, toast }} />
      ) : (
        <Reveal className="panel" delay={0.05}>
          <PanelTitle
            title={def.title}
            subtitle={
              tab === "mutabakat"
                ? "Bayi bakiyeleri ile defter kayıtlarının karşılaştırması."
                : def.edit
                  ? "Satırı değiştirmek için kalem simgesini seçin."
                  : "Türe göre fiyat değişimleri."
            }
          >
            <b className="font-mono text-xs">
              {tab === "mutabakat"
                ? count + " uyumlu · " + (rows.length - count) + " fark"
                : rows.length + " kayıt"}
            </b>
          </PanelTitle>
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  {def.headers.map((h) => (
                    <th key={h} className={h.startsWith("+") ? "text-right" : ""}>
                      {h.replace("+", "")}
                    </th>
                  ))}
                  {def.edit && <th>Düzenle</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r[def.id]} className={r === row ? "bg-emerald-400/10" : ""}>
                    {def.cells(r).map((v, i) => (
                      <td key={i} className={def.headers[i].startsWith("+") ? "text-right font-mono" : ""}>
                        {v}
                      </td>
                    ))}
                    {def.edit && (
                      <td>
                        <button
                          className="btn"
                          disabled={busy}
                          aria-label={(r.TurAdi || r.Unvan) + " düzenle"}
                          onClick={() => {
                            setForm(def.edit(r));
                            setRow(r);
                            document.getElementById("edit").scrollIntoView({ block: "nearest" });
                            document.querySelector("#edit input")?.focus({ preventScroll: true });
                          }}
                        >
                          <Pencil size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="empty">Kayıt bulunamadı.</p>}
        </Reveal>
      )}
    </div>
  );
}
export function TanimPage({ toast }) {
  const [tab, setTab] = useState("turler");
  const remote = useRemote("/api/tanim", toast);
  return (
    <div className="stack">
      <Heading
        title="Sistem Tanımları"
        subtitle="Ambalaj türlerini, tarifeleri ve bayi hesaplarını yönetin."
      />
      <div className="filters">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {remote.data ? (
        <Definitions key={tab} {...{ tab, toast }} data={remote.data} load={remote.load} />
      ) : (
        <Pending {...remote} />
      )}
    </div>
  );
}
