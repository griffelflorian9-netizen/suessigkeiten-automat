// Besuchs-Modus (4 Schritte: Bestand zählen, Kasse leeren, Auffüllen, Abschluss).
//
// Ein Besuch wird zuerst als ENTWURF gespeichert und erst beim Abschluss gültig.
// Jede Eingabe wird sofort in der Datenbank gesichert. Wer die App schließt oder wechselt,
// findet den Entwurf beim nächsten Öffnen von "Besuch" wieder.
// Es gibt immer höchstens einen Entwurf.
//
// Schritt 1 (dieser Stand): Ist-Bestand pro Fach zählen.
// Die Schritte 2 bis 4 sind noch Platzhalter und folgen in den Schritten 13 bis 15.

const BESUCH_SCHRITTE = ["Bestand zählen", "Kasse leeren", "Auffüllen", "Abschluss"];
const BESUCH_PLATZHALTER = {
  2: "Hier gibst du später das entnommene Bargeld ein und siehst sofort die Kassendifferenz. Das wird in Schritt 13 gebaut.",
  3: "Hier füllst du später die Fächer auf und erfasst Schwund. Das wird in Schritt 14 gebaut.",
  4: "Hier siehst du später die Zusammenfassung und speicherst den Besuch. Das wird in Schritt 15 gebaut."
};

let besuchPlatz = null;
let besuchZeichenNr = 0;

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
