// Testfälle für js/backup.js: Dateiname, Aufbau der Backup-Datei und Teilen-Menü.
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
  } }
];
