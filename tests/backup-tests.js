// Testfälle für js/backup.js: Dateiname, Aufbau der Backup-Datei, Teilen-Menü und Import-Prüfung.
// Die Tests prüfen nur die reinen Hilfsfunktionen, ohne Datenbank und ohne Browser.

const BACKUP_TESTS = [
  { name: "Backup-Dateiname: 21.12.2026, 14:05 → suessigkeiten-automat-backup-2026-12-21_1405.json", lauf() {
    gleich(backupDateiname(new Date(2026, 11, 21, 14, 5)), "suessigkeiten-automat-backup-2026-12-21_1405.json");
  } },
  { name: "Backup-Dateiname: einstellige Werte werden ergänzt (03.01.2027, 09:07)", lauf() {
    gleich(backupDateiname(new Date(2027, 0, 3, 9, 7)), "suessigkeiten-automat-backup-2027-01-03_0907.json");
  } },
  { name: "Backup-Dateiname aus Zeitpunkt-Text ergibt ein gültiges Muster", lauf() {
    const name = backupDateiname("2026-12-21T14:05:00.000Z");
    if (!/^suessigkeiten-automat-backup-\d{4}-\d{2}-\d{2}_\d{4}\.json$/.test(name)) {
      throw new Error("Unerwarteter Dateiname: " + name);
    }
  } },
  { name: "Backup-Aufbau: Kennung, Version, App-Version, Zeitpunkt und alle 10 Tabellen", lauf() {
    const daten = backupDatenBauen(
      { produkte: [{ id: 1, name: "Bonbons" }], besuche: [{ id: 7 }] },
      "2026-12-21T14:05:00.000Z", "v22");
    gleich(daten.kennung, "suessigkeiten-automat-backup");
    gleich(daten.version, 1);
    gleich(daten.app_version, "v22");
    gleich(daten.erstellt_am, "2026-12-21T14:05:00.000Z");
    gleich(Object.keys(daten.tabellen), BACKUP_TABELLEN);
    gleich(BACKUP_TABELLEN.length, 10);
    gleich(daten.tabellen.produkte, [{ id: 1, name: "Bonbons" }]);
    gleich(daten.tabellen.besuche, [{ id: 7 }]);
    gleich(daten.tabellen.einstellungen, []);
  } },
  { name: "Backup-Aufbau: fehlende Tabellen werden als leere Listen gespeichert, auch ohne Angaben", lauf() {
    const daten = backupDatenBauen(null, "2026-12-21T14:05:00.000Z");
    BACKUP_TABELLEN.forEach((name) => gleich(daten.tabellen[name], []));
    gleich(daten.app_version, "");
  } },
  { name: "Teilen-Menü: nur auf Android und nur wenn Dateien geteilt werden können", lauf() {
    const datei = { name: "backup.json" };
    const android = { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/131", share: () => {}, canShare: () => true };
    const androidOhne = { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/131", share: () => {}, canShare: () => false };
    const windows = { userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/131", share: () => {}, canShare: () => true };
    const alt = { userAgent: "Mozilla/5.0 (Linux; Android 9) Chrome/70", share: () => {} };
    const kaputt = { userAgent: "Android", share: () => {}, canShare: () => { throw new Error("nein"); } };
    gleich(backupTeilenMoeglich(datei, android), true);
    gleich(backupTeilenMoeglich(datei, androidOhne), false);
    gleich(backupTeilenMoeglich(datei, windows), false);
    gleich(backupTeilenMoeglich(datei, alt), false);
    gleich(backupTeilenMoeglich(datei, kaputt), false);
    gleich(backupTeilenMoeglich(datei, null), false);
  } },

  // ----- Import (Schritt 24) -----
  { name: "Backup-Text lesen: gültige Datei wird gelesen und alle Tabellen sind da", lauf() {
    const original = backupDatenBauen({ produkte: [{ id: 1, name: "Bonbons" }], besuche: [{ id: 2 }] }, "2026-12-21T14:05:00.000Z", "v23");
    const gelesen = backupTextLesen(JSON.stringify(original));
    gleich(gelesen.kennung, "suessigkeiten-automat-backup");
    gleich(gelesen.version, 1);
    gleich(gelesen.tabellen.produkte, [{ id: 1, name: "Bonbons" }]);
    gleich(gelesen.tabellen.besuche, [{ id: 2 }]);
    BACKUP_TABELLEN.forEach((name) => gleich(Array.isArray(gelesen.tabellen[name]), true));
  } },
  { name: "Backup-Text lesen: kaputte Datei, kein JSON, leere Datei → Fehler", lauf() {
    wirft(() => backupTextLesen("kein json"), "kein gültiges Backup");
    wirft(() => backupTextLesen(""), "kein gültiges Backup");
    wirft(() => backupTextLesen("[]"), "kein gültiges Backup");
    wirft(() => backupTextLesen("null"), "kein gültiges Backup");
  } },
  { name: "Backup-Text lesen: falsche Kennung → Fehler (fremde Datei)", lauf() {
    const fremd = backupDatenBauen({}, "2026-12-21T14:05:00.000Z", "v23");
    fremd.kennung = "etwas-anderes";
    wirft(() => backupTextLesen(JSON.stringify(fremd)), "keine Backup-Datei");
  } },
  { name: "Backup-Text lesen: neuere Version oder unbekannte Version → Fehler", lauf() {
    const neuer = backupDatenBauen({}, "2026-12-21T14:05:00.000Z", "v99");
    neuer.version = 2;
    wirft(() => backupTextLesen(JSON.stringify(neuer)), "neueren App-Version");
    const ohne = backupDatenBauen({}, "2026-12-21T14:05:00.000Z", "v23");
    ohne.version = 0;
    wirft(() => backupTextLesen(JSON.stringify(ohne)), "unbekannte Version");
    delete ohne.version;
    wirft(() => backupTextLesen(JSON.stringify(ohne)), "unbekannte Version");
  } },
  { name: "Backup-Text lesen: fehlende Tabelle → Fehler mit Tabellenname", lauf() {
    const daten = backupDatenBauen({}, "2026-12-21T14:05:00.000Z", "v23");
    delete daten.tabellen.schwund;
    wirft(() => backupTextLesen(JSON.stringify(daten)), "schwund");
    const ohne = backupDatenBauen({}, "2026-12-21T14:05:00.000Z", "v23");
    delete ohne.tabellen;
    wirft(() => backupTextLesen(JSON.stringify(ohne)), "unvollständig");
  } },
  { name: "Backup-Datensätze zählen: 2 Produkte + 1 Besuch + 10 Fächer = 13", lauf() {
    const daten = backupDatenBauen({
      produkte: [{ id: 1 }, { id: 2 }],
      besuche: [{ id: 1 }],
      faecher: [{}, {}, {}, {}, {}, {}, {}, {}, {}, {}]
    }, "2026-12-21T14:05:00.000Z", "v23");
    gleich(backupDatensaetzeZaehlen(daten), 13);
    gleich(backupDatensaetzeZaehlen(backupDatenBauen(null, "2026-12-21T14:05:00.000Z")), 0);
  } },
  { name: "Foto aus Backup-Text: Base64 wird wieder ein Bild (Größe und Typ)", lauf() {
    const blob = backupTextAlsBlob({ typ: "image/jpeg", daten: btoa("Hallo") });
    gleich(blob.size, 5);
    gleich(blob.type, "image/jpeg");
    const ohneTyp = backupTextAlsBlob({ daten: btoa("AB") });
    gleich(ohneTyp.size, 2);
    gleich(ohneTyp.type, "image/jpeg");
  } },
  { name: "Foto aus Backup-Text: beschädigte Base64 oder fehlende Daten → Fehler", lauf() {
    wirft(() => backupTextAlsBlob({ typ: "image/jpeg", daten: "!!!kein base64!!!" }), "Foto");
    wirft(() => backupTextAlsBlob({ typ: "image/jpeg" }), "Foto");
    wirft(() => backupTextAlsBlob(null), "Foto");
  } },

  // ----- Backup-Erinnerung (Schritt 26) -----
  { name: "Backup-Erinnerung: letztes Backup vor 10 Tagen, 2 Besuche seitdem → nicht fällig", lauf() {
    const besuche = [
      { id: 1, status: "abgeschlossen", datum_zeit: "2026-12-15T12:00:00.000Z" },
      { id: 2, status: "abgeschlossen", datum_zeit: "2026-12-16T12:00:00.000Z" }
    ];
    const info = backupErinnerungPruefen(besuche, "2026-12-11T12:00:00.000Z", "2026-12-21", 30, 3);
    gleich(info.faellig, false);
    gleich(info.hatteBackup, true);
    gleich(info.tageSeit, 10);
    gleich(info.besucheSeit, 2);
    gleich(info.tageGrenze, 30);
    gleich(info.besucheGrenze, 3);
  } },
  { name: "Backup-Erinnerung: älter als 30 Tage → fällig; genau 30 Tage → noch nicht", lauf() {
    const alt = backupErinnerungPruefen([], "2026-11-20T12:00:00.000Z", "2026-12-21", 30, 3);
    gleich(alt.faellig, true);
    gleich(alt.tageSeit, 31);
    const genau = backupErinnerungPruefen([], "2026-11-21T12:00:00.000Z", "2026-12-21", 30, 3);
    gleich(genau.tageSeit, 30);
    gleich(genau.faellig, false);
  } },
  { name: "Backup-Erinnerung: 3 Besuche seit dem letzten Backup → fällig; Entwurf und storniert zählen nicht", lauf() {
    const besuche = [
      { id: 1, status: "abgeschlossen", datum_zeit: "2026-12-15T12:00:00.000Z" },
      { id: 2, status: "abgeschlossen", datum_zeit: "2026-12-19T12:00:00.000Z" },
      { id: 3, status: "abgeschlossen", datum_zeit: "2026-12-20T12:00:00.000Z" },
      { id: 4, status: "storniert", datum_zeit: "2026-12-20T13:00:00.000Z" },
      { id: 5, status: "Entwurf", datum_zeit: "2026-12-21T12:00:00.000Z" },
      { id: 6, status: "abgeschlossen", datum_zeit: "2026-12-21T11:00:00.000Z" }
    ];
    const zwei = backupErinnerungPruefen(besuche.slice(0, 3), "2026-12-18T12:00:00.000Z", "2026-12-21", 30, 3);
    gleich(zwei.faellig, false);
    gleich(zwei.besucheSeit, 2);        // 19.12. und 20.12.
    const drei = backupErinnerungPruefen(besuche, "2026-12-18T12:00:00.000Z", "2026-12-21", 30, 3);
    gleich(drei.faellig, true);
    gleich(drei.tageSeit, 3);
    gleich(drei.besucheSeit, 3);        // 19.12., 20.12. und 21.12. abgeschlossen; storniert und Entwurf zählen nicht
  } },
  { name: "Backup-Erinnerung ohne Backup: 2 Besuche → nicht fällig, 3 Besuche → fällig, erster Besuch älter als 30 Tage → fällig", lauf() {
    const zwei = [
      { id: 1, status: "abgeschlossen", datum_zeit: "2026-12-15T12:00:00.000Z" },
      { id: 2, status: "abgeschlossen", datum_zeit: "2026-12-20T12:00:00.000Z" }
    ];
    const info = backupErinnerungPruefen(zwei, null, "2026-12-21", 30, 3);
    gleich(info.faellig, false);
    gleich(info.hatteBackup, false);
    gleich(info.besucheSeit, 2);
    gleich(info.tageSeit, 6);
    const drei = backupErinnerungPruefen(zwei.concat([{ id: 3, status: "abgeschlossen", datum_zeit: "2026-12-21T12:00:00.000Z" }]), null, "2026-12-21", 30, 3);
    gleich(drei.faellig, true);
    const alt = backupErinnerungPruefen([{ id: 1, status: "abgeschlossen", datum_zeit: "2026-11-01T12:00:00.000Z" }], null, "2026-12-21", 30, 3);
    gleich(alt.faellig, true);
    gleich(alt.tageSeit, 50);
    const leer = backupErinnerungPruefen([], null, "2026-12-21", 30, 3);
    gleich(leer.faellig, false);
    gleich(leer.tageSeit, null);
    gleich(leer.besucheSeit, 0);
  } },
  { name: "Backup-Erinnerung: ungültige Grenzen fallen auf 30 Tage und 3 Besuche zurück", lauf() {
    const besuche = [
      { id: 1, status: "abgeschlossen", datum_zeit: "2026-12-19T12:00:00.000Z" },
      { id: 2, status: "abgeschlossen", datum_zeit: "2026-12-20T12:00:00.000Z" },
      { id: 3, status: "abgeschlossen", datum_zeit: "2026-12-21T12:00:00.000Z" }
    ];
    const info = backupErinnerungPruefen(besuche, null, "2026-12-21", 0, null);
    gleich(info.tageGrenze, 30);
    gleich(info.besucheGrenze, 3);
    gleich(info.faellig, true);
  } }
];
