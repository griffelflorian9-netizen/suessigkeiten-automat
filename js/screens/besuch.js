// Besuchs-Modus (4 Schritte: Bestand zählen, Kasse leeren, Auffüllen, Abschluss).
//
// Ein Besuch wird zuerst als ENTWURF gespeichert und erst beim Abschluss gültig.
// Jede Eingabe wird sofort in der Datenbank gesichert. Wer die App schließt oder wechselt,
// findet den Entwurf beim nächsten Öffnen von "Besuch" wieder.
// Es gibt immer höchstens einen Entwurf.
//
// Schritt 1: Ist-Bestand pro Fach zählen.
// Schritt 2: Kasse leeren, erwartetes Bargeld gegen gezähltes Bargeld.
// Schritt 3: Fächer auffüllen (Plus/Minus, "Auf Maximum", Kapazitätsgrenze).
// Schritt 4 (dieser Stand): Zusammenfassung, Plausibilitätsprüfung (checks.js) und Speichern.
// Mit dem Speichern wird der Besuch festgeschrieben und der Bestand jedes Fachs aktualisiert.
// Die Lagerprüfung kam in Schritt 16, das Erfassen von Schwund in Schritt 17.

const BESUCH_SCHRITTE = ["Bestand zählen", "Kasse leeren", "Auffüllen", "Abschluss"];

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

  // Schritt 3 prüft beim Auffüllen, ob das Lager reicht.
  let lagerDaten = null;
  if (schritt === 3) {
    try {
      lagerDaten = await lagerDatenLaden();
    } catch (fehler) {
      lagerDaten = null;   // ohne Lagerdaten geht das Auffüllen trotzdem, nur ohne Lagerwarnung
    }
    if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
  }

  // Schritt 3 zeigt Auffüllvorschläge (Schritt 31): Verkaufstempo, Median der Besuchsabstände,
  // Sicherheitsfaktor. Als Bestand zählt der in Schritt 1 gezählte Ist-Bestand.
  let auffuellDaten = null;
  if (schritt === 3) {
    try {
      const abgeschlossene = await db.besuche.where("status").equals("abgeschlossen").toArray();
      const ids = new Set(abgeschlossene.map((b) => b.id));
      const verlaufZeilen = (await db.besuchszeilen.toArray()).filter((z) => ids.has(z.besuch_id));
      const sicherheitsfaktor = await einstellungLesen("sicherheitsfaktor");
      const zielreichweite = await einstellungLesen("zielreichweite_tage");
      const median = medianBesuchsabstand(abgeschlossene.map((b) => ({
        status: b.status,
        datum: datumAlsIso(new Date(b.datum_zeit))
      })));
      const standardTage = (typeof zielreichweite === "number" && zielreichweite > 0) ? zielreichweite : 14;
      const tageBisBesuch = median === null ? standardTage : median;
      const faktor = (typeof sicherheitsfaktor === "number" && sicherheitsfaktor > 0) ? sicherheitsfaktor : 1.2;
      const faecherMitIst = zeilen.map((z) => {
        const fach = faecherNachId[z.fach_id];
        return {
          id: fach.id,
          nummer: fach.nummer,
          produkt_id: z.produkt_id,
          bestand_aktuell: z.bestand_ist,
          kapazitaet: fach.kapazitaet
        };
      });
      auffuellDaten = {
        medianVorhanden: median !== null,
        tageBisBesuch: tageBisBesuch,
        sicherheitsfaktor: faktor,
        vorschlaege: auffuellvorschlaege(verlaufZeilen, produkte, faecherMitIst, heuteAlsIso(), tageBisBesuch, faktor, 28)
      };
    } catch (fehler) {
      auffuellDaten = null;   // ohne Vorschläge geht das Auffüllen trotzdem
    }
    if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
  }

  // Schritt 4 braucht gezählte Fächer und eingegebenes Bargeld und rechnet alles zusammen.
  let abschluss = null;
  if (schritt === 4) {
    const ungezaehlt = zeilen.some((z) => z.bestand_ist === null || z.bestand_ist === undefined);
    const keinGeld = besuch.bargeld_entnommen === null || besuch.bargeld_entnommen === undefined;
    if (ungezaehlt || keinGeld) {
      platz.textContent = "";
      platz.appendChild(elementBauen("p", "hinweis", ungezaehlt
        ? "Es sind noch nicht alle Fächer gezählt. Bitte gehe zurück zu Schritt 1."
        : "Du hast noch kein entnommenes Bargeld eingegeben. Bitte gehe zurück zu Schritt 2."));
      const zurueckKnopf = elementBauen("button", "knopf knopf-hell", ungezaehlt ? "‹ Zurück zu Schritt 1" : "‹ Zurück zu Schritt 2");
      zurueckKnopf.type = "button";
      zurueckKnopf.addEventListener("click", () => besuchSchrittWechseln(besuch.id, ungezaehlt ? 1 : 2));
      platz.appendChild(zurueckKnopf);
      return;
    }
    try {
      abschluss = await besuchAbschlussBerechnen(besuch, zeilen, faecherNachId, produkteNachId);
    } catch (fehler) {
      if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
      platz.textContent = "";
      platz.appendChild(elementBauen("p", "hinweis", "Die Zusammenfassung konnte nicht berechnet werden: " + fehler.message));
      const zurueckKnopf = elementBauen("button", "knopf knopf-hell", "‹ Zurück zu Schritt 3");
      zurueckKnopf.type = "button";
      zurueckKnopf.addEventListener("click", () => besuchSchrittWechseln(besuch.id, 3));
      platz.appendChild(zurueckKnopf);
      return;
    }
    if (meineNr !== besuchZeichenNr || aktuellerBildschirm !== "besuch") return;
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
    besuchSchrittDreiBauen(platz, zeilen, faecherNachId, produkteNachId, lagerDaten, auffuellDaten);
  } else {
    besuchSchrittVierBauen(platz, besuch, abschluss);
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
      zeileId: zeile.id,
      produktId: zeile.produkt_id,
      von: von,
      bis: dieserTag,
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
    "Schwund (z. B. abgelaufene Ware) kannst du in Schritt 3 erfassen. Er mindert den Verkauf und damit das erwartete Bargeld hier."));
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

