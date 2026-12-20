// Service Worker: speichert alle App-Dateien auf dem Gerät, damit die App offline läuft.
// WICHTIG: Immer wenn du eine Datei änderst, die Versionsnummer unten um 1 erhöhen!
// Sonst zeigt das Handy weiterhin die alte Version.
const VERSION = "v3";
const CACHE_NAME = "suessigkeiten-automat-" + VERSION;

// Alle Dateien, die offline verfügbar sein müssen.
const DATEIEN = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/app.js",
  "./js/db.js",
  "./js/pin.js",
  "./js/pin-ui.js",
  "./lib/dexie.min.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

// Beim Installieren: alle Dateien in den Speicher legen.
self.addEventListener("install", (ereignis) => {
  ereignis.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(DATEIEN))
  );
  self.skipWaiting();
});

// Beim Aktivieren: alte Versionen aufräumen.
self.addEventListener("activate", (ereignis) => {
  ereignis.waitUntil(
    caches.keys().then((namen) =>
      Promise.all(
        namen
          .filter((name) => name.startsWith("suessigkeiten-automat-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});

// Bei jeder Anfrage: erst im Speicher nachsehen, sonst aus dem Netz holen.
self.addEventListener("fetch", (ereignis) => {
  if (ereignis.request.method !== "GET") return;
  ereignis.respondWith(
    caches.match(ereignis.request).then((treffer) => treffer || fetch(ereignis.request))
  );
});
