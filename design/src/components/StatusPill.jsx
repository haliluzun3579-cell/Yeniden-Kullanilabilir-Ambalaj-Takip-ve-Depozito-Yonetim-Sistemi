import { useEffect } from "react";
import { useReducedMotion, animate, useMotionValue, useTransform, motion } from "framer-motion";

const STYLES = {
  Depoda: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  Yolda: "bg-sky-500/10 text-sky-400 border-sky-500/25",
  Bayide: "bg-indigo-500/10 text-indigo-300 border-indigo-500/25",
  Karantina: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  Beklemede: "bg-amber-500/10 text-amber-300 border-amber-500/25",
  Inceleniyor: "bg-sky-500/10 text-sky-300 border-sky-500/25",
  Onarimda: "bg-indigo-500/10 text-indigo-300 border-indigo-500/25",
  Onarildi: "bg-teal-500/10 text-teal-300 border-teal-500/25",
  DepoyaAlindi: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  IadeIptal: "bg-zinc-500/15 text-zinc-300 border-zinc-500/25",
  Hasarli: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  Kayip: "bg-rose-500/10 text-rose-400 border-rose-500/25",
  Hurda: "bg-zinc-500/15 text-zinc-300 border-zinc-500/25",
  Saglam: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  Teslim: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  UYUMLU: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  SERI: "bg-sky-500/10 text-sky-400 border-sky-500/25",
  ADET: "bg-zinc-500/15 text-zinc-300 border-zinc-500/25",
};

export function StatusPill({ status, label, className = "" }) {
  const cls = STYLES[status] || "bg-zinc-500/15 text-zinc-300 border-zinc-500/25";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls} ${/\d/.test(label) ? "font-mono" : ""} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label ||
        {
          Kayip: "Kayıp",
          Saglam: "Sağlam",
          Hasarli: "Hasarlı",
          SERI: "Seri",
          ADET: "Adet",
          Inceleniyor: "İnceleniyor",
          Onarimda: "Onarımda",
          Onarildi: "Onarıldı",
          DepoyaAlindi: "Depoya Alındı",
          IadeIptal: "İade İptal",
        }[status] ||
        status}
    </span>
  );
}

export function AnimatedNumber({ value, decimals = 0, suffix = "", prefix = "" }) {
  const num = Number(value ?? 0);
  const reduced = useReducedMotion();
  const mv = useMotionValue(0);
  const display = useTransform(mv, (latest) => {
    const formatted = Number(latest).toLocaleString("tr-TR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return `${prefix}${formatted}${suffix}`;
  });

  useEffect(() => {
    if (Number.isNaN(num)) return;
    const controls = animate(mv, num, { duration: reduced ? 0 : 0.65, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [num, mv, reduced]);

  return <motion.span className="tabular font-mono">{display}</motion.span>;
}
