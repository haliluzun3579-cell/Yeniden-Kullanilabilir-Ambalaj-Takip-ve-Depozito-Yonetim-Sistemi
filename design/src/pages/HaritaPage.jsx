import { useEffect, useMemo, useState } from "react";
import {
  Search,
  MapPin,
  AlertTriangle,
  Truck,
  Building2,
  ArrowUpRight,
  Settings2,
  X,
} from "lucide-react";
import { apiPost, formatNumber } from "../lib/api";
import { Heading, money, PanelTitle, Pending, Reveal, useRemote } from "../components/UI";
import { TurkeyMap, TURKEY_PROVINCES, trNormalize } from "../components/TurkeyMap";

const LEGEND_COLOR = {
  kirmizi: "bg-red-500",
  sari: "bg-amber-500",
  mavi: "bg-sky-400",
  yesil: "bg-emerald-500",
  gri: "bg-slate-600",
};

export function HaritaPage({ searchParams, yoneticiMi, navigate, toast }) {
  const remote = useRemote("/api/harita", toast);
  const [filterMode, setFilterMode] = useState("tumu");
  const [search, setSearch] = useState("");
  const [selectedNorm, setSelectedNorm] = useState(null);
  const [depotModal, setDepotModal] = useState(false);
  const [depotForm, setDepotForm] = useState({ depo_adi: "Merkez Depo", sehir: "", enlem: "", boylam: "" });
  const [savingDepot, setSavingDepot] = useState(false);

  const sehirMap = useMemo(() => {
    const m = new Map();
    for (const s of remote.data?.sehirler || []) {
      m.set(s.sehir_norm, s);
    }
    return m;
  }, [remote.data]);

  // URL'den ?bayi_id= gelmişse ilgili ili otomatik seç
  useEffect(() => {
    const bayiIdParam = searchParams?.get("bayi_id");
    if (!bayiIdParam || !remote.data?.sehirler) return;
    const hit = remote.data.sehirler.find((s) =>
      s.bayiler.some((b) => String(b.BayiID) === String(bayiIdParam)),
    );
    if (hit) setSelectedNorm(hit.sehir_norm);
  }, [searchParams, remote.data]);

  useEffect(() => {
    if (remote.data?.depo_ayarlari) {
      const d = remote.data.depo_ayarlari;
      setDepotForm({
        depo_adi: d.DepoAdi || "Merkez Depo",
        sehir: d.Sehir || "",
        enlem: d.Enlem != null ? String(d.Enlem) : "",
        boylam: d.Boylam != null ? String(d.Boylam) : "",
      });
    }
  }, [remote.data]);

  async function saveDepot(e) {
    e.preventDefault();
    setSavingDepot(true);
    try {
      const res = await apiPost("/api/harita/depo-konum", depotForm);
      toast(res.mesaj);
      setDepotModal(false);
      await remote.load();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSavingDepot(false);
    }
  }

  if (!remote.data) return <Pending {...remote} />;

  const { sehirler = [], eksik_sehir_bayiler = [], renk_kurallari = [], depo_ayarlari = null, harita_migration_var } = remote.data;

  // Harita GeoJSON ile eşleşmeyen şehirler
  const knownNorms = new Set(TURKEY_PROVINCES.map((p) => p.norm));
  const eslesmeyenSehirler = sehirler.filter((s) => !knownNorms.has(s.sehir_norm));

  const selectedProvince = selectedNorm ? TURKEY_PROVINCES.find((p) => p.norm === selectedNorm) : null;
  const selectedInfo = selectedNorm ? sehirMap.get(selectedNorm) : null;

  const toplamBayi = sehirler.reduce((sum, s) => sum + s.bayi_sayisi, 0) + eksik_sehir_bayiler.length;
  const toplamYolda = sehirler.reduce((sum, s) => sum + s.yolda_adet, 0);
  const toplamGeciken = sehirler.reduce((sum, s) => sum + s.geciken_adet, 0);

  return (
    <div className="stack">
      <Heading
        title="Türkiye Lojistik Haritası"
        subtitle="81 il bazında gerçek bayi dağılımı, aktif sevkiyatlar ve geciken iade yoğunluğu."
      >
        {yoneticiMi && harita_migration_var && (
          <button type="button" className="btn" onClick={() => setDepotModal(true)}>
            <Settings2 size={15} />
            Merkez Depo Konumu
          </button>
        )}
      </Heading>

      <div className="karantina-kpis">
        <div className="karantina-kpi">
          <span>Bayi Bulunan İl</span>
          <strong className="text-emerald-300">{sehirler.length} / 81</strong>
        </div>
        <div className="karantina-kpi">
          <span>Aktif Bayi</span>
          <strong>{formatNumber(toplamBayi)}</strong>
        </div>
        <div className="karantina-kpi">
          <span>Yoldaki Ambalaj</span>
          <strong className="text-sky-300">{formatNumber(toplamYolda)}</strong>
        </div>
        <div className="karantina-kpi">
          <span>Geciken İade</span>
          <strong className={toplamGeciken > 0 ? "text-rose-400" : "text-emerald-300"}>
            {formatNumber(toplamGeciken)}
          </strong>
        </div>
      </div>

      <Reveal className="panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="filters">
          {[
            ["tumu", "Tüm İller"],
            ["bayili", "Bayili İller"],
            ["sevkiyat", "Aktif Sevkiyat"],
            ["geciken", "Geciken İade"],
          ].map(([k, lbl]) => (
            <button key={k} type="button" aria-pressed={filterMode === k} onClick={() => setFilterMode(k)}>
              {lbl}
            </button>
          ))}
        </div>
        <div className="relative min-w-[230px] flex-1 max-w-sm">
          <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="surface-input w-full h-9 pl-8 pr-3 rounded-lg text-xs"
            placeholder="Şehir veya bayi ara…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </Reveal>

      <div className="map-layout">
        <div className="stack">
          <TurkeyMap
            sehirMap={sehirMap}
            selectedNorm={selectedNorm}
            onSelectCity={(prov) => setSelectedNorm(prov.norm)}
            filterMode={filterMode}
            searchQuery={search}
            depoAyarlari={depo_ayarlari}
            yoneticiMi={yoneticiMi}
          />

          <Reveal className="panel p-4">
            <h3 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider mb-3">
              Renklendirme Eşikleri
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {renk_kurallari.map((r) => (
                <div
                  key={r.kod}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                >
                  <span className={`w-3 h-3 rounded-full mt-0.5 flex-none ${LEGEND_COLOR[r.kod]}`} />
                  <div className="text-[11.5px]">
                    <strong className="text-zinc-100 block">{r.etiket}</strong>
                    <span className="text-zinc-400">{r.kural}</span>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>

        <Reveal className="panel">
          <PanelTitle
            title={selectedProvince ? selectedProvince.name : "Şehir Detayı"}
            subtitle={
              selectedProvince
                ? `Plaka ${selectedProvince.id}${selectedInfo ? ` · ${selectedInfo.bayi_sayisi} bayi` : ""}`
                : "Detay görmek için haritadan bir il seçin."
            }
          >
            {selectedProvince && (
              <button type="button" className="notif-icon-btn" onClick={() => setSelectedNorm(null)} aria-label="Seçimi temizle">
                <X size={14} />
              </button>
            )}
          </PanelTitle>

          {!selectedProvince ? (
            <div className="p-4 space-y-2 max-h-[520px] overflow-auto">
              <p className="text-xs text-zinc-400 mb-2">Bayi bulunan iller ({sehirler.length}):</p>
              {sehirler.map((s) => (
                <button
                  key={s.sehir_norm}
                  type="button"
                  className="w-full text-left p-3 rounded-xl border border-white/[0.07] bg-white/[0.025] hover:bg-white/[0.06] flex items-center justify-between gap-2"
                  onClick={() => setSelectedNorm(s.sehir_norm)}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full flex-none ${LEGEND_COLOR[s.durum_kodu]}`} />
                    <div className="min-w-0">
                      <strong className="text-sm text-zinc-100 block truncate">{s.sehir_adi}</strong>
                      <small className="mt-0">{s.bayi_sayisi} bayi · {formatNumber(s.disaridaki_adet)} ambalaj</small>
                    </div>
                  </div>
                  {s.geciken_adet > 0 && (
                    <span className="font-mono text-xs text-rose-400">{s.geciken_adet} gec.</span>
                  )}
                </button>
              ))}
            </div>
          ) : !selectedInfo ? (
            <p className="empty">Bu ilde kayıtlı aktif bayi bulunmuyor.</p>
          ) : (
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <span className="text-zinc-400 block">Bayideki Ambalaj</span>
                  <strong className="text-lg font-mono text-white">{formatNumber(selectedInfo.disaridaki_adet)}</strong>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <span className="text-zinc-400 block">Yoldaki / Aktif Sevk</span>
                  <strong className="text-lg font-mono text-sky-300">
                    {formatNumber(selectedInfo.yolda_adet)} / {selectedInfo.aktif_sevkiyat_sayisi}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <span className="text-zinc-400 block">Geciken İade</span>
                  <strong className={`text-lg font-mono ${selectedInfo.geciken_adet > 0 ? "text-rose-400" : "text-emerald-300"}`}>
                    {formatNumber(selectedInfo.geciken_adet)}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <span className="text-zinc-400 block">İade Performansı</span>
                  <strong className="text-lg font-mono text-emerald-300">
                    {selectedInfo.iade_performans_yuzde != null ? `%${selectedInfo.iade_performans_yuzde}` : "—"}
                  </strong>
                </div>
              </div>

              {yoneticiMi && selectedInfo.emanet_tl != null && (
                <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/20 text-xs flex items-center justify-between">
                  <span className="text-violet-200">Toplam Depozito Emaneti</span>
                  <strong className="font-mono text-violet-100">{money(selectedInfo.emanet_tl)}</strong>
                </div>
              )}

              <div>
                <h4 className="text-[11px] uppercase tracking-wider text-zinc-400 mb-2">Ambalaj Tür Dağılımı</h4>
                {selectedInfo.tur_dagilimi.length ? (
                  <div className="space-y-1.5">
                    {selectedInfo.tur_dagilimi.map((t) => (
                      <div key={t.TurID} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-white/[0.03]">
                        <span className="text-zinc-200">{t.TurAdi}</span>
                        <b className="font-mono text-emerald-300">{formatNumber(t.Adet)}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">Bu şehirde dışarıda ambalaj görünmüyor.</p>
                )}
              </div>

              <div>
                <h4 className="text-[11px] uppercase tracking-wider text-zinc-400 mb-2">
                  Bayiler ({selectedInfo.bayiler.length})
                </h4>
                <div className="space-y-2 max-h-64 overflow-auto">
                  {selectedInfo.bayiler.map((b) => (
                    <button
                      key={b.BayiID}
                      type="button"
                      className="w-full text-left p-3 rounded-xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] transition-colors"
                      onClick={() => navigate(`/sorgu?bayi_id=${b.BayiID}`)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <strong className="text-xs text-white block truncate">{b.Unvan}</strong>
                          <small className="mt-0.5">{b.BayiKodu}</small>
                        </div>
                        <ArrowUpRight size={14} className="text-zinc-400 flex-none" />
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-zinc-300 font-mono">
                        <span><Building2 size={11} className="inline mr-1" />{b.DisaridakiAdet}</span>
                        <span className="text-sky-300"><Truck size={11} className="inline mr-1" />{b.YoldaAdet}</span>
                        {b.GecikenAdet > 0 && (
                          <span className="text-rose-400"><AlertTriangle size={11} className="inline mr-1" />{b.GecikenAdet} gec.</span>
                        )}
                        {yoneticiMi && b.EmanetTL != null && (
                          <span className="text-violet-300 ml-auto">{money(b.EmanetTL)}</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Reveal>
      </div>

      {(eksik_sehir_bayiler.length > 0 || eslesmeyenSehirler.length > 0) && (
        <Reveal className="panel p-5">
          <div className="flex items-center gap-2 text-amber-300 mb-3">
            <MapPin size={16} />
            <h3 className="text-sm font-semibold">Şehir Bilgisi Eksik veya Eşleşmeyen Kayıtlar</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {eksik_sehir_bayiler.map((b) => (
              <button
                key={`eksik-${b.BayiID}`}
                type="button"
                className="text-left p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 hover:bg-amber-500/15"
                onClick={() => navigate(`/sorgu?bayi_id=${b.BayiID}`)}
              >
                <strong className="text-xs text-white block">{b.Unvan}</strong>
                <small className="text-amber-200">{b.BayiKodu} · Şehir girilmemiş</small>
              </button>
            ))}
            {eslesmeyenSehirler.flatMap((s) =>
              s.bayiler.map((b) => (
                <button
                  key={`unm-${b.BayiID}`}
                  type="button"
                  className="text-left p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 hover:bg-amber-500/15"
                  onClick={() => navigate(`/sorgu?bayi_id=${b.BayiID}`)}
                >
                  <strong className="text-xs text-white block">{b.Unvan}</strong>
                  <small className="text-amber-200">{b.BayiKodu} · Eşleşmeyen il: {b.Sehir}</small>
                </button>
              )),
            )}
          </div>
        </Reveal>
      )}

      {depotModal && (
        <div className="modal-backdrop" onClick={() => setDepotModal(false)}>
          <div className="modal-card p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">Merkez Depo Konumu</h3>
              <button type="button" className="notif-icon-btn" onClick={() => setDepotModal(false)}>
                <X size={15} />
              </button>
            </div>
            <p className="text-xs text-zinc-400 mb-4">
              Buraya tanımlanan konumdan bayilere yalnızca <strong>temsili lojistik rotaları</strong> çizilir (gerçek GPS takibi değildir).
            </p>
            <form onSubmit={saveDepot} className="editor p-0">
              <label>
                Depo Adı
                <input
                  value={depotForm.depo_adi}
                  onChange={(e) => setDepotForm({ ...depotForm, depo_adi: e.target.value })}
                  required
                />
              </label>
              <label>
                İl Seçimi
                <select
                  value={depotForm.sehir}
                  onChange={(e) => {
                    const name = e.target.value;
                    const prov = TURKEY_PROVINCES.find((p) => p.norm === trNormalize(name));
                    setDepotForm({
                      ...depotForm,
                      sehir: name,
                      enlem: prov ? String(prov.lat) : "",
                      boylam: prov ? String(prov.lon) : "",
                    });
                  }}
                >
                  <option value="">Seçilmedi (rotalar gizli)</option>
                  {TURKEY_PROVINCES.map((p) => (
                    <option key={p.norm} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="fields">
                <label>
                  Enlem (isteğe bağlı)
                  <input
                    type="number"
                    step="0.0001"
                    value={depotForm.enlem}
                    onChange={(e) => setDepotForm({ ...depotForm, enlem: e.target.value })}
                  />
                </label>
                <label>
                  Boylam (isteğe bağlı)
                  <input
                    type="number"
                    step="0.0001"
                    value={depotForm.boylam}
                    onChange={(e) => setDepotForm({ ...depotForm, boylam: e.target.value })}
                  />
                </label>
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn flex-1" onClick={() => setDepotModal(false)}>
                  İptal
                </button>
                <button type="submit" disabled={savingDepot} className="btn primary flex-1">
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
