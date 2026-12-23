import { useMemo, useRef, useState } from "react";
import { ZoomIn, ZoomOut, RotateCcw, Maximize2, Minimize2 } from "lucide-react";
import turkeyData from "../data/turkeyProvinces.json";
import { formatNumber } from "../lib/api";

const COLORS = {
  kirmizi: "#ef4444",
  sari: "#f59e0b",
  mavi: "#38bdf8",
  yesil: "#10b981",
  gri: "#253344",
};

const HOVER_COLORS = {
  kirmizi: "#f87171",
  sari: "#fbbf24",
  mavi: "#7dd3fc",
  yesil: "#34d399",
  gri: "#33475e",
};

export function trNormalize(text) {
  if (!text) return "";
  const map = { İ: "I", I: "I", ı: "I", i: "I", Ş: "S", ş: "S", Ğ: "G", ğ: "G", Ü: "U", ü: "U", Ö: "O", ö: "O", Ç: "C", ç: "C" };
  const s = String(text)
    .trim()
    .split("")
    .map((c) => map[c] || c)
    .join("")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
  const alias = {
    AFYONKARAHISAR: "AFYON",
    ICEL: "MERSIN",
    MARAS: "KAHRAMANMARAS",
    "K.MARAS": "KAHRAMANMARAS",
    URFA: "SANLIURFA",
    ANTEP: "GAZIANTEP",
    IZMIT: "KOCAELI",
    ADAPAZARI: "SAKARYA",
  };
  return alias[s] || s;
}

export const TURKEY_PROVINCES = turkeyData.provinces;

function projectPoint(lon, lat) {
  const { minLon, maxLat, cosLat, scale, pad } = turkeyData.projection;
  return {
    x: pad + (Number(lon) - minLon) * cosLat * scale,
    y: pad + (maxLat - Number(lat)) * scale,
  };
}

