// Lager und Wareneingang.
//
// Der Lagerbestand eines Produkts wird NICHT von Hand gepflegt, sondern berechnet:
//   Lagerbestand = alle Wareneingänge − alles, was bei gespeicherten Besuchen aufgefüllt wurde − Schwund im Lager.
// Der Einkaufspreis für die Auswertung ist der gleitende Durchschnitt aller Wareneingänge (analytics.js).
//
// Schwund erfassen kommt in Schritt 17. Die Auswertung (Abgänge durch Schwund im Lager) ist hier schon vorbereitet.

let lagerPlatz = null;
let lagerMeldung = "";
let lagerZeichenNr = 0;

bildschirmRegistrieren("lager", {
  titel: "Lager und Wareneingang",
  bereich: "mehr",
  zeichnen: function (platz) {
    lagerPlatz = platz;
    lagerMeldung = "";
    lagerUebersichtZeigen();
  }
});

// ---------- Daten (werden auch vom Besuch benutzt) ----------

// Lädt alles, was man für Lagerbestand und Einkaufspreis braucht.
// Ergebnis: { aktiv, zugaenge: { produktId: [{ tag, menge, preis }] }, abgaenge: { produktId: [{ tag, menge }] } }
// "aktiv" sagt, ob die Lagerprüfung beim Auffüllen eingeschaltet ist (Einstellungen).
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

