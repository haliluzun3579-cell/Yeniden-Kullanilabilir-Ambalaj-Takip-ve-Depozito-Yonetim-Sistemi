import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  SwitchCamera,
  X,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Keyboard,
} from "lucide-react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { apiGet } from "../lib/api";

function beep(ok = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? "sine" : "sawtooth";
    osc.frequency.value = ok ? 880 : 260;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.11 : 0.22));
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    // Ses desteği yoksa sessizce devam et.
  }
}

function vibrate(ok = true) {
  try {
    if (navigator.vibrate) navigator.vibrate(ok ? 70 : [60, 40, 60]);
  } catch {
    // Titreşim desteklenmiyorsa atla.
  }
}

function validateScan(info, mode, dealerId, existingList) {
  if (!info?.bulundu) return "Barkod sistemde kayıtlı değil.";
  if (existingList.some((item) => item.barkod === info.barkod)) {
    return "Bu barkod zaten listeye eklendi.";
  }
  if (mode === "sevk") {
    if (info.durum === "Karantina") return "Karantinadaki ambalaj sevkiyata eklenemez.";
    if (info.durum === "Hurda") return "Hurdaya ayrılmış ambalaj sevk edilemez.";
    if (info.durum === "Kayip") return "Kayıp durumundaki ambalaj sevk edilemez.";
    if (info.durum !== "Depoda") return `Ambalaj depoda değil (durum: ${info.durum}).`;
  }
  if (mode === "iade") {
    if (info.durum !== "Bayide") return `İade için ambalaj bayide olmalı (durum: ${info.durum}).`;
    const effectiveDealer = dealerId || existingList.find((x) => x.bayi_id)?.bayi_id;
    if (effectiveDealer && String(info.bayi_id) !== String(effectiveDealer)) {
      return `Bu barkod farklı bir bayiye ait (${info.bayi_unvan || "-"}).`;
    }
  }
  if (mode === "kayip" && info.durum !== "Bayide") {
    return `Kayıp bildirimi için ambalaj bayide olmalı (durum: ${info.durum}).`;
  }
  if (mode === "karantina" && info.durum !== "Karantina") {
    return `Bu ambalaj karantinada değil (durum: ${info.durum}).`;
  }
  return "";
}

/**
 * Kamera ile barkod okutma penceresi.
 * Görüntüler asla sunucuya gönderilmez; yalnızca çözümlenen barkod metni
 * /api/barkod-kontrol/<barkod> ile doğrulanır.
 * mode: "sorgu" | "sevk" | "iade" | "kayip" | "karantina"
 */