function besuchSchrittDreiBauen(platz, zeilen, faecherNachId, produkteNachId, lagerDaten, auffuellDaten) {
  platz.appendChild(elementBauen("p", "klein",
    "Wie viele Stück legst du in jedes Fach? Mit + und − stellst du die Menge ein. „Auf Maximum“ füllt das Fach bis zur Kapazität auf. " +
    "Darunter kannst du Schwund (z. B. abgelaufene Ware) erfassen und das MHD aktualisieren."));
  platz.appendChild(elementBauen("p", "klein",
    "Schwund zählt nicht als Verkauf und mindert das erwartete Bargeld. Prüfe in Schritt 2, ob die Kassendifferenz noch stimmt."));

  const vorschlagNachFach = {};
  if (auffuellDaten) {
    auffuellDaten.vorschlaege.forEach((v) => { vorschlagNachFach[v.fachId] = v; });
    const faktorText = String(auffuellDaten.sicherheitsfaktor).replace(".", ",");
    platz.appendChild(elementBauen("p", "klein", auffuellDaten.medianVorhanden
      ? "Auffüllvorschlag: Verkaufstempo der letzten 28 Tage, " + tageKurzText(auffuellDaten.tageBisBesuch) +
        " bis zum nächsten Besuch (Median der letzten Besuchsabstände) und Sicherheitsfaktor " + faktorText + "."
      : "Auffüllvorschlag: Es gibt noch zu wenige Besuche für einen Median der Besuchsabstände. " +
        "Es werden " + tageKurzText(auffuellDaten.tageBisBesuch) + " bis zum nächsten Besuch angenommen."));
  }

  const summe = elementBauen("p", "zaehl-fortschritt");
  summe.setAttribute("role", "status");
  platz.appendChild(summe);

  // Hinweis, wenn das Lager für die geplante Auffüllung nicht reicht (nur eine Warnung, kein Verbot).
  const lagerHinweis = elementBauen("div", "lager-hinweis");
  lagerHinweis.setAttribute("role", "status");
  platz.appendChild(lagerHinweis);

  function lagerAktualisieren() {
    lagerHinweis.textContent = "";
    if (!lagerDaten || !lagerDaten.aktiv) return;
    const summen = {};
    zeilen.forEach((z) => { summen[z.produkt_id] = (summen[z.produkt_id] || 0) + (z.auffuellmenge || 0); });
    Object.keys(summen).forEach((id) => {
      if (summen[id] <= 0) return;
      const produkt = produkteNachId[id];
      pruefeAuffuellungGegenLager(produkt ? produkt.name : "(unbekanntes Produkt)", summen[id], lagerBestandVon(lagerDaten, Number(id)))
        .forEach((m) => {
          lagerHinweis.appendChild(elementBauen("p", "warnung",
            m.text + " Du kannst trotzdem weitermachen. Trage dann den Wareneingang unter „Lager“ nach."));
        });
    });
  }

  function summeAktualisieren() {
    const gesamt = zeilen.reduce((a, z) => a + (z.auffuellmenge || 0), 0);
    summe.textContent = "Insgesamt auffüllen: " + gesamt + " Stück";
    lagerAktualisieren();
  }

  zeilen.forEach((zeile) => {
    const fach = faecherNachId[zeile.fach_id];
    const produkt = produkteNachId[zeile.produkt_id];
    platz.appendChild(besuchAuffuellkarteBauen(zeile, fach, produkt, summeAktualisieren, vorschlagNachFach[zeile.fach_id] || null));
  });
  summeAktualisieren();
}

