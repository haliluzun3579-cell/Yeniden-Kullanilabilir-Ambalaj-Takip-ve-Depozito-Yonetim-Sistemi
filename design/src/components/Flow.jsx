import { useState } from "react";
import { Check, CheckCircle2, X, ArrowUpRight, ChevronDown, Truck, PackageOpen } from "lucide-react";
import { apiPost, formatDateTime, formatNumber } from "../lib/api";
import { PanelTitle, Reveal, money } from "./UI";
import { StatusPill } from "./StatusPill";

function Record({ row, returns, yoneticiMi, act, busy }) {
  const [details, setDetails] = useState(false);
  const id = returns ? row.IadeID : row.SevkiyatID;
  const moving = !returns && row.YoldaAdet > 0;
  const canceled = !!row.Iptal;
  const steps = returns ? ["Bayi", "İade kabul", "Kaydedildi"] : ["Depo", "Yolda", "Teslim"];
  const Icon = returns ? PackageOpen : Truck;
  return (
    <article className="record">
      <button className="record-heading" aria-expanded={details} onClick={() => setDetails(!details)}>
        <span className="flow-icon">
          <Icon size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate">{row.BayiUnvan}</b>
          <small>
            {row.BelgeNo} · {formatDateTime(row.SevkTarihi || row.IadeTarihi)}
          </small>
        </span>
        <span className="font-mono">{formatNumber(row.ToplamAdet)} adet</span>
        <ChevronDown size={15} className={details ? "rotate-180" : ""} />
      </button>
      {details && (
        <div className="detail-line">
          <span>İşlemi yapan · {row.KullaniciAd || "—"}</span>
          {moving && (
            <span>
              Yolda · <b>{row.YoldaAdet}</b>
            </span>
          )}
          {yoneticiMi && (
            <span>
              {returns ? "Kesinti" : "Toplam"} · <b>{money(returns ? row.ToplamKesintiTL : row.ToplamTL)}</b>
            </span>
          )}
        </div>
      )}
      {canceled ? (
        <StatusPill status="Kayip" label="İptal edildi" />
      ) : (
        <div className="row-between">
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={s} className={moving && i === 2 ? "future" : moving && i === 1 ? "current" : ""}>
                <i>{(!moving || i === 0) && <Check size={10} />}</i>
                {s}
              </li>
            ))}
          </ol>
          <div className="flex gap-2">
            {moving && (
              <button disabled={busy} className="btn positive" onClick={() => act("teslim-al", id)}>
                <CheckCircle2 size={14} />
                Teslim Alındı
              </button>
            )}
            <button
              disabled={busy}
              className="btn danger"
              onClick={() => act(returns ? "iade-iptal" : "sevk-iptal", id)}
            >
              <X size={14} />
              İptal
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function Flow({ data, yoneticiMi, toast, reload, navigate, initial = "sevk" }) {
  const [selection, setSelection] = useState(initial);
  const [busy, setBusy] = useState(false);
  const returns = selection === "iade";
  const rows = (returns ? data?.son_iadeler : data?.son_sevkiyatlar) || [];
  async function act(action, id) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiPost("/api/operasyon/" + action + "/" + id);
      toast(res.mesaj);
      await reload();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Reveal className="panel">
      <PanelTitle title="İşlem akışı" subtitle="Ayrıntılar için belgeyi seçin.">
        {navigate && (
          <button className="btn" onClick={() => navigate("/operasyon")}>
            Operasyonları aç
            <ArrowUpRight size={14} />
          </button>
        )}
      </PanelTitle>
      <div className="filters px-5 pt-4">
        {["sevk", "iade"].map((key) => (
          <button key={key} aria-pressed={selection === key} onClick={() => setSelection(key)}>
            {key === "sevk" ? "Sevkiyatlar" : "İadeler"}
          </button>
        ))}
      </div>
      <div key={selection} className="records" style={{ maxHeight: navigate ? 460 : 670 }}>
        {rows.length ? (
          rows.map((row) => (
            <Record
              key={selection + (returns ? row.IadeID : row.SevkiyatID)}
              {...{ row, returns, act, yoneticiMi, busy }}
            />
          ))
        ) : (
          <p className="empty">Henüz işlem yok.</p>
        )}
      </div>
    </Reveal>
  );
}
