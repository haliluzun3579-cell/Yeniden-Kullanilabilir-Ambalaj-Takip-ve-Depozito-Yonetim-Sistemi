import { useState, useEffect, useRef } from "react";
import { WinterSwitch } from "./WinterTheme";
import { NotificationCenter } from "./NotificationCenter";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Boxes,
  ArrowLeftRight,
  SlidersHorizontal,
  Map as MapIcon,
  ShieldAlert,
  Search,
  Plus,
  ChevronDown,
  LogOut,
  Menu,
  X,
} from "lucide-react";

export const routes = [
  { path: "/", label: "Command Center", icon: LayoutDashboard },
  { path: "/sorgu", label: "Konum & Stok", icon: Boxes },
  { path: "/operasyon", label: "Sevkiyat & İade", icon: ArrowLeftRight },
  { path: "/karantina", label: "Karantina", icon: ShieldAlert },
  { path: "/harita", label: "Harita", icon: MapIcon },
  { path: "/tanim", label: "Sistem Tanımları", icon: SlidersHorizontal, admin: true },
];
export function Brand() {
  return (
    <span className="brand">
      <svg width="32" height="34" viewBox="0 0 32 34" fill="currentColor" aria-hidden="true" className="brand-mark">
        <path d="M16 1 30 9 16 17 2 9z" />
        <path opacity=".68" d="M2 12l12.6 7.2v14L2 26z" />
        <path opacity=".9" d="M30 12v14l-12.6 7.2v-14z" />
        <path fill="#071b19" d="m8 5.5 2.8-1.6 14.3 8.2v6.1l-2.8 1.6v-6.1z" />
        <g className="winter-only" transform="translate(1,-2) rotate(-16 14 4)">
          <path d="M4 7Q10-13 20-6L27 1L19-1L23 7Z" fill="#ed5263" />
          <rect x="2" y="4" width="23" height="5" rx="2.5" fill="#fff6e6" />
          <circle cx="27" cy="1" r="3" fill="#fff6e6" />
        </g>
      </svg>
      DöngüTakip
    </span>
  );
}
export function Dock({ path, navigate, user, yoneticiMi, onNew, onOpenCmd, onLogout, toast }) {
  const [menu, setMenu] = useState(null);
  const dock = useRef(null);
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape" || (e.type === "pointerdown" && !dock.current?.contains(e.target)))
        setMenu(null);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, []);
  const toggle = (k) => setMenu(menu === k ? null : k);
  const run = (fn) => () => {
    setMenu(null);
    fn();
  };
  const name = user.ad_soyad || user.kullanici_adi;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toLocaleUpperCase("tr");
  return (
    <header ref={dock} className="dock fixed top-4 left-1/2 -translate-x-1/2 z-50">
      <button
        className="hamburger"
        aria-label="Gezinme menüsü"
        aria-expanded={menu === "nav"}
        onClick={() => toggle("nav")}
      >
        {menu === "nav" ? <X /> : <Menu />}
      </button>
      <button aria-label="DöngüTakip ana sayfası" onClick={run(() => navigate("/"))}>
        <Brand />
      </button>
      <nav className={menu === "nav" ? "opened" : ""} aria-label="Ana menü">
        {routes
          .filter((r) => !r.admin || yoneticiMi)
          .map(({ path: to, label, icon: Icon }) => {
            const active = to === "/" ? path === "/" : path.startsWith(to);
            return (
              <button key={to} aria-current={active ? "page" : undefined} onClick={run(() => navigate(to))}>
                {active && (
                  <motion.span
                    className="selected"
                    layoutId="activeRoute"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon size={16} />
                {label}
              </button>
            );
          })}
      </nav>
      <div className="tools">
        <WinterSwitch compact />
        <NotificationCenter navigate={navigate} yoneticiMi={yoneticiMi} toast={toast} />
        <button
          className="btn search"
          aria-label="Hızlı ara"
          title="Hızlı ara (Ctrl+K)"
          onClick={run(onOpenCmd)}
        >
          <Search size={16} />
          <kbd>⌘K</kbd>
        </button>
        <button className="btn primary" aria-label="Yeni Sevkiyat" onClick={run(onNew)}>
          <Plus size={17} />
          <span>Yeni Sevkiyat</span>
        </button>
        <button
          className="account"
          aria-expanded={menu === "profile"}
          aria-label="Hesap menüsü"
          onClick={() => toggle("profile")}
        >
          <b>{initials}</b>
          <ChevronDown size={14} />
        </button>
      </div>
      {menu === "profile" && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="profile surface-hud"
        >
          <strong>{name}</strong>
          <p>{yoneticiMi ? "Yönetici" : "Depo sorumlusu"}</p>
          <button onClick={run(onLogout)}>
            <LogOut size={16} />
            Çıkış yap
          </button>
        </motion.div>
      )}
    </header>
  );
}