// Eine Karte pro Fach: Minus, Menge, Plus, "Auf Maximum" und Auffüllvorschlag (Schritt 31).
function besuchAuffuellkarteBauen(zeile, fach, produkt, beiAenderung, vorschlag) {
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

  // ----- Auffüllvorschlag (Schritt 31, Spezifikation 9.7) -----
  if (vorschlag) {
    const box = elementBauen("div", "vorschlag-box");
    if (!vorschlag.berechenbar) {
      box.appendChild(elementBauen("p", "klein", "Noch keine Verkaufsdaten für dieses Produkt. Kein Auffüllvorschlag möglich."));
    } else {
      box.appendChild(elementBauen("p", "vorschlag-text", "Auffüllvorschlag: " + vorschlag.auffuellmenge + " Stück"));
      box.appendChild(elementBauen("p", "klein",
        "Bedarf: " + vorschlag.bedarf + " Stück für ca. " + tageKurzText(vorschlag.tageBisBesuch) +
        " (Sicherheitsfaktor " + String(vorschlag.sicherheitsfaktor).replace(".", ",") + ")."));
      if (vorschlag.fachZuKlein) {
        box.appendChild(elementBauen("p", "warnung", "Fach zu klein, Ausverkauf wahrscheinlich."));
      }
      if (vorschlag.auffuellmenge > 0) {
        const uebernehmen = elementBauen("button", "knopf knopf-hell knopf-klein", "Vorschlag übernehmen");
        uebernehmen.type = "button";
        uebernehmen.setAttribute("aria-label", "Auffüllvorschlag für Fach " + fach.nummer + " übernehmen");
        uebernehmen.addEventListener("click", () => mengeSetzen(vorschlag.auffuellmenge, true));
        box.appendChild(uebernehmen);
      } else {
        box.appendChild(elementBauen("p", "klein", "Kein Auffüllen nötig."));
      }
    }
    koerper.appendChild(box);
  }

  const danach = elementBauen("p", "klein auffuell-danach");
  koerper.appendChild(danach);
  const hinweis = elementBauen("p", "klein warnung-text");
  hinweis.setAttribute("role", "alert");
  koerper.appendChild(hinweis);

  // ----- Schwund (optional) -----
  const schwundBox = elementBauen("div", "schwund-box");
  schwundBox.appendChild(elementBauen("h3", "schwund-titel", "Schwund (optional)"));
  schwundBox.appendChild(elementBauen("p", "klein",
    "Abgelaufene oder beschädigte Ware aus diesem Fach. Schwund zählt nicht als Verkauf."));

  const schwundMenge = elementBauen("input", "eingabe");
  schwundMenge.type = "text";
  schwundMenge.inputMode = "numeric";
  schwundMenge.autocomplete = "off";
  schwundMenge.value = String(zeile.schwund_menge || 0);
  schwundMenge.setAttribute("aria-label", "Schwundmenge Fach " + fach.nummer);
  schwundBox.appendChild(feldBauen("Schwundmenge (Stück)", schwundMenge));

  const schwundGrund = elementBauen("select", "eingabe");
  SCHWUND_GRUENDE.forEach((g) => {
    const option = elementBauen("option", "", g);
    option.value = g;
    schwundGrund.appendChild(option);
  });
  schwundGrund.value = zeile.schwund_grund && SCHWUND_GRUENDE.includes(zeile.schwund_grund)
    ? zeile.schwund_grund
    : SCHWUND_GRUENDE[0];
  schwundBox.appendChild(feldBauen("Grund", schwundGrund));

  const schwundHinweis = elementBauen("p", "klein warnung-text");
  schwundHinweis.setAttribute("role", "alert");
  schwundBox.appendChild(schwundHinweis);
  const verkaufInfo = elementBauen("p", "klein");
  schwundBox.appendChild(verkaufInfo);
  koerper.appendChild(schwundBox);

  function schwundAnzeigeAktualisieren() {
    const mengeSchwund = zeile.schwund_menge || 0;
    const rohVerkauf = zeile.bestand_erwartet - mengeSchwund - zeile.bestand_ist;
    if (mengeSchwund === 0) {
      verkaufInfo.textContent = "Ohne Schwund: Verkauf " + Math.max(0, rohVerkauf) + " Stück.";
    } else if (rohVerkauf < 0) {
      verkaufInfo.textContent = "Verkauf: 0 Stück. Du hast " + (-rohVerkauf) +
        " Stück mehr gezählt als erwartet. Die Prüfung im Abschluss meldet das als Warnung.";
    } else {
      verkaufInfo.textContent = "Verkauf nach Abzug von Schwund: " + rohVerkauf + " Stück.";
    }
  }

  function zeileSchwundSpeichern(neuMenge, neuerGrund) {
    zeile.schwund_menge = neuMenge;
    zeile.schwund_grund = neuerGrund;
    besuchSpeicherKette = besuchSpeicherKette
      .then(() => db.besuchszeilen.update(zeile.id, { schwund_menge: neuMenge, schwund_grund: neuerGrund }))
      .catch((fehler) => {
        alert("Der Schwund konnte nicht gespeichert werden: " + fehler.message);
      });
  }

  function schwundMengeSetzen(text) {
    if (text === "") {
      schwundHinweis.textContent = "";
      return;   // beim Verlassen des Feldes wird die gespeicherte Menge wieder angezeigt
    }
    if (!/^\d+$/.test(text)) {
      schwundHinweis.textContent = "Bitte gib eine ganze Zahl ein.";
      return;
    }
    let wert = Number(text);
    if (wert > zeile.bestand_erwartet) {
      wert = zeile.bestand_erwartet;
      schwundHinweis.textContent = "Es waren nur " + zeile.bestand_erwartet +
        " Stück als Bestand erwartet. Die Menge wurde auf " + wert + " begrenzt.";
      schwundMenge.value = String(wert);
    } else {
      schwundHinweis.textContent = "";
    }
    if (wert !== (zeile.schwund_menge || 0) || schwundGrund.value !== zeile.schwund_grund) {
      zeileSchwundSpeichern(wert, schwundGrund.value);
    }
    schwundAnzeigeAktualisieren();
  }

  schwundMenge.addEventListener("input", () => schwundMengeSetzen(schwundMenge.value.trim()));
  schwundMenge.addEventListener("blur", () => {
    schwundHinweis.textContent = "";
    schwundMenge.value = String(zeile.schwund_menge || 0);
    schwundAnzeigeAktualisieren();
  });
  schwundGrund.addEventListener("change", () => {
    zeileSchwundSpeichern(zeile.schwund_menge || 0, schwundGrund.value);
  });

  // ----- MHD aktualisieren (optional) -----
  const mhdBox = elementBauen("div", "schwund-box");
  mhdBox.appendChild(elementBauen("h3", "schwund-titel", "MHD aktualisieren (optional)"));
  if (!produkt) {
    mhdBox.appendChild(elementBauen("p", "klein", "Für dieses Fach ist kein Produkt bekannt."));
  } else {
    const mhdFeld = elementBauen("input", "eingabe");
    mhdFeld.type = "date";
    mhdFeld.value = produkt.mhd_grob || "";
    mhdBox.appendChild(feldBauen("MHD von „" + produkt.name + "“", mhdFeld,
      "Neues Mindesthaltbarkeitsdatum, z. B. von der neuen Lieferung. Leer lassen und speichern löscht das MHD."));
    const mhdSpeichern = elementBauen("button", "knopf knopf-hell knopf-klein", "MHD speichern");
    mhdSpeichern.type = "button";
    mhdBox.appendChild(mhdSpeichern);
    const mhdStatus = elementBauen("p", "klein");
    mhdStatus.setAttribute("role", "status");
    mhdBox.appendChild(mhdStatus);
    mhdSpeichern.addEventListener("click", async () => {
      const neuesMhd = mhdFeld.value.trim();
      if (neuesMhd !== "" && (!/^\d{4}-\d{2}-\d{2}$/.test(neuesMhd) || isNaN(new Date(neuesMhd).getTime()))) {
        mhdStatus.textContent = "Bitte gib ein gültiges Datum ein.";
        return;
      }
      mhdSpeichern.disabled = true;
      try {
        await db.produkte.update(produkt.id, { mhd_grob: neuesMhd === "" ? null : neuesMhd });
        produkt.mhd_grob = neuesMhd === "" ? null : neuesMhd;
        mhdStatus.textContent = neuesMhd === ""
          ? "MHD wurde gelöscht. ✅"
          : "MHD gespeichert: " + datumAnzeigen(neuesMhd) + ". ✅";
      } catch (fehler) {
        mhdStatus.textContent = "Speichern fehlgeschlagen: " + fehler.message;
      }
      mhdSpeichern.disabled = false;
    });
  }
  koerper.appendChild(mhdBox);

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
  schwundAnzeigeAktualisieren();
  return karte;
}


