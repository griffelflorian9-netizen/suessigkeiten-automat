// Lager und Wareneingang.
//
// Der Lagerbestand eines Produkts wird NICHT von Hand gepflegt, sondern berechnet:
//   Lagerbestand = alle Wareneingänge − alles, was bei gespeicherten Besuchen aufgefüllt wurde − Schwund im Lager.
// Der Einkaufspreis für die Auswertung ist der gleitende Durchschnitt aller Wareneingänge (analytics.js).
//
// Schwund (abgelaufen, beschädigt, Sonstiges) kann hier für das Lager und den Automaten erfasst werden.
// Schwund im Lager zählt als Abgang im Lagerbestand. Schwund im Automaten wird direkt im Besuch (Schritt 3)
// erfasst oder hier mit Angabe des Fachs; dabei wird der Bestand im Fach sofort kleiner.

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
  let schwundEintraege;
  let faecher;
  let daten;
  try {
    produkte = await db.produkte.toArray();
    eingaenge = await db.wareneingaenge.toArray();
    schwundEintraege = await db.schwund.toArray();
    faecher = await db.faecher.toArray();
    daten = await lagerDatenLaden();
  } catch (fehler) {
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Das Lager konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== lagerZeichenNr || aktuellerBildschirm !== "lager") return;

  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const fachNachId = {};
  faecher.forEach((f) => { fachNachId[f.id] = f; });
  const heute = heuteAlsIso();

  platz.textContent = "";
  if (lagerMeldung) {
    const ok = elementBauen("p", "meldung-ok", lagerMeldung);
    ok.setAttribute("role", "status");
    platz.appendChild(ok);
    lagerMeldung = "";
  }

  const aktionen = elementBauen("div", "lager-aktionen");
  const neu = elementBauen("button", "knopf knopf-gross", "+ Wareneingang erfassen");
  neu.type = "button";
  neu.addEventListener("click", () => lagerFormularZeigen());
  aktionen.appendChild(neu);
  const schwundNeu = elementBauen("button", "knopf knopf-gross", "+ Schwund erfassen");
  schwundNeu.type = "button";
  schwundNeu.addEventListener("click", () => lagerSchwundFormularZeigen());
  aktionen.appendChild(schwundNeu);
  platz.appendChild(aktionen);

  // ----- CSV-Export für Excel (Schritt 35) -----
  const csvMeldung = elementBauen("p", "klein");
  csvMeldung.setAttribute("role", "status");
  const csvReihe = elementBauen("div", "knopfreihe");
  const csvBestandKnopf = elementBauen("button", "knopf knopf-hell knopf-klein", "Lagerbestand als CSV");
  csvBestandKnopf.type = "button";
  csvBestandKnopf.addEventListener("click", () => {
    const zeilen = sichtbar.map((p) => {
      const bestand = lagerBestandVon(daten, p.id);
      const gleitend = lagerPreisAmTag(daten, p.id, heute);
      const preis = gleitend !== null ? gleitend : p.einkaufspreis_aktuell;
      return { name: p.name, bestand: bestand, einkaufspreis: preis, lagerwert: aufCentRunden(bestand * preis) };
    });
    const name = csvDateiname("lagerbestand", jetztAlsIso());
    csvHerunterladen(name, csvLagerbestandBauen(zeilen));
    csvMeldung.textContent = "CSV-Datei heruntergeladen: " + name;
  });
  const csvEingaengeKnopf = elementBauen("button", "knopf knopf-hell knopf-klein", "Wareneingänge als CSV");
  csvEingaengeKnopf.type = "button";
  csvEingaengeKnopf.addEventListener("click", () => {
    const sortiert = eingaenge.slice().sort((a, b) => (a.datum !== b.datum ? (a.datum < b.datum ? 1 : -1) : b.id - a.id));
    const zeilen = sortiert.map((e) => {
      const produkt = produktNachId[e.produkt_id];
      return {
        datum: e.datum, produkt: produkt ? produkt.name : "(unbekanntes Produkt)", menge: e.menge,
        einkaufspreis: e.einkaufspreis_pro_stueck,
        gesamtpreis: e.gesamtpreis !== undefined ? e.gesamtpreis : gesamtpreisAusStueckpreis(e.menge, e.einkaufspreis_pro_stueck)
      };
    });
    const name = csvDateiname("wareneingaenge", jetztAlsIso());
    csvHerunterladen(name, csvWareneingaengeBauen(zeilen));
    csvMeldung.textContent = "CSV-Datei heruntergeladen: " + name;
  });
  csvReihe.appendChild(csvBestandKnopf);
  csvReihe.appendChild(csvEingaengeKnopf);
  platz.appendChild(csvReihe);
  platz.appendChild(csvMeldung);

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
        await protokollSchreiben("Wareneingang", e.id, "gelöscht",
          "Produkt: " + (produkt ? produkt.name : "(unbekanntes Produkt)") + "; Menge: " + e.menge +
          " Stück; Einkaufspreis: " + euroText(e.einkaufspreis_pro_stueck) + " pro Stück; Datum: " + datumAnzeigen(e.datum), null, "");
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

  // ----- Letzte Schwund-Einträge -----
  const schwundKarte = elementBauen("section", "karte");
  schwundKarte.appendChild(elementBauen("h2", "", "Letzte Schwund-Einträge"));
  if (schwundEintraege.length === 0) {
    schwundKarte.appendChild(elementBauen("p", "klein",
      "Noch kein Schwund erfasst. Abgelaufene, beschädigte oder sonst verlorene Ware kannst du hier eintragen."));
  } else {
    schwundEintraege.sort((a, b) => (a.datum !== b.datum ? (a.datum < b.datum ? 1 : -1) : b.id - a.id));
    const liste = elementBauen("ul", "kasse-posten");
    schwundEintraege.slice(0, 20).forEach((s) => {
      const produkt = produktNachId[s.produkt_id];
      const fach = s.ort === "Automat" && s.fach_id ? fachNachId[s.fach_id] : null;
      const eintrag = elementBauen("li");
      const zeile = elementBauen("div", "kasse-zeile");
      zeile.appendChild(elementBauen("span", "", datumAnzeigen(s.datum) + " · " + (produkt ? produkt.name : "(unbekanntes Produkt)")));
      zeile.appendChild(elementBauen("span", "kasse-wert", "−" + s.menge + " Stück"));
      eintrag.appendChild(zeile);
      let info = s.grund + " · " + (s.ort === "Lager" ? "Lager" : "Automat" + (fach ? " Fach " + fach.nummer : ""));
      if (s.besuch_id) info += " · beim Besuch erfasst";
      eintrag.appendChild(elementBauen("div", "klein", info));
      if (s.besuch_id) {
        eintrag.appendChild(elementBauen("div", "klein",
          "Gehört zu einem gespeicherten Besuch. Korrigieren oder stornieren kannst du ihn später im Besuchsprotokoll."));
      } else {
        const loeschen = elementBauen("button", "knopf knopf-hell knopf-klein", "Löschen");
        loeschen.type = "button";
        loeschen.addEventListener("click", async () => {
          const sicher = confirm("Diesen Schwund-Eintrag löschen?\n\n" + datumAnzeigen(s.datum) + ": " + s.menge +
            " Stück " + (produkt ? produkt.name : "") + " (" + s.grund + ")\n\n" +
            (s.ort === "Lager"
              ? "Der Lagerbestand wird dadurch wieder um " + s.menge + " Stück größer."
              : "Der Bestand im Fach wird dadurch wieder um " + s.menge + " Stück größer."));
          if (!sicher) return;
          try {
            await db.transaction("rw", db.schwund, db.faecher, async () => {
              if (s.ort === "Automat" && s.fach_id) {
                const fachJetzt = await db.faecher.get(s.fach_id);
                if (fachJetzt && fachJetzt.produkt_id === s.produkt_id) {
                  await db.faecher.update(fachJetzt.id, { bestand_aktuell: fachJetzt.bestand_aktuell + s.menge });
                } else if (fachJetzt) {
                  throw new Error("Das Produkt steckt nicht mehr in diesem Fach. Der Bestand kann nicht automatisch zurückgebucht werden.");
                }
              }
              await db.schwund.delete(s.id);
            });
          } catch (fehler) {
            alert("Der Schwund-Eintrag konnte nicht gelöscht werden: " + fehler.message);
            return;
          }
          await protokollSchreiben("Schwund", s.id, "gelöscht",
            "Produkt: " + (produkt ? produkt.name : "(unbekanntes Produkt)") + "; Menge: " + s.menge +
            " Stück; Grund: " + s.grund + "; Ort: " + (s.ort === "Lager" ? "Lager" : "Automat" + (fach ? " Fach " + fach.nummer : "")) +
            "; Datum: " + datumAnzeigen(s.datum), null, "");
          lagerMeldung = "Der Schwund-Eintrag wurde gelöscht.";
          lagerUebersichtZeigen();
        });
        eintrag.appendChild(loeschen);
      }
      liste.appendChild(eintrag);
    });
    schwundKarte.appendChild(liste);
    if (schwundEintraege.length > 20) {
      schwundKarte.appendChild(elementBauen("p", "klein", "Angezeigt werden die letzten 20 von " + schwundEintraege.length + " Schwund-Einträgen."));
    }
  }
  platz.appendChild(schwundKarte);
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
    let neuerEingangId = null;
    try {
      neuerEingangId = await db.wareneingaenge.add({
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
    await protokollSchreiben("Wareneingang", neuerEingangId, "neu", null,
      "Produkt: " + (produkt ? produkt.name : "(unbekanntes Produkt)") + "; Menge: " + werte.menge +
      " Stück; Einkaufspreis: " + euroText(werte.proStueck) + " pro Stück (gesamt " + euroText(werte.gesamt) +
      "); Datum: " + datumAnzeigen(tag), "");
    lagerMeldung = "Wareneingang gespeichert: " + werte.menge + " Stück " + (produkt ? produkt.name : "") + ". ✅";
    lagerUebersichtZeigen();
  });
}

