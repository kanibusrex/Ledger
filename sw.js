/* Ledger service worker.
   Responsibilities:
   - Offline app shell: network-first for navigations, stale-while-revalidate for shell/deps.
   - Background due-date alerts: on a Periodic Background Sync (or a one-off sync/push),
     read the bill snapshot the page stashed in IndexedDB, and fire notifications for
     anything due within the user's alert window. A shared "notified" set (also in
     IndexedDB) dedupes so the same due instance only alerts once. */
const CACHE = "ledger-v1";
const SHELL = [
  "./", "./index.html", "./manifest.json",
  "./icon-32.png", "./icon-180.png", "./icon-192.png", "./icon-512.png"
];
const RUNTIME_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("./index.html", copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("./index.html").then((r) => r || caches.match("./")))
    );
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const runtimeHost = RUNTIME_HOSTS.includes(url.hostname);
  if (!sameOrigin && !runtimeHost) return;

  e.respondWith(
    caches.open(CACHE).then((c) =>
      c.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone()).catch(() => {});
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    )
  );
});

/* ---------- IndexedDB (shared with the page) ---------- */
const DB_NAME = "ledger";
const STORE = "meta";
function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function idbGet(key) {
  return idb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    tx.onsuccess = () => resolve(tx.result);
    tx.onerror = () => reject(tx.error);
  }));
}
function idbSet(key, val) {
  return idb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite").objectStore(STORE).put(val, key);
    tx.onsuccess = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

function daysUntil(iso) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(iso + "T00:00:00");
  return Math.round((d - today) / 86400000);
}
function money(n, cur) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD" }).format(n); }
  catch { return "$" + Number(n).toFixed(2); }
}

async function runBillCheck() {
  const snap = await idbGet("billSnapshot").catch(() => null);
  if (!snap || !Array.isArray(snap.bills)) return;
  const alertDays = (snap.settings && snap.settings.alertDays) != null ? snap.settings.alertDays : 3;
  const cur = (snap.settings && snap.settings.currency) || "USD";
  const notified = (await idbGet("notified").catch(() => null)) || {};
  let changed = false;

  for (const b of snap.bills) {
    if (!b.nextDue) continue;
    const d = daysUntil(b.nextDue);
    if (d > alertDays) continue;                 // not in the alert window yet
    const key = b.id + ":" + b.nextDue;
    if (notified[key]) continue;                 // already alerted for this instance
    const when = d < 0 ? `overdue by ${-d} day${-d === 1 ? "" : "s"}`
                 : d === 0 ? "due today"
                 : `due in ${d} day${d === 1 ? "" : "s"}`;
    await self.registration.showNotification("Bill " + when, {
      body: `${b.name} — ${money(b.amount, cur)}`,
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      tag: key,
      data: { url: "./" },
      requireInteraction: d <= 0
    });
    notified[key] = Date.now();
    changed = true;
  }
  if (changed) await idbSet("notified", notified).catch(() => {});
}

self.addEventListener("periodicsync", (e) => {
  if (e.tag === "bill-check") e.waitUntil(runBillCheck());
});
self.addEventListener("sync", (e) => {
  if (e.tag === "bill-check") e.waitUntil(runBillCheck());
});
self.addEventListener("message", (e) => {
  if (e.data === "bill-check") e.waitUntil(runBillCheck());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) { if ("focus" in c) return c.focus(); }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