// ---------- Schritt 4: Abschluss ----------

// Rechnet alles für die Zusammenfassung und das Speichern zusammen und führt die Plausibilitätsprüfungen aus.
// Wird beim Anzeigen UND noch einmal direkt beim Speichern aufgerufen (dann mit frisch geladenen Daten).
async function besuchAbschlussBerechnen(besuch, zeilen, faecherNachId, produkteNachId) {
  const kasse = await besuchKasseBerechnen(besuch, zeilen, faecherNachId, produkteNachId);
  const dieserTag = datumAlsIso(new Date(besuch.datum_zeit));

  const historie = await db.preishistorie.toArray();
  const abgeschlossene = await db.besuche.where("status").equals("abgeschlossen").toArray();
  const abgeschlosseneIds = new Set(abgeschlossene.map((b) => b.id));
  const alleZeilen = await db.besuchszeilen.toArray();
  const lagerDaten = await lagerDatenLaden();

  const posten = [];
  for (const zeile of zeilen) {
    const fach = faecherNachId[zeile.fach_id];
    const produkt = produkteNachId[zeile.produkt_id];
    const kassenPosten = kasse.posten.find((p) => p.zeileId === zeile.id);
    const rechnung = verkaufBerechnen(zeile.bestand_erwartet, zeile.schwund_menge || 0, zeile.bestand_ist);
    const auffuellung = zeile.auffuellmenge || 0;

    // Durchschnitt dieses Fachs mit diesem Produkt aus früheren, gültigen Besuchen
    const fruehere = alleZeilen
      .filter((z) => abgeschlosseneIds.has(z.besuch_id) && z.fach_id === zeile.fach_id && z.produkt_id === zeile.produkt_id &&
        z.zeitraum_von && z.zeitraum_bis && typeof z.verkauf_berechnet === "number")
      .map((z) => ({ verkauf: z.verkauf_berechnet, von: z.zeitraum_von, bis: z.zeitraum_bis }));

    // Preise zum Besuchstag (Schnappschuss für spätere Auswertungen)
    const preisVerkauf = preisAmTag(historie.filter((h) => h.produkt_id === zeile.produkt_id && h.art === "Verkauf"), dieserTag);
    const preisEinkauf = preisAmTag(historie.filter((h) => h.produkt_id === zeile.produkt_id && h.art === "Einkauf"), dieserTag);
    // Einkaufspreis für die Auswertung: gleitender Durchschnitt der Wareneingänge, sonst der Preis aus der Preishistorie
    const preisGleitend = lagerPreisAmTag(lagerDaten, zeile.produkt_id, dieserTag);

    posten.push({
      zeileId: zeile.id,
      fachId: zeile.fach_id,
      fachNummer: fach.nummer,
      produktId: zeile.produkt_id,
      produktName: produkt ? produkt.name : "(unbekanntes Produkt)",
      kapazitaet: fach.kapazitaet,
      erwartet: zeile.bestand_erwartet,
      ist: zeile.bestand_ist,
      auffuellung: auffuellung,
      nachher: zeile.bestand_ist + auffuellung,
      rohVerkauf: rechnung.verkauf,
      schwund: zeile.schwund_menge || 0,
      schwundGrund: zeile.schwund_grund && SCHWUND_GRUENDE.includes(zeile.schwund_grund)
        ? zeile.schwund_grund
        : SCHWUND_GRUENDE[0],
      verkauf: kassenPosten.verkauf,
      umsatz: kassenPosten.umsatz,
      von: kassenPosten.von,
      bis: kassenPosten.bis,
      tage: tageDesZeitraums(kassenPosten.von, kassenPosten.bis).length,
      durchschnittProTag: durchschnittVerkaufProTag(fruehere),
      mindestbestand: produkt ? produkt.mindestbestand : 0,
      mhd: produkt ? produkt.mhd_grob : null,
      verkaufspreis: preisVerkauf !== null ? preisVerkauf : (produkt ? produkt.verkaufspreis_aktuell : null),
      einkaufspreis: preisGleitend !== null ? preisGleitend
        : (preisEinkauf !== null ? preisEinkauf : (produkt ? produkt.einkaufspreis_aktuell : null))
    });
  }

  const entnommen = besuch.bargeld_entnommen;
  const differenz = kassendifferenz(entnommen, kasse.erwartet);

  // Reicht das Lager für die Auffüllung? (Summe je Produkt, nur wenn die Lagerprüfung eingeschaltet ist)
  const lagerListe = [];
  if (lagerDaten.aktiv) {
    const summen = {};
    const namen = {};
    posten.forEach((p) => {
      summen[p.produktId] = (summen[p.produktId] || 0) + p.auffuellung;
      namen[p.produktId] = p.produktName;
    });
    Object.keys(summen).forEach((id) => {
      if (summen[id] > 0) {
        lagerListe.push({ produktName: namen[id], auffuellSumme: summen[id], bestand: lagerBestandVon(lagerDaten, Number(id)) });
      }
    });
  }

  const meldungen = besuchPruefen({
    besuchZeitMs: new Date(besuch.datum_zeit).getTime(),
    jetztMs: Date.now(),
    besuchTag: dieserTag,
    vorigerTag: kasse.vorigerTag,
    heute: heuteAlsIso(),
    kasse: { differenz: differenz, erwartet: kasse.erwartet, toleranzProzent: kasse.toleranzProzent, toleranzEuro: kasse.toleranzEuro },
    posten: posten,
    lager: lagerListe
  });

  return {
    kasse: kasse,
    posten: posten,
    entnommen: entnommen,
    differenz: differenz,
    kumuliert: kassendifferenzKumuliert(kasse.bisherigeDifferenzen.concat([differenz])),
    verkaufGesamt: posten.reduce((a, p) => a + p.verkauf, 0),
    umsatzGesamt: aufCentRunden(posten.reduce((a, p) => a + p.umsatz, 0)),
    auffuellGesamt: posten.reduce((a, p) => a + p.auffuellung, 0),
    schwundGesamt: posten.reduce((a, p) => a + p.schwund, 0),
    meldungen: meldungen
  };
}