// ---------- Schwund erfassen ----------
async function lagerSchwundFormularZeigen() {
  const platz = lagerPlatz;
  const meineNr = ++lagerZeichenNr;
  let produkte;
  let faecher;
  let daten;
  try {
    produkte = await db.produkte.toArray();
    faecher = await db.faecher.toArray();
    daten = await lagerDatenLaden();
  } catch (fehler) {
    lagerUebersichtZeigen();
    return;
  }
  if (meineNr !== lagerZeichenNr || aktuellerBildschirm !== "lager") return;

  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const fachNachId = {};
  faecher.forEach((f) => { fachNachId[f.id] = f; });
  const waehlbareProdukte = produkte
    .filter((p) => p.name !== "__TEST__" && p.aktiv !== false)
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const belegteFaecher = faecher
    .filter((f) => f.produkt_id !== null && produktNachId[f.produkt_id])
    .sort((a, b) => a.nummer - b.nummer);
  const heute = heuteAlsIso();

  platz.textContent = "";
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Schwund erfassen"));
  karte.appendChild(elementBauen("p", "klein",
    "Abgelaufene, beschädigte oder sonst verlorene Ware. Schwund im Lager wird vom Lagerbestand abgezogen. " +
    "Schwund im Automaten wird vom Bestand des Fachs abgezogen und zählt nicht als Verkauf."));

  if (waehlbareProdukte.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis", "Es gibt noch keine Produkte. Lege sie zuerst unter „Produkte“ an."));
    const zurueckLeer = elementBauen("button", "knopf knopf-hell", "Zurück");
    zurueckLeer.type = "button";
    zurueckLeer.addEventListener("click", () => lagerUebersichtZeigen());
    karte.appendChild(zurueckLeer);
    platz.appendChild(karte);
    return;
  }

  // ----- Ort -----
  const ort = elementBauen("select", "eingabe");
  [["Lager", "Lager"], ["Automat", "Automat (Fach)"]].forEach(([wert, text]) => {
    const option = elementBauen("option", "", text);
    option.value = wert;
    ort.appendChild(option);
  });
  karte.appendChild(feldBauen("Wo ist der Schwund?", ort));

  // ----- Produkt (Lager) -----
  const produktAuswahl = elementBauen("select", "eingabe");
  const leer = elementBauen("option", "", "– bitte wählen –");
  leer.value = "";
  produktAuswahl.appendChild(leer);
  waehlbareProdukte.forEach((p) => {
    const option = elementBauen("option", "", p.name);
    option.value = String(p.id);
    produktAuswahl.appendChild(option);
  });
  const produktFeld = feldBauen("Produkt", produktAuswahl);
  karte.appendChild(produktFeld);

  // ----- Fach (Automat) -----
  const fachAuswahl = elementBauen("select", "eingabe");
  const leerFach = elementBauen("option", "", "– bitte wählen –");
  leerFach.value = "";
  fachAuswahl.appendChild(leerFach);
  belegteFaecher.forEach((f) => {
    const produkt = produktNachId[f.produkt_id];
    const option = elementBauen("option", "", "Fach " + f.nummer + " · " + produkt.name + " (" + f.bestand_aktuell + " Stück)");
    option.value = String(f.id);
    fachAuswahl.appendChild(option);
  });
  const fachFeld = feldBauen("Fach", fachAuswahl, belegteFaecher.length === 0
    ? "Noch kein Fach hat ein Produkt. Weise zuerst unter „Fächer“ Produkte zu."
    : "Der Bestand des gewählten Fachs wird sofort um die Menge verringert.");
  karte.appendChild(fachFeld);

  const datum = elementBauen("input", "eingabe");
  datum.type = "date";
  datum.value = heute;
  datum.max = heute;
  karte.appendChild(feldBauen("Datum", datum));

  const menge = elementBauen("input", "eingabe");
  menge.type = "text";
  menge.inputMode = "numeric";
  menge.autocomplete = "off";
  karte.appendChild(feldBauen("Menge (Stück)", menge));

  const grund = elementBauen("select", "eingabe");
  SCHWUND_GRUENDE.forEach((g) => {
    const option = elementBauen("option", "", g);
    option.value = g;
    grund.appendChild(option);
  });
  karte.appendChild(feldBauen("Grund", grund));

  const info = elementBauen("p", "klein");
  info.setAttribute("role", "status");
  karte.appendChild(info);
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

  function ansichtAktualisieren() {
    const istLager = ort.value === "Lager";
    produktFeld.hidden = !istLager;
    fachFeld.hidden = istLager;
    info.textContent = istLager
      ? "Der Schwund wird vom Lagerbestand abgezogen."
      : "Der Schwund wird vom Bestand des Fachs abgezogen.";
    fehler.textContent = "";
  }
  ort.addEventListener("change", ansichtAktualisieren);
  ansichtAktualisieren();

  abbrechen.addEventListener("click", () => lagerUebersichtZeigen());

  speichern.addEventListener("click", async () => {
    fehler.textContent = "";
    const istLager = ort.value === "Lager";
    const tag = datum.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || isNaN(new Date(tag).getTime())) {
      fehler.textContent = "Bitte gib ein gültiges Datum ein.";
      return;
    }
    if (tag > heute) {
      fehler.textContent = "Das Datum darf nicht in der Zukunft liegen.";
      return;
    }
    const mengeText = menge.value.trim();
    if (!/^\d+$/.test(mengeText) || Number(mengeText) < 1 || Number(mengeText) > 99999) {
      fehler.textContent = "Die Menge muss eine ganze Zahl von 1 bis 99999 sein.";
      return;
    }
    const schwundMenge = Number(mengeText);
    if (!SCHWUND_GRUENDE.includes(grund.value)) {
      fehler.textContent = "Bitte wähle einen Grund.";
      return;
    }

    if (istLager) {
      if (produktAuswahl.value === "") {
        fehler.textContent = "Bitte wähle ein Produkt.";
        return;
      }
      const produktId = Number(produktAuswahl.value);
      const produkt = produktNachId[produktId];
      const bestand = lagerBestandVon(daten, produktId);
      if (pruefeSchwundGegenBestand("im Lager", produkt ? produkt.name : "", schwundMenge, bestand).length > 0) {
        const weiter = confirm("Im Lager sind laut App nur " + bestand + " Stück „" + (produkt ? produkt.name : "") +
          "“ erfasst.\n\nDu willst " + schwundMenge + " Stück Schwund buchen. Trotzdem speichern?\n\n" +
          "Trage fehlende Wareneingänge nach, wenn das Lager in Wirklichkeit größer ist.");
        if (!weiter) return;
      }
      speichern.disabled = true;
      let neuerSchwundId = null;
      try {
        neuerSchwundId = await db.schwund.add({
          datum: tag,
          produkt_id: produktId,
          menge: schwundMenge,
          grund: grund.value,
          ort: "Lager"
        });
      } catch (fehlerObjekt) {
        speichern.disabled = false;
        fehler.textContent = "Speichern fehlgeschlagen: " + fehlerObjekt.message;
        return;
      }
      await protokollSchreiben("Schwund", neuerSchwundId, "neu", null,
        "Produkt: " + (produkt ? produkt.name : "(unbekanntes Produkt)") + "; Menge: " + schwundMenge +
        " Stück; Grund: " + grund.value + "; Ort: Lager; Datum: " + datumAnzeigen(tag), "");
      lagerMeldung = "Schwund gespeichert: " + schwundMenge + " Stück " + (produkt ? produkt.name : "") +
        " (" + grund.value + ", Lager). ✅";
      lagerUebersichtZeigen();
      return;
    }

    // ----- Automat -----
    if (fachAuswahl.value === "") {
      fehler.textContent = belegteFaecher.length === 0
        ? "Noch kein Fach hat ein Produkt. Weise zuerst unter „Fächer“ Produkte zu."
        : "Bitte wähle ein Fach.";
      return;
    }
    const offenerBesuch = await besuchEntwurfLaden();
    if (offenerBesuch) {
      fehler.textContent = "Es gibt einen unfertigen Besuch. Erfasse den Schwund dort in Schritt 3 oder schließe den Besuch zuerst.";
      return;
    }
    const fachId = Number(fachAuswahl.value);
    const fach = await db.faecher.get(fachId);
    if (!fach || fach.produkt_id === null) {
      fehler.textContent = "Dieses Fach hat kein Produkt mehr. Bitte lade die Seite neu.";
      return;
    }
    if (schwundMenge > fach.bestand_aktuell) {
      fehler.textContent = "In Fach " + fach.nummer + " liegen laut App nur " + fach.bestand_aktuell +
        " Stück. Mehr Schwund geht nicht. Bitte prüfe den Bestand beim nächsten Besuch.";
      return;
    }
    const produkt = produktNachId[fach.produkt_id];
    speichern.disabled = true;
    let neuerSchwundId = null;
    try {
      await db.transaction("rw", db.schwund, db.faecher, async () => {
        const fachJetzt = await db.faecher.get(fachId);
        if (!fachJetzt || fachJetzt.produkt_id !== fach.produkt_id || fachJetzt.bestand_aktuell !== fach.bestand_aktuell) {
          throw new Error("Das Fach wurde inzwischen geändert. Bitte lade die Seite neu.");
        }
        await db.faecher.update(fachId, { bestand_aktuell: fachJetzt.bestand_aktuell - schwundMenge });
        neuerSchwundId = await db.schwund.add({
          datum: tag,
          produkt_id: fachJetzt.produkt_id,
          fach_id: fachId,
          menge: schwundMenge,
          grund: grund.value,
          ort: "Automat"
        });
      });
    } catch (fehlerObjekt) {
      speichern.disabled = false;
      fehler.textContent = "Speichern fehlgeschlagen: " + fehlerObjekt.message;
      return;
    }
    await protokollSchreiben("Schwund", neuerSchwundId, "neu", null,
      "Produkt: " + (produkt ? produkt.name : "(unbekanntes Produkt)") + "; Menge: " + schwundMenge +
      " Stück; Grund: " + grund.value + "; Ort: Automat Fach " + fach.nummer + "; Datum: " + datumAnzeigen(tag), "");
    lagerMeldung = "Schwund gespeichert: " + schwundMenge + " Stück " + (produkt ? produkt.name : "") +
      " (" + grund.value + ", Automat Fach " + fach.nummer + "). Der Bestand im Fach ist jetzt " + (fach.bestand_aktuell - schwundMenge) + ". ✅";
    lagerUebersichtZeigen();
  });
}
