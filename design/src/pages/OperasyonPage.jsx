import { useState, useEffect, useRef } from "react";
import { ScanBarcode, Camera, Plus, X, Truck, PackageOpen, AlertTriangle, Send, ShoppingBasket } from "lucide-react";
import { motion } from "framer-motion";
import { apiGet, apiPost } from "../lib/api";
import { Heading, PanelTitle, Pending, Reveal, spring, useRemote } from "../components/UI";
import { Flow } from "../components/Flow";
import { StatusPill } from "../components/StatusPill";
import { BarcodeScanner } from "../components/BarcodeScanner";

const tabs = [
  ["sevk", "Sevkiyat", Truck],
  ["iade", "İade kabul", PackageOpen],
  ["kayip", "Kayıp bildir", AlertTriangle],
];
const quality = { Saglam: "Sağlam", Hasarli: "Hasarlı", Kayip: "Kayıp" };

function validation(info, tab, dealer, items) {
  if (!info?.bulundu) return "Barkod bulunamadı.";
  if (items.some((i) => i.barkod === info.barkod)) return "Bu barkod zaten sepette.";
  if (tab === "sevk" && info.durum !== "Depoda") return "Ambalaj depoda değil.";
  if (tab !== "sevk" && info.durum !== "Bayide") return "Ambalaj bayide değil.";
  if (tab === "iade" && dealer && String(info.bayi_id) !== dealer) return "Barkod başka bir bayiye ait.";
}