function besuchSchrittVierBauen(platz, besuch, daten) {
  // ----- Verkäufe -----
  const verkaufKarte = elementBauen("section", "karte");
  verkaufKarte.appendChild(elementBauen("h2", "", "Verkäufe seit dem letzten Besuch"));
  const verkaufListe = elementBauen("ul", "kasse-posten");
  daten.posten.forEach((p) => {
    const eintrag = elementBauen("li");
    const zeile = elementBauen("div", "kasse-zeile");
    zeile.appendChild(elementBauen("span", "", "Fach " + p.fachNummer + " · " + p.produktName));
    zeile.appendChild(elementBauen("span", "kasse-wert", p.verkauf + " Stück · " + euroText(p.umsatz)));
    eintrag.appendChild(zeile);
    verkaufListe.appendChild(eintrag);
  });
  verkaufKarte.appendChild(verkaufListe);
  const verkaufSumme = elementBauen("div", "kasse-summe");
  verkaufSumme.appendChild(elementBauen("span", "", "Gesamt: " + daten.verkaufGesamt + " Stück"));
  verkaufSumme.appendChild(elementBauen("span", "betrag", euroText(daten.umsatzGesamt)));
  verkaufKarte.appendChild(verkaufSumme);
  platz.appendChild(verkaufKarte);

  // ----- Kasse -----
  const kasseKarte = elementBauen("section", "karte");
  kasseKarte.appendChild(elementBauen("h2", "", "Kasse"));
  const vorzeichen = daten.differenz > 0 ? "+" : "";
  const box = elementBauen("div", "kasse-diff " + (daten.differenz === 0 ? "gut" :
    kassendifferenzAuffaellig(daten.differenz, daten.kasse.erwartet, daten.kasse.toleranzProzent, daten.kasse.toleranzEuro) ? "auffaellig" : "leicht"));
  box.appendChild(elementBauen("div", "klein", "Gezählt " + euroText(daten.entnommen) + " · Erwartet " + euroText(daten.kasse.erwartet)));
  box.appendChild(elementBauen("div", "kasse-diff-zahl", "Differenz: " + vorzeichen + euroText(daten.differenz)));
  kasseKarte.appendChild(box);
  kasseKarte.appendChild(elementBauen("p", "klein",
    "Über alle Besuche (mit diesem): " + (daten.kumuliert > 0 ? "+" : "") + euroText(daten.kumuliert)));
  platz.appendChild(kasseKarte);

  // ----- Auffüllung -----
  const fuellKarte = elementBauen("section", "karte");
  fuellKarte.appendChild(elementBauen("h2", "", "Auffüllung"));
  const fuellListe = elementBauen("ul", "kasse-posten");
  daten.posten.filter((p) => p.auffuellung > 0).forEach((p) => {
    const eintrag = elementBauen("li");
    const zeile = elementBauen("div", "kasse-zeile");
    zeile.appendChild(elementBauen("span", "", "Fach " + p.fachNummer + " · " + p.produktName));
    zeile.appendChild(elementBauen("span", "kasse-wert", "+" + p.auffuellung + " → " + p.nachher + " von " + p.kapazitaet));
    eintrag.appendChild(zeile);
    fuellListe.appendChild(eintrag);
  });
  if (daten.auffuellGesamt === 0) {
    fuellKarte.appendChild(elementBauen("p", "klein", "In diesem Besuch wird nichts aufgefüllt."));
  } else {
    fuellKarte.appendChild(fuellListe);
  }
  fuellKarte.appendChild(elementBauen("div", "kasse-summe",
    "")).appendChild(elementBauen("span", "", "Gesamt aufgefüllt: " + daten.auffuellGesamt + " Stück"));
  platz.appendChild(fuellKarte);

  // ----- Schwund -----
  const schwundPosten = daten.posten.filter((p) => p.schwund > 0);
  const schwundKarte = elementBauen("section", "karte");
  schwundKarte.appendChild(elementBauen("h2", "", "Schwund"));
  if (schwundPosten.length === 0) {
    schwundKarte.appendChild(elementBauen("p", "klein", "In diesem Besuch wurde kein Schwund erfasst."));
  } else {
    const schwundListe = elementBauen("ul", "kasse-posten");
    schwundPosten.forEach((p) => {
      const eintrag = elementBauen("li");
      const zeile = elementBauen("div", "kasse-zeile");
      zeile.appendChild(elementBauen("span", "", "Fach " + p.fachNummer + " · " + p.produktName));
      zeile.appendChild(elementBauen("span", "kasse-wert", "−" + p.schwund + " Stück · " + p.schwundGrund));
      eintrag.appendChild(zeile);
      schwundListe.appendChild(eintrag);
    });
    schwundKarte.appendChild(schwundListe);
    schwundKarte.appendChild(elementBauen("div", "kasse-summe", ""))
      .appendChild(elementBauen("span", "", "Schwund gesamt: " + daten.schwundGesamt + " Stück"));
  }
  platz.appendChild(schwundKarte);

  // ----- Hinweise und Prüfungen -----
  const fehlerListe = daten.meldungen.filter((m) => m.stufe === "fehler");
  const warnListe = daten.meldungen.filter((m) => m.stufe === "warnung");
  const pruefKarte = elementBauen("section", "karte");
  pruefKarte.appendChild(elementBauen("h2", "", "Prüfung und Hinweise"));
  if (daten.meldungen.length === 0) {
    pruefKarte.appendChild(elementBauen("p", "", "✅ Keine Auffälligkeiten."));
  } else {
    const liste = elementBauen("ul", "pruefliste");
    const symbole = { fehler: "⛔", warnung: "⚠️", hinweis: "ℹ️" };
    daten.meldungen.forEach((m) => {
      const eintrag = elementBauen("li", "pruef-" + m.stufe);
      eintrag.appendChild(elementBauen("span", "pruef-symbol", symbole[m.stufe]));
      eintrag.appendChild(elementBauen("span", "", m.text));
      liste.appendChild(eintrag);
    });
    pruefKarte.appendChild(liste);
  }
  platz.appendChild(pruefKarte);

  // ----- Notiz -----
  const notizKarte = elementBauen("section", "karte");
  const notiz = elementBauen("textarea", "eingabe");
  notiz.rows = 2;
  notiz.maxLength = 500;
  notiz.value = besuch.notiz || "";
  notizKarte.appendChild(feldBauen("Notiz zum Besuch (freiwillig)", notiz));
  platz.appendChild(notizKarte);
  notiz.addEventListener("input", () => {
    besuchSpeicherKette = besuchSpeicherKette
      .then(() => db.besuche.update(besuch.id, { notiz: notiz.value }))
      .catch(() => {});
  });

  // ----- Speichern -----
  const meldung = elementBauen("p", "meldung");
  meldung.setAttribute("role", "alert");
  const speichern = elementBauen("button", "knopf knopf-gross",
    fehlerListe.length > 0 ? "Speichern nicht möglich" : warnListe.length > 0 ? "Trotzdem speichern" : "Besuch speichern");
  speichern.type = "button";
  speichern.disabled = fehlerListe.length > 0;
  if (fehlerListe.length > 0) {
    platz.appendChild(elementBauen("p", "warnung",
      "Bitte behebe zuerst die mit ⛔ markierten Fehler. Gehe dazu mit „Zurück“ zu dem passenden Schritt."));
  }
  platz.appendChild(speichern);
  platz.appendChild(meldung);

  speichern.addEventListener("click", async () => {
    meldung.textContent = "";
    if (warnListe.length > 0) {
      const weiter = confirm(
        "Es gibt " + warnListe.length + (warnListe.length === 1 ? " Warnung" : " Warnungen") + ":\n\n• " +
        warnListe.map((m) => m.text).join("\n• ") + "\n\nTrotzdem speichern?");
      if (!weiter) return;
    }
    speichern.disabled = true;
    try {
      await besuchAbschliessen(besuch.id, notiz.value.trim());
    } catch (fehler) {
      speichern.disabled = fehlerListe.length > 0;
      meldung.textContent = "Der Besuch wurde NICHT gespeichert: " + fehler.message;
      return;
    }
    besuchStartZeigen("Der Besuch wurde gespeichert. ✅ Die Bestände der Fächer sind jetzt aktualisiert.");
  });
}

