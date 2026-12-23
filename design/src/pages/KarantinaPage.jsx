import { useEffect, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Database,
  Search,
  Wrench,
  CheckCircle2,
  Trash2,
  X,
  ArrowUpRight,
  ClipboardCheck,
  Save,
  RotateCcw,
} from "lucide-react";
import { apiGet, apiPost, formatDateTime, formatNumber } from "../lib/api";
import { Heading, money, PanelTitle, Pending, Reveal, useRemote } from "../components/UI";
import { StatusPill } from "../components/StatusPill";
import { BarcodeScanner } from "../components/BarcodeScanner";

const HASAR_LABEL = {
  Hafif: "Hafif hasar",
  Orta: "Orta hasar",
  Agir: "Ağır hasar",
  Kullanilamaz: "Kullanılamaz",
};

const ISLEM_LABEL = {
  GIRIS: "Karantina girişi",
  INCELEME: "İncelemeye alındı",
  HASAR_TESPIT: "Hasar tespiti",
  ONARIMA_GONDER: "Onarıma gönderildi",
  ONARILDI: "Onarıldı",
  DEPOYA_AL: "Depoya alındı",
  HURDA: "Hurdaya ayrıldı",
  NOT_GUNCELLE: "Not / maliyet güncellendi",
  IADE_IPTAL: "İade iptali nedeniyle kapatıldı",
};

