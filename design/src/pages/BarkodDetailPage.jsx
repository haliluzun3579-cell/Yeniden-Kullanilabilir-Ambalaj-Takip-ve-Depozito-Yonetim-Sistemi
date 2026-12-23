import { useState } from "react";
import { ArrowLeft, Warehouse, Truck, Store, PackageCheck, ChevronDown } from "lucide-react";
import { formatDateTime } from "../lib/api";
import { Heading, PanelTitle, Pending, Reveal, money, useRemote } from "../components/UI";
import { StatusPill } from "../components/StatusPill";
import { BarcodeLabel } from "../components/BarcodeLabel";

const stages = [
  ["Depo", Warehouse, "Depoya dönen sağlam ambalajlar"],
  ["Sevkiyat", Truck, "Depodan çıkan sevkiyat belgeleri"],
  ["Bayi", Store, "Bayiyle ilişkili sevkiyat ve iade belgeleri"],
  ["İade / Kalite kontrol", PackageCheck, "İade fişleri ve kontrol sonuçları"],
];
function matches(stage, h) {
  if (stage === 0) return h.IslemTipi === "İade" && h.Durum === "Saglam" && !h.Iptal;
  if (stage === 1) return h.IslemTipi === "Sevkiyat";
  if (stage === 3) return h.IslemTipi === "İade";
  return true;
}

