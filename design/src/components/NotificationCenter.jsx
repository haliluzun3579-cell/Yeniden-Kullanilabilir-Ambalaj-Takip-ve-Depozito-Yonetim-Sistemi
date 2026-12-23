import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  CheckCheck,
  Check,
  AlertTriangle,
  Clock,
  ShieldAlert,
  Wrench,
  Boxes,
  ArrowRightLeft,
  SlidersHorizontal,
  RefreshCw,
  X,
  Database,
  ArrowUpRight,
} from "lucide-react";
import { apiGet, apiPost, formatDateTime } from "../lib/api";

const TYPE_META = {
  GECIKEN_IADE: { label: "Geciken", icon: AlertTriangle, cls: "text-rose-400" },
  YAKLASAN_IADE: { label: "Yaklaşan", icon: Clock, cls: "text-amber-300" },
  KARANTINA: { label: "Karantina", icon: Wrench, cls: "text-amber-400" },
  KRITIK_STOK: { label: "Stok", icon: Boxes, cls: "text-orange-400" },
  LIMIT_UYARI: { label: "Limit", icon: ShieldAlert, cls: "text-violet-300" },
  OPERASYON: { label: "Operasyon", icon: ArrowRightLeft, cls: "text-sky-400" },
};

const SEV_STYLE = {
  KRITIK: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  UYARI: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  BILGI: "bg-sky-500/15 text-sky-300 border-sky-500/30",
};

const SEV_LABEL = {
  KRITIK: "Kritik",
  UYARI: "Uyarı",
  BILGI: "Bilgi",
};

