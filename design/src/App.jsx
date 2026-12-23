import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { apiGet, apiPost, setCsrfToken, setUnauthorizedHandler } from "./lib/api";
import { Dock } from "./components/Dock";
import { CommandPalette } from "./components/CommandPalette";
import { ToastStack } from "./components/ToastStack";
import { LoginPage } from "./pages/LoginPage";
import { Pending } from "./components/UI";
import { SorguPage } from "./pages/SorguPage";
import { BarkodDetailPage } from "./pages/BarkodDetailPage";
import { OperasyonPage } from "./pages/OperasyonPage";
import { TanimPage } from "./pages/TanimPage";
import { HaritaPage } from "./pages/HaritaPage";
import { KarantinaPage } from "./pages/KarantinaPage";

const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((module) => ({ default: module.DashboardPage })),
);

export default function App() {
  const [auth, setAuth] = useState({ checked: false, user: null, yoneticiMi: false });
  const [loc, setLoc] = useState(() => window.location.pathname + window.location.search);
  const [stockVisit, setStockVisit] = useState(0);
  const [newShipment, setNewShipment] = useState(0);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((message, type = "success") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  }, []);

  const navigate = useCallback((to) => {
    if (to === window.location.pathname + window.location.search) {
      if (to === "/") window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      return;
    }
    window.history.pushState({ from: window.location.pathname + window.location.search }, "", to);
    if (to.startsWith("/sorgu")) setStockVisit((id) => id + 1);
    setLoc(to);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setLoc(window.location.pathname + window.location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCmdOpen(false);
      setAuth({ checked: true, user: null, yoneticiMi: false });
    });
    apiGet("/api/me")
      .then((res) => {
        setCsrfToken(res.csrf_token);
        setAuth({ checked: true, user: res.user, yoneticiMi: res.yonetici_mi });
      })
      .catch(() => setAuth({ checked: true, user: null, yoneticiMi: false }));
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && auth.user) {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [auth.user]);

  async function handleLogout() {
    try {
      await apiPost("/api/logout", {});
    } catch (err) {
      toast(err.message, "error");
      return;
    }
    setAuth({ checked: true, user: null, yoneticiMi: false });
    navigate("/");
  }

  if (!auth.checked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs font-mono text-zinc-500">
        DöngüTakip başlatılıyor...
      </div>
    );
  }

  if (!auth.user) {
    return (
      <>
        <LoginPage
          toast={toast}
          onLoggedIn={(res) => {
            setCsrfToken(res.csrf_token);
            setAuth({ checked: true, user: res.user, yoneticiMi: res.yonetici_mi });
            navigate("/");
          }}
        />
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
      </>
    );
  }

  const [pathname, search = ""] = loc.split("?");
  const searchParams = new URLSearchParams(search);
  const barkodMatch = pathname.match(/^\/sorgu\/barkod\/(.+)$/);

  let pageNode;
  if (barkodMatch) {
    pageNode = (
      <BarkodDetailPage
        barkod={decodeURIComponent(barkodMatch[1])}
        yoneticiMi={auth.yoneticiMi}
        navigate={navigate}
        toast={toast}
      />
    );
  } else if (pathname.startsWith("/sorgu")) {
    pageNode = (
      <SorguPage
        key={stockVisit + "-" + search}
        searchParams={searchParams}
        navigate={navigate}
        toast={toast}
      />
    );
  } else if (pathname.startsWith("/operasyon")) {
    pageNode = <OperasyonPage newShipment={newShipment} yoneticiMi={auth.yoneticiMi} toast={toast} />;
  } else if (pathname.startsWith("/karantina")) {
    pageNode = (
      <KarantinaPage
        key={search}
        searchParams={searchParams}
        yoneticiMi={auth.yoneticiMi}
        navigate={navigate}
        toast={toast}
      />
    );
  } else if (pathname.startsWith("/harita")) {
    pageNode = (
      <HaritaPage
        searchParams={searchParams}
        yoneticiMi={auth.yoneticiMi}
        navigate={navigate}
        toast={toast}
      />
    );
  } else if (pathname.startsWith("/tanim") && auth.yoneticiMi) {
    pageNode = <TanimPage toast={toast} />;
  } else {
    pageNode = <DashboardPage yoneticiMi={auth.yoneticiMi} navigate={navigate} toast={toast} />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <Dock
        path={pathname}
        navigate={navigate}
        user={auth.user}
        yoneticiMi={auth.yoneticiMi}
        onOpenCmd={() => setCmdOpen(true)}
        onLogout={handleLogout}
        toast={toast}
        onNew={() => {
          setNewShipment((n) => n + 1);
          navigate("/operasyon");
          window.scrollTo(0, 0);
        }}
      />
      <motion.main
        className="workspace"
        key={loc}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
      >
        <Suspense fallback={<Pending />}>{pageNode}</Suspense>
      </motion.main>
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        navigate={navigate}
        yoneticiMi={auth.yoneticiMi}
      />
      <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
    </MotionConfig>
  );
}
