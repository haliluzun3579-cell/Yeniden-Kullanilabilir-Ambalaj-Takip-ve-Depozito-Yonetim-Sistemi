import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Snowflake } from "lucide-react";
import "./winter.css";

const WinterContext = createContext(null);
const key = "dongutakip.winter";
export const useWinter = () => useContext(WinterContext);

function initialMode() {
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}

// A single, transparent background canvas remains mounted when the route changes.
function FallingSnow() {
  const canvas = useRef(null);
  useEffect(() => {
    const element = canvas.current;
    const ctx = element.getContext("2d");
    if (!ctx) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const flakes = [];
    let width, height, frame, last = 0;

    function paint(dt, now) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#edfaff";
      const breeze = 6 + Math.sin(now * 0.0005) * 9;
      for (const flake of flakes) {
        const { size, phase } = flake;
        flake.y += (16 + size * 13) * dt;
        flake.x += (breeze + 11 * Math.cos(phase + now * 0.001)) * dt;
        if (flake.y > height + 6) {
          flake.y = -6;
          flake.x = Math.random() * width;
        }
        if (flake.x > width + 6) flake.x = -6;
        if (flake.x < -6) flake.x = width + 6;
        ctx.globalAlpha = flake.alpha * (0.88 + Math.sin(phase + now * 0.0015) * 0.12);
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, size, 0, 2 * Math.PI);
        ctx.fill();
        if (size > 2.1) {
          ctx.globalAlpha *= 0.15;
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, size * 1.85, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }
    function tick(now) {
      if (now - last >= 32) {
        paint(Math.min(0.08, (now - last) / 1000), now);
        last = now;
      }
      frame = requestAnimationFrame(tick);
    }
    function resume() {
      cancelAnimationFrame(frame);
      last = performance.now();
      paint(0, last);
      if (!document.hidden && !motion.matches) frame = requestAnimationFrame(tick);
    }
    function resize() {
      const scale = Math.min(devicePixelRatio || 1, 1.5);
      width = element.clientWidth;
      height = element.clientHeight;
      element.width = Math.round(width * scale);
      element.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const total = Math.min(410, Math.max(85, Math.round(width * height / 3650)));
      flakes.length = 0;
      for (let i = 0; i < total; i++) {
        const depth = Math.random() ** 2;
        flakes.push({
          x: Math.random() * width, y: Math.random() * height,
          size: 0.6 + 2.1 * depth, alpha: 0.36 + 0.5 * depth,
          phase: Math.random() * 2 * Math.PI,
        });
      }
      resume();
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    document.addEventListener("visibilitychange", resume);
    motion.addEventListener("change", resume);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", resume);
      motion.removeEventListener("change", resume);
    };
  }, []);
  return <canvas className="snowfall" ref={canvas} />;
}

function Lights({ side }) {
  const palette = ["#ffcb78", "#ff6c76", "#7ef2ce", "#ffdf9e", "#8ec9ff"];
  return (
    <svg className={`festoon ${side}`} viewBox="0 0 460 116" fill="none">
      <path d="M0 4Q230 149 460 -14" stroke="#578384" strokeWidth="1.5" />
      {Array.from({ length: 16 }, (_, i) => {
        const u = (i + 0.5) / 16;
        const y = 4 + 290 * u - 308 * u * u;
        return (
          <g key={i} transform={`translate(${460 * u} ${y}) rotate(${16 - 34 * u})`}>
            <rect x="-2.7" y="-1" width="5.4" height="6" rx="1.2" fill="#537773" />
            <g className="bulb" style={{color: palette[i % 5], animationDelay: `-${i * 1.3}s`}}>
              <ellipse cy="10" rx="3.9" ry="6.4" fill="currentColor" />
              <ellipse cy="9" rx="1.5" ry="3.4" fill="#fff9db" />
            </g>
          </g>
        );
      })}
    </svg>
  );
}

// Layered silhouettes leave the center of the page free for forms and charts.
function Forest() {
  return (
    <svg className="winter-forest" viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice">
      <defs>
        <path id="fir" d="M0 0 -8 24 -4 22 -14 39 -7 36 -21 55 -12 52 -27 76 -14 71 -34 96 -5 90 -5 112 5 112 5 90 34 96 14 71 27 76 12 52 21 55 7 36 14 39 4 22 8 24Z" />
      </defs>
      <path d="M0 97 125 156 251 121 447 193 698 154 871 196 1120 128 1250 165 1440 78V300H0Z" fill="#163447" />
      {[0, 1, 2].map((layer) => (
        <g key={layer} fill={["#102d40", "#0c2235", "#061625"][layer]}>
          {Array.from({length: 38}, (_, i) => {
            const x = i * 40 + 12 * Math.sin(5.37 * i + layer * 4);
            const edge = Math.pow(x / 720 - 1, 2);
            const scale = 0.39 + 0.56 * Math.sin(i * 7.18 + layer * 2) ** 2 + edge * 0.45;
            const base = 241 + layer * 31 - edge * 76;
            return <use key={i} href="#fir" transform={`translate(${x} ${base - 100 * scale}) scale(${scale * .78} ${scale})`} />;
          })}
          <path transform={`translate(0 ${layer * 31})`} d="M0 157Q720 310 1440 157V320H0Z" />
        </g>
      ))}
    </svg>
  );
}

export function WinterSwitch({ compact = false }) {
  const { winter, toggle } = useWinter();
  return (
    <button type="button" role="switch" aria-checked={winter} aria-label="Yılbaşı modu"
      title={winter ? "Yılbaşı modunu kapat" : "Yılbaşı modunu aç"}
      className={`winter-switch${compact ? " compact" : ""}`} onClick={toggle}>
      <Snowflake size={17} aria-hidden="true" />
      {!compact && <span>Yılbaşı modu</span>}
      <i aria-hidden="true" />
    </button>
  );
}

export function WinterProvider({ children }) {
  const [winter, setWinter] = useState(initialMode);
  function toggle() {
    setWinter(!winter);
    try {
      localStorage.setItem(key, winter ? "off" : "on");
    } catch {
      // Keep the in-memory selection when the browser blocks storage.
    }
  }
  return (
    <WinterContext.Provider value={{ winter, toggle }}>
      <div className={winter ? "winter-site" : undefined}>
        {winter && (
          <div className="winter-sky" aria-hidden="true">
            <Forest />
            <FallingSnow />
            <Lights side="left" />
            <Lights side="right" />
          </div>
        )}
        {children}
      </div>
    </WinterContext.Provider>
  );
}
