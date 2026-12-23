// Hilfsfunktionen für Lagerbestand und gleitenden Einkaufspreis.
//
// Es gibt keinen Bildschirm „Lager und Wareneingang“ mehr. Die Funktionen hier werden nur noch
// intern benutzt: beim Abschließen eines Besuchs (Einkaufspreis für die Auswertung) und in den
// Auswertungen. Alte Wareneingänge in der Datenbank bleiben dabei erhalten.

// Lädt alles, was man für Lagerbestand und Einkaufspreis braucht.
// Ergebnis: { aktiv, zugaenge: { produktId: [{ tag, menge, preis }] }, abgaenge: { produktId: [{ tag, menge }] } }
// "aktiv" sagt, ob die Lagerprüfung beim Auffüllen eingeschaltet ist (alte Einstellung, immer true).
async function lagerDatenLaden() {
  const eingaenge = await db.wareneingaenge.toArray();
  const besuche = await db.besuche.where("status").equals("abgeschlossen").toArray();
  const zeilen = await db.besuchszeilen.toArray();
  const schwund = await db.schwund.toArray();
  const aktivWert = await einstellungLesen("lager_pruefung_aktiv");

  const zugaenge = {};
  const abgaenge = {};
  const hinzu = (karte, produktId, eintrag) => {
    if (!karte[produktId]) karte[produktId] = [];
    karte[produktId].push(eintrag);
  };

  eingaenge.forEach((e) => {
    hinzu(zugaenge, e.produkt_id, { tag: e.datum, menge: e.menge, preis: e.einkaufspreis_pro_stueck });
  });

  // Auffüllen aus dem Lager zählt erst, wenn der Besuch gespeichert (abgeschlossen) ist.
  const tagVonBesuch = {};
  besuche.forEach((b) => { tagVonBesuch[b.id] = datumAlsIso(new Date(b.datum_zeit)); });
  zeilen.forEach((z) => {
    if (tagVonBesuch[z.besuch_id] !== undefined && z.auffuellmenge > 0) {
      hinzu(abgaenge, z.produkt_id, { tag: tagVonBesuch[z.besuch_id], menge: z.auffuellmenge });
    }
  });

  // Schwund im Lager (nicht Schwund im Automaten)
  schwund.filter((s) => s.ort === "Lager").forEach((s) => {
    hinzu(abgaenge, s.produkt_id, { tag: s.datum, menge: s.menge });
  });

  return { aktiv: aktivWert !== false, zugaenge: zugaenge, abgaenge: abgaenge };
}

function lagerBestandVon(daten, produktId) {
  return lagerbestandBerechnen(daten.zugaenge[produktId] || [], daten.abgaenge[produktId] || []);
}

// Gleitender Einkaufspreis eines Produkts am Ende eines Tages (null, wenn es noch keinen Wareneingang gab).
function lagerPreisAmTag(daten, produktId, tag) {
  return einkaufspreisGleitend(daten.zugaenge[produktId] || [], daten.abgaenge[produktId] || [], tag);
}
