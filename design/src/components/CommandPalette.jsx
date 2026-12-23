import { useEffect, useRef, useState } from "react";
import { Search, Truck, Building2, Wrench, ScanBarcode, CornerDownLeft } from "lucide-react";
import { apiGet } from "../lib/api";
import { routes } from "./Dock";
import { StatusPill } from "./StatusPill";
const filters = [
  { label: "Geciken iadeler", path: "/sorgu?durum=Bayide&geciken=1", icon: Truck },
  { label: "Yoldaki sevkiyatlar", path: "/sorgu?durum=Yolda", icon: Truck },
  { label: "Bayideki ambalajlar", path: "/sorgu?durum=Bayide", icon: Building2 },
  { label: "Karantina yönetimi", path: "/karantina", icon: Wrench },
];
const normalize = (text) =>
  text
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export function CommandPalette({ open, ...props }) {
  return open ? <Palette {...props} /> : null;
}
function Palette({ onClose, navigate, yoneticiMi }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [hit, setHit] = useState(null);
  const dialog = useRef(null);
  const code = query.trim();
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (code.length < 4) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const data = await apiGet("/api/barkod-kontrol/" + encodeURIComponent(code));
        if (active) setHit(data);
      } catch (err) {
        if (active) setHit({ error: err.message });
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [code]);
  const list = [...routes.filter((r) => !r.admin || yoneticiMi), ...filters].filter((r) =>
    normalize(r.label).includes(normalize(code)),
  );
  if (hit?.bulundu)
    list.unshift({
      icon: ScanBarcode,
      label: hit.barkod,
      path: "/sorgu/barkod/" + encodeURIComponent(hit.barkod),
      status: hit.durum,
    });
  function go(item) {
    if (item) {
      onClose();
      navigate(item.path);
    }
  }
  function key(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      go(list[index]);
    }
    if (["ArrowDown", "ArrowUp"].includes(e.key) && list.length) {
      e.preventDefault();
      const next = (index + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
      setIndex(next);
      dialog.current.querySelectorAll("[role=option]")[next]?.scrollIntoView({ block: "nearest" });
    }
  }
  return (
    <dialog
      className="palette"
      aria-label="Hızlı ara"
      ref={dialog}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="panel">
        <div>
          <Search size={19} />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="results"
            aria-activedescendant={list.length ? "opt" + index : undefined}
            aria-label="Hızlı ara"
            placeholder="Sayfa, filtre veya barkod ara…"
            value={query}
            onKeyDown={key}
            onChange={(e) => {
              if (code !== e.target.value.trim()) setHit(null);
              setIndex(0);
              setQuery(e.target.value);
            }}
          />
          <button onClick={onClose}>Esc</button>
        </div>
        <section role="listbox" id="results">
          {list.map(({ icon: Icon, path, label, status }, i) => (
            <button
              key={path}
              id={"opt" + i}
              role="option"
              aria-selected={i === index}
              tabIndex={-1}
              onMouseMove={() => setIndex(i)}
              onClick={() => go(list[i])}
            >
              <Icon size={17} />
              <span className={status ? "font-mono" : ""}>{label}</span>
              {status ? (
                <StatusPill status={status} />
              ) : (
                <small>{path.includes("?") ? "Filtre" : "Sayfa"}</small>
              )}
            </button>
          ))}
          {!list.length && (
            <p className="empty">
              {hit?.error || (code.length >= 4 && !hit ? "Aranıyor…" : "Eşleşen sonuç yok.")}
            </p>
          )}
        </section>
        <footer>
          ↑ ↓ &nbsp; Gezin <CornerDownLeft size={13} /> Aç
        </footer>
      </div>
    </dialog>
  );
}
