import { useState } from "react";
import { motion } from "framer-motion";
import {
  Box,
  Droplets,
  Database,
  Layers,
  Search,
  X,
  ArrowUpRight,
  Clock,
  ChevronLeft,
  ChevronRight,
  Camera,
  Tag,
} from "lucide-react";
import { Heading, Reveal, Pending, useRemote, spring } from "../components/UI";
import { formatNumber } from "../lib/api";
import { StatusPill } from "../components/StatusPill";
import { BarcodeScanner } from "../components/BarcodeScanner";
import { BulkLabelModal } from "../components/BarcodeLabel";

const CAT_ICON = {
  Kasa: { icon: Box, cls: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  Damacana: { icon: Droplets, cls: "text-sky-400 bg-sky-500/10 border-sky-500/20" },
  Varil: { icon: Database, cls: "text-indigo-300 bg-indigo-500/10 border-indigo-500/20" },
  Palet: { icon: Layers, cls: "text-amber-400 bg-amber-500/10 border-amber-500/20" },
};

export function SorguPage({ searchParams, navigate, toast }) {
  const [barkod, setBarkod] = useState(searchParams.get("barkod") || "");
  const [bayiId, setBayiId] = useState(searchParams.get("bayi_id") || "");
  const [turId, setTurId] = useState(searchParams.get("tur_id") || "");
  const [durum, setDurum] = useState(searchParams.get("durum") || "");
  const [geciken, setGeciken] = useState(
    ["1", "true", "evet"].includes((searchParams.get("geciken") || "").toLowerCase()),
  );
  const [query, setQuery] = useState(searchParams.toString());
  const [scannerOpen, setScannerOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const remote = useRemote("/api/sorgu?" + query, toast);
  const { data } = remote;
  const sayfa = data?.sayfa || 1;

  function filter(next = {}, page = 1) {
    const params = new URLSearchParams();
    const values = {
      barkod: barkod.trim(),
      bayi_id: bayiId,
      tur_id: turId,
      durum,
      geciken: geciken ? "1" : "",
      ...next,
    };
    for (const [k, v] of Object.entries(values)) if (v) params.set(k, v);
    if (page > 1) params.set("sayfa", page);
    const q = params.toString();
    window.history.replaceState(window.history.state, "", "/sorgu" + (q ? "?" + q : ""));
    if (q === query) remote.load();
    setQuery(q);
  }
  function clearFilters() {
    setBarkod("");
    setBayiId("");
    setTurId("");
    setDurum("");
    setGeciken(false);
    filter({ barkod: "", bayi_id: "", tur_id: "", durum: "", geciken: "" });
  }
  if (!data) return <Pending {...remote} />;
  const stokOzet = data?.stok_ozet || [];
  const kayitlar = data?.kayitlar || [];
  const bayiler = data?.bayiler || [];
  const turler = data?.turler || [];

  return (
    <div className="flex flex-col gap-4">
      <Heading
        title="Konum & Stok"
        subtitle="Çubuklar yoldaki ve bayideki ambalajların aktif stoka oranını gösterir."
      >
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={() => setBulkOpen(true)}>
            <Tag size={15} /> Toplu Etiket
          </button>
          <button type="button" className="btn" onClick={() => setScannerOpen(true)}>
            <Camera size={15} /> Kamera
          </button>
        </div>
      </Heading>
      <div className="stock-grid">
        {stokOzet.map((s, i) => {
          const meta = CAT_ICON[s.Kategori] || CAT_ICON.Kasa;
          const Icon = meta.icon;
          const outside = Number(s.Yolda || 0) + Number(s.Bayide || 0);
          const total = Number(s.Depoda || 0) + outside;
          const pct = total ? Math.round((100 * outside) / total) : 0;
          const selected = turId === String(s.TurID);
          return (
            <motion.button
              className="stock panel"
              key={s.TurID}
              aria-pressed={selected}
              onClick={() => {
                const id = selected ? "" : String(s.TurID);
                setTurId(id);
                filter({ tur_id: id });
              }}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              whileHover={{ y: -3 }}
              transition={{ ...spring, delay: 0.035 * (i % 5) }}
            >
              <span className="flex items-center gap-2">
                <span className={"p-2 border rounded-lg " + meta.cls}>
                  <Icon size={17} />
                </span>
                {s.TurAdi}
              </span>
              <div className="row-between">
                <strong>{formatNumber(total)}</strong>
                <b>%{pct}</b>
              </div>
              <div className="meter">
                <i style={{ width: pct + "%" }} />
              </div>
              <div className="row-between">
                {["Depoda", "Yolda", "Bayide"].map((k) => (
                  <span key={k}>
                    {k}
                    <b>{formatNumber(s[k])}</b>
                  </span>
                ))}
              </div>
            </motion.button>
          );
        })}
      </div>
      <div className="panel">
        <div className="filters pt-4 px-4">
          {["", "Depoda", "Yolda", "Bayide", "Karantina", "Kayip", "Hurda"].map((key) => (
            <button
              key={key}
              aria-pressed={!geciken && durum === key}
              onClick={() => {
                setDurum(key);
                setGeciken(false);
                filter({ durum: key, geciken: "" });
              }}
            >
              {key === "Kayip" ? "Kayıp" : key || "Tümü"}
            </button>
          ))}
          <button
            aria-pressed={geciken}
            className={geciken ? "text-rose-300 border-rose-400/50 bg-rose-500/15" : ""}
            onClick={() => {
              const next = !geciken;
              setGeciken(next);
              setDurum(next ? "Bayide" : "");
              filter({ durum: next ? "Bayide" : "", geciken: next ? "1" : "" });
            }}
          >
            <Clock size={14} /> Gecikenler
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            filter();
          }}
          className="p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
        >
          <div className="lg:col-span-4 md:col-span-6 flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500">Barkod</label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={barkod}
                onChange={(e) => setBarkod(e.target.value)}
                aria-label="Barkod"
                placeholder="KSA-000001"
                className="surface-input w-full h-9 pl-8 pr-3 rounded-lg font-mono text-xs"
              />
            </div>
          </div>

          <div className="lg:col-span-3 md:col-span-6 flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500">Bayi</label>
            <select
              aria-label="Bayi"
              value={bayiId}
              onChange={(e) => setBayiId(e.target.value)}
              className="surface-input ui-select h-9 rounded-lg pl-3 text-xs"
            >
              <option value="">Tümü</option>
              {bayiler.map((b) => (
                <option key={b.BayiID} value={b.BayiID}>
                  {b.Unvan}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 md:col-span-6 flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500">Ürün Türü</label>
            <select
              aria-label="Ürün türü"
              value={turId}
              onChange={(e) => setTurId(e.target.value)}
              className="surface-input ui-select h-9 rounded-lg pl-3 text-xs"
            >
              <option value="">Tümü</option>
              {turler.map((t) => (
                <option key={t.TurID} value={t.TurID}>
                  {t.TurAdi}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 md:col-span-6 flex items-center gap-2">
            <button type="submit" className="btn primary flex-1">
              Filtrele
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="h-9 w-9 flex items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.07] text-zinc-400 hover:text-zinc-100 transition-colors"
              title="Sıfırla"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>

      <Reveal className="panel">
        {remote.error && <Pending {...remote} />}
        <div className="px-5 py-3.5 border-b border-white/[0.06] flex flex-wrap gap-2 items-center justify-between">
          <h2 className="text-[13.5px] font-semibold text-zinc-100">Barkodlu Ambalajlar</h2>
          <div className="flex items-center gap-2.5">
            <StatusPill status="Yolda" label={`${data?.toplam_kayit ?? 0} kayıt`} />
            <span className="font-mono text-[11px] text-zinc-500">
              {data?.sayfa ?? 1} / {data?.toplam_sayfa ?? 1}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.06] text-[10.5px] uppercase tracking-wider text-zinc-500">
                <th className="text-left px-5 py-2.5 font-medium">Barkod</th>
                <th className="text-left px-3 py-2.5 font-medium">Ürün Türü</th>
                <th className="text-left px-3 py-2.5 font-medium">Bulunduğu Bayi</th>
                <th className="text-left px-3 py-2.5 font-medium">Durum</th>
                <th className="text-right px-3 py-2.5 font-medium">Geçen Gün</th>
                <th className="text-right px-3 py-2.5 font-medium">Döngü</th>
                <th className="text-right px-5 py-2.5 font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {remote.loading || remote.error || kayitlar.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-zinc-500">
                    {remote.loading
                      ? "Yükleniyor…"
                      : remote.error
                        ? "Kayıtlar alınamadı."
                        : turler.some(
                              (t) =>
                                String(t.TurID) === new URLSearchParams(query).get("tur_id") &&
                                t.TakipModu === "ADET",
                            )
                          ? "Bu tür adet bazında takip edilir. Stok dağılımını üstteki kartta görebilirsiniz."
                          : "Filtrelere uygun kayıt bulunamadı."}
                  </td>
                </tr>
              ) : (
                kayitlar.map((k) => {
                  const overdue =
                    k.Durum === "Bayide" && k.BeklemeGun != null && k.BeklemeGun > (k.IadeSuresiGun || 30);
                  return (
                    <tr
                      key={k.EnvanterID}
                      onClick={() => navigate(`/sorgu/barkod/${encodeURIComponent(k.Barkod)}`)}
                      className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-2.5 font-mono font-medium text-zinc-100">
                        <button>{k.Barkod}</button>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-400">{k.TurAdi}</td>
                      <td className="px-3 py-2.5 text-zinc-300">{k.BayiUnvan || "Merkez Depo"}</td>
                      <td className="px-3 py-2.5">
                        <StatusPill status={k.Durum} />
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular ${
                          overdue ? "text-rose-400" : "text-zinc-400"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 justify-end">
                          {overdue && <Clock className="h-3 w-3" />}
                          {k.BeklemeGun != null ? `${k.BeklemeGun} g` : "-"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular text-zinc-500">
                        {k.KullanimSayisi}
                        {k.MaxDongu ? `/${k.MaxDongu}` : ""}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {(data?.toplam_sayfa || 1) > 1 && (
          <div className="px-5 py-3 flex-wrap gap-2 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-500">
            <span className="font-mono">Toplam {data.toplam_kayit} kayıt</span>
            <div className="flex items-center gap-2">
              <button
                disabled={sayfa <= 1}
                onClick={() => filter({}, sayfa - 1)}
                className="h-7 px-2.5 rounded-md border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] disabled:opacity-40 flex items-center gap-1 text-zinc-300"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Önceki
              </button>
              <span className="font-mono text-zinc-300">
                {sayfa} / {data.toplam_sayfa}
              </span>
              <button
                disabled={sayfa >= data.toplam_sayfa}
                onClick={() => filter({}, sayfa + 1)}
                className="h-7 px-2.5 rounded-md border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] disabled:opacity-40 flex items-center gap-1 text-zinc-300"
              >
                Sonraki <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Reveal>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        mode="sorgu"
        title="Ambalaj Barkodu Okut"
        onSingleResult={(info) => {
          navigate(`/sorgu/barkod/${encodeURIComponent(info.barkod)}`);
        }}
      />
      <BulkLabelModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        initialFilters={{ tur_id: turId, durum, barkod }}
        turler={turler}
        toast={toast}
      />
    </div>
  );
}