function relativeTime(iso) {
  if (!iso) return "Canlı";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return "Az önce";
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} dk önce`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} sa önce`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} gün önce`;
  return formatDateTime(iso);
}

export function NotificationCenter({ navigate, yoneticiMi, toast }) {
  const [open, setOpen] = useState(false);
  const [filtre, setFiltre] = useState("aktif");
  const [tur, setTur] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [esikler, setEsikler] = useState([]);
  const [savingEsik, setSavingEsik] = useState(false);
  const panelRef = useRef(null);

  const load = useCallback(async (f = filtre, t = tur) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ filtre: f });
      if (t) qs.set("tur", t);
      const res = await apiGet("/api/bildirimler?" + qs.toString());
      setData(res);
    } catch {
      // Sessizce koru; kullanıcı açtığında veya manuel yenilediğinde görür.
    } finally {
      setLoading(false);
    }
  }, [filtre, tur]);

  useEffect(() => {
    load(filtre, tur);
  }, [filtre, tur, load]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) load(filtre, tur);
    }, 60000);
    return () => clearInterval(timer);
  }, [filtre, tur, load]);

  useEffect(() => {
    if (!open) return;
    const onClose = (e) => {
      if (e.key === "Escape") setOpen(false);
      if (e.type === "pointerdown" && !panelRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener("pointerdown", onClose);
    window.addEventListener("keydown", onClose);
    return () => {
      window.removeEventListener("pointerdown", onClose);
      window.removeEventListener("keydown", onClose);
    };
  }, [open]);

  async function openSettings() {
    if (!settingsOpen) {
      try {
        const res = await apiGet("/api/bildirimler/stok-esikleri");
        setEsikler(res.esikler || []);
      } catch (err) {
        toast(err.message, "error");
        return;
      }
    }
    setSettingsOpen((s) => !s);
  }

  async function saveEsikler(e) {
    e.preventDefault();
    setSavingEsik(true);
    try {
      const payload = {
        esikler: esikler.map((x) => ({
          tur_id: x.TurID,
          min_stok_adet: Math.max(0, parseInt(x.MinStokAdet || 0, 10) || 0),
        })),
      };
      const res = await apiPost("/api/bildirimler/stok-esikleri", payload);
      toast(res.mesaj);
      setSettingsOpen(false);
      await load(filtre, tur);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSavingEsik(false);
    }
  }

  async function markRead(item, e) {
    e?.stopPropagation();
    if (!item.BildirimID || item.Okundu) return;
    try {
      await apiPost("/api/bildirimler/okundu/" + item.BildirimID, {});
      setData((prev) => {
        if (!prev) return prev;
        const list = prev.bildirimler.map((b) =>
          b.BildirimID === item.BildirimID ? { ...b, Okundu: true } : b,
        );
        return {
          ...prev,
          bildirimler: filtre === "okunmamis" ? list.filter((b) => !b.Okundu) : list,
          okunmamis_sayisi: Math.max(0, (prev.okunmamis_sayisi || 0) - 1),
        };
      });
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function markAllRead() {
    try {
      const res = await apiPost("/api/bildirimler/tumunu-okundu", {});
      toast(res.mesaj);
      await load(filtre, tur);
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleItemClick(item) {
    if (item.BildirimID && !item.Okundu) {
      apiPost("/api/bildirimler/okundu/" + item.BildirimID, {}).catch(() => {});
    }
    setOpen(false);
    if (item.HedefYol) navigate(item.HedefYol);
  }

  const unread = data?.okunmamis_sayisi || 0;
  const list = data?.bildirimler || [];

  return (
    <div className="notif-wrap" ref={panelRef}>
      <button
        type="button"
        className="btn notif-trigger"
        aria-label="Bildirim merkezi"
        aria-expanded={open}
        title="Akıllı Bildirim Merkezi"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load(filtre, tur);
        }}
      >
        <Bell size={16} />
        {unread > 0 && (
          <span className="notif-badge" aria-label={`${unread} okunmamış bildirim`}>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="notif-panel surface-hud"
            role="dialog"
            aria-label="Bildirim merkezi paneli"
          >
            <div className="notif-head">
              <div>
                <strong>Bildirim Merkezi</strong>
                <small>{unread} okunmamış · {data?.aktif_sayisi || 0} aktif</small>
              </div>
              <div className="flex items-center gap-1.5">
                {yoneticiMi && !data?.migration_gerekli && (
                  <button
                    type="button"
                    className={`notif-icon-btn ${settingsOpen ? "active" : ""}`}
                    title="Minimum stok eşiklerini ayarla"
                    aria-label="Stok eşiği ayarları"
                    onClick={openSettings}
                  >
                    <SlidersHorizontal size={14} />
                  </button>
                )}
                {!data?.migration_gerekli && unread > 0 && (
                  <button
                    type="button"
                    className="notif-icon-btn"
                    title="Tümünü okundu işaretle"
                    aria-label="Tümünü okundu işaretle"
                    onClick={markAllRead}
                  >
                    <CheckCheck size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="notif-icon-btn"
                  title="Yenile"
                  aria-label="Bildirimleri yenile"
                  disabled={loading}
                  onClick={() => load(filtre, tur)}
                >
                  <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                </button>
                <button
                  type="button"
                  className="notif-icon-btn"
                  aria-label="Kapat"
                  onClick={() => setOpen(false)}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {data?.migration_gerekli && (
              <div className="notif-banner">
                <Database size={14} />
                <span>
                  Okunma durumu kalıcılığı için <code>sql/08_bildirim_merkezi.sql</code> çalıştırılmalıdır.
                  Canlı SQL uyarıları salt okunur gösteriliyor.
                </span>
              </div>
            )}

            {settingsOpen ? (
              <form onSubmit={saveEsikler} className="notif-settings">
                <p className="text-xs text-zinc-300 font-medium mb-2">
                  Minimum depo stok eşikleri (0 = uyarı kapalı)
                </p>
                <div className="space-y-2 max-h-60 overflow-auto pr-1">
                  {esikler.map((e, i) => (
                    <div key={e.TurID} className="notif-esik-row">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-zinc-100 truncate">{e.TurAdi}</div>
                        <small>Mevcut depoda: {e.Depoda}</small>
                      </div>
                      <input
                        type="number"
                        min={0}
                        className="surface-input w-20 h-8 px-2 rounded-lg text-xs font-mono text-right"
                        value={e.MinStokAdet}
                        onChange={(ev) => {
                          const v = ev.target.value;
                          setEsikler((old) =>
                            old.map((row, idx) => (idx === i ? { ...row, MinStokAdet: v } : row)),
                          );
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    type="button"
                    className="btn flex-1 h-8 text-xs"
                    onClick={() => setSettingsOpen(false)}
                  >
                    Vazgeç
                  </button>
                  <button type="submit" disabled={savingEsik} className="btn primary flex-1 h-8 text-xs">
                    Kaydet
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="notif-tabs">
                  {[
                    ["aktif", "Aktif"],
                    ["okunmamis", "Okunmamış"],
                    ["gecmis", "Geçmiş"],
                    ["tumu", "Tümü"],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={filtre === k}
                      onClick={() => setFiltre(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="notif-types">
                  <button
                    type="button"
                    aria-pressed={tur === ""}
                    onClick={() => setTur("")}
                  >
                    Tümü
                  </button>
                  {Object.entries(TYPE_META)
                    .filter(([k]) => yoneticiMi || k !== "LIMIT_UYARI")
                    .map(([k, meta]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={tur === k}
                        onClick={() => setTur(tur === k ? "" : k)}
                      >
                        {meta.label}
                      </button>
                    ))}
                </div>

                <div className="notif-list">
                  {loading && !list.length ? (
                    <p className="empty text-xs py-8">Bildirimler yükleniyor…</p>
                  ) : list.length === 0 ? (
                    <p className="empty text-xs py-8">Bu filtreye uygun bildirim bulunmuyor.</p>
                  ) : (
                    list.map((item, idx) => {
                      const meta = TYPE_META[item.Tur] || TYPE_META.OPERASYON;
                      const Icon = meta.icon;
                      return (
                        <div
                          key={item.BildirimID || item.OlayAnahtari || idx}
                          role="button"
                          tabIndex={0}
                          className={`notif-item ${item.Okundu ? "read" : "unread"} ${!item.Aktif ? "resolved" : ""}`}
                          onClick={() => handleItemClick(item)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleItemClick(item);
                            }
                          }}
                        >
                          <div className={`notif-item-icon ${meta.cls}`}>
                            <Icon size={15} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`notif-sev ${SEV_STYLE[item.Seviye] || SEV_STYLE.BILGI}`}>
                                {SEV_LABEL[item.Seviye] || item.Seviye}
                              </span>
                              {!item.Aktif && (
                                <span className="notif-sev bg-emerald-500/10 text-emerald-300 border-emerald-500/25">
                                  Çözüldü
                                </span>
                              )}
                              <time className="text-[10.5px] text-zinc-400 ml-auto">
                                {relativeTime(item.GuncellemeTarihi || item.OlusturmaTarihi)}
                              </time>
                            </div>
                            <strong className="notif-title">{item.Baslik}</strong>
                            <p className="notif-msg">{item.Mesaj}</p>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className="text-[10.5px] text-emerald-300/90 inline-flex items-center gap-1">
                                İlgili sayfaya git <ArrowUpRight size={11} />
                              </span>
                              {item.BildirimID && !item.Okundu && (
                                <button
                                  type="button"
                                  className="notif-read-btn"
                                  title="Okundu işaretle"
                                  onClick={(e) => markRead(item, e)}
                                >
                                  <Check size={12} /> Okundu
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
