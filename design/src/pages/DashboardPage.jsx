import { useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  RefreshCw,
  ArrowUpRight,
  ArrowDown,
  Boxes,
  Truck,
  Timer,
  ShieldCheck,
  Recycle,
  Database,
} from "lucide-react";
import { AnimatedNumber } from "../components/StatusPill";
import { IsometricScene3D } from "../components/IsometricScene3D";
import { ChartsSection } from "../components/ChartsSection";
import { money, PanelTitle, Pending, Reveal, spring, useRemote } from "../components/UI";
import { Flow } from "../components/Flow";
import { formatNumber } from "../lib/api";
import "./dashboard.css";

const decimal = (value) =>
  value == null ? "—" : Number(value).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

function Metrics({ data, yoneticiMi, navigate }) {
  const reduced = useReducedMotion();
  const k = data.kartlar;
  const dep = Number(k.DepodaAdet || 0),
    bay = Number(k.BayideAdet || 0),
    road = Number(k.YoldaAdet || 0);
  const cards = [
    [
      "Aktif envanter",
      dep + bay + road,
      Boxes,
      "#59eac1",
      formatNumber(dep) + " depoda · " + formatNumber(bay) + " bayide",
      "/sorgu", "Stokları incele",
    ],
    [
      "Yoldaki ambalaj",
      road,
      Truck,
      "#69baff",
      (data.yolda_sevkiyatlar?.length || 0) + " aktif sevkiyat",
      "/sorgu?durum=Yolda", "Yoldakileri gör",
    ],
    [
      "Geciken iade",
      k.GecikenAdet,
      Timer,
      "#ff967e",
      "%" + decimal(k.GecikenOraniYuzde) + " gecikme · Ort. " + decimal(k.OrtBeklemeGun) + " gün",
      "#gecikme", "Gecikmeleri incele",
    ],
    yoneticiMi
      ? [
          "Emanet depozito",
          k.ToplamEmanetTL,
          ShieldCheck,
          "#b5a1ff",
          "%" + decimal(k.KayipOraniYuzde) + " kayıp · %" + decimal(k.HasarOraniYuzde) + " hasar",
          "#bayiler", "Bayi bakiyelerini gör",
          " ₺",
        ]
      : [
          "Hurdaya yaklaşan",
          k.HurdayaYaklasanAdet,
          Recycle,
          "#b5a1ff",
          (k.KayipAdet || 0) + " kayıp · " + (k.HurdaAdet || 0) + " hurda",
          "/sorgu", "Döngüleri incele",
        ],
  ];
  return (
    <div className="metrics">
      {cards.map(([title, value, Icon, color, sub, to, action, suffix]) => (
        <motion.button
          type="button"
          key={title}
          className="metric"
          style={{ "--accent": color }}
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={reduced ? undefined : { y: -7 }}
          whileTap={reduced ? undefined : { scale: 0.98 }}
          transition={spring}
          onPointerMove={(e) => {
            if (reduced || e.pointerType !== "mouse") return;
            const el = e.currentTarget;
            const rect = el.getBoundingClientRect();
            el.style.setProperty("--mx", (e.clientX - rect.left) + "px");
            el.style.setProperty("--my", (e.clientY - rect.top) + "px");
          }}
          onClick={() =>
            to.startsWith("#")
              ? document.querySelector(to)?.scrollIntoView({ behavior: reduced ? "instant" : "smooth" })
              : navigate(to)
          }
        >
          <div>
            <span className="metric-icon"><Icon size={21} /></span>
            {title}
            <ArrowUpRight className="metric-arrow ml-auto" size={18} />
          </div>
          <strong className={suffix && value >= 1000000 ? "long-amount" : ""}>
            {value == null ? (
              "—"
            ) : (
              <AnimatedNumber value={value} suffix={suffix} decimals={suffix && Number(value) % 1 ? 2 : 0} />
            )}
          </strong>
          <small>{sub}</small>
          <span className="metric-action">{action} <ArrowUpRight size={14} /></span>
        </motion.button>
      ))}
    </div>
  );
}

