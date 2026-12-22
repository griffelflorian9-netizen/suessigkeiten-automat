// Backup: Alle Daten als eine JSON-Datei exportieren (mit Fotos) und wieder importieren.
// Export: Auf Android über das Teilen-Menü (z. B. in Google Drive speichern), am PC als Download.
// Import: überschreibt nach Bestätigung alle Daten auf dem Gerät.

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

// ---------- Backup-Erinnerung (Schritt 26) ----------

// Prüft, ob die Backup-Erinnerung im Cockpit fällig ist.
// Regeln: Das letzte Backup ist älter als tageGrenze Tage ODER es gibt mindestens besucheGrenze
// abgeschlossene Besuche seit dem letzten Backup. Ohne Backup zählen alle abgeschlossenen Besuche;
// die Tage laufen ab dem ersten Besuch. Entwürfe und stornierte Besuche zählen nicht.
// Ergebnis: { faellig, hatteBackup, tageSeit, besucheSeit, tageGrenze, besucheGrenze }.
function backupErinnerungPruefen(besuche, letztesBackupDatum, heuteIso, tageGrenze, besucheGrenze) {
  const tage = typeof tageGrenze === "number" && tageGrenze > 0 ? tageGrenze : 30;
  const anzahl = typeof besucheGrenze === "number" && besucheGrenze > 0 ? besucheGrenze : 3;
  const abgeschlossen = (besuche || []).filter((b) => b && b.status === "abgeschlossen");
  const hatteBackup = !!letztesBackupDatum;

  let tageSeit = null;
  let besucheSeit = 0;
  if (hatteBackup) {
    const backupTag = String(letztesBackupDatum).slice(0, 10);
    try {
      tageSeit = tageZwischen(backupTag, heuteIso);
    } catch (fehler) {
      tageSeit = null;
    }
    besucheSeit = abgeschlossen.filter((b) => String(b.datum_zeit || "") > String(letztesBackupDatum)).length;
  } else {
    besucheSeit = abgeschlossen.length;
    const zeiten = abgeschlossen.map((b) => new Date(b.datum_zeit).getTime()).filter((t) => !isNaN(t));
    if (zeiten.length > 0) {
      const ersterTag = datumAlsIso(new Date(Math.min(...zeiten)));
      try {
        tageSeit = tageZwischen(ersterTag, heuteIso);
      } catch (fehler) {
        tageSeit = null;
      }
    }
  }

  const faellig = (tageSeit !== null && tageSeit > tage) || besucheSeit >= anzahl;
  return {
    faellig: faellig,
    hatteBackup: hatteBackup,
    tageSeit: tageSeit,
    besucheSeit: besucheSeit,
    tageGrenze: tage,
    besucheGrenze: anzahl
  };
}

// ---------- Import (Schritt 24) ----------

// Liest und prüft den Text einer Backup-Datei. Wirft einen Fehler mit deutschem Text, wenn sie nicht passt.
function backupTextLesen(text) {
  let daten;
  try {
    daten = JSON.parse(text);
  } catch (fehler) {
    throw new Error("Die Datei ist kein gültiges Backup (kein JSON).");
  }
  if (!daten || typeof daten !== "object" || Array.isArray(daten)) {
    throw new Error("Die Datei ist kein gültiges Backup.");
  }
  if (daten.kennung !== BACKUP_KENNUNG) {
    throw new Error("Das ist keine Backup-Datei der App Süßigkeiten-Automat.");
  }
  if (typeof daten.version !== "number" || daten.version < 1) {
    throw new Error("Die Backup-Datei hat eine unbekannte Version.");
  }
  if (daten.version > BACKUP_VERSION) {
    throw new Error("Diese Backup-Datei stammt aus einer neueren App-Version und kann nicht importiert werden.");
  }
  if (!daten.tabellen || typeof daten.tabellen !== "object") {
    throw new Error("Die Backup-Datei ist unvollständig.");
  }
  for (const name of BACKUP_TABELLEN) {
    if (!Array.isArray(daten.tabellen[name])) {
      throw new Error("Die Backup-Datei ist unvollständig (Tabelle „" + name + "“ fehlt).");
    }
  }
  return daten;
}

// Zählt alle Datensätze in einem Backup.
function backupDatensaetzeZaehlen(daten) {
  let anzahl = 0;
  BACKUP_TABELLEN.forEach((name) => { anzahl += (daten.tabellen[name] || []).length; });
  return anzahl;
}

// Macht aus { typ, daten } wieder ein Foto (Blob). Wirft einen Fehler, wenn der Text beschädigt ist.
function backupTextAlsBlob(foto) {
  if (!foto || typeof foto.daten !== "string") {
    throw new Error("Ein Foto in der Backup-Datei konnte nicht gelesen werden.");
  }
  let binaer;
  try {
    binaer = atob(foto.daten);
  } catch (fehler) {
    throw new Error("Ein Foto in der Backup-Datei konnte nicht gelesen werden.");
  }
  const bytes = new Uint8Array(binaer.length);
  for (let i = 0; i < binaer.length; i++) bytes[i] = binaer.charCodeAt(i);
  return new Blob([bytes], { type: foto.typ || "image/jpeg" });
}

// Liest eine gewählte Datei als Text.
function backupDateiAlsText(datei) {
  return new Promise((fertig, schiefgegangen) => {
    const leser = new FileReader();
    leser.onload = () => fertig(String(leser.result));
    leser.onerror = () => schiefgegangen(new Error("Die Datei konnte nicht gelesen werden."));
    leser.readAsText(datei);
  });
}

// Überschreibt ALLE Daten mit dem Inhalt der Backup-Datei.
// Prüft zuerst die ganze Datei (auch die Fotos). Bei einem Fehler bleibt nichts gelöscht.
async function backupImportieren(text) {
  const daten = backupTextLesen(text);
  const tabellen = {};
  for (const name of BACKUP_TABELLEN) {
    tabellen[name] = daten.tabellen[name].map((zeile) => Object.assign({}, zeile));
  }
  for (const produkt of tabellen.produkte) {
    if (produkt.foto === undefined || produkt.foto === null) {
      produkt.foto = null;
    } else if (typeof produkt.foto === "object" && typeof produkt.foto.daten === "string") {
      produkt.foto = backupTextAlsBlob(produkt.foto);
    } else {
      throw new Error("Ein Foto in der Backup-Datei konnte nicht gelesen werden.");
    }
  }

  const tabellenObjekte = BACKUP_TABELLEN.map((name) => db[name]);
  await db.transaction("rw", tabellenObjekte, async () => {
    for (const name of BACKUP_TABELLEN) {
      await db[name].clear();
    }
    for (const name of BACKUP_TABELLEN) {
      if (tabellen[name].length > 0) await db[name].bulkPut(tabellen[name]);
    }
  });
  // Fehlende Standard-Einstellungen oder Fächer ergänzen (z. B. bei älteren Backups).
  await dbStarten();
  return { anzahl: backupDatensaetzeZaehlen(daten), erstelltAm: daten.erstellt_am || "" };
}

// Löscht alle Daten und legt die Standard-Daten wieder an (10 Fächer, Standard-Einstellungen, keine PIN).
// Die Sicherheitsabfragen stellt die Oberfläche.
async function backupDatenbankLeeren() {
  const tabellenObjekte = BACKUP_TABELLEN.map((name) => db[name]);
  await db.transaction("rw", tabellenObjekte, async () => {
    for (const name of BACKUP_TABELLEN) {
      await db[name].clear();
    }
  });
  await dbStarten();
}
