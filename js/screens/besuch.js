// Besuchs-Modus (4 Schritte: Bestand zählen, Kasse leeren, Auffüllen, Abschluss).
//
// Ein Besuch wird zuerst als ENTWURF gespeichert und erst beim Abschluss gültig.
// Jede Eingabe wird sofort in der Datenbank gesichert. Wer die App schließt oder wechselt,
// findet den Entwurf beim nächsten Öffnen von "Besuch" wieder.
// Es gibt immer höchstens einen Entwurf.
//
// Schritt 1: Ist-Bestand pro Fach zählen.
// Schritt 2: Kasse leeren, erwartetes Bargeld gegen gezähltes Bargeld.
// Schritt 3 (dieser Stand): Fächer auffüllen (Plus/Minus, "Auf Maximum", Kapazitätsgrenze).
// Schritt 4 ist noch ein Platzhalter und folgt in Schritt 15. Lagerprüfung und Schwund kommen in den Schritten 16 und 17.

const BESUCH_SCHRITTE = ["Bestand zählen", "Kasse leeren", "Auffüllen", "Abschluss"];
const BESUCH_PLATZHALTER = {
  4: "Hier siehst du später die Zusammenfassung und speicherst den Besuch. Das wird in Schritt 15 gebaut."
};

let besuchPlatz = null;
let besuchZeichenNr = 0;

// Eingaben werden nacheinander in die Datenbank geschrieben. Wer den Schritt wechselt, wartet auf das Ende.
let besuchSpeicherKette = Promise.resolve();

bildschirmRegistrieren("besuch", {
  titel: "Besuch",
  bereich: "besuch",
  zeichnen: function (platz) {
    besuchPlatz = platz;
    besuchZeigen();
  }
});

// Gibt es einen unfertigen Besuch? (Auch von anderen Bildschirmen benutzt.)
async function besuchEntwurfLaden() {
  const entwuerfe = await db.besuche.where("status").equals("Entwurf").toArray();
  if (entwuerfe.length === 0) return null;
  entwuerfe.sort((a, b) => b.id - a.id);
  return entwuerfe[0];
}

async function besuchZeigen() {
  const platz = besuchPlatz;
  const meineNr = ++besuchZeichenNr;
  let entwurf;
  try {
    entwurf = await besuchEntwurfLaden();
  } catch (fehler) {
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Der Besuch konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
  if (entwurf) {
    besuchSchrittZeigen(entwurf.id);
  } else {
    besuchStartZeigen("");
  }
}

// ---------- Startseite (noch kein Entwurf) ----------
async function besuchStartZeigen(meldung) {
  const platz = besuchPlatz;
  const meineNr = ++besuchZeichenNr;
  let faecher;
  let besuche;
  try {
    faecher = await db.faecher.toArray();
    besuche = await db.besuche.toArray();
  } catch (fehler) {
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Der Besuch konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;

  faecher.sort((a, b) => a.nummer - b.nummer);
  const belegt = faecher.filter((f) => f.produkt_id !== null);
  const leere = faecher.filter((f) => f.produkt_id === null);
  const letzter = besuche
    .filter((b) => b.status === "abgeschlossen")
    .sort((a, b) => (a.datum_zeit < b.datum_zeit ? 1 : -1))[0];

  fotoAdressenAlleFreigeben();
  platz.textContent = "";
  if (meldung) {
    const ok = elementBauen("p", "meldung-ok", meldung);
    ok.setAttribute("role", "status");
    platz.appendChild(ok);
  }

  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Neuer Besuch"));

  if (belegt.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis",
      "Noch kein Fach hat ein Produkt. Weise zuerst unter „Fächer“ den Fächern ihre Produkte zu."));
    const link = elementBauen("a", "knopf knopf-gross", "Zu den Fächern");
    link.href = "#faecher";
    karte.appendChild(link);
    platz.appendChild(karte);
    return;
  }

  if (letzter) {
    const tage = tageZwischen(datumAlsIso(new Date(letzter.datum_zeit)), heuteAlsIso());
    const vor = tage === 0 ? "heute" : tage === 1 ? "vor 1 Tag" : "vor " + tage + " Tagen";
    karte.appendChild(elementBauen("p", "", "Letzter Besuch: " + datumZeitAnzeigen(letzter.datum_zeit) + " (" + vor + ")"));
  } else {
    karte.appendChild(elementBauen("p", "",
      "Das ist dein erster Besuch. Als erwarteter Bestand gilt, was du bei den Fächern eingetragen hast."));
  }

  let info = belegt.length + " Fächer werden gezählt.";
  if (leere.length > 0) {
    info += " Fach " + leere.map((f) => f.nummer).join(", ") + (leere.length === 1 ? " hat" : " haben") +
      " kein Produkt und wird übersprungen.";
  }
  karte.appendChild(elementBauen("p", "klein", info));

  const fehler = elementBauen("p", "meldung");
  fehler.setAttribute("role", "alert");
  const start = elementBauen("button", "knopf knopf-gross", "Besuch starten");
  start.type = "button";
  start.addEventListener("click", () => besuchStarten(start, fehler));
  karte.appendChild(start);
  karte.appendChild(fehler);
  platz.appendChild(karte);
}