function Ticket({ tab, data, toast, reload, focus }) {
  const [dealer, setDealer] = useState("");
  const [type, setType] = useState("");
  const [qty, setQty] = useState("1");
  const [barcode, setBarcode] = useState("");
  const [status, setStatus] = useState("Saglam");
  const [items, setItems] = useState([]);
  const [scan, setScan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const input = useRef(null);
  const loss = tab === "kayip",
    returns = tab === "iade";
  const shipping = tab === "sevk";
  const code = barcode.trim();
  const types = data.adet_turler || [];
  const selected = types.find((t) => String(t.TurID) === type);
  useEffect(() => {
    if (focus && tab === "sevk") input.current?.focus({ preventScroll: true });
  }, [focus, tab]);
  useEffect(() => {
    if (!code) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const info = await apiGet("/api/barkod-kontrol/" + encodeURIComponent(code));
        if (active) setScan({ code, info });
      } catch (e) {
        if (active) setScan({ code, error: e.message });
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [code]);
  const result = scan?.code === code ? scan : null;
  const warning = result && (result.error || validation(result.info, tab, dealer, items));
  const barcodeLine = (info) => ({
    barkod: info.barkod, tur_id: null, adet: 1, durum: status, name: info.tur_adi,
  });
  const count = Number(qty);
  const inBasket = items.reduce((sum, i) => sum + (i.tur_id === Number(type) ? i.adet : 0), 0);
  const quantityError =
    !selected || !Number.isInteger(count) || count < 1
      ? "Tür ve geçerli bir adet girin."
      : !returns && inBasket + count > selected.DepoStokAdet
        ? "Depodaki stok yetersiz."
        : "";
  const quantityLine = !quantityError && {
    tur_id: Number(type), adet: count, barkod: null, durum: status, name: selected.TurAdi,
  };
  // The visible shipment preview and the POST must always contain the same lines.
  const lines = [...items];
  if (shipping && code && result?.info && !warning) lines.push(barcodeLine(result.info));
  if (shipping && quantityLine) lines.push(quantityLine);
  function shippingHint() {
    if (!dealer) return "Sevkiyat için bayi seçin.";
    if (code && !result) return "Barkod kontrol ediliyor…";
    if (warning) return warning;
    if (type && quantityError) return quantityError;
    if (!lines.length) return "Depodaki bir barkodu girin veya adet bazlı bir tür seçin.";
    return "";
  }
  const hint = shipping ? shippingHint() : "";
  const blocked = busy || (shipping ? !!hint : loss ? !!code && (!result || !!warning) : !items.length || !!code);
  function changeCode(v) {
    if (v.trim() !== code) setScan(null);
    setBarcode(v);
  }
  async function addCode() {
    if (!code || busy) return;
    setBusy(true);
    try {
      const info = result?.info || (await apiGet("/api/barkod-kontrol/" + encodeURIComponent(code)));
      const error = validation(info, tab, dealer, items);
      if (error) {
        setScan({ code, info });
        return;
      }
      if (returns && !dealer) setDealer(String(info.bayi_id));
      setItems((old) => [...old, barcodeLine(info)]);
      changeCode("");
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
      requestAnimationFrame(() => input.current?.focus());
    }
  }
  function addQuantity() {
    if (quantityError) return toast(quantityError, "error");
    setItems((old) => [...old, quantityLine]);
    if (shipping) setType("");
    setQty("1");
  }
  function removeLine(item, index) {
    if (index < items.length) setItems(items.filter((_, j) => j !== index));
    else if (item.barkod) changeCode("");
    else {
      setType("");
      setQty("1");
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (blocked) return;
    const payload = loss
      ? {
          barkod: code || null,
          bayi_id: code ? null : Number(dealer),
          tur_id: code ? null : Number(type),
          adet: code ? 1 : Number(qty),
        }
      : {
          bayi_id: Number(dealer),
          kalemler: lines.map(({ barkod, tur_id, adet, durum }) => ({
            barkod,
            tur_id,
            adet,
            ...(returns ? { durum } : {}),
          })),
        };
    setBusy(true);
    try {
      const res = await apiPost("/api/operasyon/" + tab, payload);
      toast(res.mesaj);
      setItems([]);
      if (shipping) setType("");
      changeCode("");
      setQty("1");
      setStatus("Saglam");
      await reload();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Reveal className="panel">
      <PanelTitle
        title={loss ? "Kayıp bildirimi" : returns ? "İade kabul fişi" : "Yeni sevkiyat"}
        subtitle={
          shipping ? "Tek ürün için doğrudan oluşturun. Başka ürün girmek için Ekle veya + kullanın."
            : loss ? "Barkod girin veya bayi ve adet seçin." : "Barkodu okutun veya adet bazlı ürün ekleyin."
        }
      />
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="editor">
          {(!loss || !code) && (
            <label>
              Bayi
              <select
                required
                value={dealer}
                disabled={returns && items.some((i) => i.barkod)}
                onChange={(e) => setDealer(e.target.value)}
              >
                <option value="">Bayi seçin</option>
                {data.aktif_bayiler.map((b) => (
                  <option key={b.BayiID} value={b.BayiID}>
                    {b.Unvan} · {b.Sehir}
                  </option>
                ))}
              </select>
            </label>
          )}
          {returns && (
            <label>
              İade durumu
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                {Object.entries(quality).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="fields">
            <label>
              <span className="flex gap-2">
                <ScanBarcode size={16} />
                Barkod
              </span>
              <input
                ref={input}
                className="font-mono"
                value={barcode}
                placeholder={shipping ? "Örn. DMC-000001" : "Barkod girin"}
                onChange={(e) => changeCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !loss) {
                    e.preventDefault();
                    addCode();
                  }
                }}
              />
            </label>
            <button
              type="button"
              className="btn"
              title="Kamera ile barkod okut"
              aria-label="Kamera ile barkod okut"
              onClick={() => setScannerOpen(true)}
            >
              <Camera size={16} />
            </button>
            {!loss && (
              <button type="button" className="btn" disabled={!code || !!warning} onClick={addCode}>
                <Plus size={16} />
                Ekle
              </button>
            )}
          </div>
          {code && (
            <div role="status">
              <StatusPill
                status={warning ? "Kayip" : result ? "Depoda" : "Yolda"}
                label={
                  warning ||
                  (!result
                    ? "Kontrol ediliyor…"
                    : "Doğrulandı · " + result.info.tur_adi + " · " + result.info.durum)
                }
              />
            </div>
          )}
          {(!loss || !code) && (
            <div className="fields">
              <label>
                Adet bazlı tür
                <select required={loss} value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="">Tür seçin</option>
                  {types.map((t) => (
                    <option key={t.TurID} value={t.TurID}>
                      {t.TurAdi} · Depo {t.DepoStokAdet}
                    </option>
                  ))}
                </select>
              </label>
              <label className="max-w-20">
                Adet
                <input
                  type="number"
                  min={shipping && !type ? undefined : 1}
                  disabled={shipping && !type}
                  onKeyDown={(e) => {
                    if (shipping && e.key === "Enter") {
                      e.preventDefault();
                      addQuantity();
                    }
                  }}
                  required={loss}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
              </label>
              {!loss && (
                <button type="button" className="btn" aria-label="Adet ekle" onClick={addQuantity}>
                  <Plus size={17} />
                </button>
              )}
            </div>
          )}
          {!loss && (
            <div className="basket">
              <div className="row-between">
                <ShoppingBasket size={17} />
                {shipping ? "Sevkiyat özeti" : "Sepet"}
                <b className="ml-auto">
                  {lines.length} kalem · {lines.reduce((s, i) => s + i.adet, 0)} adet
                </b>
              </div>
              {!lines.length && <p className="empty">{shipping ? "Henüz ürün seçilmedi." : "Sepet henüz boş."}</p>}
              {lines.map((i, index) => (
                <motion.div layout key={index} className="row-between">
                  <span>
                    {i.name}
                    <small>
                      {i.barkod} {returns && quality[i.durum]}
                      {index >= items.length && " (Düzenleniyor)"}
                    </small>
                  </span>
                  <b className="ml-auto">{i.adet} adet</b>
                  <button
                    type="button"
                    aria-label="Sepetten çıkar"
                    onClick={() => removeLine(i, index)}
                  >
                    <X size={15} />
                  </button>
                </motion.div>
              ))}
            </div>
          )}
          {hint && <p id="shipment-hint" role="status" className="text-xs text-zinc-300">{hint}</p>}
          <button
            type="submit"
            className={loss ? "btn danger" : "btn primary"}
            aria-describedby={hint ? "shipment-hint" : undefined}
            disabled={blocked}
          >
            <Send size={16} />
            {loss ? "Kayıp bildir" : returns ? "İadeyi kaydet" : "Sevkiyatı oluştur"}
          </button>
        </fieldset>
      </form>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        mode={tab}
        multi={!loss}
        dealerId={returns ? dealer : ""}
        existingBarcodes={items.filter((i) => i.barkod).map((i) => i.barkod)}
        title={loss ? "Kayıp Ambalaj Barkodu Okut" : returns ? "İade Barkodlarını Okut" : "Sevkiyat Barkodlarını Okut"}
        onSingleResult={(info) => {
          changeCode(info.barkod);
          setScan({ code: info.barkod, info });
          toast(`${info.barkod} doğrulandı. Kaydetmek için onaylayın.`);
        }}
        onMultiCommit={(list) => {
          if (!list.length) return;
          if (returns && !dealer && list[0]?.bayi_id) {
            setDealer(String(list[0].bayi_id));
          }
          setItems((old) => {
            const seen = new Set(old.filter((x) => x.barkod).map((x) => x.barkod));
            const added = list
              .filter((info) => !seen.has(info.barkod))
              .map((info) => barcodeLine(info));
            return [...old, ...added];
          });
          toast(`${list.length} barkod listeye eklendi. İşlemi tamamlamak için onaylayın.`);
        }}
      />
    </Reveal>
  );
}

export function OperasyonPage({ yoneticiMi, toast, newShipment }) {
  const remote = useRemote("/api/operasyon", toast);
  const [tab, setTab] = useState("sevk");
  const [visited, setVisited] = useState(["sevk"]);
  useEffect(() => {
    if (newShipment) setTab("sevk");
  }, [newShipment]);
  if (!remote.data) return <Pending {...remote} />;
  return (
    <div className="stack">
      <Heading
        title="Sevkiyat & İade"
        subtitle="Ambalaj hareketlerini kaydedin ve açık teslimatları yönetin."
      />
      <div className="filters">
        {tabs.map(([key, label, Icon]) => (
          <motion.button
            whileTap={{ scale: 0.97 }}
            transition={spring}
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              if (!visited.includes(key)) setVisited([...visited, key]);
            }}
          >
            <Icon size={16} />
            {label}
          </motion.button>
        ))}
      </div>
      <div className="split form-split">
        <div>
          {visited.map((key) => (
            <div key={key} hidden={key !== tab}>
              <Ticket
                tab={key}
                focus={tab === key ? newShipment : 0}
                data={remote.data}
                reload={remote.load}
                toast={toast}
              />
            </div>
          ))}
        </div>
        <Flow
          key={tab}
          initial={tab === "iade" ? tab : "sevk"}
          {...{ yoneticiMi, toast }}
          data={remote.data}
          reload={remote.load}
        />
      </div>
    </div>
  );
}
