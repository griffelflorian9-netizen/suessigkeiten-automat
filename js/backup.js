// Backup: Alle Daten als eine JSON-Datei exportieren (mit Fotos).
// Auf Android über das Teilen-Menü (z. B. in Google Drive speichern), am PC als Download.
// Der Import kommt in Schritt 24.

const BACKUP_KENNUNG = "suessigkeiten-automat-backup";
const BACKUP_VERSION = 1;

// Alle Tabellen, die ins Backup gehören (Reihenfolge = Reihenfolge in der Datei).
const BACKUP_TABELLEN = [
  "produkte",
  "preishistorie",
  "faecher",
  "fachbelegungen",
  "besuche",
  "besuchszeilen",
  "wareneingaenge",
  "schwund",
  "aenderungsprotokoll",
  "einstellungen"
];

// Dateiname, z. B. "suessigkeiten-automat-backup-2026-12-21_1430.json" (Datum und Uhrzeit in Ortszeit).
function backupDateiname(zeitpunkt) {
  const d = zeitpunkt instanceof Date ? zeitpunkt : new Date(zeitpunkt);
  const datum = isNaN(d.getTime()) ? new Date() : d;
  const zwei = (n) => String(n).padStart(2, "0");
  return "suessigkeiten-automat-backup-" + datumAlsIso(datum) + "_" +
    zwei(datum.getHours()) + zwei(datum.getMinutes()) + ".json";
}

// Baut das Backup-Objekt aus den Tabellen-Daten.
// tabellen: { produkte: [...], preishistorie: [...], ... } (Fotos sind schon als Text umgewandelt).
function backupDatenBauen(tabellen, zeitpunkt, appVersion) {
  const quelle = tabellen || {};
  const tabellenKopie = {};
  BACKUP_TABELLEN.forEach((name) => {
    tabellenKopie[name] = Array.isArray(quelle[name]) ? quelle[name] : [];
  });
  return {
    kennung: BACKUP_KENNUNG,
    version: BACKUP_VERSION,
    app_version: appVersion || "",
    erstellt_am: zeitpunkt,
    tabellen: tabellenKopie
  };
}

// Wandelt ein Foto (Blob) in Text um: { typ: "image/jpeg", daten: "<Base64>" }.
function backupBlobAlsText(blob) {
  return new Promise((fertig, schiefgegangen) => {
    const leser = new FileReader();
    leser.onload = () => {
      const text = String(leser.result);
      const stelle = text.indexOf(",");
      if (stelle < 0) {
        schiefgegangen(new Error("Das Foto konnte nicht gelesen werden."));
        return;
      }
      const kopf = text.slice(0, stelle);
      const typ = kopf.slice(5, kopf.indexOf(";"));
      fertig({ typ: typ || blob.type || "image/jpeg", daten: text.slice(stelle + 1) });
    };
    leser.onerror = () => schiefgegangen(new Error("Das Foto konnte nicht gelesen werden."));
    leser.readAsDataURL(blob);
  });
}

// Liest alle Tabellen und erzeugt das Backup (Dateiname und Text der JSON-Datei).
async function backupErstellen(zeitpunkt) {
  const jetzt = zeitpunkt || jetztAlsIso();
  const tabellen = {};
  for (const name of BACKUP_TABELLEN) {
    const zeilen = await db[name].toArray();
    if (name === "produkte") {
      for (const zeile of zeilen) {
        if (zeile.foto && typeof zeile.foto !== "string") {
          zeile.foto = await backupBlobAlsText(zeile.foto);
        }
      }
    }
    tabellen[name] = zeilen;
  }
  const daten = backupDatenBauen(tabellen, jetzt, typeof APP_VERSION !== "undefined" ? APP_VERSION : "");
  return {
    dateiname: backupDateiname(jetzt),
    text: JSON.stringify(daten, null, 2),
    daten: daten
  };
}

// Kann das Backup auf diesem Gerät über das Teilen-Menü weitergegeben werden?
// Nur auf Android (Handy/Tablet), nicht am PC.
function backupTeilenMoeglich(datei, nav) {
  const n = nav || (typeof navigator !== "undefined" ? navigator : null);
  if (!n || !/Android/i.test(n.userAgent || "")) return false;
  if (typeof n.share !== "function" || typeof n.canShare !== "function") return false;
  try {
    return n.canShare({ files: [datei] }) === true;
  } catch (fehler) {
    return false;
  }
}

// Lädt die Backup-Datei als Download herunter (PC).
function backupHerunterladen(dateiname, text) {
  const blob = new Blob([text], { type: "application/json" });
  const adresse = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = adresse;
  link.download = dateiname;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(adresse), 10000);
}

// Speichert das Backup: auf Android über das Teilen-Menü, sonst als Download.
// Ergebnis: "geteilt", "heruntergeladen" oder "abgebrochen" (Nutzer hat das Teilen-Menü geschlossen).
async function backupSpeichern(dateiname, text) {
  let datei = null;
  if (typeof File === "function") {
    datei = new File([text], dateiname, { type: "application/json" });
  }
  if (datei && backupTeilenMoeglich(datei)) {
    try {
      await navigator.share({
        files: [datei],
        title: "Backup Süßigkeiten-Automat",
        text: "Backup der Süßigkeiten-Automat-App"
      });
      return "geteilt";
    } catch (fehler) {
      if (fehler && fehler.name === "AbortError") return "abgebrochen";
      // Teilen hat nicht geklappt (z. B. nicht erlaubt): als Download versuchen.
    }
  }
  backupHerunterladen(dateiname, text);
  return "heruntergeladen";
}