export function BarcodeScanner({
  open,
  onClose,
  mode = "sorgu",
  multi = false,
  dealerId = "",
  existingBarcodes = [],
  onSingleResult,
  onMultiCommit,
  title = "Kamera ile Barkod Okut",
}) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const streamRef = useRef(null);
  const lastScanRef = useRef({ code: "", at: 0 });
  const mountedRef = useRef(true);

  const [facing, setFacing] = useState("environment");
  const [camError, setCamError] = useState("");
  const [camActive, setCamActive] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [manualCode, setManualCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanned, setScanned] = useState([]);

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // ignore
    }
    controlsRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const handleDecoded = useCallback(
    async (rawCode) => {
      const code = String(rawCode || "").trim().toUpperCase();
      if (!code || busy) return;

      const now = Date.now();
      if (lastScanRef.current.code === code && now - lastScanRef.current.at < 2200) return;
      lastScanRef.current = { code, at: now };

      setBusy(true);
      try {
        const info = await apiGet("/api/barkod-kontrol/" + encodeURIComponent(code));
        const allExisting = [
          ...existingBarcodes.map((b) => ({ barkod: b })),
          ...scanned,
        ];
        const err = validateScan(info, mode, dealerId, allExisting);
        if (err) {
          beep(false);
          vibrate(false);
          setFeedback({ ok: false, text: `${code}: ${err}` });
          return;
        }

        beep(true);
        vibrate(true);
        setFeedback({ ok: true, text: `Doğrulandı: ${info.barkod} · ${info.tur_adi} (${info.durum})` });

        if (multi) {
          setScanned((prev) =>
            prev.some((x) => x.barkod === info.barkod) ? prev : [...prev, info],
          );
        } else {
          stopCamera();
          onSingleResult?.(info);
          onClose?.();
        }
      } catch (e) {
        beep(false);
        vibrate(false);
        setFeedback({ ok: false, text: e.message || "Barkod doğrulanamadı." });
      } finally {
        if (mountedRef.current) setBusy(false);
      }
    },
    [busy, dealerId, existingBarcodes, mode, multi, onClose, onSingleResult, scanned, stopCamera],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setScanned([]);
      setFeedback(null);
      setCamError("");
      setManualCode("");
      return;
    }

    let cancelled = false;

    async function start() {
      stopCamera();
      setCamError("");

      if (!window.isSecureContext && !["localhost", "127.0.0.1"].includes(window.location.hostname)) {
        setCamError("Kamera erişimi için HTTPS bağlantısı veya localhost gereklidir. Manuel barkod girişini kullanabilirsiniz.");
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCamError("Bu tarayıcı kamera API'sini desteklemiyor. Manuel barkod girişini kullanabilirsiniz.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack?.getCapabilities) {
          const caps = videoTrack.getCapabilities();
          setTorchSupported(Boolean(caps.torch));
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCamActive(true);

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.QR_CODE,
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
        ]);
        const reader = new BrowserMultiFormatReader(hints);
        const controls = await reader.decodeFromStream(stream, videoRef.current, (result) => {
          if (result && !cancelled) {
            handleDecoded(result.getText());
          }
        });
        if (cancelled) {
          controls.stop();
        } else {
          controlsRef.current = controls;
        }
      } catch (err) {
        if (cancelled) return;
        const name = err?.name || "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCamError("Kamera izni reddedildi. Tarayıcı adres çubuğundan kamera iznini açıp tekrar deneyin veya manuel giriş kullanın.");
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCamError("Cihazda kullanılabilir bir kamera bulunamadı. Manuel barkod girişini kullanabilirsiniz.");
        } else if (name === "NotReadableError") {
          setCamError("Kamera başka bir uygulama tarafından kullanılıyor olabilir.");
        } else {
          setCamError("Kamera başlatılamadı. Manuel barkod girişini kullanabilirsiniz.");
        }
        setCamActive(false);
      }
    }

    start();
    return () => {
      cancelled = true;
      stopCamera();
    };
    // handleDecoded intentionally excluded so scanning state updates don't restart camera stream
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facing, stopCamera]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      setFeedback({ ok: false, text: "Bu cihazda flaş kontrolü desteklenmiyor." });
    }
  }

  function closeModal() {
    stopCamera();
    onClose?.();
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop no-print" onClick={closeModal}>
      <div
        className="modal-card p-5 space-y-4"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Camera size={18} className="text-emerald-400" />
              {title}
            </h3>
            <small className="mt-0.5">
              CODE 128 · CODE 39 · QR · EAN-13 · EAN-8 {multi ? "· Çoklu tarama modu" : "· Tekli tarama modu"}
            </small>
          </div>
          <button type="button" className="notif-icon-btn" onClick={closeModal} aria-label="Kamerayı kapat">
            <X size={16} />
          </button>
        </div>

        <div className="scanner-viewport">
          <video ref={videoRef} playsInline muted autoPlay />
          {camActive && (
            <div className="scanner-reticle">
              <div className="scanner-line" />
            </div>
          )}
          {!camActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center gap-2 bg-slate-950/90">
              <CameraOff size={32} className="text-zinc-500" />
              <p className="text-xs text-zinc-300 max-w-sm">
                {camError || "Kamera başlatılıyor…"}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn text-xs h-9"
            onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
          >
            <SwitchCamera size={15} />
            {facing === "environment" ? "Ön Kamera" : "Arka Kamera"}
          </button>
          {torchSupported && (
            <button type="button" className="btn text-xs h-9" onClick={toggleTorch}>
              {torchOn ? <FlashlightOff size={15} /> : <Flashlight size={15} />}
              {torchOn ? "Flaşı Kapat" : "Flaşı Aç"}
            </button>
          )}
          <button type="button" className="btn text-xs h-9 ml-auto" onClick={closeModal}>
            Kamerayı Kapat
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`flex items-center gap-2 p-2.5 rounded-xl text-xs border ${
              feedback.ok
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
                : "bg-rose-500/10 text-rose-300 border-rose-500/25"
            }`}
          >
            {feedback.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
            <span>{feedback.text}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) {
              handleDecoded(manualCode);
              setManualCode("");
            }
          }}
          className="fields"
        >
          <label>
            <span className="flex items-center gap-1.5">
              <Keyboard size={14} /> Manuel barkod girişi
            </span>
            <input
              className="surface-input h-10 px-3 rounded-lg font-mono text-xs"
              placeholder="Örn. KSA-000001"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
            />
          </label>
          <button type="submit" disabled={!manualCode.trim() || busy} className="btn h-10">
            Doğrula
          </button>
        </form>

        {multi && (
          <div className="border-t border-white/[0.08] pt-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 font-medium">Okutulan Ambalajlar</span>
              <b className="font-mono text-emerald-300">{scanned.length} adet</b>
            </div>
            {scanned.length > 0 ? (
              <div className="max-h-40 overflow-auto space-y-1.5">
                {scanned.map((item) => (
                  <div
                    key={item.barkod}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-white font-medium">{item.barkod}</span>
                      <span className="text-zinc-400 ml-2">{item.tur_adi}</span>
                    </div>
                    <button
                      type="button"
                      className="text-zinc-400 hover:text-rose-400"
                      aria-label={`${item.barkod} listeden çıkar`}
                      onClick={() => setScanned((p) => p.filter((x) => x.barkod !== item.barkod))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">Kamera her okumadan sonra açık kalır. Art arda okutabilirsiniz.</p>
            )}
            <div className="flex gap-2">
              <button type="button" className="btn flex-1" onClick={closeModal}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn primary flex-1"
                disabled={!scanned.length}
                onClick={() => {
                  onMultiCommit?.(scanned);
                  closeModal();
                }}
              >
                {scanned.length} Barkodu Listeye Aktar
              </button>
            </div>
          </div>
        )}

        <p className="text-[10.5px] text-zinc-500 text-center">
          Kamera görüntüleri cihazınızda işlenir, sunucuya gönderilmez veya kaydedilmez. Barkod okutmak tek başına kalıcı bir SQL işlemi oluşturmaz.
        </p>
      </div>
    </div>
  );
}
