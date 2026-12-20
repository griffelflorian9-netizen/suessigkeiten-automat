// Startpunkt der App.

function heuteAlsText() {
  // Datumsformat TT.MM.JJJJ
  const jetzt = new Date();
  const tag = String(jetzt.getDate()).padStart(2, "0");
  const monat = String(jetzt.getMonth() + 1).padStart(2, "0");
  const jahr = jetzt.getFullYear();
  return tag + "." + monat + "." + jahr;
}

document.getElementById("datum-anzeige").textContent = "Heute ist der " + heuteAlsText() + ".";
document.getElementById("js-status").textContent = "JavaScript funktioniert. ✅";

// Service Worker anmelden (macht die App offlinefähig).
const offlineAnzeige = document.getElementById("offline-status");

if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("service-worker.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      offlineAnzeige.textContent = "Offline-Modus ist bereit. ✅";
    })
    .catch((fehler) => {
      offlineAnzeige.textContent = "Offline-Modus fehlgeschlagen: " + fehler.message;
    });
} else {
  offlineAnzeige.textContent = "Dieser Browser unterstützt keinen Offline-Modus.";
}
