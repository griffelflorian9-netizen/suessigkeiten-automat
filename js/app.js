// Startpunkt der App.

// Muss mit VERSION in service-worker.js übereinstimmen.
const APP_VERSION = "v37";

// Ergebnisse der Start-Prüfungen. Sie werden unter "Mehr" > "Einstellungen" angezeigt.
const systemStatus = {
  js: "JavaScript wird geprüft ...",
  offline: "Offline-Modus: wird geprüft ...",
  db: "Datenbank: wird geprüft ...",
  speicher: "Dauerhafter Speicher: wird geprüft ..."
};

function statusSetzen(schluessel, text) {
  systemStatus[schluessel] = text;
  bildschirmAktualisieren("einstellungen");
}

statusSetzen("js", "JavaScript funktioniert. ✅");

// ---------- Offline-Modus (Service Worker) ----------
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("service-worker.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      statusSetzen("offline", "Offline-Modus ist bereit. ✅");
    })
    .catch((fehler) => {
      statusSetzen("offline", "Offline-Modus fehlgeschlagen: " + fehler.message);
    });
} else {
  statusSetzen("offline", "Dieser Browser unterstützt keinen Offline-Modus.");
}

// ---------- Knöpfe ----------
document.getElementById("knopf-sperren").addEventListener("click", () => appSperrenJetzt());
document.addEventListener("pin-gespeichert", () => {
  alert("Die PIN wurde gespeichert.");
});

// ---------- Datenbank und Speicher ----------
async function datenbankPruefen() {
  const anzahlFaecher = await db.faecher.count();
  const testOk = await datenbankSelbsttest();
  if (testOk) {
    statusSetzen("db", "Datenbank ist bereit: " + anzahlFaecher + " Fächer angelegt, Schreibtest bestanden. ✅");
  } else {
    statusSetzen("db", "Datenbank: Schreibtest fehlgeschlagen. ❌");
  }
}

async function speicherPruefen() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      let dauerhaft = await navigator.storage.persisted();
      if (!dauerhaft) {
        dauerhaft = await navigator.storage.persist();
      }
      statusSetzen("speicher", dauerhaft
        ? "Dauerhafter Speicher: ja. ✅"
        : "Dauerhafter Speicher: vom Browser (noch) nicht gewährt. Das ist bei neuen Seiten normal. Mach regelmäßig ein Backup.");
    } else {
      statusSetzen("speicher", "Dauerhafter Speicher: wird von diesem Browser nicht unterstützt. Mach regelmäßig ein Backup.");
    }
  } catch (fehler) {
    statusSetzen("speicher", "Dauerhafter Speicher: Prüfung fehlgeschlagen (" + fehler.message + ").");
  }
}

// ---------- Start ----------
async function appStarten() {
  try {
    await dbStarten();
  } catch (fehler) {
    statusSetzen("db", "Datenbank-Fehler: " + fehler.message + " ❌");
    sperreFehlerAnzeigen("Die Datenbank konnte nicht geöffnet werden: " + fehler.message);
    return;
  }

  // Dunkelmodus laden, bevor der erste Bildschirm gezeichnet wird.
  await dunkelmodusLaden();

  routerStarten();
  await pinUiStarten();

  try {
    await datenbankPruefen();
  } catch (fehler) {
    statusSetzen("db", "Datenbank-Fehler: " + fehler.message + " ❌");
  }
  await speicherPruefen();
}

appStarten();