// Legt den Entwurf an: ein Besuch und pro belegtem Fach eine Zeile mit dem erwarteten Bestand.
async function besuchStarten(knopf, fehlerAnzeige) {
  knopf.disabled = true;
  fehlerAnzeige.textContent = "";
  try {
    await db.transaction("rw", db.besuche, db.besuchszeilen, db.faecher, async () => {
      // Doppelt getippt oder schon ein Entwurf da? Dann nichts neu anlegen.
      const vorhandene = await db.besuche.where("status").equals("Entwurf").toArray();
      if (vorhandene.length > 0) return;

      const faecher = (await db.faecher.toArray())
        .filter((f) => f.produkt_id !== null)
        .sort((a, b) => a.nummer - b.nummer);
      if (faecher.length === 0) throw new Error("Kein Fach hat ein Produkt.");

      const letzter = (await db.besuche.where("status").equals("abgeschlossen").toArray())
        .sort((a, b) => (a.datum_zeit < b.datum_zeit ? 1 : -1))[0];

      const besuchId = await db.besuche.add({
        datum_zeit: new Date().toISOString(),
        status: "Entwurf",
        bargeld_entnommen: null,
        bargeld_erwartet: null,
        kassendifferenz: null,
        notiz: "",
        vorgaenger_besuch_id: letzter ? letzter.id : null,
        schritt: 1
      });

      // Erwarteter Bestand = Bestand nach dem letzten Besuch (beim ersten Besuch: der Startbestand des Fachs).
      // Die Preise werden erst beim Abschluss in die Zeilen kopiert (Schritt 15).
      await db.besuchszeilen.bulkAdd(faecher.map((fach) => ({
        besuch_id: besuchId,
        fach_id: fach.id,
        produkt_id: fach.produkt_id,
        bestand_erwartet: fach.bestand_aktuell,
        bestand_ist: null,
        auffuellmenge: 0,
        schwund_menge: 0,
        verkauf_berechnet: null,
        verkaufspreis_zum_besuch: null,
        einkaufspreis_zum_besuch: null
      })));
    });
  } catch (fehler) {
    knopf.disabled = false;
    fehlerAnzeige.textContent = "Der Besuch konnte nicht gestartet werden: " + fehler.message;
    return;
  }
  besuchZeigen();
}

