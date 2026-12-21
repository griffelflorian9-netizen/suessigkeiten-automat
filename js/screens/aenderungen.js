// Änderungsprotokoll: chronologische Liste aller Änderungen (wer, was, wann, alt, neu).
// Die Einträge werden automatisch geschrieben (protokollSchreiben in db.js), wenn sich Daten ändern.

let aenderungenPlatz = null;
let aenderungenZeichenNr = 0;
const AENDERUNGEN_ANZEIGEN = 100;

bildschirmRegistrieren("aenderungen", {
  titel: "Änderungsprotokoll",
  bereich: "mehr",
  zeichnen: function (platz) {
    aenderungenPlatz = platz;
    aenderungenZeigen();
  }
});

// Beschreibt, welches Objekt geändert wurde (z. B. Produkt „Gummibärchen“, Fach 3).
function aenderungObjektText(eintrag, produktNachId, fachNachId, besuchNachId) {
  const id = eintrag.objekt_id;
  if (eintrag.objekt_typ === "Produkt") {
    const produkt = produktNachId[id];
    return "Produkt „" + (produkt ? produkt.name : "#" + id) + "“";
  }
  if (eintrag.objekt_typ === "Fach") {
    const fach = fachNachId[id];
    return fach ? "Fach " + fach.nummer : "Fach #" + id;
  }
  if (eintrag.objekt_typ === "Besuch") {
    const besuch = besuchNachId[id];
    return besuch ? "Besuch vom " + datumZeitAnzeigen(besuch.datum_zeit) : "Besuch #" + id;
  }
  if (eintrag.objekt_typ === "Wareneingang") return "Wareneingang #" + id;
  if (eintrag.objekt_typ === "Schwund") return "Schwund #" + id;
  return (eintrag.objekt_typ || "Eintrag") + " #" + id;
}

function aenderungAktionKlasse(aktion) {
  if (aktion === "neu") return "aenderung-neu";
  if (aktion === "geändert") return "aenderung-geaendert";
  if (aktion === "gelöscht" || aktion === "storniert") return "aenderung-geloescht";
  return "";
}

async function aenderungenZeigen() {
  const platz = aenderungenPlatz;
  const meineNr = ++aenderungenZeichenNr;
  let eintraege;
  let produkte;
  let faecher;
  let besuche;
  try {
    eintraege = await db.aenderungsprotokoll.toArray();
    produkte = await db.produkte.toArray();
    faecher = await db.faecher.toArray();
    besuche = await db.besuche.toArray();
  } catch (fehler) {
    if (meineNr !== aenderungenZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Das Änderungsprotokoll konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== aenderungenZeichenNr || aktuellerBildschirm !== "aenderungen") return;

  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const fachNachId = {};
  faecher.forEach((f) => { fachNachId[f.id] = f; });
  const besuchNachId = {};
  besuche.forEach((b) => { besuchNachId[b.id] = b; });

  eintraege.sort((a, b) => {
    if (a.zeitpunkt !== b.zeitpunkt) return a.zeitpunkt < b.zeitpunkt ? 1 : -1;
    return b.id - a.id;
  });

  platz.textContent = "";
  const kopf = elementBauen("section", "karte");
  kopf.appendChild(elementBauen("h2", "", "Änderungsprotokoll"));
  if (eintraege.length === 0) {
    kopf.appendChild(elementBauen("p", "klein",
      "Noch keine Änderungen erfasst. Sobald du Produkte, Fächer, Wareneingänge, Schwund oder Besuche speicherst, erscheint hier ein Eintrag."));
    platz.appendChild(kopf);
    return;
  }
  kopf.appendChild(elementBauen("p", "klein",
    eintraege.length + (eintraege.length === 1 ? " Änderung" : " Änderungen") + " · neueste zuerst"));
  platz.appendChild(kopf);

  const liste = elementBauen("div", "aenderungs-liste");
  eintraege.slice(0, AENDERUNGEN_ANZEIGEN).forEach((e) => {
    const eintrag = elementBauen("div", "aenderung-eintrag");

    const oben = elementBauen("div", "aenderung-kopf");
    oben.appendChild(elementBauen("span", "", aenderungObjektText(e, produktNachId, fachNachId, besuchNachId)));
    oben.appendChild(elementBauen("span", "badge " + aenderungAktionKlasse(e.aktion), e.aktion || "geändert"));
    eintrag.appendChild(oben);

    eintrag.appendChild(elementBauen("div", "klein",
      datumZeitAnzeigen(e.zeitpunkt) + " · von " + (e.wer || "Admin")));

    if (e.alt_wert !== null && e.alt_wert !== undefined && e.alt_wert !== "") {
      eintrag.appendChild(elementBauen("div", "klein", "Alt: " + e.alt_wert));
    }
    if (e.neu_wert !== null && e.neu_wert !== undefined && e.neu_wert !== "") {
      eintrag.appendChild(elementBauen("div", "klein", "Neu: " + e.neu_wert));
    }
    if (e.begruendung) {
      eintrag.appendChild(elementBauen("div", "klein", "Grund: " + e.begruendung));
    }

    liste.appendChild(eintrag);
  });
  platz.appendChild(liste);

  if (eintraege.length > AENDERUNGEN_ANZEIGEN) {
    platz.appendChild(elementBauen("p", "klein",
      "Angezeigt werden die neuesten " + AENDERUNGEN_ANZEIGEN + " von " + eintraege.length + " Einträgen."));
  }
}
