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
  pin_sperrrunden: 0,
  lager_pruefung_aktiv: true,
  dunkelmodus: false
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

  // Produkte aus früheren App-Versionen bekommen ihren ersten Preishistorie-Eintrag nachträglich.
  await preishistorieNachziehen();
}

// ---------- Preishistorie ----------
// Jeder Eintrag: produkt_id, art ("Einkauf" oder "Verkauf"), preis, gueltig_ab (Datum "JJJJ-MM-TT").
// Der aktuelle Preis steht zusätzlich im Produkt selbst (einkaufspreis_aktuell, verkaufspreis_aktuell).

// Legt für Produkte ohne Eintrag den ersten Eintrag an (Datum = Tag, an dem das Produkt angelegt wurde).
// Kann gefahrlos mehrfach laufen: Es entsteht nichts doppelt.
async function preishistorieNachziehen() {
  const produkte = await db.produkte.toArray();
  const historie = await db.preishistorie.toArray();
  for (const produkt of produkte) {
    if (produkt.name === "__TEST__") continue;
    const paare = [
      ["Einkauf", produkt.einkaufspreis_aktuell],
      ["Verkauf", produkt.verkaufspreis_aktuell]
    ];
    for (const paar of paare) {
      const art = paar[0];
      const preis = paar[1];
      if (typeof preis !== "number") continue;
      const schonDa = historie.some((h) => h.produkt_id === produkt.id && h.art === art);
      if (!schonDa) {
        const seit = datumAlsIso(new Date(produkt.angelegt_am || Date.now()));
        await db.preishistorie.add({ produkt_id: produkt.id, art: art, preis: preis, gueltig_ab: seit });
      }
    }
  }
}

// Trägt einen neuen Preis ein. Gibt es für diesen Tag schon einen Eintrag (gleiche Art), wird er korrigiert
// statt einen zweiten anzulegen.
async function preisEintragen(produktId, art, preis, gueltigAb) {
  const vorhandene = await db.preishistorie.where("produkt_id").equals(produktId).toArray();
  const gleicherTag = vorhandene.find((e) => e.art === art && e.gueltig_ab === gueltigAb);
  if (gleicherTag) {
    await db.preishistorie.update(gleicherTag.id, { preis: preis });
  } else {
    await db.preishistorie.add({ produkt_id: produktId, art: art, preis: preis, gueltig_ab: gueltigAb });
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

// ---------- Änderungsprotokoll ----------
// Schreibt einen Eintrag ins Änderungsprotokoll (wer, was, wann, alt, neu).
// Wird bei jeder Änderung an Daten aufgerufen.
// objektTyp z. B. "Produkt", "Fach", "Wareneingang", "Schwund", "Besuch".
// aktion: "neu", "geändert", "gelöscht", "storniert".
// altWert / neuWert: Text oder null. begruendung: Text oder "".
// Ein Fehler beim Protokoll soll die eigentliche Änderung nicht verhindern.
async function protokollSchreiben(objektTyp, objektId, aktion, altWert, neuWert, begruendung) {
  try {
    await db.aenderungsprotokoll.add({
      zeitpunkt: jetztAlsIso(),
      wer: "Admin",
      objekt_typ: objektTyp,
      objekt_id: objektId === undefined ? null : objektId,
      aktion: aktion,
      alt_wert: altWert === undefined ? null : altWert,
      neu_wert: neuWert === undefined ? null : neuWert,
      begruendung: begruendung || ""
    });
  } catch (fehler) {
    console.error("Änderungsprotokoll konnte nicht geschrieben werden:", fehler);
  }
}

// Kurzer Selbsttest: schreibt einen Testeintrag, liest ihn und löscht ihn wieder.
async function datenbankSelbsttest() {
  const id = await db.produkte.add({ name: "__TEST__", aktiv: false });
  const gelesen = await db.produkte.get(id);
  await db.produkte.delete(id);
  const nochDa = await db.produkte.get(id);
  return gelesen && gelesen.name === "__TEST__" && gelesen.angelegt_am && !nochDa;
}