// Schreibt den Besuch fest: Zeilen mit Verkauf und Preisen, neuer Bestand pro Fach, Status "abgeschlossen".
// Alles geschieht in einem Zug (Transaktion): Entweder wird alles gespeichert oder nichts.
async function besuchAbschliessen(besuchId, notizText) {
  await besuchSpeicherKette;   // erst fertig speichern, was noch unterwegs ist

  // Alles frisch laden und neu rechnen. Aus der Anzeige wird nichts übernommen.
  const besuch = await db.besuche.get(besuchId);
  if (!besuch || besuch.status !== "Entwurf") throw new Error("Dieser Besuch ist nicht mehr offen.");
  if (besuch.bargeld_entnommen === null || besuch.bargeld_entnommen === undefined) {
    throw new Error("Es wurde noch kein Bargeld eingegeben (Schritt 2).");
  }
  const zeilen = await db.besuchszeilen.where("besuch_id").equals(besuchId).toArray();
  if (zeilen.some((z) => z.bestand_ist === null || z.bestand_ist === undefined)) {
    throw new Error("Es sind noch nicht alle Fächer gezählt (Schritt 1).");
  }
  const faecher = await db.faecher.toArray();
  const produkte = await db.produkte.toArray();
  const faecherNachId = {};
  faecher.forEach((f) => { faecherNachId[f.id] = f; });
  const produkteNachId = {};
  produkte.forEach((p) => { produkteNachId[p.id] = p; });

  const daten = await besuchAbschlussBerechnen(besuch, zeilen, faecherNachId, produkteNachId);
  const fehler = daten.meldungen.filter((m) => m.stufe === "fehler");
  if (fehler.length > 0) throw new Error(fehler[0].text);

  // Die Fächer müssen noch so sein wie beim Start des Besuchs.
  for (const p of daten.posten) {
    const fach = faecherNachId[p.fachId];
    if (fach.produkt_id !== p.produktId || fach.bestand_aktuell !== p.erwartet) {
      throw new Error("Fach " + p.fachNummer + " wurde während des Besuchs verändert. Bitte verwirf den Besuch und starte ihn neu.");
    }
  }

  await db.transaction("rw", db.besuche, db.besuchszeilen, db.faecher, db.schwund, async () => {
    const aktuell = await db.besuche.get(besuchId);
    if (!aktuell || aktuell.status !== "Entwurf") throw new Error("Dieser Besuch wurde bereits gespeichert.");

    for (const p of daten.posten) {
      await db.besuchszeilen.update(p.zeileId, {
        verkauf_roh: p.rohVerkauf,                 // kann negativ sein (Zählfehler); die Warnung kam vorher
        verkauf_berechnet: p.verkauf,              // nie negativ
        verkaufspreis_zum_besuch: p.verkaufspreis,
        einkaufspreis_zum_besuch: p.einkaufspreis,
        umsatz_berechnet: p.umsatz,
        zeitraum_von: p.von,
        zeitraum_bis: p.bis,
        schwund_menge: p.schwund,
        schwund_grund: p.schwundGrund
      });
      // Schwund im Automaten als eigenen Eintrag festhalten (mit Verweis auf den Besuch).
      if (p.schwund > 0) {
        await db.schwund.add({
          datum: p.bis,
          produkt_id: p.produktId,
          fach_id: p.fachId,
          menge: p.schwund,
          grund: p.schwundGrund,
          ort: "Automat",
          besuch_id: besuchId
        });
      }
      // Neuer Bestand im Fach = gezählt + aufgefüllt
      await db.faecher.update(p.fachId, { bestand_aktuell: bestandNachBesuch(p.ist, p.auffuellung) });
    }

    await db.besuche.update(besuchId, {
      status: "abgeschlossen",
      bargeld_erwartet: daten.kasse.erwartet,
      kassendifferenz: daten.differenz,
      notiz: notizText,
      abgeschlossen_am: jetztAlsIso()
    });
  });

  // Eintrag ins Änderungsprotokoll (der Besuch ist neu und abgeschlossen).
  await protokollSchreiben("Besuch", besuchId, "neu", null,
    "Datum: " + datumZeitAnzeigen(besuch.datum_zeit) + "; Verkauf: " + daten.verkaufGesamt + " Stück; Umsatz: " +
    euroText(daten.umsatzGesamt) + "; Auffüllung: " + daten.auffuellGesamt + " Stück; Schwund: " +
    daten.schwundGesamt + " Stück; Kassendifferenz: " + (daten.differenz > 0 ? "+" : "") + euroText(daten.differenz), "");
}