// ---------- Übersicht ----------
async function lagerUebersichtZeigen() {
  const platz = lagerPlatz;
  const meineNr = ++lagerZeichenNr;
  let produkte;
  let eingaenge;
  let daten;
  try {
    produkte = await db.produkte.toArray();
    eingaenge = await db.wareneingaenge.toArray();
    daten = await lagerDatenLaden();
  } catch (fehler) {
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Das Lager konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== lagerZeichenNr || aktuellerBildschirm !== "lager") return;

  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const heute = heuteAlsIso();

  platz.textContent = "";
  if (lagerMeldung) {
    const ok = elementBauen("p", "meldung-ok", lagerMeldung);
    ok.setAttribute("role", "status");
    platz.appendChild(ok);
    lagerMeldung = "";
  }

  const neu = elementBauen("button", "knopf knopf-gross", "+ Wareneingang erfassen");
  neu.type = "button";
  neu.addEventListener("click", () => lagerFormularZeigen());
  platz.appendChild(neu);

  // ----- Lagerbestand je Produkt -----
  const bestandKarte = elementBauen("section", "karte");
  bestandKarte.appendChild(elementBauen("h2", "", "Lagerbestand"));
  const sichtbar = produkte
    .filter((p) => p.name !== "__TEST__")
    .filter((p) => p.aktiv !== false || lagerBestandVon(daten, p.id) !== 0)
    .sort((a, b) => a.name.localeCompare(b.name, "de"));

  if (sichtbar.length === 0) {
    bestandKarte.appendChild(elementBauen("p", "klein", "Noch keine Produkte. Lege sie zuerst unter „Produkte“ an."));
  } else {
    const liste = elementBauen("ul", "kasse-posten");
    let lagerWert = 0;
    sichtbar.forEach((p) => {
      const bestand = lagerBestandVon(daten, p.id);
      const preis = lagerPreisAmTag(daten, p.id, heute);
      if (bestand > 0) lagerWert += bestand * (preis !== null ? preis : p.einkaufspreis_aktuell);

      const eintrag = elementBauen("li");
      const zeile = elementBauen("div", "kasse-zeile");
      zeile.appendChild(elementBauen("span", "", p.name + (p.aktiv === false ? " (inaktiv)" : "")));
      zeile.appendChild(elementBauen("span", "kasse-wert", bestand + " Stück"));
      eintrag.appendChild(zeile);
      eintrag.appendChild(elementBauen("div", "klein", preis !== null
        ? "Ø Einkaufspreis: " + euroText(preis) + " pro Stück"
        : "Noch kein Wareneingang erfasst. Einkaufspreis laut Produkt: " + euroText(p.einkaufspreis_aktuell)));
      if (bestand < 0) {
        eintrag.appendChild(elementBauen("div", "klein warnung-text",
          "Im Minus: Es wurde mehr aufgefüllt, als eingekauft erfasst ist. Trage fehlende Wareneingänge nach (z. B. dein Anfangsbestand)."));
      }
      liste.appendChild(eintrag);
    });
    bestandKarte.appendChild(liste);

    const summe = elementBauen("div", "kasse-summe");
    summe.appendChild(elementBauen("span", "", "Lagerwert (geschätzt)"));
    summe.appendChild(elementBauen("span", "betrag", euroText(aufCentRunden(lagerWert))));
    bestandKarte.appendChild(summe);
  }
  if (!daten.aktiv) {
    bestandKarte.appendChild(elementBauen("p", "klein",
      "Die Warnung „Lager reicht nicht“ beim Auffüllen ist ausgeschaltet (Mehr, Einstellungen)."));
  }
  platz.appendChild(bestandKarte);

  // ----- Letzte Wareneingänge -----
  const verlaufKarte = elementBauen("section", "karte");
  verlaufKarte.appendChild(elementBauen("h2", "", "Letzte Wareneingänge"));
  if (eingaenge.length === 0) {
    verlaufKarte.appendChild(elementBauen("p", "klein",
      "Noch nichts erfasst. Trage hier ein, was du für den Automaten eingekauft hast und was schon im Lager liegt."));
  } else {
    eingaenge.sort((a, b) => (a.datum !== b.datum ? (a.datum < b.datum ? 1 : -1) : b.id - a.id));
    const liste = elementBauen("ul", "kasse-posten");
    eingaenge.slice(0, 20).forEach((e) => {
      const produkt = produktNachId[e.produkt_id];
      const eintrag = elementBauen("li");
      const zeile = elementBauen("div", "kasse-zeile");
      zeile.appendChild(elementBauen("span", "", datumAnzeigen(e.datum) + " · " + (produkt ? produkt.name : "(unbekanntes Produkt)")));
      zeile.appendChild(elementBauen("span", "kasse-wert", e.menge + " Stück"));
      eintrag.appendChild(zeile);
      eintrag.appendChild(elementBauen("div", "klein",
        euroText(e.einkaufspreis_pro_stueck) + " pro Stück · gesamt " + euroText(e.gesamtpreis !== undefined ? e.gesamtpreis : gesamtpreisAusStueckpreis(e.menge, e.einkaufspreis_pro_stueck))));
      const loeschen = elementBauen("button", "knopf knopf-hell knopf-klein", "Löschen");
      loeschen.type = "button";
      loeschen.addEventListener("click", async () => {
        const sicher = confirm("Diesen Wareneingang löschen?\n\n" + datumAnzeigen(e.datum) + ": " + e.menge + " Stück " +
          (produkt ? produkt.name : "") + "\n\nDer Lagerbestand wird dadurch kleiner.");
        if (!sicher) return;
        try {
          await db.wareneingaenge.delete(e.id);
        } catch (fehler) {
          alert("Der Wareneingang konnte nicht gelöscht werden: " + fehler.message);
          return;
        }
        lagerMeldung = "Der Wareneingang wurde gelöscht.";
        lagerUebersichtZeigen();
      });
      eintrag.appendChild(loeschen);
      liste.appendChild(eintrag);
    });
    verlaufKarte.appendChild(liste);
    if (eingaenge.length > 20) {
      verlaufKarte.appendChild(elementBauen("p", "klein", "Angezeigt werden die letzten 20 von " + eingaenge.length + " Wareneingängen."));
    }
  }
  platz.appendChild(verlaufKarte);
}