function DetailModal({ karantinaId, yoneticiMi, onClose, onUpdated, navigate, toast }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [seviye, setSeviye] = useState("");
  const [neden, setNeden] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [maliyet, setMaliyet] = useState("");
  const [confirmScrap, setConfirmScrap] = useState(false);

  async function loadDetail() {
    setLoading(true);
    try {
      const res = await apiGet("/api/karantina/" + karantinaId);
      setDetail(res);
      setSeviye(res.kayit.HasarSeviyesi || "");
      setNeden(res.kayit.HasarNedeni || "");
      setAciklama(res.kayit.Aciklama || "");
      setMaliyet(res.kayit.OnarimMaliyetiTL != null ? String(res.kayit.OnarimMaliyetiTL) : "");
    } catch (err) {
      toast(err.message, "error");
      onClose();
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karantinaId]);

  async function execute(islemTipi) {
    if (islemTipi === "HURDA" && !confirmScrap) {
      setConfirmScrap(true);
      return;
    }
    setBusy(true);
    try {
      const payload = {
        islem_tipi: islemTipi,
        hasar_seviyesi: seviye || null,
        hasar_nedeni: neden || null,
        aciklama: aciklama || null,
        ...(yoneticiMi ? { maliyet_tl: maliyet === "" ? null : maliyet } : {}),
      };
      const res = await apiPost(`/api/karantina/${karantinaId}/islem`, payload);
      toast(res.mesaj);
      setConfirmScrap(false);
      await loadDetail();
      await onUpdated();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  const k = detail?.kayit;
  const gecmis = detail?.gecmis || [];
  const d = k?.KarantinaDurum;
  const aktif = !!k?.Aktif;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
          <div>
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Wrench size={17} className="text-amber-400" />
              {k ? <span className="font-mono">{k.Barkod}</span> : "Karantina Detayı"}
              {k && <StatusPill status={k.KarantinaDurum} />}
            </h3>
            {k && (
              <small className="mt-0.5">
                {k.TurAdi} · İade eden: {k.IadeEdenBayiUnvan || "Kayıtlı değil"} · Giriş:{" "}
                {k.KarantinaGirisTarihi ? formatDateTime(k.KarantinaGirisTarihi) : "Bilinmiyor"}
              </small>
            )}
          </div>
          <div className="flex items-center gap-2">
            {k && (
              <button
                type="button"
                className="btn h-8 text-xs"
                onClick={() => {
                  onClose();
                  navigate("/sorgu/barkod/" + encodeURIComponent(k.Barkod));
                }}
              >
                Barkod Detayı <ArrowUpRight size={13} />
              </button>
            )}
            <button type="button" className="notif-icon-btn" onClick={onClose} aria-label="Kapat">
              <X size={16} />
            </button>
          </div>
        </div>

        {loading || !k ? (
          <p className="empty text-xs">Detaylar yükleniyor…</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <span className="text-zinc-400 block">Envanter Durumu</span>
                  <strong className="text-white">{k.EnvanterDurum}</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <span className="text-zinc-400 block">Bekleme Süresi</span>
                  <strong className="font-mono text-amber-300">
                    {k.BeklemeGun != null ? `${k.BeklemeGun} gün` : "—"}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <span className="text-zinc-400 block">Kullanım Döngüsü</span>
                  <strong className="font-mono text-white">
                    {k.KullanimSayisi} / {k.MaxDongu || "∞"}
                  </strong>
                </div>
                {yoneticiMi && (
                  <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                    <span className="text-zinc-400 block">Onarım Maliyeti</span>
                    <strong className="font-mono text-emerald-300">{money(k.OnarimMaliyetiTL)}</strong>
                  </div>
                )}
              </div>

              <div className="editor p-0 gap-3">
                <label>
                  Hasar Seviyesi
                  <select value={seviye} onChange={(e) => setSeviye(e.target.value)} disabled={busy || !aktif}>
                    <option value="">Belirtilmedi</option>
                    {Object.entries(HASAR_LABEL).map(([key, lbl]) => (
                      <option key={key} value={key}>{lbl}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Hasar Nedeni
                  <input
                    value={neden}
                    onChange={(e) => setNeden(e.target.value)}
                    placeholder="Örn. Kenar çatlağı, kapak kırığı, deformasyon"
                    disabled={busy || !aktif}
                  />
                </label>
                <label>
                  Açıklama / İnceleme Notu
                  <textarea
                    rows={3}
                    className="surface-input p-2.5 rounded-lg text-xs"
                    value={aciklama}
                    onChange={(e) => setAciklama(e.target.value)}
                    placeholder="Yapılan inceleme veya onarım notunu yazın…"
                    disabled={busy}
                  />
                </label>
                {yoneticiMi && (
                  <label>
                    Onarım Maliyeti (₺)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={maliyet}
                      onChange={(e) => setMaliyet(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {aktif && (d === "Beklemede" || d === "Onarildi") && (
                    <button type="button" disabled={busy} className="btn text-xs" onClick={() => execute("INCELEME")}>
                      <ClipboardCheck size={14} /> İncelemeye Al
                    </button>
                  )}
                  {aktif && (
                    <button type="button" disabled={busy} className="btn text-xs" onClick={() => execute("HASAR_TESPIT")}>
                      <Save size={14} /> Hasar Tespiti Kaydet
                    </button>
                  )}
                  {aktif && (d === "Beklemede" || d === "Inceleniyor") && (
                    <button type="button" disabled={busy} className="btn text-xs" onClick={() => execute("ONARIMA_GONDER")}>
                      <Wrench size={14} /> Onarıma Gönder
                    </button>
                  )}
                  {aktif && d === "Onarimda" && (
                    <button type="button" disabled={busy} className="btn positive text-xs" onClick={() => execute("ONARILDI")}>
                      <CheckCircle2 size={14} /> Onarıldı İşaretle
                    </button>
                  )}
                  {aktif && (d === "Beklemede" || d === "Inceleniyor" || d === "Onarildi") && (
                    <button type="button" disabled={busy} className="btn primary text-xs" onClick={() => execute("DEPOYA_AL")}>
                      <RotateCcw size={14} /> Yeniden Depoya Al
                    </button>
                  )}
                  <button type="button" disabled={busy} className="btn text-xs" onClick={() => execute("NOT_GUNCELLE")}>
                    Not / Maliyet Güncelle
                  </button>
                  {aktif && yoneticiMi && (
                    <button
                      type="button"
                      disabled={busy}
                      className="btn danger text-xs"
                      onClick={() => execute("HURDA")}
                    >
                      <Trash2 size={14} /> {confirmScrap ? "Hurdaya Ayırmayı Onayla" : "Hurdaya Ayır"}
                    </button>
                  )}
                </div>
                {confirmScrap && (
                  <p className="text-[11.5px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg p-2.5">
                    Dikkat: Bu işlem ambalajı kalıcı olarak <strong>Hurda</strong> durumuna geçirir ve tekrar sevk edilemez. Onaylamak için tekrar &ldquo;Hurdaya Ayırmayı Onayla&rdquo; butonuna tıklayın.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                Karantina İşlem Geçmişi ({gecmis.length})
              </h4>
              <div className="space-y-2 max-h-[460px] overflow-auto pr-1">
                {gecmis.length === 0 ? (
                  <p className="empty text-xs">Henüz işlem geçmişi bulunmuyor.</p>
                ) : (
                  gecmis.map((g) => (
                    <div
                      key={g.GecmisID}
                      className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-emerald-300">{ISLEM_LABEL[g.IslemTipi] || g.IslemTipi}</strong>
                        <time className="text-[10.5px] text-zinc-400">{formatDateTime(g.IslemTarihi)}</time>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                        <span>{g.EskiDurum || "—"} → <b className="text-zinc-200">{g.YeniDurum}</b></span>
                        {g.KullaniciAd && <span>· {g.KullaniciAd}</span>}
                        {yoneticiMi && g.MaliyetTL != null && (
                          <span className="ml-auto font-mono text-violet-300">{money(g.MaliyetTL)}</span>
                        )}
                      </div>
                      {g.Aciklama && <p className="text-zinc-300 mt-1">{g.Aciklama}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function KarantinaPage({ searchParams, yoneticiMi, navigate, toast }) {
  const [gorunum, setGorunum] = useState("aktif");
  const [barkod, setBarkod] = useState(searchParams?.get("barkod") || "");
  const [turId, setTurId] = useState(searchParams?.get("tur_id") || "");
  const [durum, setDurum] = useState("");
  const [seviye, setSeviye] = useState("");
  const [sayfa, setSayfa] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const qs = new URLSearchParams({ gorunum, sayfa: String(sayfa) });
  if (barkod.trim()) qs.set("barkod", barkod.trim());
  if (turId) qs.set("tur_id", turId);
  if (durum) qs.set("karantina_durum", durum);
  if (seviye) qs.set("hasar_seviyesi", seviye);

  const remote = useRemote("/api/karantina?" + qs.toString(), toast);
  const { data } = remote;

  if (!data) return <Pending {...remote} />;

  const ozet = data.ozet || {};
  const kayitlar = data.kayitlar || [];
  const turler = data.turler || [];

  return (
    <div className="stack">
      <Heading
        title="Karantina & Hasar Yönetimi"
        subtitle="Hasarlı iade edilen ambalajların inceleme, onarım, depoya dönüş ve hurda süreçleri."
      >
        <button type="button" className="btn" onClick={() => setScannerOpen(true)}>
          <Camera size={15} /> Barkod Okut
        </button>
      </Heading>

      {data.migration_gerekli && (
        <div className="panel p-4 flex items-start gap-3 border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs">
          <Database size={16} className="flex-none mt-0.5" />
          <div>
            <strong>Veritabanı migration bekliyor:</strong> {data.mesaj}
          </div>
        </div>
      )}

      <div className="karantina-kpis">
        <div className="karantina-kpi">
          <span>Toplam Karantinada</span>
          <strong className="text-amber-300">{formatNumber(ozet.toplam_karantina)}</strong>
        </div>
        <div className="karantina-kpi">
          <span>İnceleme Bekleyen</span>
          <strong className="text-orange-300">{formatNumber(ozet.inceleme_bekleyen)}</strong>
        </div>
        <div className="karantina-kpi">
          <span>Onarımda</span>
          <strong className="text-indigo-300">{formatNumber(ozet.onarimda)}</strong>
        </div>
        <div className="karantina-kpi">
          <span>Tekrar Depoya Alınan</span>
          <strong className="text-emerald-300">{formatNumber(ozet.depoya_alinan)}</strong>
        </div>
        <div className="karantina-kpi">
          <span>Hurdaya Ayrılan</span>
          <strong className="text-zinc-300">{formatNumber(ozet.hurda_edilen)}</strong>
        </div>
        <div className="karantina-kpi">
          <span>Ort. Karantina Süresi</span>
          <strong>{ozet.ort_karantina_gun != null ? `${ozet.ort_karantina_gun} g` : "—"}</strong>
        </div>
        {yoneticiMi && (
          <div className="karantina-kpi">
            <span>Toplam Onarım Maliyeti</span>
            <strong className="text-violet-300 text-lg">
              {ozet.toplam_onarim_maliyeti_tl != null ? money(ozet.toplam_onarim_maliyeti_tl) : "—"}
            </strong>
          </div>
        )}
      </div>

      <Reveal className="panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="filters">
            {[
              ["aktif", "Aktif Kayıtlar"],
              ["gecmis", "Kapanan / Geçmiş"],
              ["tumu", "Tümü"],
            ].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={gorunum === k}
                onClick={() => {
                  setGorunum(k);
                  setSayfa(1);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={barkod}
              onChange={(e) => {
                setBarkod(e.target.value);
                setSayfa(1);
              }}
              placeholder="Barkod ara…"
              className="surface-input w-full h-9 pl-8 pr-3 rounded-lg font-mono text-xs"
            />
          </div>
          <select
            className="surface-input ui-select h-9 pl-3 rounded-lg text-xs"
            value={durum}
            onChange={(e) => {
              setDurum(e.target.value);
              setSayfa(1);
            }}
          >
            <option value="">Tüm İnceleme Durumları</option>
            <option value="Beklemede">Beklemede</option>
            <option value="Inceleniyor">İnceleniyor</option>
            <option value="Onarimda">Onarımda</option>
            <option value="Onarildi">Onarıldı</option>
            <option value="DepoyaAlindi">Depoya Alındı</option>
            <option value="Hurda">Hurda</option>
          </select>
          <select
            className="surface-input ui-select h-9 pl-3 rounded-lg text-xs"
            value={seviye}
            onChange={(e) => {
              setSeviye(e.target.value);
              setSayfa(1);
            }}
          >
            <option value="">Tüm Hasar Seviyeleri</option>
            {Object.entries(HASAR_LABEL).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </select>
          <select
            className="surface-input ui-select h-9 pl-3 rounded-lg text-xs"
            value={turId}
            onChange={(e) => {
              setTurId(e.target.value);
              setSayfa(1);
            }}
          >
            <option value="">Tüm Ambalaj Türleri</option>
            {turler.map((t) => (
              <option key={t.TurID} value={t.TurID}>{t.TurAdi}</option>
            ))}
          </select>
        </div>
      </Reveal>

      <Reveal className="panel">
        <PanelTitle
          title="Karantina Kayıtları"
          subtitle="Hasar tespiti, onarım ve onay işlemleri için kaydı seçin."
        >
          <span className="font-mono text-xs text-zinc-400">{data.toplam_kayit} kayıt</span>
        </PanelTitle>

        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-white/[0.06] text-[10.5px] uppercase tracking-wider text-zinc-500">
                <th className="text-left px-4 py-2.5">Barkod</th>
                <th className="text-left px-3 py-2.5">Tür</th>
                <th className="text-left px-3 py-2.5">İade Eden Bayi</th>
                <th className="text-left px-3 py-2.5">Giriş Tarihi</th>
                <th className="text-right px-3 py-2.5">Bekleme</th>
                <th className="text-left px-3 py-2.5">Hasar / Neden</th>
                <th className="text-left px-3 py-2.5">Durum</th>
                <th className="text-left px-3 py-2.5">Kullanıcı</th>
                {yoneticiMi && <th className="text-right px-3 py-2.5">Maliyet</th>}
                <th className="text-right px-4 py-2.5">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {kayitlar.length === 0 ? (
                <tr>
                  <td colSpan={yoneticiMi ? 10 : 9} className="py-12 text-center text-xs text-zinc-500">
                    Filtrelere uygun karantina kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                kayitlar.map((k) => (
                  <tr
                    key={k.KarantinaID || k.EnvanterID}
                    className="hover:bg-white/[0.035] transition-colors"
                  >
                    <td className="px-4 py-2.5 font-mono font-medium text-white">
                      <button
                        type="button"
                        className="hover:text-emerald-300"
                        onClick={() => navigate(`/sorgu/barkod/${encodeURIComponent(k.Barkod)}`)}
                      >
                        {k.Barkod}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-300">{k.TurAdi}</td>
                    <td className="px-3 py-2.5 text-zinc-300">{k.IadeEdenBayiUnvan || "—"}</td>
                    <td className="px-3 py-2.5 text-zinc-400 font-mono text-[11px]">
                      {k.KarantinaGirisTarihi ? formatDateTime(k.KarantinaGirisTarihi) : "Kayıtlı değil"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                      {k.BeklemeGun != null ? `${k.BeklemeGun} g` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-zinc-300 max-w-[200px] truncate">
                      {k.HasarSeviyesi ? HASAR_LABEL[k.HasarSeviyesi] : "Tespit bekliyor"}
                      {k.HasarNedeni ? ` · ${k.HasarNedeni}` : ""}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={k.KarantinaDurum} />
                    </td>
                    <td className="px-3 py-2.5 text-zinc-400">
                      {k.OnaylayanKullaniciAd || k.InceleyenKullaniciAd || "—"}
                    </td>
                    {yoneticiMi && (
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-300">
                        {k.OnarimMaliyetiTL != null ? money(k.OnarimMaliyetiTL) : "—"}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right">
                      {k.KarantinaID ? (
                        <button
                          type="button"
                          className="btn h-7 text-xs px-2.5"
                          onClick={() => setSelectedId(k.KarantinaID)}
                        >
                          Detay / İşlem
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn h-7 text-xs px-2.5"
                          onClick={() => navigate(`/sorgu/barkod/${encodeURIComponent(k.Barkod)}`)}
                        >
                          Gör
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {(data.toplam_sayfa || 1) > 1 && (
          <div className="px-5 py-3 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-500">
            <span className="font-mono">Toplam {data.toplam_kayit} kayıt</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sayfa <= 1}
                onClick={() => setSayfa((p) => p - 1)}
                className="h-7 px-2.5 rounded-md border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] disabled:opacity-40 flex items-center gap-1 text-zinc-300"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Önceki
              </button>
              <span className="font-mono text-zinc-300">
                {sayfa} / {data.toplam_sayfa}
              </span>
              <button
                type="button"
                disabled={sayfa >= data.toplam_sayfa}
                onClick={() => setSayfa((p) => p + 1)}
                className="h-7 px-2.5 rounded-md border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] disabled:opacity-40 flex items-center gap-1 text-zinc-300"
              >
                Sonraki <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Reveal>

      {selectedId && (
        <DetailModal
          karantinaId={selectedId}
          yoneticiMi={yoneticiMi}
          onClose={() => setSelectedId(null)}
          onUpdated={remote.load}
          navigate={navigate}
          toast={toast}
        />
      )}

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        mode="karantina"
        title="Karantina Barkodu Okut"
        onSingleResult={(info) => {
          setBarkod(info.barkod);
          setSayfa(1);
          toast(`${info.barkod} filtrelendi.`);
        }}
      />
    </div>
  );
}
