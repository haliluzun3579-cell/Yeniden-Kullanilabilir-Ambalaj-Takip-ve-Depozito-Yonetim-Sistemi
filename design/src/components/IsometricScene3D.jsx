import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Play,
  Pause,
  Tags,
  Maximize2,
  Minimize2,
  Route,
  Orbit,
  Map,
  Warehouse,
  Truck,
  Store,
  ShieldAlert,
  Search,
  RotateCcw,
  Plus,
  Minus,
  X,
  CheckCircle2,
  ArrowRight,
  ScanBarcode,
  Wrench,
  Recycle,
  AlertTriangle,
  Box,
} from "lucide-react";
import { apiGet, apiPost, formatDateTime, formatNumber } from "../lib/api";
import { buildLogisticsWorld } from "../lib/buildLogisticsWorld";
import { AnimatedNumber, StatusPill } from "./StatusPill";
import { useWinter } from "./WinterTheme";

import "./logisticsStage.css";

const TOUR = ["depo", "transit", "bayi", "karantina", "overview"];
const CAMERA_PRESETS = {
  overview: { label: "Genel bakış", pos: [9.2, 14.9, 23.5], target: [0, 1.02, 0.25], zoom: 0.79 },
  depo: { label: "Merkez Depo", pos: [0.5, 10.5, 12.5], target: [-8.0, 1.0, -0.5], zoom: 1.56 },
  transit: { label: "Sevkiyat", pos: [7, 6.7, 11], target: [0, 1.1, -2.4], zoom: 1.86 },
  bayi: { label: "Bayi Ağı", pos: [-1.0, 10.5, 12.5], target: [8.0, 1.0, -0.5], zoom: 1.56 },
  karantina: { label: "Kalite kontrol", pos: [4, 5.6, 14], target: [-0.3, 0.7, 4.4], zoom: 1.91 },
};