export function DashboardPage({ yoneticiMi, navigate, toast }) {
  const dashboard = useRemote("/api/dashboard", toast);
  const operations = useRemote("/api/operasyon", toast);
  const { data, loading, error, updated } = dashboard;
  const reduced = useReducedMotion();
  const reload = () => Promise.all([dashboard.load(), operations.load()]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) {
        dashboard.load();
        operations.load();
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [dashboard.load, operations.load]);
  if (!data) return <Pending {...dashboard} />;
  const { gecikenler = [], bayiler = [] } = data;
  return (
    <div className="stack dashboard">
      <section className="hero" aria-labelledby="dashboard-title">
        <div className="page-title">
          <div>
            <h1 id="dashboard-title">DöngüTakip</h1>
            <p>Yeniden kullanılabilir ambalaj ve depozito yönetimi</p>
          </div>
          <div className="telemetry">
            <span className={error ? "offline" : ""}>
              <Database size={14} />
              MS SQL
              <i />
              {error ? "Bağlantı hatası" : "Canlı"}
            </span>
            <time>{updated.toLocaleTimeString("tr-TR")}</time>
            <button
              aria-label="Verileri yenile"
              title="Her dakika güncellenir"
              disabled={loading}
              onClick={reload}
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>
        <Metrics {...{ data, yoneticiMi, navigate }} />
        <button
          className="explore-network"
          type="button"
          onClick={() => document.querySelector(".dashboard .stage")?.scrollIntoView({
            behavior: reduced ? "instant" : "smooth",
          })}
        >
          Lojistik ağına geç
          <ArrowDown size={19} />
        </button>
      </section>
      <IsometricScene3D
        data={data}
        yoneticiMi={yoneticiMi}
        navigate={navigate}
        onRefresh={reload}
        toast={toast}
      />
      <div className="summary">
        <Activity size={16} />
        Depo yeterliliği <b>{decimal(data.depo_yeterlilik_gun)} gün</b> <span /> Yıllık devir hızı{" "}
        <b>{decimal(data.devir_hizi)}</b>
      </div>
      <div className="split">
        {operations.data ? (
          <Flow {...{ navigate, yoneticiMi, toast, reload }} data={operations.data} />
        ) : (
          <Pending {...operations} />
        )}
        <div id="gecikme">
          <Reveal className="panel" delay={0.08}>
            <PanelTitle title="Geciken iadeler" subtitle="Bayinin bekleyen stoklarını açın.">
              <b className="font-mono text-orange-300">{gecikenler.length}</b>
            </PanelTitle>
            <div className="max-h-[510px] overflow-auto">
              {gecikenler.map((g, i) => (
                <button
                  key={i}
                  className="late"
                  onClick={() =>
                    navigate(
                      "/sorgu?bayi_id=" + g.BayiID + "&tur_id=" + g.TurID + "&durum=Bayide&geciken=1",
                    )
                  }
                >
                  <div>
                    <strong>{g.BayiUnvan}</strong>
                    <p>
                      {g.TurAdi} · <b>{g.GecikenAdet} adet</b>
                    </p>
                  </div>
                  <div className="text-right">
                    <b className="text-orange-300">{g.EnUzunBeklemeGun} gün</b>
                    {yoneticiMi && <p className="font-mono">{money(g.RiskTL)}</p>}
                  </div>
                  <ArrowUpRight size={15} />
                </button>
              ))}
              {!gecikenler.length && <p className="empty">Geciken iade bulunmuyor.</p>}
            </div>
          </Reveal>
        </div>
      </div>
      <ChartsSection data={data} yoneticiMi={yoneticiMi} />
      <div id="bayiler">
        {" "}
        <Reveal className="panel">
          <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
            <h3 className="text-[14px] font-semibold tracking-tight text-zinc-100">
              {yoneticiMi ? "Bayi riski ve limitler" : "Bayi stokları"}
            </h3>
            <span className="font-mono text-[11px] text-zinc-500">{bayiler.length} aktif bayi</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-white/[0.07] text-[10.5px] uppercase tracking-wider text-zinc-500 bg-white/[0.015]">
                  <th className="text-left px-5 py-2.5 font-medium">Bayi</th>
                  <th className="text-right px-3 py-2.5 font-medium">Dışarıda</th>
                  <th className="text-right px-3 py-2.5 font-medium">Geciken</th>
                  {yoneticiMi && (
                    <>
                      <th className="text-right px-3 py-2.5 font-medium">Emanet</th>
                      <th className="text-left px-5 py-2.5 font-medium w-28">Doluluk</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {bayiler.map((b) => {
                  const pct = Math.min(100, Number(b.LimitDolulukYuzde || 0));
                  return (
                    <tr key={b.BayiID} className="hover:bg-white/[0.035] transition-colors">
                      <td className="px-5 py-3">
                        <div className="font-medium text-zinc-100">{b.Unvan}</div>
                        <div className="text-[11px] text-zinc-500">{b.Sehir || "-"}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular text-zinc-200">
                        {b.DisaridakiAdet}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono tabular ${
                          b.GecikenAdet > 0 ? "text-rose-400" : "text-zinc-500"
                        }`}
                      >
                        {b.GecikenAdet}
                      </td>
                      {yoneticiMi && (
                        <>
                          <td className="px-3 py-3 text-right font-mono tabular text-zinc-200">
                            {money(b.EmanetTL)}
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    pct >= 90
                                      ? "bg-rose-400"
                                      : pct >= 70
                                        ? "bg-amber-400"
                                        : "bg-gradient-to-r from-emerald-400 to-sky-400"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="font-mono text-[10.5px] text-zinc-400 w-8 text-right">
                                %{Math.round(b.LimitDolulukYuzde || 0)}
                              </span>
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
