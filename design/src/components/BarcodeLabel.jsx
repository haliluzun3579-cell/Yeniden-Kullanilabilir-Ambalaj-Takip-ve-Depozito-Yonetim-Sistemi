import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { Download, Printer, X, Tag } from "lucide-react";
import { apiGet } from "../lib/api";

function SingleLabelVisual({ barkod, turAdi, durum, bayiUnvan, compact = false }) {
  const svgRef = useRef(null);
  const [qrUrl, setQrUrl] = useState("");

  useEffect(() => {
    if (svgRef.current && barkod) {
      try {
        JsBarcode(svgRef.current, barkod, {
          format: "CODE128",
          displayValue: true,
          fontSize: 13,
          margin: 6,
          height: compact ? 42 : 54,
          width: compact ? 1.5 : 1.9,
          lineColor: "#111827",
          background: "#ffffff",
        });
      } catch {
        // Geçersiz karakter durumunda boş bırak
      }
    }
    if (barkod) {
      QRCode.toDataURL(barkod, { width: compact ? 88 : 112, margin: 1 })
        .then(setQrUrl)
        .catch(() => setQrUrl(""));
    }
  }, [barkod, compact]);

  return (
    <div className="label-card">
      <div className="flex items-start justify-between gap-2 border-b border-gray-200 pb-1.5">
        <div className="min-w-0">
          <div className="text-[11px] font-bold tracking-tight text-gray-900">DöngüTakip</div>
          <div className="text-[11px] text-gray-600 truncate">{turAdi || "Ambalaj"}</div>
        </div>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 text-gray-800 border border-gray-300">
          {durum || "-"}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <svg ref={svgRef} className="max-w-full flex-1" />
        {qrUrl && (
          <img
            src={qrUrl}
            alt={`${barkod} QR kodu`}
            className={compact ? "w-16 h-16 flex-none" : "w-24 h-24 flex-none"}
          />
        )}
      </div>
      {bayiUnvan && (
        <div className="text-[10px] text-gray-500 truncate border-t border-gray-100 pt-1">
          {bayiUnvan}
        </div>
      )}
    </div>
  );
}

async function downloadLabelPng({ barkod, turAdi, durum, bayiUnvan }) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = "#111827";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("DöngüTakip", 28, 48);
  ctx.fillStyle = "#4b5563";
  ctx.font = "18px sans-serif";
  ctx.fillText(`${turAdi || "Ambalaj"} · ${durum || ""}`, 28, 76);

  const bcCanvas = document.createElement("canvas");
  JsBarcode(bcCanvas, barkod, {
    format: "CODE128",
    displayValue: true,
    fontSize: 22,
    height: 92,
    width: 2.5,
    margin: 6,
    lineColor: "#111827",
    background: "#ffffff",
  });
  ctx.drawImage(bcCanvas, 26, 102, Math.min(410, bcCanvas.width), 135);

  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, barkod, { width: 150, margin: 1 });
  ctx.drawImage(qrCanvas, 460, 96, 150, 150);

  if (bayiUnvan) {
    ctx.fillStyle = "#6b7280";
    ctx.font = "14px sans-serif";
    ctx.fillText(bayiUnvan.slice(0, 62), 28, 272);
  }

  const link = document.createElement("a");
  link.download = `etiket-${barkod}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function BarcodeLabel({ barkod, turAdi, durum, bayiUnvan }) {
  const [downloading, setDownloading] = useState(false);

  async function onDownload() {
    setDownloading(true);
    try {
      await downloadLabelPng({ barkod, turAdi, durum, bayiUnvan });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-3">
      <SingleLabelVisual barkod={barkod} turAdi={turAdi} durum={durum} bayiUnvan={bayiUnvan} />
      <div className="flex flex-wrap gap-2 no-print">
        <button type="button" className="btn flex-1 text-xs" onClick={() => window.print()}>
          <Printer size={14} /> Etiket Yazdır
        </button>
        <button type="button" className="btn primary flex-1 text-xs" disabled={downloading} onClick={onDownload}>
          <Download size={14} /> PNG İndir
        </button>
      </div>
    </div>
  );
}

export function BulkLabelModal({ open, onClose, initialFilters = {}, turler = [], toast }) {
  const [turId, setTurId] = useState(initialFilters.tur_id || "");
  const [durum, setDurum] = useState(initialFilters.durum || "");
  const [barkod, setBarkod] = useState(initialFilters.barkod || "");
  const [limit, setLimit] = useState("12");
  const [labels, setLabels] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    const qs = new URLSearchParams({ limit });
    if (turId) qs.set("tur_id", turId);
    if (durum) qs.set("durum", durum);
    if (barkod.trim()) qs.set("barkod", barkod.trim());
    apiGet("/api/etiketler?" + qs.toString())
      .then((res) => setLabels(res.etiketler || []))
      .catch((err) => toast?.(err.message, "error"))
      .finally(() => setLoading(false));
  }, [open, turId, durum, barkod, limit, toast]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 no-print">
          <div>
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Tag size={18} className="text-emerald-400" />
              Toplu Barkod Etiketi Oluştur
            </h3>
            <small className="mt-0.5">Gerçek veritabanı kayıtlarından CODE 128 + QR etiketleri üretilir.</small>
          </div>
          <button type="button" className="notif-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 no-print">
          <input
            className="surface-input h-9 px-3 rounded-lg font-mono text-xs"
            placeholder="Barkod filtrele…"
            value={barkod}
            onChange={(e) => setBarkod(e.target.value)}
          />
          <select className="surface-input ui-select h-9 pl-3 rounded-lg text-xs" value={turId} onChange={(e) => setTurId(e.target.value)}>
            <option value="">Tüm Türler</option>
            {turler
              .filter((t) => !t.TakipModu || t.TakipModu === "SERI")
              .map((t) => (
                <option key={t.TurID} value={t.TurID}>{t.TurAdi}</option>
              ))}
          </select>
          <select className="surface-input ui-select h-9 pl-3 rounded-lg text-xs" value={durum} onChange={(e) => setDurum(e.target.value)}>
            <option value="">Tüm Durumlar</option>
            <option value="Depoda">Depoda</option>
            <option value="Bayide">Bayide</option>
            <option value="Yolda">Yolda</option>
            <option value="Karantina">Karantina</option>
          </select>
          <select className="surface-input ui-select h-9 pl-3 rounded-lg text-xs" value={limit} onChange={(e) => setLimit(e.target.value)}>
            <option value="6">6 etiket</option>
            <option value="12">12 etiket</option>
            <option value="24">24 etiket</option>
            <option value="48">48 etiket</option>
          </select>
        </div>

        <div className="flex items-center justify-between no-print">
          <span className="text-xs text-zinc-400 font-mono">{labels.length} etiket hazır</span>
          <button type="button" className="btn primary text-xs" disabled={!labels.length} onClick={() => window.print()}>
            <Printer size={14} /> Tümünü Yazdır
          </button>
        </div>

        {loading ? (
          <p className="empty text-xs">Etiketler hazırlanıyor…</p>
        ) : labels.length === 0 ? (
          <p className="empty text-xs">Filtreye uygun barkod kaydı bulunamadı.</p>
        ) : (
          <div className="label-grid-print print-only-area max-h-[55vh] overflow-auto pr-1">
            {labels.map((item) => (
              <SingleLabelVisual
                key={item.EnvanterID}
                barkod={item.Barkod}
                turAdi={item.TurAdi}
                durum={item.Durum}
                bayiUnvan={item.BayiUnvan}
                compact
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
