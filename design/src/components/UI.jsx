import { motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, formatNumber } from "../lib/api";

export const spring = { type: "spring", stiffness: 330, damping: 30 };
export const money = (value) => (value == null ? "—" : formatNumber(value, 2) + " ₺");
export function Reveal({ children, className = "", delay = 0 }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ ...spring, delay }}
    >
      {children}
    </motion.div>
  );
}
export function Heading({ title, subtitle, children }) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </div>
  );
}
export function PanelTitle({ title, subtitle, children }) {
  return (
    <div className="panel-title">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
export function useRemote(url, toast) {
  const [state, set] = useState({ loading: true });
  const seq = useRef(0);
  const load = useCallback(async () => {
    const id = ++seq.current;
    set((old) => ({ ...old, loading: true, error: null }));
    try {
      const data = await apiGet(url);
      if (id === seq.current) set({ data, updated: new Date(), loading: false });
    } catch (e) {
      if (id !== seq.current) return;
      set((old) => ({ ...old, loading: false, error: e.message }));
      toast(e.message, "error");
    }
  }, [url, toast]);
  useEffect(() => {
    load();
    return () => {
      seq.current++;
    };
  }, [load]);
  return { ...state, load };
}
export function Pending({ error, load }) {
  return error ? (
    <div role="alert" className="panel empty">
      {error}
      <button onClick={load} className="btn ml-3">
        Tekrar dene
      </button>
    </div>
  ) : (
    <div aria-label="Yükleniyor" role="status" className="h-56 animate-pulse panel" />
  );
}
