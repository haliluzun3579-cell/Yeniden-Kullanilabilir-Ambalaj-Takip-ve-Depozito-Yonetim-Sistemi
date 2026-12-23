import { useState } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff, ArrowRight, Loader2 } from "lucide-react";
import { Brand } from "../components/Dock";
import { WinterSwitch } from "../components/WinterTheme";
import { apiPost } from "../lib/api";

export function LoginPage({ onLoggedIn, toast }) {
  const [kullaniciAdi, setKullaniciAdi] = useState("");
  const [sifre, setSifre] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiPost("/api/login", { kullanici_adi: kullaniciAdi, sifre });
      toast(`Hoş geldiniz, ${res.user.ad_soyad}.`, "success");
      onLoggedIn(res);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login">
      <WinterSwitch />
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="panel access"
      >
        <section className="art">
          <Brand />
          <svg viewBox="0 -35 450 397" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="lid" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#8bffdf" />
                <stop offset="1" stopColor="#1da18b" />
              </linearGradient>
              <linearGradient id="face" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#3bdab6" />
                <stop offset="1" stopColor="#10655f" />
              </linearGradient>
              <g id="crate" stroke="#8cffe2" strokeWidth=".85" strokeLinejoin="round">
                <path d="M0 0 90 -46 180 0 90 46Z" fill="url(#lid)" />
                <path d="M0 0v47l90 46V46Z" fill="url(#face)" />
                <path d="m90 46 90-46v47L90 93Z" fill="#0e514d" />
                <path d="m12 0 78-39 78 39-78 40Z" fill="#103737" />
                <path d="M12 0l78-39V0L51 20Z" fill="#0b292b" />
                <path d="M90 0l39 20-39 20-39-20Z" fill="#185450" />
                <path
                  d="M6 10v32m9-27v31m9-26v31m9-26v30m9-25v30m9-25v30m9-25v30m9-26v31m9-26v30M103 48v25l65-33V15Z"
                  opacity=".6"
                />
                <path d="m126 46 20-10" strokeWidth="5" strokeLinecap="round" />
              </g>
            </defs>
            <g transform="translate(225 230)" stroke="#5bfbd0">
              {[1, 1.24, 1.52, 1.85, 2.25].map((s, i) => (
                <path
                  key={s}
                  transform={"scale(" + s + ")"}
                  d="M0 -54 108 0 0 54-108 0Z"
                  opacity={0.55 - i * 0.1}
                />
              ))}
            </g>
            {[175, 104, 33].map((y, i) => (
              <use key={y} href="#crate" x="135" y={y} opacity={0.54 + 0.23 * i} />
            ))}
            <g className="winter-only">
              <path d="m174 13 91 46v185l11-6V54l-91-46Z" fill="#ef5260" />
              <path d="m276 13-91 46v185l-11-6V54l91-46Z" fill="#c83254" />
              <g transform="translate(225 33)" stroke="#ff7378" strokeWidth="3" fill="#af2941">
                <path d="M0 0C-9-29-35-37-35-17Q-35 1 0 0ZM0 0C9-29 35-37 35-17Q35 1 0 0Z" />
                <rect x="-7" y="-8" width="14" height="12" rx="4" fill="#ffc982" stroke="none"/>
              </g>
              {[[82,105,9],[112,37,4],[357,60,8],[376,186,5],[78,212,4],[326,268,6]].map(([x,y,r])=>(
                <path key={x} transform={`translate(${x} ${y}) scale(${r})`} fill="#ffd997" d="M0-1Q.1-.1 1 0Q.1.1 0 1Q-.1.1-1 0Q-.1-.1 0-1" />
              ))}
            </g>
          </svg>
          <h2>Ambalaj ve depozito yönetimi</h2>
          <p>Depodan bayiye tüm hareketler tek ekranda.</p>
        </section>
        <section className="signin">
          <h1>Oturum aç</h1>
          <p>Devam etmek için hesap bilgilerinizi girin.</p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="user" className="text-xs font-medium text-zinc-400">
                Kullanıcı adı
              </label>
              <input
                id="user"
                autoComplete="username"
                type="text"
                value={kullaniciAdi}
                onChange={(e) => setKullaniciAdi(e.target.value)}
                placeholder="Kullanıcı adınız"
                required
                autoFocus
                className="surface-input h-10 px-3 rounded-lg font-mono text-sm"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-xs font-medium text-zinc-400">
                Şifre
              </label>
              <input
                id="password"
                autoComplete="current-password"
                type={show ? "text" : "password"}
                value={sifre}
                onChange={(e) => setSifre(e.target.value)}
                placeholder="••••••••"
                required
                className="surface-input h-10 px-3 rounded-lg font-mono text-sm"
              />
              <button
                type="button"
                aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"}
                className="eye"
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              disabled={loading}
              type="submit"
              className="btn primary mt-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>Panele Giriş Yap</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </motion.button>
          </form>
        </section>
      </motion.div>
    </div>
  );
}
