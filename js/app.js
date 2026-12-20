// Startpunkt der App.

function heuteAlsText() {
  // Datumsformat TT.MM.JJJJ
  const jetzt = new Date();
  const tag = String(jetzt.getDate()).padStart(2, "0");
  const monat = String(jetzt.getMonth() + 1).padStart(2, "0");
  const jahr = jetzt.getFullYear();
  return tag + "." + monat + "." + jahr;
}

// Muss mit VERSION in service-worker.js übereinstimmen.
const APP_VERSION = "v4";
document.getElementById("version-anzeige").textContent = "App-Version: " + APP_VERSION;

document.getElementById("datum-anzeige").textContent = "Heute ist der " + heuteAlsText() + ".";
document.getElementById("js-status").textContent = "JavaScript funktioniert. ✅";

// ---------- Offline-Modus (Service Worker) ----------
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

// ---------- Knöpfe ----------
document.getElementById("knopf-sperren").addEventListener("click", () => appSperrenJetzt());
document.getElementById("knopf-pin-aendern").addEventListener("click", () => pinAendernStarten());
document.addEventListener("pin-gespeichert", () => {
  alert("Die PIN wurde gespeichert.");
});

// ---------- Datenbank und Speicher ----------
const dbAnzeige = document.getElementById("db-status");
const speicherAnzeige = document.getElementById("speicher-status");

async function datenbankPruefen() {
  const anzahlFaecher = await db.faecher.count();
  const testOk = await datenbankSelbsttest();
  if (testOk) {
    dbAnzeige.textContent = "Datenbank ist bereit: " + anzahlFaecher + " Fächer angelegt, Schreibtest bestanden. ✅";
  } else {
    dbAnzeige.textContent = "Datenbank: Schreibtest fehlgeschlagen. ❌";
  }
}

async function speicherPruefen() {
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

// ---------- Start ----------
async function appStarten() {
  try {
    await dbStarten();
  } catch (fehler) {
    dbAnzeige.textContent = "Datenbank-Fehler: " + fehler.message + " ❌";
    sperreFehlerAnzeigen("Die Datenbank konnte nicht geöffnet werden: " + fehler.message);
    return;
  }

  await pinUiStarten();

  try {
    await datenbankPruefen();
  } catch (fehler) {
    dbAnzeige.textContent = "Datenbank-Fehler: " + fehler.message + " ❌";
  }
  await speicherPruefen();
}

appStarten();
