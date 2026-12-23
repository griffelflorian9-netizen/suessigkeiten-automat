// Service Worker: speichert alle App-Dateien auf dem Gerät, damit die App offline läuft.
// WICHTIG: Immer wenn du eine Datei änderst, die Versionsnummer unten um 1 erhöhen
// (und in js/app.js die APP_VERSION gleich mitändern)!
// Sonst zeigt das Handy weiterhin die alte Version.
const VERSION = "v38";
const CACHE_NAME = "suessigkeiten-automat-" + VERSION;

// Alle Dateien, die offline verfügbar sein müssen.
// Die Startseite heißt "./" (nicht "./index.html"), weil der Server index.html automatisch auf "/" umleitet.
const DATEIEN = [
  "./",
  "./css/style.css",
  "./js/app.js",
  "./js/db.js",
  "./js/pin.js",
  "./js/pin-ui.js",
  "./js/router.js",
  "./js/format.js",
  "./js/analytics.js",
  "./js/csv.js",
  "./js/checks.js",
  "./js/foto.js",
  "./js/warnungen.js",
  "./js/backup.js",
  "./js/darstellung.js",
  "./js/screens/cockpit.js",
  "./js/screens/besuch.js",
  "./js/screens/faecher.js",
  "./js/screens/produkte.js",
  "./js/screens/lager.js",
  "./js/screens/protokoll.js",
  "./js/screens/auswertung.js",
  "./js/screens/aenderungen.js",
  "./js/screens/einstellungen.js",
  "./js/screens/mehr.js",
  "./lib/dexie.min.js",
  "./lib/chart.min.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

// Holt eine Datei frisch aus dem Netz. Weitergeleitete Antworten werden "bereinigt",
// denn der Browser verweigert es, eine weitergeleitete Antwort als Seite anzuzeigen.
async function sauberHolen(adresse) {
  const antwort = await fetch(adresse, { cache: "reload" });
  if (!antwort.ok) {
    throw new Error("Konnte " + adresse + " nicht laden (" + antwort.status + ")");
  }
  if (antwort.redirected) {
    const inhalt = await antwort.blob();
    return new Response(inhalt, { status: 200, statusText: "OK", headers: antwort.headers });
  }
  return antwort;
}

// Beim Installieren: alle Dateien in den Speicher legen.
self.addEventListener("install", (ereignis) => {
  ereignis.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(DATEIEN.map(async (adresse) => cache.put(adresse, await sauberHolen(adresse))))
    )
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

  // Aufrufe der Startseite (egal ob "/" oder "/index.html") bekommen immer die gespeicherte Startseite.
  // Andere Seiten (z. B. test.html) werden ganz normal geladen.
  const pfad = new URL(ereignis.request.url).pathname;
  const istStartseite = pfad.endsWith("/") || pfad.endsWith("/index.html");
  if (ereignis.request.mode === "navigate" && istStartseite) {
    ereignis.respondWith(
      caches.match("./").then((treffer) => treffer || fetch(ereignis.request))
    );
    return;
  }

  ereignis.respondWith(
    caches.match(ereignis.request).then((treffer) => treffer || fetch(ereignis.request))
  );
});