// ---------- Schritte ----------
async function besuchSchrittZeigen(besuchId) {
  const platz = besuchPlatz;
  const meineNr = ++besuchZeichenNr;
  let besuch;
  let zeilen;
  let faecher;
  let produkte;
  try {
    besuch = await db.besuche.get(besuchId);
    zeilen = await db.besuchszeilen.where("besuch_id").equals(besuchId).toArray();
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
  } catch (fehler) {
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Der Besuch konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
  if (!besuch || besuch.status !== "Entwurf") {
    besuchStartZeigen("");
    return;
  }

  const faecherNachId = {};
  faecher.forEach((f) => { faecherNachId[f.id] = f; });
  const produkteNachId = {};
  produkte.forEach((p) => { produkteNachId[p.id] = p; });
  zeilen.sort((a, b) => faecherNachId[a.fach_id].nummer - faecherNachId[b.fach_id].nummer);

  const schritt = Math.min(4, Math.max(1, besuch.schritt || 1));

  // Schritt 2 braucht eine Rechnung (Verkauf, Preise, erwartetes Bargeld).
  let kasse = null;
  if (schritt === 2) {
    try {
      kasse = await besuchKasseBerechnen(besuch, zeilen, faecherNachId, produkteNachId);
    } catch (fehler) {
      if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
      platz.textContent = "";
      platz.appendChild(elementBauen("p", "hinweis", "Die Kasse konnte nicht berechnet werden: " + fehler.message));
      const zurueckKnopf = elementBauen("button", "knopf knopf-hell", "‹ Zurück zu Schritt 1");
      zurueckKnopf.type = "button";
      zurueckKnopf.addEventListener("click", () => besuchSchrittWechseln(besuch.id, 1));
      platz.appendChild(zurueckKnopf);
      return;
    }
    if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
  }

  if (schritt === 3 && zeilen.some((z) => z.bestand_ist === null || z.bestand_ist === undefined)) {
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Es sind noch nicht alle Fächer gezählt. Bitte gehe zurück zu Schritt 1."));
    const zurueckKnopf = elementBauen("button", "knopf knopf-hell", "‹ Zurück zu Schritt 1");
    zurueckKnopf.type = "button";
    zurueckKnopf.addEventListener("click", () => besuchSchrittWechseln(besuch.id, 1));
    platz.appendChild(zurueckKnopf);
    return;
  }

  fotoAdressenAlleFreigeben();
  platz.textContent = "";

  // Fortschrittsanzeige
  const kopf = elementBauen("section", "karte fortschritt");
  const punkte = elementBauen("div", "schrittpunkte");
  BESUCH_SCHRITTE.forEach((name, i) => {
    const nr = i + 1;
    const punkt = elementBauen("span", "schrittpunkt" + (nr < schritt ? " fertig" : "") + (nr === schritt ? " aktuell" : ""), String(nr));
    punkt.setAttribute("aria-hidden", "true");
    punkte.appendChild(punkt);
  });
  kopf.appendChild(punkte);
  kopf.appendChild(elementBauen("h2", "", "Schritt " + schritt + " von 4: " + BESUCH_SCHRITTE[schritt - 1]));
  kopf.appendChild(elementBauen("p", "klein",
    "Besuch vom " + datumZeitAnzeigen(besuch.datum_zeit) + " (Entwurf). Dein Fortschritt wird automatisch gespeichert."));
  platz.appendChild(kopf);

  const weiter = elementBauen("button", "knopf", "Weiter ›");
  weiter.type = "button";
  const zurueck = elementBauen("button", "knopf knopf-hell", "‹ Zurück");
  zurueck.type = "button";

  if (schritt === 1) {
    besuchSchrittEinsBauen(platz, zeilen, faecherNachId, produkteNachId, weiter, faecher);
  } else if (schritt === 2) {
    besuchSchrittZweiBauen(platz, besuch, kasse, weiter);
  } else if (schritt === 3) {
    besuchSchrittDreiBauen(platz, zeilen, faecherNachId, produkteNachId);
  } else {
    const karte = elementBauen("section", "karte");
    karte.appendChild(elementBauen("p", "", BESUCH_PLATZHALTER[schritt]));
    karte.appendChild(elementBauen("p", "klein", "Dieser Schritt ist noch ein Platzhalter."));
    platz.appendChild(karte);
  }

  // Zurück / Weiter
  const reihe = elementBauen("div", "knopfreihe");
  zurueck.hidden = schritt === 1;
  weiter.hidden = schritt === 4;
  reihe.appendChild(zurueck);
  reihe.appendChild(weiter);
  platz.appendChild(reihe);

  zurueck.addEventListener("click", () => besuchSchrittWechseln(besuch.id, schritt - 1));
  weiter.addEventListener("click", () => besuchSchrittWechseln(besuch.id, schritt + 1));

  const verwerfen = elementBauen("button", "link", "Besuch verwerfen");
  verwerfen.type = "button";
  verwerfen.addEventListener("click", () => besuchVerwerfen(besuch.id));
  platz.appendChild(verwerfen);
}

async function besuchSchrittWechseln(besuchId, neuerSchritt) {
  await besuchSpeicherKette;   // erst fertig speichern, dann weiter
  try {
    await db.besuche.update(besuchId, { schritt: neuerSchritt });
  } catch (fehler) {
    alert("Der Schritt konnte nicht gewechselt werden: " + fehler.message);
    return;
  }
  besuchSchrittZeigen(besuchId);
}

async function besuchVerwerfen(besuchId) {
  const sicher = confirm("Diesen Besuch verwerfen?\n\nAlle bisher eingegebenen Zahlen dieses Besuchs gehen verloren.");
  if (!sicher) return;
  try {
    await db.transaction("rw", db.besuche, db.besuchszeilen, async () => {
      await db.besuchszeilen.where("besuch_id").equals(besuchId).delete();
      await db.besuche.delete(besuchId);
    });
  } catch (fehler) {
    alert("Der Besuch konnte nicht verworfen werden: " + fehler.message);
    return;
  }
  besuchStartZeigen("Der Besuch wurde verworfen.");
}

// ---------- Schritt 1: Ist-Bestand zählen ----------
function besuchSchrittEinsBauen(platz, zeilen, faecherNachId, produkteNachId, weiterKnopf, alleFaecher) {
  const fortschritt = elementBauen("p", "zaehl-fortschritt");
  fortschritt.setAttribute("role", "status");
  platz.appendChild(fortschritt);

  const leere = alleFaecher.filter((f) => f.produkt_id === null).sort((a, b) => a.nummer - b.nummer);
  if (leere.length > 0) {
    platz.appendChild(elementBauen("p", "klein",
      "Übersprungen (kein Produkt): Fach " + leere.map((f) => f.nummer).join(", ")));
  }

  const hinweis = elementBauen("p", "klein");
  platz.appendChild(hinweis);

  function fortschrittAktualisieren() {
    const gezaehlt = zeilen.filter((z) => z.bestand_ist !== null).length;
    fortschritt.textContent = gezaehlt + " von " + zeilen.length + " Fächern gezählt";
    const alle = gezaehlt === zeilen.length;
    weiterKnopf.disabled = !alle;
    hinweis.textContent = alle
      ? "Alles gezählt. Du kannst weitermachen."
      : "Tippe bei jedem Fach auf „Stimmt“, wenn der erwartete Bestand passt, oder gib die tatsächliche Zahl ein.";
  }

  zeilen.forEach((zeile) => {
    const fach = faecherNachId[zeile.fach_id];
    const produkt = produkteNachId[zeile.produkt_id];
    platz.appendChild(besuchZaehlkarteBauen(zeile, fach, produkt, fortschrittAktualisieren));
  });
  fortschrittAktualisieren();
}

// Eine Karte pro Fach: erwarteter Bestand, Eingabe, Ergebnis.
function besuchZaehlkarteBauen(zeile, fach, produkt, beiAenderung) {
  const karte = elementBauen("section", "zaehlkarte");

  const kopf = elementBauen("div", "zaehl-kopf");
  kopf.appendChild(fotoBox(produkt ? produkt.foto : null));
  const text = elementBauen("div", "kartentext");
  text.appendChild(elementBauen("div", "klein", "Fach " + fach.nummer));
  text.appendChild(elementBauen("div", "produktname", produkt ? produkt.name : "(unbekanntes Produkt)"));
  text.appendChild(elementBauen("div", "klein", "Erwartet: " + zeile.bestand_erwartet + " Stück · Kapazität " + fach.kapazitaet));
  kopf.appendChild(text);
  karte.appendChild(kopf);

  const koerper = elementBauen("div", "zaehl-koerper");
  karte.appendChild(koerper);

  function ergebnisZeigen() {
    koerper.textContent = "";
    karte.classList.add("fertig");
    koerper.appendChild(elementBauen("p", "zaehl-ergebnis", "✅ Gezählt: " + zeile.bestand_ist + " Stück"));
    const unterschied = zeile.bestand_ist - zeile.bestand_erwartet;
    if (unterschied === 0) {
      koerper.appendChild(elementBauen("p", "klein", "Wie erwartet."));
    } else if (unterschied < 0) {
      koerper.appendChild(elementBauen("p", "klein", (-unterschied) + " Stück weniger als erwartet."));
    } else {
      koerper.appendChild(elementBauen("p", "warnung",
        unterschied + " Stück mehr als erwartet. Bitte prüfe, ob du dich verzählt oder eine Auffüllung vergessen hast."));
    }
    const aendern = elementBauen("button", "knopf knopf-hell knopf-klein", "Ändern");
    aendern.type = "button";
    aendern.addEventListener("click", () => eingabeZeigen(String(zeile.bestand_ist)));
    koerper.appendChild(aendern);
  }

  function eingabeZeigen(startwert) {
    koerper.textContent = "";
    karte.classList.remove("fertig");
    let warnungBestaetigt = false;

    const eingabe = elementBauen("input", "eingabe");
    eingabe.type = "text";
    eingabe.inputMode = "numeric";
    eingabe.autocomplete = "off";
    eingabe.value = startwert;
    koerper.appendChild(feldBauen("Tatsächlich gezählt (Stück)", eingabe));

    const meldung = elementBauen("p", "meldung");
    meldung.setAttribute("role", "alert");
    const warnung = elementBauen("p", "warnung");
    warnung.hidden = true;

    const knopf = elementBauen("button", "knopf", "");
    knopf.type = "button";

    function knopfBeschriften() {
      knopf.textContent = warnungBestaetigt
        ? "Trotzdem übernehmen"
        : eingabe.value.trim() === String(zeile.bestand_erwartet) ? "Stimmt ✓" : "Übernehmen";
    }
    knopfBeschriften();

    eingabe.addEventListener("input", () => {
      warnungBestaetigt = false;
      warnung.hidden = true;
      meldung.textContent = "";
      knopfBeschriften();
    });
    eingabe.addEventListener("keydown", (ereignis) => {
      if (ereignis.key === "Enter") knopf.click();
    });

    knopf.addEventListener("click", async () => {
      meldung.textContent = "";
      const textWert = eingabe.value.trim();
      if (!/^\d+$/.test(textWert)) {
        meldung.textContent = "Bitte gib eine ganze Zahl von 0 bis " + fach.kapazitaet + " ein.";
        return;
      }
      const ist = Number(textWert);
      if (ist > fach.kapazitaet) {
        meldung.textContent = "Das Fach fasst höchstens " + fach.kapazitaet + " Stück.";
        return;
      }
      // Mehr als erwartet = negativer Verkauf: erst warnen, dann ein zweites Mal bestätigen lassen.
      if (verkaufBerechnen(zeile.bestand_erwartet, 0, ist).negativ && !warnungBestaetigt) {
        warnungBestaetigt = true;
        warnung.textContent = "Achtung: Das sind " + (ist - zeile.bestand_erwartet) +
          " Stück mehr als erwartet. Zählfehler oder vergessene Auffüllung? Wenn die Zahl stimmt, tippe auf „Trotzdem übernehmen“.";
        warnung.hidden = false;
        knopfBeschriften();
        return;
      }
      knopf.disabled = true;
      try {
        await db.besuchszeilen.update(zeile.id, { bestand_ist: ist });
        zeile.bestand_ist = ist;
        ergebnisZeigen();
        beiAenderung();
      } catch (fehler) {
        knopf.disabled = false;
        meldung.textContent = "Speichern fehlgeschlagen: " + fehler.message;
      }
    });

    koerper.appendChild(warnung);
    koerper.appendChild(knopf);
    koerper.appendChild(meldung);
  }

  if (zeile.bestand_ist !== null) {
    ergebnisZeigen();
  } else {
    eingabeZeigen(String(zeile.bestand_erwartet));
  }
  return karte;
}

// ---------- Schritt 2: Kasse leeren ----------

// Rechnet für den Entwurf aus: Wie viel wurde pro Fach verkauft, und wie viel Bargeld sollte in der Kasse sein?
// Gerechnet wird mit den Preisen, die an den einzelnen Tagen des Zeitraums galten (auch bei Preiswechsel).
// Zeitraum: seit dem letzten abgeschlossenen Besuch. Beim ersten Besuch (oder wenn ein Fach seitdem ein neues
// Produkt bekam): seit dem Tag, an dem das Fach sein Produkt bekam.
async function besuchKasseBerechnen(besuch, zeilen, faecherNachId, produkteNachId) {
  const dieserTag = datumAlsIso(new Date(besuch.datum_zeit));

  let vorigerTag = null;
  if (besuch.vorgaenger_besuch_id !== null && besuch.vorgaenger_besuch_id !== undefined) {
    const vorgaenger = await db.besuche.get(besuch.vorgaenger_besuch_id);
    if (vorgaenger) vorigerTag = datumAlsIso(new Date(vorgaenger.datum_zeit));
  }

  const alleHistorie = await db.preishistorie.toArray();
  const belegungen = await db.fachbelegungen.toArray();
  const abgeschlossene = await db.besuche.where("status").equals("abgeschlossen").toArray();
  const toleranzProzent = await einstellungLesen("kassentoleranz_prozent");
  const toleranzEuro = await einstellungLesen("kassentoleranz_euro");

  const posten = [];
  const fuerKasse = [];
  for (const zeile of zeilen) {
    const fach = faecherNachId[zeile.fach_id];
    const produkt = produkteNachId[zeile.produkt_id];
    if (zeile.bestand_ist === null || zeile.bestand_ist === undefined) {
      throw new Error("Fach " + fach.nummer + " wurde noch nicht gezählt. Bitte gehe zurück zu Schritt 1.");
    }

    // Ab wann zählt dieses Fach? Der spätere Tag aus "letzter Besuch" und "Fach hat sein Produkt bekommen".
    const offene = belegungen
      .filter((b) => b.fach_id === zeile.fach_id && !b.bis_datum)
      .sort((a, b) => (a.von_datum < b.von_datum ? 1 : -1));
    const belegungAb = offene.length > 0 ? offene[0].von_datum : null;
    let von = vorigerTag;
    if (belegungAb && (von === null || belegungAb > von)) von = belegungAb;
    if (von === null || von > dieserTag) von = dieserTag;

    const schwund = zeile.schwund_menge || 0;
    const rechnung = verkaufBerechnen(zeile.bestand_erwartet, schwund, zeile.bestand_ist);
    const verkauf = Math.max(0, rechnung.verkauf);   // ein negativer Verkauf zählt als 0 (die Warnung kam schon beim Zählen)

    const historie = alleHistorie.filter((h) => h.produkt_id === zeile.produkt_id && h.art === "Verkauf");
    const umsatz = umsatzBerechnen(verkauf, von, dieserTag, historie);
    const preiswechsel = verkauf > 0 && historie.some((h) => h.gueltig_ab > von && h.gueltig_ab <= dieserTag);

    posten.push({
      fachNummer: fach.nummer,
      produktName: produkt ? produkt.name : "(unbekanntes Produkt)",
      verkauf: verkauf,
      umsatz: umsatz,
      negativ: rechnung.negativ,
      preiswechsel: preiswechsel
    });
    fuerKasse.push({ verkauf: verkauf, vorigerBesuch: von, verkaufspreisHistorie: historie });
  }

  const erwartet = kasseErwartet(fuerKasse, vorigerTag || dieserTag, dieserTag);
  const bisherigeDifferenzen = abgeschlossene
    .map((b) => b.kassendifferenz)
    .filter((d) => typeof d === "number");

  return {
    erwartet: erwartet,
    posten: posten,
    hatVorigenBesuch: vorigerTag !== null,
    vorigerTag: vorigerTag,
    bisherigeDifferenzen: bisherigeDifferenzen,
    toleranzProzent: toleranzProzent,
    toleranzEuro: toleranzEuro
  };
}

// Betrag als Eingabetext: 12.4 -> "12,40"
function besuchBetragAlsText(betrag) {
  return betrag.toFixed(2).replace(".", ",");
}

function besuchSchrittZweiBauen(platz, besuch, kasse, weiterKnopf) {
  // ----- Karte 1: Was sollte in der Kasse sein? -----
  const erwartetKarte = elementBauen("section", "karte");
  erwartetKarte.appendChild(elementBauen("h2", "", "Erwartetes Bargeld"));
  erwartetKarte.appendChild(elementBauen("p", "klein", kasse.hatVorigenBesuch
    ? "Gerechnet wird seit dem letzten Besuch am " + datumAnzeigen(kasse.vorigerTag) + "."
    : "Das ist dein erster Besuch. Gerechnet wird seit dem Tag, an dem die Fächer ihre Produkte bekommen haben."));

  const liste = elementBauen("ul", "kasse-posten");
  kasse.posten.forEach((posten) => {
    const eintrag = elementBauen("li");
    const zeile = elementBauen("div", "kasse-zeile");
    zeile.appendChild(elementBauen("span", "", "Fach " + posten.fachNummer + " · " + posten.produktName));
    zeile.appendChild(elementBauen("span", "kasse-wert", posten.verkauf + " Stück · " + euroText(posten.umsatz)));
    eintrag.appendChild(zeile);
    if (posten.preiswechsel) {
      eintrag.appendChild(elementBauen("div", "klein", "Der Preis hat sich in diesem Zeitraum geändert. Die App rechnet Tag für Tag mit dem damals gültigen Preis."));
    }
    if (posten.negativ) {
      eintrag.appendChild(elementBauen("div", "klein warnung-text", "Du hast mehr gezählt als erwartet. Das wird hier mit 0 verkauften Stück gerechnet."));
    }
    liste.appendChild(eintrag);
  });
  erwartetKarte.appendChild(liste);

  const summe = elementBauen("div", "kasse-summe");
  summe.appendChild(elementBauen("span", "", "Erwartet in der Kasse"));
  summe.appendChild(elementBauen("span", "betrag", euroText(kasse.erwartet)));
  erwartetKarte.appendChild(summe);
  erwartetKarte.appendChild(elementBauen("p", "klein",
    "Schwund (z. B. abgelaufene Ware) ist hier noch nicht berücksichtigt. Das Erfassen von Schwund kommt in einem späteren Schritt dazu."));
  platz.appendChild(erwartetKarte);

  // ----- Karte 2: Was hast du entnommen? -----
  const eingabeKarte = elementBauen("section", "karte");
  eingabeKarte.appendChild(elementBauen("h2", "", "Kasse leeren"));

  const eingabe = elementBauen("input", "eingabe");
  eingabe.type = "text";
  eingabe.inputMode = "decimal";
  eingabe.autocomplete = "off";
  eingabe.placeholder = "z. B. 12,40";
  eingabeKarte.appendChild(feldBauen("Entnommenes Bargeld (€)", eingabe,
    "Zähle das Geld aus der Kasse und gib die Summe ein. War die Kasse leer: 0."));

  const meldung = elementBauen("p", "meldung");
  meldung.setAttribute("role", "alert");
  eingabeKarte.appendChild(meldung);

  const ergebnis = elementBauen("div", "kasse-ergebnis");
  ergebnis.setAttribute("role", "status");
  eingabeKarte.appendChild(ergebnis);
  platz.appendChild(eingabeKarte);

  // Speichert Betrag, erwarteten Betrag und Differenz im Entwurf (nacheinander, damit nichts durcheinanderkommt).
  function speichern(betrag) {
    const differenz = kassendifferenz(betrag, kasse.erwartet);
    besuchSpeicherKette = besuchSpeicherKette
      .then(() => db.besuche.update(besuch.id, {
        bargeld_entnommen: betrag,
        bargeld_erwartet: kasse.erwartet,
        kassendifferenz: differenz
      }))
      .catch((fehler) => {
        meldung.textContent = "Speichern fehlgeschlagen: " + fehler.message;
      });
  }

  function ergebnisZeigen(betrag) {
    ergebnis.textContent = "";
    weiterKnopf.disabled = betrag === null;
    if (betrag === null) return;

    const differenz = kassendifferenz(betrag, kasse.erwartet);
    const auffaellig = kassendifferenzAuffaellig(differenz, kasse.erwartet, kasse.toleranzProzent, kasse.toleranzEuro);

    const box = elementBauen("div", "kasse-diff " + (differenz === 0 ? "gut" : auffaellig ? "auffaellig" : "leicht"));
    box.appendChild(elementBauen("div", "klein", "Gezählt " + euroText(betrag) + " · Erwartet " + euroText(kasse.erwartet)));
    const vorzeichen = differenz > 0 ? "+" : "";
    box.appendChild(elementBauen("div", "kasse-diff-zahl", "Differenz: " + vorzeichen + euroText(differenz)));
    box.appendChild(elementBauen("div", "",
      differenz === 0 ? "Die Kasse stimmt genau. ✅"
        : differenz < 0 ? "Fehlbetrag: Es fehlt Geld in der Kasse."
        : "Mehr Geld in der Kasse als erwartet."));
    ergebnis.appendChild(box);

    if (auffaellig) {
      const grenze = kassentoleranzGrenze(kasse.erwartet, kasse.toleranzProzent, kasse.toleranzEuro);
      ergebnis.appendChild(elementBauen("p", "warnung",
        "Die Differenz ist größer als üblich (Toleranz: " + euroText(grenze) + "). Bitte zähle das Geld noch einmal. " +
        "Mögliche Gründe: Zählfehler, nicht erfasster Schwund, vergessene Auffüllung, Rückgabe oder Diebstahl."));
    }

    const gesamt = kassendifferenzKumuliert(kasse.bisherigeDifferenzen.concat([differenz]));
    ergebnis.appendChild(elementBauen("p", "klein",
      "Kassendifferenz über alle Besuche (mit diesem): " + (gesamt > 0 ? "+" : "") + euroText(gesamt)));
  }

  eingabe.addEventListener("input", () => {
    meldung.textContent = "";
    // "12," beim Tippen ist noch keine Fehleingabe
    const text = eingabe.value.trim().replace(/[.,]$/, "");
    if (text === "") {
      ergebnisZeigen(null);
      return;
    }
    const betrag = zahlAusText(text, 2);
    if (betrag === null || betrag > 99999) {
      meldung.textContent = "Bitte gib einen Betrag in Euro ein, z. B. 12,40 (höchstens 2 Nachkommastellen).";
      ergebnisZeigen(null);
      return;
    }
    ergebnisZeigen(betrag);
    speichern(betrag);
  });

  if (besuch.bargeld_entnommen !== null && besuch.bargeld_entnommen !== undefined) {
    eingabe.value = besuchBetragAlsText(besuch.bargeld_entnommen);
    ergebnisZeigen(besuch.bargeld_entnommen);
    speichern(besuch.bargeld_entnommen);   // der erwartete Betrag kann sich geändert haben (z. B. Bestand korrigiert)
  } else {
    ergebnisZeigen(null);
  }
}

// ---------- Schritt 3: Auffüllen ----------

// Speichert die Auffüllmenge einer Zeile (nacheinander, damit nichts durcheinanderkommt).
function besuchAuffuellmengeSpeichern(zeile, menge) {
  zeile.auffuellmenge = menge;
  besuchSpeicherKette = besuchSpeicherKette
    .then(() => db.besuchszeilen.update(zeile.id, { auffuellmenge: menge }))
    .catch((fehler) => {
      alert("Die Auffüllmenge konnte nicht gespeichert werden: " + fehler.message);
    });
}

function besuchSchrittDreiBauen(platz, zeilen, faecherNachId, produkteNachId) {
  platz.appendChild(elementBauen("p", "klein",
    "Wie viele Stück legst du in jedes Fach? Mit + und − stellst du die Menge ein. „Auf Maximum“ füllt das Fach bis zur Kapazität auf."));

  const summe = elementBauen("p", "zaehl-fortschritt");
  summe.setAttribute("role", "status");
  platz.appendChild(summe);

  function summeAktualisieren() {
    const gesamt = zeilen.reduce((a, z) => a + (z.auffuellmenge || 0), 0);
    summe.textContent = "Insgesamt auffüllen: " + gesamt + " Stück";
  }

  zeilen.forEach((zeile) => {
    const fach = faecherNachId[zeile.fach_id];
    const produkt = produkteNachId[zeile.produkt_id];
    platz.appendChild(besuchAuffuellkarteBauen(zeile, fach, produkt, summeAktualisieren));
  });
  summeAktualisieren();
}

// Eine Karte pro Fach: Minus, Menge, Plus und "Auf Maximum".
function besuchAuffuellkarteBauen(zeile, fach, produkt, beiAenderung) {
  const karte = elementBauen("section", "zaehlkarte");
  const platzFrei = Math.max(0, fach.kapazitaet - zeile.bestand_ist);

  const kopf = elementBauen("div", "zaehl-kopf");
  kopf.appendChild(fotoBox(produkt ? produkt.foto : null));
  const text = elementBauen("div", "kartentext");
  text.appendChild(elementBauen("div", "klein", "Fach " + fach.nummer));
  text.appendChild(elementBauen("div", "produktname", produkt ? produkt.name : "(unbekanntes Produkt)"));
  text.appendChild(elementBauen("div", "klein",
    "Gezählt: " + zeile.bestand_ist + " Stück · Kapazität " + fach.kapazitaet + " · Platz für " + platzFrei));
  kopf.appendChild(text);
  karte.appendChild(kopf);

  const koerper = elementBauen("div", "zaehl-koerper");
  karte.appendChild(koerper);

  const steuerung = elementBauen("div", "auffuell-steuerung");
  const minus = elementBauen("button", "knopf knopf-hell auffuell-taste", "−");
  minus.type = "button";
  minus.setAttribute("aria-label", "Eine weniger");
  const eingabe = elementBauen("input", "eingabe auffuell-zahl");
  eingabe.type = "text";
  eingabe.inputMode = "numeric";
  eingabe.autocomplete = "off";
  eingabe.setAttribute("aria-label", "Auffüllmenge Fach " + fach.nummer);
  const plus = elementBauen("button", "knopf knopf-hell auffuell-taste", "+");
  plus.type = "button";
  plus.setAttribute("aria-label", "Eine mehr");
  steuerung.appendChild(minus);
  steuerung.appendChild(eingabe);
  steuerung.appendChild(plus);
  koerper.appendChild(steuerung);

  const maximum = elementBauen("button", "knopf knopf-hell knopf-klein", "Auf Maximum auffüllen");
  maximum.type = "button";
  koerper.appendChild(maximum);

  const danach = elementBauen("p", "klein auffuell-danach");
  koerper.appendChild(danach);
  const hinweis = elementBauen("p", "klein warnung-text");
  hinweis.setAttribute("role", "alert");
  koerper.appendChild(hinweis);

  function anzeigeAktualisieren() {
    const menge = zeile.auffuellmenge || 0;
    const nachher = zeile.bestand_ist + menge;
    danach.textContent = platzFrei === 0
      ? "Das Fach ist voll."
      : "Danach im Fach: " + nachher + " von " + fach.kapazitaet + " Stück";
    minus.disabled = menge <= 0;
    plus.disabled = menge >= platzFrei;
    maximum.disabled = menge >= platzFrei;
    karte.classList.toggle("fertig", menge > 0);
    const mindest = produkt ? produkt.mindestbestand : 0;
    if (produkt && nachher < mindest) {
      hinweis.textContent = "Danach liegen nur " + nachher + " Stück im Fach. Das ist unter dem Mindestbestand (" + mindest + ").";
    } else if (hinweis.dataset.grenze !== "1") {
      hinweis.textContent = "";
    }
  }

  // Setzt die Menge (nie unter 0, nie über den freien Platz) und speichert sie.
  function mengeSetzen(neu, eingabeUeberschreiben) {
    hinweis.dataset.grenze = "0";
    if (neu > platzFrei) {
      neu = platzFrei;
      eingabeUeberschreiben = true;
      hinweis.textContent = "Es passen höchstens " + platzFrei + " Stück hinein. Die Menge wurde auf " + platzFrei + " begrenzt.";
      hinweis.dataset.grenze = "1";
    } else if (neu < 0) {
      neu = 0;
      eingabeUeberschreiben = true;
    } else {
      hinweis.textContent = "";
    }
    if (neu !== (zeile.auffuellmenge || 0)) besuchAuffuellmengeSpeichern(zeile, neu);
    if (eingabeUeberschreiben) eingabe.value = String(neu);
    anzeigeAktualisieren();
    beiAenderung();
  }

  minus.addEventListener("click", () => mengeSetzen((zeile.auffuellmenge || 0) - 1, true));
  plus.addEventListener("click", () => mengeSetzen((zeile.auffuellmenge || 0) + 1, true));
  maximum.addEventListener("click", () => mengeSetzen(platzFrei, true));

  eingabe.addEventListener("input", () => {
    const wert = eingabe.value.trim();
    if (wert === "") {
      hinweis.textContent = "";
      return;   // beim Verlassen des Feldes wird die gespeicherte Menge wieder angezeigt
    }
    if (!/^\d+$/.test(wert)) {
      hinweis.dataset.grenze = "1";
      hinweis.textContent = "Bitte gib eine ganze Zahl ein.";
      return;
    }
    mengeSetzen(Number(wert), false);
  });
  eingabe.addEventListener("blur", () => {
    hinweis.dataset.grenze = "0";
    eingabe.value = String(zeile.auffuellmenge || 0);
    anzeigeAktualisieren();
  });

  // Wurde der Bestand in Schritt 1 nachträglich kleiner gezählt, passt die alte Menge vielleicht nicht mehr.
  if ((zeile.auffuellmenge || 0) > platzFrei) {
    besuchAuffuellmengeSpeichern(zeile, platzFrei);
    hinweis.dataset.grenze = "1";
    hinweis.textContent = "Die Menge wurde auf " + platzFrei + " begrenzt, weil im Fach nur so viel Platz ist.";
  }
  eingabe.value = String(zeile.auffuellmenge || 0);
  const gesperrt = platzFrei === 0;
  eingabe.disabled = gesperrt;
  anzeigeAktualisieren();
  return karte;
}