export function IsometricScene3D({ data, yoneticiMi, navigate, onRefresh, toast, stageStyle }) {
  const mountRef = useRef(null);
  const pinRefs = useRef({ depo: null, transit: null, bayi: null, karantina: null });

  const [barkodInput, setBarkodInput] = useState("");
  const [selectedBayiId, setSelectedBayiId] = useState("");
  const [activePreset, setActivePreset] = useState("overview");
  const [focusKey, setFocusKey] = useState(null);
  const [focusBadge, setFocusBadge] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [qcTab, setQcTab] = useState("karantina");
  const [busyId, setBusyId] = useState(null);
  const [webglError, setWebglError] = useState(false);
  const { winter } = useWinter();
  const reducedMotion = useReducedMotion();
  const [paused, setPaused] = useState(Boolean(reducedMotion));
  const [labels, setLabels] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [tour, setTour] = useState(-1);
  useEffect(() => {
    if (reducedMotion) {
      setPaused(true);
      setTour(-1);
    }
  }, [reducedMotion]);

  useEffect(() => {
    if (!expanded) return;
    const close = (e) => {
      if (e.key === "Escape" && !document.body.hasAttribute("data-drawer-open")) setExpanded(false);
    };
    document.body.classList.add("stage-expanded");
    document.addEventListener("keydown", close);
    return () => {
      document.body.classList.remove("stage-expanded");
      document.removeEventListener("keydown", close);
    };
  }, [expanded]);

  useEffect(() => {
    if (tour < 0) return;
    const key = TOUR[tour];
    setFocusBadge(null);
    setFocusKey(key === "overview" ? null : key);
    flyTo(key, true);
    const id = window.setTimeout(() => setTour(tour + 1 === TOUR.length ? -1 : tour + 1), 4700);
    return () => window.clearTimeout(id);
  }, [tour]);

  useEffect(() => {
    if (!drawer) return;
    const close = (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setDrawer(null);
    };
    document.body.toggleAttribute("data-drawer-open", true);
    window.addEventListener("keydown", close);
    return () => {
      document.body.removeAttribute("data-drawer-open");
      window.removeEventListener("keydown", close);
    };
  }, [drawer]);

  // Share data with the render loop without re-rendering React on every frame.
  const liveRef = useRef({ yoldaCount: 0, shipmentCount: 0, overdueCount: 0, focusKey: null });
  const cameraGoalRef = useRef({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.overview.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.overview.target),
    zoom: CAMERA_PRESETS.overview.zoom,
  });
  const cameraControlRef = useRef({ camera: null, controls: null });

  useEffect(() => {
    const media = window.matchMedia("(max-width:760px) and (orientation:portrait)");
    const fitPanel = () => {
      if (!cameraControlRef.current.camera || activePreset !== "overview") return;
      const portrait = expanded && media.matches;
      const p = CAMERA_PRESETS.overview;
      const goal = cameraGoalRef.current;
      goal.pos.set(...(portrait ? [24, 24, 4] : p.pos));
      goal.target.set(...p.target);
      goal.zoom = portrait ? 1.21 : p.zoom;
      goal.active = true;
    };
    fitPanel();
    media.addEventListener("change", fitPanel);
    return () => media.removeEventListener("change", fitPanel);
  }, [expanded, activePreset]);

  const ozet = data?.ozet || { depoda: 0, yolda: 0, bayide: 0, karantina: 0, hurda: 0, kayip: 0 };
  const bayiler = data?.bayiler || [];
  const yoldaSevkiyatlar = data?.yolda_sevkiyatlar || [];
  const depoTurler = data?.stok_ozet || [];
  const sorunlu = data?.sorunlu || { karantina: [], hurda: [], kayip: [] };

  const activeBayi = selectedBayiId ? bayiler.find((b) => String(b.BayiID) === String(selectedBayiId)) : null;

  const bayiAdet = activeBayi ? Number(activeBayi.DisaridakiAdet || 0) : ozet.bayide;
  const bayiGeciken = activeBayi
    ? Number(activeBayi.GecikenAdet || 0)
    : bayiler.reduce((s, b) => s + Number(b.GecikenAdet || 0), 0);
  const qcToplam = Number(ozet.karantina || 0) + Number(ozet.hurda || 0) + Number(ozet.kayip || 0);

  useEffect(() => {
    liveRef.current = {
      yoldaCount: Number(ozet.yolda || 0),
      shipmentCount: yoldaSevkiyatlar.length,
      overdueCount: bayiGeciken,
      focusKey,
      winter,
      reducedMotion,
      paused,
      labels,
      activePreset,
    };
  }, [
    ozet.yolda,
    yoldaSevkiyatlar.length,
    bayiGeciken,
    focusKey,
    winter,
    reducedMotion,
    paused,
    labels,
    activePreset,
  ]);

  function flyTo(presetKey, touring = false) {
    if (!touring) setTour(-1);
    const portrait =
      expanded &&
      presetKey === "overview" &&
      window.matchMedia("(max-width:760px) and (orientation:portrait)").matches;
    const p = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS.overview;
    setActivePreset(presetKey);
    cameraGoalRef.current = {
      active: true,
      touring,
      pos: new THREE.Vector3(...(portrait ? [24, 24, 4] : p.pos)),
      target: new THREE.Vector3(...p.target),
      zoom: portrait ? 1.21 : p.zoom,
    };
  }

  function openStationDrawer(stationKey) {
    setFocusBadge(null);
    setFocusKey(stationKey);
    flyTo(stationKey);
    if (stationKey === "depo") setDrawer({ type: "depo", title: "Merkez Depo Stokları" });
    else if (stationKey === "transit") setDrawer({ type: "transit", title: "Aktif Otoyol Sevkiyatları" });
    else if (stationKey === "bayi")
      setDrawer({ type: "bayi", title: activeBayi ? activeBayi.Unvan : "Bayi Ağı Özeti" });
    else if (stationKey === "karantina") setDrawer({ type: "qc", title: "Kalite Kontrol & Fire" });
  }

  function zoomStep(mult) {
    const { camera } = cameraControlRef.current;
    if (!camera) return;
    cameraGoalRef.current.active = false;
    setTour(-1);
    camera.zoom = Math.max(0.46, Math.min(2.6, camera.zoom * mult));
    camera.updateProjectionMatrix();
  }

  function resetAll() {
    setBarkodInput("");
    setSelectedBayiId("");
    setFocusKey(null);
    setFocusBadge(null);
    setDrawer(null);
    flyTo("overview");
  }

  // Keep stable click callback ref for Three.js Raycaster
  const openStationRef = useRef(openStationDrawer);
  openStationRef.current = openStationDrawer;

  // ===== Initialize Three.js WebGL Isometric World =====
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: true,
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 500;
    const viewHeight = (aspect) => Math.max(14.5, 24.95 / aspect);
    const frustum = viewHeight(width / height);
    const aspect = width / height;

    const camera = new THREE.OrthographicCamera(
      (-frustum * aspect) / 2,
      (frustum * aspect) / 2,
      frustum / 2,
      -frustum / 2,
      0.1,
      140,
    );
    camera.position.set(...CAMERA_PRESETS.overview.pos);
    camera.zoom = CAMERA_PRESETS.overview.zoom;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 1.65 : 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    const world = buildLogisticsWorld();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.minZoom = 0.46;
    controls.maxZoom = 2.6;
    controls.maxPolarAngle = Math.PI / 2.2;
    controls.minPolarAngle = Math.PI / 6;
    controls.update();

    cameraControlRef.current = { camera, controls };

    // Cancel camera glide when user manually drags/wheels
    const cancelGlide = () => {
      setTour(-1);
      cameraGoalRef.current.active = false;
    };
    controls.addEventListener("start", cancelGlide);

    // Raycaster for 3D hover & click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let hoveredStation = null;

    const getPointerStation = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(world.targets, false);
      for (const h of hits) {
        if (h.object.parent?.visible && h.object?.userData?.stationKey) {
          return h.object.userData.stationKey;
        }
      }
      return null;
    };

    const onPointerDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const clearHover = () => {
      hoveredStation = null;
    };
    const onPointerMove = (e) => {
      if (e.buttons || e.pointerType === "touch") return;
      const st = getPointerStation(e.clientX, e.clientY);
      hoveredStation = st;
      renderer.domElement.style.cursor = st ? "pointer" : "grab";
    };
    const onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // Drag orbit, not a click
      const st = getPointerStation(e.clientX, e.clientY);
      if (st) openStationRef.current(st);
    };

    renderer.domElement.addEventListener("pointerleave", clearHover);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    // ResizeObserver for crisp responsive frustum
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (!cr || cr.width < 10 || cr.height < 10) return;
      const a = cr.width / cr.height;
      const frustum = viewHeight(a);
      camera.left = (-frustum * a) / 2;
      camera.right = (frustum * a) / 2;
      camera.top = frustum / 2;
      camera.bottom = -frustum / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(cr.width, cr.height);
      dirty = true;
    });
    ro.observe(container);

    // Stop GPU work while the panel is out of view. Never accumulate hidden time.
    let last = 0,
      elapsed = 0,
      visible = false,
      rafId = 0,
      dirty = true;
    const proj = new THREE.Vector3();
    const markDirty = () => {
      dirty = true;
    };
    controls.addEventListener("change", markDirty);
    let previous, previousHover;
    const animate = (now) => {
      if (!visible) return;
      rafId = requestAnimationFrame(animate);
      if (last && now - last < 1000 / 48 && !cameraGoalRef.current.active && !dirty) return;
      const dt = last ? Math.min((now - last) / 1000, 0.16) : 0;
      last = now;
      const live = liveRef.current;
      if (!live.paused) elapsed += dt;
      if (
        live.paused &&
        previous === live &&
        previousHover === hoveredStation &&
        !dirty &&
        !cameraGoalRef.current.active
      )
        return;
      previous = live;
      previousHover = hoveredStation;
      dirty = false;
      // Smooth camera glide when switching presets or focusing a barcode
      const goal = cameraGoalRef.current;
      if (goal.active) {
        const easing = live.reducedMotion ? 1 : 1 - Math.exp(-dt * (goal.touring ? 3.55 : 6.8));
        camera.position.lerp(goal.pos, easing);
        controls.target.lerp(goal.target, easing);
        camera.zoom = THREE.MathUtils.lerp(camera.zoom, goal.zoom, easing);
        camera.updateProjectionMatrix();
        if (
          camera.position.distanceTo(goal.pos) < 0.05 &&
          controls.target.distanceTo(goal.target) < 0.05 &&
          Math.abs(camera.zoom - goal.zoom) < 0.01
        ) {
          camera.position.copy(goal.pos);
          controls.target.copy(goal.target);
          camera.zoom = goal.zoom;
          camera.updateProjectionMatrix();
          goal.active = false;
        }
      }

      world.updateWorld(elapsed, {
        ...liveRef.current,
        hoverKey: hoveredStation,
      });
      controls.update();
      renderer.render(world.scene, camera);

      // Project 3D station anchors directly onto HTML HUD pins (zero React re-renders!)
      const rectW = renderer.domElement.clientWidth;
      const rectH = renderer.domElement.clientHeight;
      for (const [key, st] of Object.entries(world.stations)) {
        const el = pinRefs.current[key];
        if (!el) continue;
        proj.copy(st.pinAnchor).project(camera);
        const detail = live.activePreset !== "overview";
        const xLimit = 1 - (el.offsetWidth + 12) / rectW;
        const topLimit = detail ? 1.27 : 1 - (2 * (el.offsetHeight + 10)) / rectH;
        if (
          !live.labels ||
          (detail && live.activePreset !== key) ||
          Math.abs(proj.x) > xLimit ||
          proj.y > topLimit ||
          proj.z > 1 ||
          proj.x < -0.96 ||
          proj.x > 0.96 ||
          proj.y < (detail ? -1.35 : -0.96)
        ) {
          el.style.visibility = "hidden";
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
        } else {
          const sx = (proj.x * 0.5 + 0.5) * rectW;
          const projectedY = (-proj.y * 0.5 + 0.5) * rectH;
          const sy = detail ? THREE.MathUtils.clamp(projectedY, el.offsetHeight + 14, rectH - 83) : projectedY;
          el.style.visibility = "visible";
          el.style.opacity = "1";
          el.style.pointerEvents = "auto";
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(rafId);
      if (visible) {
        last = 0;
        dirty = true;
        rafId = requestAnimationFrame(animate);
      }
    });
    observer.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      controls.removeEventListener("change", markDirty);
      ro.disconnect();
      controls.removeEventListener("start", cancelGlide);
      renderer.domElement.removeEventListener("pointerleave", clearHover);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      world.disposeWorld();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // ===== Live Barcode Search & 3D Camera Fly-To =====
  async function handleSearch(e) {
    e?.preventDefault();
    const kod = barkodInput.trim();
    if (!kod) return;
    try {
      const u = await apiGet(`/api/barkod-kontrol/${encodeURIComponent(kod)}`);
      if (!u.bulundu) {
        toast(`'${kod}' barkodu bulunamadı.`, "error");
        return;
      }
      setLabels(true);
      const node =
        u.durum === "Yolda"
          ? "transit"
          : u.durum === "Bayide"
            ? "bayi"
            : u.durum === "Karantina" || u.durum === "Kayip" || u.durum === "Hurda"
              ? "karantina"
              : "depo";

      if (u.durum === "Bayide" && u.bayi_id) {
        setSelectedBayiId(String(u.bayi_id));
      }
      setFocusKey(node);
      flyTo(node);
      setFocusBadge({ node, text: `${u.barkod} · ${u.durum}` });
      setDrawer({ type: "barcode", title: u.barkod, payload: u });
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleTeslimAl(sevkiyatId) {
    setBusyId(sevkiyatId);
    try {
      const res = await apiPost(`/api/operasyon/teslim-al/${sevkiyatId}`, {});
      toast(res.mesaj || "Teslim alındı.", "success");
      setDrawer(null);
      setFocusBadge(null);
      await onRefresh();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  }

  const pinConfigs = [
    {
      key: "depo",
      label: "Merkez Depo",
      value: ozet.depoda,
      sub: `${depoTurler.length} tür`,
      dot: "bg-emerald-400",
      ring: focusKey === "depo" ? "border-emerald-400/60 shadow-[0_0_24px_rgba(16,185,129,0.3)]" : "",
      icon: Warehouse,
      iconCls: "text-emerald-400",
    },
    {
      key: "transit",
      label: "Yolda",
      value: ozet.yolda,
      sub: `${yoldaSevkiyatlar.length} sevkiyat`,
      dot: "bg-sky-400",
      ring: focusKey === "transit" ? "border-sky-400/60 shadow-[0_0_24px_rgba(56,189,248,0.32)]" : "",
      icon: Truck,
      iconCls: "text-sky-400",
    },
    {
      key: "bayi",
      label: activeBayi ? activeBayi.Unvan : "Bayi Ağı",
      value: bayiAdet,
      sub: bayiGeciken > 0 ? `${bayiGeciken} geciken` : `${bayiler.length} bayi`,
      subCls: bayiGeciken > 0 ? "text-rose-400" : "text-zinc-400",
      dot: bayiGeciken > 0 ? "bg-rose-400" : "bg-indigo-400",
      ring:
        focusKey === "bayi"
          ? "border-indigo-400/60 shadow-[0_0_24px_rgba(129,140,248,0.32)]"
          : bayiGeciken > 0
            ? "border-rose-500/45"
            : "",
      icon: Store,
      iconCls: bayiGeciken > 0 ? "text-rose-400" : "text-indigo-300",
    },
    {
      key: "karantina",
      label: "Kalite kontrol",
      value: qcToplam,
      sub: `${ozet.karantina} kontrol`,
      dot: "bg-amber-400",
      ring: focusKey === "karantina" ? "border-amber-400/60 shadow-[0_0_24px_rgba(245,158,11,0.3)]" : "",
      icon: ShieldAlert,
      iconCls: "text-amber-400",
    },
  ];

  return (
    <>
      <motion.section
        style={stageStyle}
        className={`stage yard-stage surface-card rounded-2xl overflow-hidden ${expanded ? "is-expanded" : ""}`}
      >
        {/* Stage Header Bar */}
        <div className="px-5 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="yard-heading">
            <span>
              <Box size={20} />
            </span>
            <div>
              <h2>Lojistik ağı</h2>
              <p>3D görünüm · Araç hareketleri temsilidir</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearch} className="flex items-center gap-1.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={barkodInput}
                  onChange={(e) => setBarkodInput(e.target.value)}
                  aria-label="Sahnede barkod ara"
                  placeholder="Barkod ara…"
                  className="surface-input h-8 w-44 pl-8 pr-2.5 rounded-lg font-mono text-[11.5px]"
                />
              </div>
              <button
                type="submit"
                className="h-8 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11.5px] font-medium text-emerald-300 transition-colors"
              >
                Odakla
              </button>
            </form>

            <select
              aria-label="Bayiye odaklan"
              value={selectedBayiId}
              onChange={(e) => {
                setSelectedBayiId(e.target.value);
                setFocusBadge(null);
                setFocusKey(e.target.value ? "bayi" : null);
                flyTo(e.target.value ? "bayi" : "overview");
              }}
              className="surface-input ui-select h-8 rounded-lg pl-3 text-[11.5px]"
            >
              <option value="">Tüm bayiler</option>
              {bayiler.map((b) => (
                <option key={b.BayiID} value={b.BayiID}>
                  {b.Unvan}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3D WebGL Canvas Viewport */}
        <div className="viewport yard-view relative w-full overflow-hidden select-none">
          {webglError ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-6">
              <Box className="h-8 w-8 text-zinc-500" />
              <p className="text-sm text-zinc-300">WebGL bu tarayıcıda başlatılamadı.</p>
              <div className="flex flex-wrap justify-center gap-2 mt-2">
                {pinConfigs.map((p) => (
                  <button
                    key={p.key}
                    onClick={() => openStationDrawer(p.key)}
                    className="surface-hud rounded-xl px-4 py-2 text-xs text-zinc-200 hover:border-white/25"
                  >
                    {p.label}: <span className="font-mono font-semibold ml-1">{p.value}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div ref={mountRef} className="yard-canvas h-full w-full" />
          )}

          {!webglError && (
            <>
              <div className="yard-actions">
                <button
                  className="tour-start"
                  aria-pressed={tour >= 0}
                  onClick={() => {
                    if (tour >= 0) setTour(-1);
                    else {
                      setPaused(false);
                      setTour(0);
                    }
                  }}
                >
                  <Route size={16} /> {tour >= 0 ? "Turu bitir" : "Sahne turu"}
                </button>
                <div className="yard-controls">
                  <button
                    title={paused ? "Hareketi başlat" : "Hareketi durdur"}
                    aria-label={paused ? "Hareketi başlat" : "Hareketi durdur"}
                    onClick={() => {
                      setTour(-1);
                      setPaused(!paused);
                    }}
                  >
                    {paused ? <Play size={16} /> : <Pause size={16} />}
                  </button>
                  <button
                    aria-pressed={labels}
                    title="Etiketler"
                    aria-label="Etiketler"
                    onClick={() => setLabels(!labels)}
                  >
                    <Tags size={16} />
                  </button>
                  <button
                    title={expanded ? "Küçült" : "Genişlet"}
                    aria-label={expanded ? "Küçült" : "Genişlet"}
                    onClick={() => setExpanded(!expanded)}
                  >
                    {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  </button>
                </div>
              </div>
              <div className="yard-camera">
                {Object.entries(CAMERA_PRESETS).map(([key, p], i) => {
                  const Icon = [Orbit, Warehouse, Truck, Store, ShieldAlert][i];
                  return (
                    <button
                      key={key}
                      title={p.label}
                      aria-label={p.label}
                      aria-pressed={activePreset === key}
                      onClick={() => {
                        setFocusBadge(null);
                        setFocusKey(key === "overview" ? null : key);
                        flyTo(key);
                      }}
                    >
                      <Icon size={15} />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="yard-controls yard-zoom">
                <button onClick={() => zoomStep(1.18)} aria-label="Yakınlaştır" title="Yakınlaştır">
                  <Plus size={16} />
                </button>
                <button onClick={() => zoomStep(0.84)} aria-label="Uzaklaştır" title="Uzaklaştır">
                  <Minus size={16} />
                </button>
                <button
                  onClick={resetAll}
                  aria-label="Kamerayı ve odağı sıfırla"
                  title="Kamerayı ve odağı sıfırla"
                >
                  <RotateCcw size={15} />
                </button>
              </div>
            </>
          )}
          {/* 60fps Projected HTML Telemetry Pins */}
          {!webglError &&
            pinConfigs.map((pin) => {
              const Icon = pin.icon;
              const showBadge = focusBadge && focusBadge.node === pin.key;
              return (
                <button
                  key={pin.key}
                  aria-label={pin.label + " · " + pin.value}
                  ref={(el) => {
                    pinRefs.current[pin.key] = el;
                  }}
                  onClick={() => openStationDrawer(pin.key)}
                  style={{ position: "absolute", top: 0, left: 0, opacity: 0, willChange: "transform" }}
                  className={`yard-pin pin-${pin.key} ${pin.ring}`}
                >
                  {showBadge && (
                    <span className="absolute -top-6 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-[#0b1613]/95 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300 whitespace-nowrap shadow-lg">
                      <ScanBarcode className="h-3 w-3" />
                      {focusBadge.text}
                    </span>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Icon className={`h-3 w-3 shrink-0 ${pin.iconCls}`} />
                    <span className="text-[10.5px] font-semibold text-zinc-100 whitespace-nowrap max-w-[120px] truncate">
                      {pin.label}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2.5">
                    <span className="font-mono text-[13px] font-semibold text-white tabular leading-tight">
                      <AnimatedNumber value={pin.value} />
                    </span>
                    <span className={`font-mono text-[9.5px] whitespace-nowrap ${pin.subCls || "text-zinc-400"}`}>
                      {pin.sub}
                    </span>
                  </div>
                  <i aria-hidden="true" />
                </button>
              );
            })}

          <div className="yard-hint">Sürükle ve döndür · Detay için bir istasyona dokun</div>
        </div>

        {/* Clean Bottom Status Quick-Action Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] border-t border-white/[0.07]">
          {[
            {
              key: "karantina",
              label: "Karantina / Kontrol",
              count: ozet.karantina,
              status: "Karantina",
              icon: Wrench,
              cls: "text-amber-400",
            },
            {
              key: "hurda",
              label: "Hurda / Geri Dönüşüm",
              count: ozet.hurda,
              status: "Hurda",
              icon: Recycle,
              cls: "text-zinc-400",
            },
            {
              key: "kayip",
              label: "Kayıp Radarı",
              count: ozet.kayip,
              status: "Kayip",
              icon: AlertTriangle,
              cls: "text-rose-400",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                onClick={() => {
                  setQcTab(item.key);
                  openStationDrawer("karantina");
                }}
                className="flex items-center justify-between px-5 py-3 text-xs font-medium text-zinc-300 hover:bg-white/[0.03] transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-3.5 w-3.5 ${item.cls}`} />
                  {item.label}
                </span>
                <StatusPill status={item.status} label={String(item.count)} />
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Spring Slide-Over Inspection Drawer */}
      {createPortal(
        <AnimatePresence>
          {drawer && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setDrawer(null)}
                className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-xs"
              />
              <motion.aside
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                className="fixed top-0 right-0 bottom-0 z-[80] w-[min(430px,100vw)] border-l border-white/[0.1] bg-[#0e121b]/95 backdrop-blur-2xl shadow-2xl flex flex-col"
              >
                <div className="h-16 px-6 flex items-center justify-between border-b border-white/[0.08] shrink-0">
                  <h3 className="font-mono text-sm font-semibold text-zinc-100 truncate">{drawer.title}</h3>
                  <button
                    onClick={() => setDrawer(null)}
                    aria-label="Paneli kapat"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-4 text-sm">
                  {drawer.type === "barcode" && drawer.payload && (
                    <BarcodeDrawerContent
                      u={drawer.payload}
                      yoneticiMi={yoneticiMi}
                      busyId={busyId}
                      onTeslimAl={handleTeslimAl}
                      onOpenHistory={() => {
                        const code = drawer.payload.barkod;
                        setDrawer(null);
                        navigate(`/sorgu/barkod/${encodeURIComponent(code)}`);
                      }}
                    />
                  )}

                  {drawer.type === "depo" && (
                    <div>
                      <div className="text-[11px] font-mono text-zinc-500 mb-3">
                        Yeşil: Depoda · Mavi: Yolda · Mor: Bayide
                      </div>
                      <div className="divide-y divide-white/[0.06]">
                        {depoTurler.map((t) => (
                          <div key={t.TurID} className="py-3 flex items-center justify-between">
                            <span className="text-zinc-200">{t.TurAdi}</span>
                            <span className="font-mono text-xs flex items-center gap-3">
                              <span className="text-emerald-400">{t.Depoda}</span>
                              <span className="text-sky-400">{t.Yolda}</span>
                              <span className="text-indigo-300">{t.Bayide}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        onClick={() => {
                          setDrawer(null);
                          navigate("/sorgu?durum=Depoda");
                        }}
                        className="mt-5 w-full h-9 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-zinc-100 transition-colors"
                      >
                        Depodakileri Listele
                      </button>
                    </div>
                  )}

                  {drawer.type === "transit" && (
                    <div className="divide-y divide-white/[0.06]">
                      {yoldaSevkiyatlar.length === 0 ? (
                        <div className="py-12 text-center text-xs text-zinc-500">
                          Yolda bekleyen sevkiyat bulunmuyor.
                        </div>
                      ) : (
                        yoldaSevkiyatlar.map((s) => (
                          <div key={s.SevkiyatID} className="py-4 first:pt-1">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-xs font-semibold text-zinc-100">{s.BelgeNo}</span>
                              <StatusPill status="Yolda" label={`${s.YoldaAdet} adet`} />
                            </div>
                            <div className="mt-1 text-xs text-zinc-300">
                              {s.BayiUnvan} · {s.BayiSehir || "-"}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                              {formatDateTime(s.SevkTarihi)}
                            </div>
                            <button
                              disabled={busyId === s.SevkiyatID}
                              onClick={() => handleTeslimAl(s.SevkiyatID)}
                              className="mt-3 w-full h-8 rounded-lg border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-medium text-emerald-300 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {busyId === s.SevkiyatID ? "Kaydediliyor..." : "Teslim Alındı"}
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {drawer.type === "bayi" && (
                    <div>
                      <button
                        className="yard-link"
                        onClick={() => {
                          setDrawer(null);
                          navigate("/harita");
                        }}
                      >
                        <Map size={15} /> Türkiye haritası <ArrowRight size={14} />
                      </button>
                      {activeBayi ? (
                        <div className="divide-y divide-white/[0.06]">
                          <KvRow k="Şehir" v={activeBayi.Sehir || "-"} />
                          <KvRow k="Dışarıdaki Adet" v={activeBayi.DisaridakiAdet} mono />
                          <KvRow
                            k="Geciken Adet"
                            v={activeBayi.GecikenAdet}
                            mono
                            cls={activeBayi.GecikenAdet > 0 ? "text-rose-400" : ""}
                          />
                          <KvRow k="En Uzun Bekleme" v={`${activeBayi.EnUzunBeklemeGun || "-"} gün`} mono />
                          {yoneticiMi && (
                            <KvRow
                              k="Emanet / Limit"
                              v={`${formatNumber(activeBayi.EmanetTL)} / ${formatNumber(activeBayi.DepozitoLimiti)} ₺`}
                              mono
                              cls="text-emerald-400"
                            />
                          )}
                          <button
                            onClick={() => {
                              const id = activeBayi.BayiID;
                              setDrawer(null);
                              navigate(`/sorgu?bayi_id=${id}`);
                            }}
                            className="mt-5 w-full h-9 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-zinc-100 transition-colors"
                          >
                            Bayi Ambalajlarını Gör
                          </button>
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {bayiler.map((b) => (
                            <div key={b.BayiID} className="py-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[13px] text-zinc-200 truncate">{b.Unvan}</div>
                                <div className="font-mono text-[11px] text-zinc-500">
                                  {b.Sehir || "-"} · {b.DisaridakiAdet} adet
                                </div>
                              </div>
                              {b.GecikenAdet > 0 ? (
                                <StatusPill status="Kayip" label={`${b.GecikenAdet} geciken`} />
                              ) : (
                                <StatusPill status="Depoda" label="Düzenli" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {drawer.type === "qc" && (
                    <div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/35 border border-white/[0.07] mb-4">
                        {[
                          { key: "karantina", label: "Karantina", count: ozet.karantina },
                          { key: "hurda", label: "Hurda", count: ozet.hurda },
                          { key: "kayip", label: "Kayıp", count: ozet.kayip },
                        ].map((t) => (
                          <button
                            key={t.key}
                            onClick={() => setQcTab(t.key)}
                            className={`py-1.5 rounded-lg text-[11.5px] font-medium transition-colors ${
                              qcTab === t.key
                                ? "bg-white/[0.12] text-zinc-100"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {t.label} ({t.count})
                          </button>
                        ))}
                      </div>
                      {(sorunlu[qcTab] || []).length === 0 ? (
                        <div className="py-12 text-center text-xs text-zinc-500">
                          Bu durumda kayıt bulunmuyor.
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {(sorunlu[qcTab] || []).map((x) => (
                            <button
                              key={x.Barkod}
                              onClick={() => {
                                setDrawer(null);
                                navigate(`/sorgu/barkod/${encodeURIComponent(x.Barkod)}`);
                              }}
                              className="w-full py-3 flex items-center justify-between hover:bg-white/[0.04] px-2 rounded-md transition-colors"
                            >
                              <span className="font-mono text-xs font-semibold text-zinc-100">{x.Barkod}</span>
                              <span className="text-xs text-zinc-400">{x.TurAdi}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {qcTab === "karantina" && (
                        <button
                          className="yard-link"
                          onClick={() => {
                            setDrawer(null);
                            navigate("/karantina");
                          }}
                        >
                          <Wrench size={15} /> Karantina yönetimi <ArrowRight size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const statusMap = { karantina: "Karantina", hurda: "Hurda", kayip: "Kayip" };
                          setDrawer(null);
                          navigate(`/sorgu?durum=${statusMap[qcTab]}`);
                        }}
                        className="mt-5 w-full h-9 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-zinc-100 transition-colors"
                      >
                        Tümünü Listele
                      </button>
                    </div>
                  )}
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function KvRow({ k, v, mono = false, cls = "" }) {
  return (
    <div className="py-3 flex items-center justify-between gap-3 text-[13px]">
      <span className="text-zinc-500">{k}</span>
      <span className={`font-medium text-right ${mono ? "font-mono tabular" : ""} ${cls || "text-zinc-100"}`}>
        {v}
      </span>
    </div>
  );
}

function BarcodeDrawerContent({ u, yoneticiMi, busyId, onTeslimAl, onOpenHistory }) {
  const pct = u.max_dongu ? Math.min(100, Math.round((u.kullanim_sayisi / u.max_dongu) * 100)) : 0;
  const overdue = u.durum === "Bayide" && u.bekleme_gun != null && u.bekleme_gun > (u.iade_suresi_gun || 30);

  return (
    <div>
      <div className="divide-y divide-white/[0.06]">
        <KvRow k="Durum" v={<StatusPill status={u.durum} />} />
        <KvRow k="Ürün Türü" v={u.tur_adi} />
        <KvRow k="Konum" v={u.bayi_unvan ? `${u.bayi_unvan} (${u.bayi_sehir || "-"})` : "Merkez Depo"} />
        {yoneticiMi && (
          <KvRow
            k="Depozito Tutarı"
            v={u.depozito_tl != null ? `${formatNumber(u.depozito_tl)} ₺` : "-"}
            mono
            cls="text-emerald-400"
          />
        )}
        <div className="py-3">
          <div className="flex items-center justify-between text-[13px] mb-2">
            <span className="text-zinc-500">Döngü Sayısı</span>
            <span className="font-mono text-zinc-100">
              {u.kullanim_sayisi}
              {u.max_dongu ? ` / ${u.max_dongu}` : ""}
            </span>
          </div>
          {u.max_dongu && (
            <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className={`h-full rounded-full ${
                  pct >= 90
                    ? "bg-rose-400"
                    : pct >= 70
                      ? "bg-amber-400"
                      : "bg-gradient-to-r from-emerald-400 to-sky-400"
                }`}
              />
            </div>
          )}
        </div>
        {u.bekleme_gun != null && (
          <KvRow
            k="Bekleme Süresi"
            v={`${u.bekleme_gun} gün${overdue ? " (gecikti)" : ""}`}
            mono
            cls={overdue ? "text-rose-400" : ""}
          />
        )}
        <KvRow k="Son Hareket" v={formatDateTime(u.son_hareket_tarihi)} mono />
        {u.son_belge_no && <KvRow k="Belge No" v={u.son_belge_no} mono cls="text-zinc-400" />}
      </div>

      {u.durum === "Yolda" && u.son_sevkiyat_id && (
        <button
          disabled={busyId === u.son_sevkiyat_id}
          onClick={() => onTeslimAl(u.son_sevkiyat_id)}
          className="mt-4 w-full h-9 rounded-lg border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5 transition-colors"
        >
          <CheckCircle2 className="h-4 w-4" />
          {busyId === u.son_sevkiyat_id ? "Kaydediliyor..." : "Teslim Alındı (Bayiye Geçir)"}
        </button>
      )}

      <button
        onClick={onOpenHistory}
        className="mt-2.5 w-full h-9 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-zinc-100 flex items-center justify-center gap-1.5 transition-colors"
      >
        Tüm Hareket Geçmişi <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
