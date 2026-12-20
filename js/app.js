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

// Datenbank starten und prüfen.
const dbAnzeige = document.getElementById("db-status");
const speicherAnzeige = document.getElementById("speicher-status");

async function datenbankUndSpeicherPruefen() {
  try {
    await dbStarten();
    const anzahlFaecher = await db.faecher.count();
    const testOk = await datenbankSelbsttest();
    if (testOk) {
      dbAnzeige.textContent = "Datenbank ist bereit: " + anzahlFaecher + " Fächer angelegt, Schreibtest bestanden. ✅";
    } else {
      dbAnzeige.textContent = "Datenbank: Schreibtest fehlgeschlagen. ❌";
    }
  } catch (fehler) {
    dbAnzeige.textContent = "Datenbank-Fehler: " + fehler.message + " ❌";
  }

  // Dauerhaften Speicher anfordern, damit der Browser die Daten nicht von selbst löscht.
  try {
    if (navigator.storage && navigator.storage.persist) {
      let dauerhaft = await navigator.storage.persisted();
      if (!dauerhaft) {
        dauerhaft = await navigator.storage.persist();
      }
      speicherAnzeige.textContent = dauerhaft
        ? "Dauerhafter Speicher: ja. ✅"
        : "Dauerhafter Speicher: vom Browser (noch) nicht gewährt. Das ist bei neuen Seiten normal. Mach regelmäßig ein Backup.";
    } else {
      speicherAnzeige.textContent = "Dauerhafter Speicher: wird von diesem Browser nicht unterstützt. Mach regelmäßig ein Backup.";
    }
  } catch (fehler) {
    speicherAnzeige.textContent = "Dauerhafter Speicher: Prüfung fehlgeschlagen (" + fehler.message + ").";
  }
}

datenbankUndSpeicherPruefen();
