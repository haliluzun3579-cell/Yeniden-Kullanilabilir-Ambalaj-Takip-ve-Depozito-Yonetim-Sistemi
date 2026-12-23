// CSRF token'lı merkezi API istemcisi (Flask JSON API ile konuşur)
let csrfToken = "";
let onUnauthorized = null;

export function setCsrfToken(token) {
  if (token) csrfToken = token;
}

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export async function apiGet(url) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (res.status === 401 && onUnauthorized) {
    onUnauthorized();
    throw new Error("Oturum süresi doldu.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.hata || "Veri alınamadı.");
  }
  return data;
}

export async function apiPost(url, body = {}) {
  const res = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && onUnauthorized && url !== "/api/login") {
    onUnauthorized();
    throw new Error("Oturum süresi doldu.");
  }
  const data = await res.json().catch(() => ({}));
  if (data.csrf_token) csrfToken = data.csrf_token;
  if (!res.ok) {
    throw new Error(data.hata || "İşlem başarısız.");
  }
  return data;
}

export function formatNumber(val, decimals = 0) {
  const num = Number(val ?? 0);
  if (Number.isNaN(num)) return "0";
  return num.toLocaleString("tr-TR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
