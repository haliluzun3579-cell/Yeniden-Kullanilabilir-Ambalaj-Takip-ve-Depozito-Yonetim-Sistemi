import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { AnimatePresence, motion } from "framer-motion";
import { formatNumber } from "../lib/api";

const DELAY_COLORS = ["#fbbf24", "#fb923c", "#fb7185", "#e11d48"];

function GlassTooltip({ active, payload, label, suffix = "" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/[0.14] bg-[#0e121b]/95 backdrop-blur-xl px-3.5 py-2.5 shadow-2xl">
      {label && <div className="text-[11px] font-semibold text-zinc-200 mb-1.5">{label}</div>}
      <div className="flex flex-col gap-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 text-[11px] font-mono">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || entry.payload?.fill }}
              />
              {entry.name}
            </span>
            <span className="text-zinc-50 tabular">
              {formatNumber(entry.value)}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartsSection({ data, yoneticiMi }) {
  const [chartTab, setChartTab] = useState("trend");

  const trend = data?.aylik_trend || [];
  const dilimler = data?.gecikme_dilimleri || [];
  const stok = (data?.stok_ozet || []).map((t) => ({
    name: t.TurAdi,
    Depoda: Number(t.Depoda || 0),
    Yolda: Number(t.Yolda || 0),
    Bayide: Number(t.Bayide || 0),
    Sorunlu: Number(t.Karantina || 0) + Number(t.Kayip || 0) + Number(t.Hurda || 0),
  }));
  const bayiEmanet = (data?.bayi_emanet || []).map((b) => ({
    name: b.Unvan.length > 18 ? `${b.Unvan.slice(0, 18)}…` : b.Unvan,
    Emanet: Number(b.EmanetTL || 0),
  }));

  const toplamGeciken = dilimler.reduce((s, d) => s + Number(d.Adet || 0), 0);

  const tabs = [
    { key: "trend", label: "Hareket Trendi" },
    { key: "tur", label: "Tür Dağılımı" },
    ...(yoneticiMi ? [{ key: "emanet", label: "Bayi Emanet (₺)" }] : []),
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Unified Left Analytics Showcase with Segmented Switcher */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 0.08 }}
        className="surface-card rounded-2xl lg:col-span-7 overflow-hidden flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-[14px] font-semibold tracking-tight text-zinc-100">Operasyon Analitiği</h3>
            {chartTab === "trend" && (
              <div className="hidden sm:flex items-center gap-3 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-sky-400" /> Sevk
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> İade
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-400" /> Kayıp
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-black/30 border border-white/[0.07]">
            {tabs.map((t) => {
              const active = chartTab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setChartTab(t.key)}
                  className={`relative px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors ${
                    active ? "text-zinc-50" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="chartTabPill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white/[0.11] border border-white/[0.1]"
                    />
                  )}
                  <span className="relative z-10 whitespace-nowrap">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[285px] p-4">
          <AnimatePresence mode="wait">
            {chartTab === "trend" && (
              <motion.div
                key="trend"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="h-full w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="areaSevk" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.34} />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="areaIade" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#34d399" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#34d399" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="areaKayip" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fb7185" stopOpacity={0.24} />
                        <stop offset="100%" stopColor="#fb7185" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="Ay" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip content={<GlassTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="SevkAdet"
                      name="Sevk"
                      stroke="#38bdf8"
                      strokeWidth={2.2}
                      fill="url(#areaSevk)"
                      animationDuration={450}
                    />
                    <Area
                      type="monotone"
                      dataKey="IadeAdet"
                      name="İade"
                      stroke="#34d399"
                      strokeWidth={2.2}
                      fill="url(#areaIade)"
                      animationDuration={450}
                    />
                    <Area
                      type="monotone"
                      dataKey="KayipAdet"
                      name="Kayıp"
                      stroke="#fb7185"
                      strokeWidth={1.6}
                      strokeDasharray="4 4"
                      fill="url(#areaKayip)"
                      animationDuration={450}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </motion.div>
            )}

            {chartTab === "tur" && (
              <motion.div
                key="tur"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="h-full w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stok} layout="vertical" margin={{ top: 6, right: 16, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.06)" horizontal={false} />
                    <XAxis type="number" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={120}
                      stroke="#cbd5e1"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip content={<GlassTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="Depoda" stackId="a" fill="#34d399" barSize={18} radius={[4, 0, 0, 4]} />
                    <Bar dataKey="Yolda" stackId="a" fill="#38bdf8" barSize={18} />
                    <Bar dataKey="Bayide" stackId="a" fill="#818cf8" barSize={18} />
                    <Bar dataKey="Sorunlu" stackId="a" fill="#fb7185" barSize={18} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
            )}

            {chartTab === "emanet" && yoneticiMi && (
              <motion.div
                key="emanet"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="h-full w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={bayiEmanet}
                    layout="vertical"
                    margin={{ top: 6, right: 18, left: 6, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="barEmanet" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="#34d399" stopOpacity={0.95} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.06)" horizontal={false} />
                    <XAxis type="number" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={130}
                      stroke="#cbd5e1"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      content={<GlassTooltip suffix=" ₺" />}
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    />
                    <Bar
                      dataKey="Emanet"
                      name="Emanet"
                      fill="url(#barEmanet)"
                      barSize={14}
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Right Aging & Delay Analysis Card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 0.12 }}
        className="surface-card rounded-2xl lg:col-span-5 overflow-hidden flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
          <h3 className="text-[14px] font-semibold tracking-tight text-zinc-100">
            Gecikme &amp; Yaşlandırma Analizi
          </h3>
          <span className="font-mono text-[11px] text-zinc-500">Bekleme süresi</span>
        </div>

        <div className="flex-1 p-5 grid grid-cols-1 sm:grid-cols-[180px_1fr] lg:grid-cols-1 xl:grid-cols-[180px_1fr] gap-5 items-center">
          <div className="relative h-[180px] w-[180px] mx-auto">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dilimler}
                  dataKey="Adet"
                  nameKey="GecikmeDilimi"
                  innerRadius="76%"
                  outerRadius="95%"
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={3}
                  cornerRadius={6}
                  stroke="none"
                  animationDuration={450}
                >
                  {dilimler.map((_, i) => (
                    <Cell key={i} fill={DELAY_COLORS[i % DELAY_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<GlassTooltip suffix=" ürün" />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-2xl font-semibold text-zinc-50 tabular">
                {formatNumber(toplamGeciken)}
              </span>
              <span className="text-[10.5px] text-zinc-500 mt-0.5">Toplam Geciken</span>
            </div>
          </div>

          <div className="flex flex-col gap-3.5">
            {dilimler.length === 0 ? (
              <div className="text-xs text-zinc-500">Geciken ürün bulunmuyor.</div>
            ) : (
              dilimler.map((d, i) => {
                const pct = toplamGeciken ? Math.round((d.Adet * 100) / toplamGeciken) : 0;
                const color = DELAY_COLORS[i % DELAY_COLORS.length];
                return (
                  <div key={d.GecikmeDilimi}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-zinc-300 font-mono">{d.GecikmeDilimi}</span>
                      <span className="font-mono text-zinc-200 tabular">
                        {d.Adet} <span className="text-zinc-500">(%{pct})</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        whileInView={{ width: `${pct}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.7, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full"
                        style={{ backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