export function TurkeyMap({
  sehirMap,
  selectedNorm,
  onSelectCity,
  filterMode,
  searchQuery,
  depoAyarlari,
  yoneticiMi,
}) {
  const { width, height } = turkeyData.projection;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(null);
  const [hover, setHover] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const shellRef = useRef(null);

  const normQuery = trNormalize(searchQuery);

  const depotPoint = useMemo(() => {
    if (!depoAyarlari) return null;
    if (depoAyarlari.Enlem != null && depoAyarlari.Boylam != null) {
      return projectPoint(depoAyarlari.Boylam, depoAyarlari.Enlem);
    }
    if (depoAyarlari.SehirNorm) {
      const prov = turkeyData.provinces.find((p) => p.norm === depoAyarlari.SehirNorm);
      if (prov) return { x: prov.cx, y: prov.cy };
    }
    return null;
  }, [depoAyarlari]);

  const activeRoutes = useMemo(() => {
    if (!depotPoint) return [];
    const routes = [];
    for (const prov of turkeyData.provinces) {
      const info = sehirMap.get(prov.norm);
      if (!info) continue;
      if (Math.hypot(prov.cx - depotPoint.x, prov.cy - depotPoint.y) < 6) continue;
      const mx = (depotPoint.x + prov.cx) / 2;
      const my = (depotPoint.y + prov.cy) / 2 - Math.min(48, Math.hypot(prov.cx - depotPoint.x, prov.cy - depotPoint.y) * 0.16);
      routes.push({
        norm: prov.norm,
        d: `M${depotPoint.x},${depotPoint.y} Q${mx},${my} ${prov.cx},${prov.cy}`,
        activeShipment: info.yolda_adet > 0,
        overdue: info.geciken_adet > 0,
      });
    }
    return routes;
  }, [depotPoint, sehirMap]);

  function matchesFilter(prov, info) {
    if (filterMode === "bayili" && !info) return false;
    if (filterMode === "sevkiyat" && !(info && info.yolda_adet > 0)) return false;
    if (filterMode === "geciken" && !(info && info.geciken_adet > 0)) return false;
    if (normQuery) {
      const cityHit = prov.norm.includes(normQuery);
      const dealerHit = info?.bayiler?.some((b) => trNormalize(b.Unvan).includes(normQuery) || trNormalize(b.BayiKodu).includes(normQuery));
      return cityHit || dealerHit;
    }
    return true;
  }

  function resetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function handlePointerDown(e) {
    if (e.target.closest("button")) return;
    setDragging({ x: e.clientX - pan.x, y: e.clientY - pan.y, moved: false });
  }
  function handlePointerMove(e) {
    if (shellRef.current) {
      const rect = shellRef.current.getBoundingClientRect();
      if (hover) {
        setHover((h) => (h ? { ...h, x: e.clientX - rect.left, y: e.clientY - rect.top } : null));
      }
    }
    if (!dragging) return;
    const nx = e.clientX - dragging.x;
    const ny = e.clientY - dragging.y;
    const moved = dragging.moved || Math.hypot(nx - pan.x, ny - pan.y) > 4;
    setPan({ x: nx, y: ny });
    setDragging((d) => (d ? { ...d, moved } : null));
  }
  function handlePointerUp() {
    setDragging(null);
  }
  function handleWheel(e) {
    e.preventDefault();
    setZoom((z) => Math.min(4.5, Math.max(0.85, z * (e.deltaY < 0 ? 1.15 : 0.87))));
  }

  const vbW = width / zoom;
  const vbH = height / zoom;
  const vbX = (width - vbW) / 2 - (pan.x / zoom) * 0.85;
  const vbY = (height - vbH) / 2 - (pan.y / zoom) * 0.85;

  return (
    <div
      ref={shellRef}
      className={`turkey-map-shell ${fullscreen ? "fullscreen" : ""}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        setDragging(null);
        setHover(null);
      }}
      onWheel={handleWheel}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.08] bg-black/25">
        <div className="text-[11.5px] text-zinc-300 flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-white">81 İl Lojistik Görünümü</span>
          {depotPoint ? (
            <span className="text-[10.5px] text-emerald-300">
              · Temsili rotalar: {depoAyarlari?.DepoAdi || "Merkez Depo"}
              {depoAyarlari?.Sehir ? ` (${depoAyarlari.Sehir})` : ""}
            </span>
          ) : (
            <span className="text-[10.5px] text-zinc-400">
              · Merkez depo henüz yapılandırılmadı
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="notif-icon-btn"
            title="Yakınlaştır"
            aria-label="Yakınlaştır"
            onClick={() => setZoom((z) => Math.min(4.5, z * 1.25))}
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="notif-icon-btn"
            title="Uzaklaştır"
            aria-label="Uzaklaştır"
            onClick={() => setZoom((z) => Math.max(0.85, z * 0.8))}
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className="notif-icon-btn"
            title="Görünümü sıfırla"
            aria-label="Görünümü sıfırla"
            onClick={resetView}
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className="notif-icon-btn"
            title={fullscreen ? "Tam ekrandan çık" : "Tam ekran"}
            aria-label={fullscreen ? "Tam ekrandan çık" : "Tam ekran"}
            onClick={() => setFullscreen((f) => !f)}
          >
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      <svg
        className="turkey-map-svg"
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        role="img"
        aria-label="İnteraktif Türkiye 81 il lojistik haritası"
      >
        <g>
          {turkeyData.provinces.map((prov) => {
            const info = sehirMap.get(prov.norm);
            const code = info?.durum_kodu || "gri";
            const isSelected = selectedNorm === prov.norm;
            const visible = matchesFilter(prov, info);
            const isHovered = hover?.prov.norm === prov.norm;
            return (
              <path
                key={prov.norm}
                d={prov.d}
                fill={isHovered ? HOVER_COLORS[code] : COLORS[code]}
                className={`map-province ${isSelected ? "selected" : ""} ${!visible ? "dimmed" : ""}`}
                onPointerEnter={(e) => {
                  const rect = shellRef.current?.getBoundingClientRect();
                  setHover({
                    prov,
                    info,
                    x: rect ? e.clientX - rect.left : 0,
                    y: rect ? e.clientY - rect.top : 0,
                  });
                }}
                onClick={() => {
                  if (dragging?.moved) return;
                  onSelectCity(prov, info || null);
                }}
              />
            );
          })}
        </g>

        {/* Temsili lojistik rotaları (yalnızca merkez depo tanımlandığında çizilir) */}
        {activeRoutes.length > 0 && (
          <g>
            {activeRoutes.map((r) => (
              <path
                key={r.norm}
                d={r.d}
                className="map-route"
                stroke={r.overdue ? "#fb7185" : r.activeShipment ? "#38bdf8" : "#67edc2"}
                strokeOpacity={r.activeShipment || r.overdue ? 0.85 : 0.4}
                strokeWidth={r.activeShipment ? 1.8 : 1.1}
              />
            ))}
          </g>
        )}

        {/* Bayi bulunan illerin işaretçileri */}
        <g pointerEvents="none">
          {turkeyData.provinces.map((prov) => {
            const info = sehirMap.get(prov.norm);
            if (!info) return null;
            return (
              <g key={`pin-${prov.norm}`}>
                <circle
                  cx={prov.cx}
                  cy={prov.cy}
                  r={info.yolda_adet > 0 ? 5.5 : 4}
                  fill="#0b1522"
                  stroke="#f4faff"
                  strokeWidth={1.2}
                />
                <circle
                  cx={prov.cx}
                  cy={prov.cy}
                  r={info.yolda_adet > 0 ? 2.6 : 1.9}
                  fill={COLORS[info.durum_kodu] || "#fff"}
                />
              </g>
            );
          })}
          {depotPoint && (
            <g>
              <circle cx={depotPoint.x} cy={depotPoint.y} r={8.5} fill="#67edc2" fillOpacity={0.22} />
              <circle cx={depotPoint.x} cy={depotPoint.y} r={5} fill="#67edc2" stroke="#06201a" strokeWidth={1.5} />
            </g>
          )}
        </g>
      </svg>

      {depotPoint && (
        <div className="px-4 py-1.5 text-[10.5px] text-zinc-400 border-t border-white/[0.06] bg-black/25">
          Not: Çizgiler gerçek GPS takibi değil, <strong className="text-zinc-200">temsili lojistik rotalarıdır</strong>.
          Veri kaynağı: <code>alpers/Turkey-Maps-GeoJSON</code> (Apache-2.0).
        </div>
      )}

      {hover && (
        <div
          className="map-tooltip"
          style={{
            left: Math.min(hover.x + 14, (shellRef.current?.clientWidth || 600) - 210),
            top: Math.max(48, hover.y - 16),
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <strong className="text-white text-[12.5px]">{hover.prov.name}</strong>
            <span className="font-mono text-[10px] text-zinc-400">{hover.prov.id}</span>
          </div>
          {hover.info ? (
            <div className="space-y-0.5 text-zinc-300">
              <div className="flex justify-between gap-3"><span>Bayi</span><b className="text-white">{hover.info.bayi_sayisi}</b></div>
              <div className="flex justify-between gap-3"><span>Bayide</span><b>{formatNumber(hover.info.disaridaki_adet)}</b></div>
              <div className="flex justify-between gap-3"><span>Yolda</span><b className="text-sky-300">{formatNumber(hover.info.yolda_adet)}</b></div>
              <div className="flex justify-between gap-3"><span>Geciken</span><b className={hover.info.geciken_adet > 0 ? "text-rose-400" : "text-emerald-300"}>{formatNumber(hover.info.geciken_adet)}</b></div>
              {hover.info.iade_performans_yuzde != null && (
                <div className="flex justify-between gap-3"><span>İade perf.</span><b>%{hover.info.iade_performans_yuzde}</b></div>
              )}
              {yoneticiMi && hover.info.emanet_tl != null && (
                <div className="flex justify-between gap-3 pt-1 border-t border-white/10">
                  <span>Emanet</span>
                  <b className="text-violet-300">{formatNumber(hover.info.emanet_tl, 2)} ₺</b>
                </div>
              )}
            </div>
          ) : (
            <p className="text-zinc-400">Aktif bayi bulunmuyor.</p>
          )}
        </div>
      )}
    </div>
  );
}