// ---------- Wareneingang erfassen ----------
async function lagerFormularZeigen() {
  const platz = lagerPlatz;
  const meineNr = ++lagerZeichenNr;
  let produkte;
  try {
    produkte = await db.produkte.toArray();
  } catch (fehler) {
    lagerUebersichtZeigen();
    return;
  }
  if (meineNr !== lagerZeichenNr || aktuellerBildschirm !== "lager") return;

  produkte = produkte
    .filter((p) => p.name !== "__TEST__" && p.aktiv !== false)
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const heute = heuteAlsIso();

  platz.textContent = "";
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Wareneingang erfassen"));

  if (produkte.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis", "Es gibt noch keine Produkte. Lege sie zuerst unter „Produkte“ an."));
    const zurueck = elementBauen("button", "knopf knopf-hell", "Zurück");
    zurueck.type = "button";
    zurueck.addEventListener("click", () => lagerUebersichtZeigen());
    karte.appendChild(zurueck);
    platz.appendChild(karte);
    return;
  }

  const auswahl = elementBauen("select", "eingabe");
  const leer = elementBauen("option", "", "– bitte wählen –");
  leer.value = "";
  auswahl.appendChild(leer);
  produkte.forEach((p) => {
    const option = elementBauen("option", "", p.name);
    option.value = String(p.id);
    auswahl.appendChild(option);
  });
  karte.appendChild(feldBauen("Produkt", auswahl));

  const datum = elementBauen("input", "eingabe");
  datum.type = "date";
  datum.value = heute;
  datum.max = heute;
  karte.appendChild(feldBauen("Datum des Einkaufs", datum));

  const menge = elementBauen("input", "eingabe");
  menge.type = "text";
  menge.inputMode = "numeric";
  menge.autocomplete = "off";
  karte.appendChild(feldBauen("Menge (Stück)", menge));

  const art = elementBauen("select", "eingabe");
  [["stueck", "Einkaufspreis pro Stück"], ["gesamt", "Einkaufspreis gesamt (für die ganze Menge)"]].forEach(([wert, text]) => {
    const option = elementBauen("option", "", text);
    option.value = wert;
    art.appendChild(option);
  });
  karte.appendChild(feldBauen("Was gibst du an?", art));

  const betrag = elementBauen("input", "eingabe");
  betrag.type = "text";
  betrag.inputMode = "decimal";
  betrag.autocomplete = "off";
  betrag.placeholder = "z. B. 0,40";
  const betragFeld = feldBauen("Betrag (€)", betrag);
  karte.appendChild(betragFeld);

  const vorschau = elementBauen("p", "klein");
  vorschau.setAttribute("role", "status");
  karte.appendChild(vorschau);
  const abweichung = elementBauen("p", "warnung");
  abweichung.hidden = true;
  karte.appendChild(abweichung);

  const fehler = elementBauen("p", "meldung");
  fehler.setAttribute("role", "alert");
  karte.appendChild(fehler);

  const reihe = elementBauen("div", "knopfreihe");
  const speichern = elementBauen("button", "knopf", "Speichern");
  speichern.type = "button";
  const abbrechen = elementBauen("button", "knopf knopf-hell", "Abbrechen");
  abbrechen.type = "button";
  reihe.appendChild(speichern);
  reihe.appendChild(abbrechen);
  karte.appendChild(reihe);
  platz.appendChild(karte);

  // Liest Menge und Betrag. Ergebnis: { menge, proStueck, gesamt } oder null, wenn noch etwas fehlt oder ungültig ist.
  function werteLesen() {
    const mengeText = menge.value.trim();
    if (!/^\d+$/.test(mengeText)) return null;
    const m = Number(mengeText);
    if (m < 1 || m > 99999) return null;
    const b = zahlAusText(betrag.value.trim().replace(/[.,]$/, ""), art.value === "stueck" ? 4 : 2);
    if (b === null || b <= 0 || b > 99999) return null;
    const proStueck = art.value === "stueck" ? b : preisProStueckAusGesamt(b, m);
    const gesamt = art.value === "stueck" ? gesamtpreisAusStueckpreis(m, b) : b;
    return { menge: m, proStueck: proStueck, gesamt: gesamt };
  }

  function vorschauAktualisieren() {
    fehler.textContent = "";
    const werte = werteLesen();
    abweichung.hidden = true;
    if (!werte) {
      vorschau.textContent = "";
      return;
    }
    vorschau.textContent = "= " + euroText(werte.proStueck) + " pro Stück · gesamt " + euroText(werte.gesamt);
    // Stark abweichender Preis? Nur ein Hinweis, kein Verbot.
    const produkt = produktNachId[auswahl.value];
    if (produkt && produkt.einkaufspreis_aktuell > 0) {
      const verhaeltnis = werte.proStueck / produkt.einkaufspreis_aktuell;
      if (verhaeltnis > 1.5 || verhaeltnis < 0.5) {
        abweichung.textContent = "Der Preis weicht stark vom Einkaufspreis im Produkt ab (" + euroText(produkt.einkaufspreis_aktuell) +
          "). Stimmt die Eingabe?";
        abweichung.hidden = false;
      }
    }
  }

  function betragBeschriften() {
    betragFeld.querySelector("label").textContent = art.value === "stueck" ? "Einkaufspreis pro Stück (€)" : "Einkaufspreis gesamt (€)";
  }
  betragBeschriften();

  auswahl.addEventListener("change", () => {
    // Beim Wählen eines Produkts den bekannten Preis vorschlagen, solange noch nichts eingegeben ist.
    const produkt = produktNachId[auswahl.value];
    if (produkt && art.value === "stueck" && betrag.value.trim() === "") {
      betrag.value = String(produkt.einkaufspreis_aktuell).replace(".", ",");
    }
    vorschauAktualisieren();
  });
  art.addEventListener("change", () => { betragBeschriften(); vorschauAktualisieren(); });
  menge.addEventListener("input", vorschauAktualisieren);
  betrag.addEventListener("input", vorschauAktualisieren);

  abbrechen.addEventListener("click", () => lagerUebersichtZeigen());

  speichern.addEventListener("click", async () => {
    fehler.textContent = "";
    if (auswahl.value === "") {
      fehler.textContent = "Bitte wähle ein Produkt.";
      return;
    }
    const tag = datum.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || isNaN(new Date(tag).getTime())) {
      fehler.textContent = "Bitte gib ein gültiges Datum ein.";
      return;
    }
    if (tag > heute) {
      fehler.textContent = "Das Datum darf nicht in der Zukunft liegen.";
      return;
    }
    if (!/^\d+$/.test(menge.value.trim()) || Number(menge.value.trim()) < 1 || Number(menge.value.trim()) > 99999) {
      fehler.textContent = "Die Menge muss eine ganze Zahl von 1 bis 99999 sein.";
      return;
    }
    const werte = werteLesen();
    if (!werte) {
      fehler.textContent = art.value === "stueck"
        ? "Bitte gib den Preis pro Stück in Euro ein, größer als 0 (höchstens 4 Nachkommastellen), z. B. 0,40."
        : "Bitte gib den Gesamtpreis in Euro ein, größer als 0 (höchstens 2 Nachkommastellen), z. B. 24,00.";
      return;
    }

    speichern.disabled = true;
    try {
      await db.wareneingaenge.add({
        datum: tag,
        produkt_id: Number(auswahl.value),
        menge: werte.menge,
        einkaufspreis_pro_stueck: werte.proStueck,
        gesamtpreis: werte.gesamt
      });
    } catch (fehlerObjekt) {
      speichern.disabled = false;
      fehler.textContent = "Speichern fehlgeschlagen: " + fehlerObjekt.message;
      return;
    }
    const produkt = produktNachId[auswahl.value];
    lagerMeldung = "Wareneingang gespeichert: " + werte.menge + " Stück " + (produkt ? produkt.name : "") + ". ✅";
    lagerUebersichtZeigen();
  });
}