export function BarkodDetailPage({ barkod, yoneticiMi, navigate, toast }) {
  const remote = useRemote("/api/barkod/" + encodeURIComponent(barkod), toast);
  const [filter, setFilter] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const back = () =>
    window.history.state?.from?.startsWith("/sorgu?") ? window.history.back() : navigate("/sorgu");
  const link = (
    <button className="btn" onClick={back}>
      <ArrowLeft size={15} />
      Listeye dön
    </button>
  );
  if (!remote.data)
    return (
      <div className="stack">
        {link}
        <Pending {...remote} />
      </div>
    );
  const { ambalaj: a, gecmis = [], karantina_gecmisi = [] } = remote.data;
  const current = { Depoda: 0, Yolda: 1, Bayide: 2, Karantina: 3, Hurda: 3 }[a.Durum];
  const events = gecmis.filter((h) => matches(filter, h));
  return (
    <div className="stack">
      <Heading title={<span className="font-mono break-all">{a.Barkod}</span>} subtitle={a.TurAdi}>
        {link}
      </Heading>
      <Reveal className="panel">
        <PanelTitle
          title="Ambalajın yaşam döngüsü"
          subtitle="Hareketleri aşamaya göre süzmek için bir adım seçin."
        >
          <StatusPill status={a.Durum} />
        </PanelTitle>
        <div className="roadmap">
          {stages.map(([name, Icon], i) => (
            <button
              key={name}
              aria-current={i === current ? "step" : undefined}
              aria-pressed={filter === i}
              onClick={() => {
                setFilter(filter === i ? null : i);
                setExpanded(null);
              }}
            >
              <i>
                <Icon size={21} />
              </i>
              <strong>{name}</strong>
              <small>
                {i === current
                  ? "Güncel aşama"
                  : i === 1
                    ? "Yolda"
                    : i === 2
                      ? "Teslimat"
                      : i === 0
                        ? "Stok"
                        : "Kontrol"}
              </small>
            </button>
          ))}
        </div>
      </Reveal>
      <div className="split">
        <Reveal className="panel">
          <PanelTitle
            title="Hareket geçmişi"
            subtitle={filter == null ? "En yeni işlem en üstte yer alır." : stages[filter][2]}
          >
            {filter != null ? (
              <button
                className="btn"
                onClick={() => {
                  setFilter(null);
                  setExpanded(null);
                }}
              >
                Tümünü göster
              </button>
            ) : (
              <b className="font-mono">{events.length} kayıt</b>
            )}
          </PanelTitle>
          {events.map((h, i) => (
            <article key={i} className="event">
              <button aria-expanded={expanded === i} onClick={() => setExpanded(expanded === i ? null : i)}>
                <span className="flex-1">
                  <strong>{h.IslemTipi}</strong> <b>{h.BelgeNo}</b>
                  <small>{formatDateTime(h.Tarih)}</small>
                </span>
                <StatusPill
                  status={h.Iptal ? "Kayip" : h.Durum === "Gönderildi" ? "Yolda" : h.Durum}
                  label={h.Iptal ? "İptal" : h.Durum === "Gönderildi" ? h.Durum : null}
                />
                <ChevronDown size={15} />
              </button>
              {expanded === i && (
                <div className="detail-line">
                  {h.BayiUnvan}
                  {yoneticiMi && (
                    <>
                      <span>
                        Depozito · <b>{money(h.TutarTL)}</b>
                      </span>
                      {h.IslemTipi === "İade" && (
                        <span>
                          Kesinti · <b>{money(h.KesintiTL)}</b>
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
            </article>
          ))}
          {!events.length && <p className="empty">Bu aşamada kayıtlı hareket yok.</p>}
        </Reveal>
        <div className="stack">
          <Reveal className="panel" delay={0.06}>
            <PanelTitle
              title="Varlık bilgileri"
              subtitle={a.BayiUnvan || (a.Durum === "Depoda" ? "Merkez Depo" : a.Kategori)}
            />
            <div className="p-5 space-y-5 text-sm">
              <div className="row-between">
                Kullanım döngüsü{" "}
                <b>
                  {a.KullanimSayisi} / {a.MaxDongu || "∞"}
                </b>
              </div>
              {!!a.MaxDongu && (
                <div className="meter">
                  <i style={{ width: Math.min(100, (100 * a.KullanimSayisi) / a.MaxDongu) + "%" }} />
                </div>
              )}
              <div className="row-between">
                Bekleme <b>{a.BeklemeGun == null ? "—" : a.BeklemeGun + " gün"}</b>
              </div>
              <div className="row-between">
                İade süresi <b>{a.IadeSuresiGun} gün</b>
              </div>
              <div className="row-between">
                Şehir <span>{a.BayiSehir || "—"}</span>
              </div>
            </div>
          </Reveal>

          <Reveal className="panel print-only-area" delay={0.08}>
            <PanelTitle title="Barkod Etiketi" subtitle="CODE 128 ve QR kod etiketi." />
            <div className="p-4">
              <BarcodeLabel
                barkod={a.Barkod}
                turAdi={a.TurAdi}
                durum={a.Durum}
                bayiUnvan={a.BayiUnvan}
              />
            </div>
          </Reveal>

          {karantina_gecmisi.length > 0 && (
            <Reveal className="panel" delay={0.1}>
              <PanelTitle
                title="Karantina geçmişi"
                subtitle="Bu ambalajın tüm hasar ve onarım kayıtları."
              >
                <b className="font-mono text-xs">{karantina_gecmisi.length}</b>
              </PanelTitle>
              <div className="p-4 space-y-2 max-h-80 overflow-auto">
                {karantina_gecmisi.map((kg) => (
                  <div
                    key={kg.GecmisID}
                    className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-amber-300">{kg.IslemTipi}</strong>
                      <time className="text-[10.5px] text-zinc-400">{formatDateTime(kg.IslemTarihi)}</time>
                    </div>
                    <div className="text-zinc-400">
                      {kg.EskiDurum || "—"} → <b className="text-zinc-200">{kg.YeniDurum}</b>
                      {kg.KullaniciAd ? ` · ${kg.KullaniciAd}` : ""}
                      {yoneticiMi && kg.MaliyetTL != null ? ` · ${money(kg.MaliyetTL)}` : ""}
                    </div>
                    {kg.Aciklama && <p className="text-zinc-300">{kg.Aciklama}</p>}
                  </div>
                ))}
              </div>
            </Reveal>
          )}
        </div>
      </div>
    </div>
  );
}
