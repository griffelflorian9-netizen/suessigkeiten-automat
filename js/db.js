// Datenbank der App (läuft lokal im Browser, mit IndexedDB und der Hilfsbibliothek Dexie).
// Alle Daten bleiben auf dem Gerät.

const db = new Dexie("SuessigkeitenAutomat");

// Tabellen. Hinter dem Namen stehen die Felder, nach denen man schnell suchen kann.
// "++id" bedeutet: Die Nummer (id) wird automatisch vergeben.
db.version(1).stores({
  produkte: "++id, name, aktiv",
  preishistorie: "++id, produkt_id, art, gueltig_ab",
  faecher: "++id, &nummer, produkt_id",
  fachbelegungen: "++id, fach_id, produkt_id, von_datum",
  besuche: "++id, datum_zeit, status, vorgaenger_besuch_id",
  besuchszeilen: "++id, besuch_id, fach_id, produkt_id",
  wareneingaenge: "++id, datum, produkt_id",
  schwund: "++id, datum, produkt_id, besuch_id",
  aenderungsprotokoll: "++id, zeitpunkt, objekt_typ, objekt_id",
  einstellungen: "schluessel"
});
// Hinweis: Die "Lagerbewegung" aus der Spezifikation wird nicht gespeichert,
// sondern später aus Wareneingang, Auffüllung und Schwund berechnet.

// Zeitpunkt als Text, z. B. "2026-12-20T14:30:00.000Z"
function jetztAlsIso() {
  return new Date().toISOString();
}

// Jeder Datensatz bekommt automatisch angelegt_am und geaendert_am.
db.tables.forEach((tabelle) => {
  tabelle.hook("creating", function (primKey, obj) {
    const jetzt = jetztAlsIso();
    if (!obj.angelegt_am) obj.angelegt_am = jetzt;
    obj.geaendert_am = jetzt;
  });
  tabelle.hook("updating", function () {
    return { geaendert_am: jetztAlsIso() };
  });
});

// Standard-Einstellungen (werden nur beim allerersten Start angelegt).
const STANDARD_EINSTELLUNGEN = {
  pin_hash: null,
  backup_erinnerung_besuche: 3,
  backup_erinnerung_tage: 30,
  letztes_backup_datum: null,
  abc_grenzen: [80, 95],
  sicherheitsfaktor: 1.2,
  zielreichweite_tage: 14,
  kassentoleranz_prozent: 5,
  kassentoleranz_euro: 2,
  pin_fehlversuche: 0,
  pin_sperre_bis: 0,
  pin_sperrrunden: 0
};

// Beim Start: Datenbank öffnen, 10 Fächer und Standard-Einstellungen anlegen, falls noch nicht da.
async function dbStarten() {
  await db.open();

  // 10 Fächer anlegen
  const anzahlFaecher = await db.faecher.count();
  if (anzahlFaecher === 0) {
    const faecher = [];
    for (let nummer = 1; nummer <= 10; nummer++) {
      faecher.push({ nummer: nummer, kapazitaet: 10, produkt_id: null, bestand_aktuell: 0 });
    }
    await db.faecher.bulkAdd(faecher);
  }

  // Einstellungen anlegen (nur fehlende)
  for (const schluessel of Object.keys(STANDARD_EINSTELLUNGEN)) {
    const vorhanden = await db.einstellungen.get(schluessel);
    if (!vorhanden) {
      await db.einstellungen.add({ schluessel: schluessel, wert: STANDARD_EINSTELLUNGEN[schluessel] });
    }
  }
}

// Einstellung lesen und schreiben
async function einstellungLesen(schluessel) {
  const zeile = await db.einstellungen.get(schluessel);
  return zeile ? zeile.wert : STANDARD_EINSTELLUNGEN[schluessel];
}

async function einstellungSchreiben(schluessel, wert) {
  await db.einstellungen.put({ schluessel: schluessel, wert: wert });
}

// Kurzer Selbsttest: schreibt einen Testeintrag, liest ihn und löscht ihn wieder.
async function datenbankSelbsttest() {
  const id = await db.produkte.add({ name: "__TEST__", aktiv: false });
  const gelesen = await db.produkte.get(id);
  await db.produkte.delete(id);
  const nochDa = await db.produkte.get(id);
  return gelesen && gelesen.name === "__TEST__" && gelesen.angelegt_am && !nochDa;
}
