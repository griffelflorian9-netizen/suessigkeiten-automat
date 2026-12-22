// Besuchsprotokoll: Liste aller gespeicherten Besuche mit Datum, Verkauf und Kassendifferenz.
// Tippen auf einen Besuch öffnet die Detailansicht mit allen Fächern und Preisen.
// Entwürfe (unfertige Besuche) erscheinen hier nicht.
// Den jeweils letzten Besuch kann man stornieren (Schritt 21).
// Gespeicherte Besuche kann man korrigieren (Schritt 22): Die App rechnet den Besuch neu und alle Folgebesuche,
// deren erwarteter Bestand sich dadurch ändert. Jede Korrektur braucht eine Begründung.

let protokollPlatz = null;
let protokollMeldung = "";
let protokollDetailMeldung = "";
let protokollZeichenNr = 0;

bildschirmRegistrieren("protokoll", {
  titel: "Besuchsprotokoll",
  bereich: "mehr",
  zeichnen: function (platz) {
    protokollPlatz = platz;
    protokollMeldung = "";
    protokollListeZeigen();
  }
});

// Differenz mit Vorzeichen, z. B. "+1,00 €", "-5,00 €" oder "0,00 €". Ohne Wert: "–".
function protokollDifferenzText(differenz) {
  if (typeof differenz !== "number") return "–";
  return (differenz > 0 ? "+" : "") + euroText(differenz);
}

// ---------- Liste ----------
async function protokollListeZeigen() {
  const platz = protokollPlatz;
  const meineNr = ++protokollZeichenNr;
  let besuche;
  let zeilen;
  let entwurf;
  try {
    besuche = await db.besuche.toArray();
    zeilen = await db.besuchszeilen.toArray();
    entwurf = await besuchEntwurfLaden();
  } catch (fehler) {
    if (meineNr !== protokollZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Das Besuchsprotokoll konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== protokollZeichenNr || aktuellerBildschirm !== "protokoll") return;

  const zeilenNachBesuch = {};
  zeilen.forEach((z) => {
    if (!zeilenNachBesuch[z.besuch_id]) zeilenNachBesuch[z.besuch_id] = [];
    zeilenNachBesuch[z.besuch_id].push(z);
  });

  const gespeichert = besuche
    .filter((b) => b.status === "abgeschlossen" || b.status === "storniert")
    .sort((a, b) => (a.datum_zeit !== b.datum_zeit ? (a.datum_zeit < b.datum_zeit ? 1 : -1) : b.id - a.id));
  const anzahlStorniert = gespeichert.filter((b) => b.status === "storniert").length;

  platz.textContent = "";
  if (protokollMeldung) {
    const meldung = elementBauen("p", "meldung-ok", protokollMeldung);
    meldung.setAttribute("role", "status");
    platz.appendChild(meldung);
    protokollMeldung = "";
  }

  const kopf = elementBauen("section", "karte");
  kopf.appendChild(elementBauen("h2", "", "Besuchsprotokoll"));
  kopf.appendChild(elementBauen("p", "klein",
    gespeichert.length === 0
      ? "Noch keine gespeicherten Besuche."
      : gespeichert.length + (gespeichert.length === 1 ? " Besuch" : " Besuche") +
        (anzahlStorniert > 0 ? " · davon " + anzahlStorniert + " storniert" : "") +
        " · Tippe auf einen Besuch, um die Einzelheiten zu sehen."));
  if (entwurf) {
    kopf.appendChild(elementBauen("p", "hinweis",
      "Es gibt einen unfertigen Besuch (Entwurf). Er erscheint hier erst, wenn du ihn speicherst. Weiter geht es unter „Besuch“."));
    const weiter = elementBauen("a", "knopf knopf-hell knopf-klein", "Zum offenen Besuch");
    weiter.href = "#besuch";
    kopf.appendChild(weiter);
  }
  if (gespeichert.length > 0) {
    // CSV-Export für Excel (Schritt 35)
    const csvMeldung = elementBauen("p", "klein");
    csvMeldung.setAttribute("role", "status");
    const csvKnopf = elementBauen("button", "knopf knopf-hell knopf-klein", "Besuche als CSV für Excel");
    csvKnopf.type = "button";
    csvKnopf.addEventListener("click", () => {
      const name = csvDateiname("besuche", jetztAlsIso());
      csvHerunterladen(name, csvBesucheBauen(besuche, zeilen));
      csvMeldung.textContent = "CSV-Datei heruntergeladen: " + name;
    });
    kopf.appendChild(csvKnopf);
    kopf.appendChild(csvMeldung);
  }
  platz.appendChild(kopf);

  if (gespeichert.length === 0) {
    const los = elementBauen("a", "knopf knopf-gross", "Neuer Besuch");
    los.href = "#besuch";
    platz.appendChild(los);
    return;
  }

  const liste = elementBauen("div", "protokoll-liste");
  gespeichert.forEach((b) => {
    const summen = besuchSummen(zeilenNachBesuch[b.id] || []);
    const eintrag = elementBauen("button", "protokoll-eintrag" + (b.status === "storniert" ? " storniert" : ""));
    eintrag.type = "button";
    eintrag.setAttribute("aria-label", "Besuch vom " + datumZeitAnzeigen(b.datum_zeit) + " öffnen");

    const oben = elementBauen("div", "protokoll-kopf");
    oben.appendChild(elementBauen("span", "", datumZeitAnzeigen(b.datum_zeit)));
    if (b.status === "storniert") oben.appendChild(elementBauen("span", "badge badge-rot", "storniert"));
    eintrag.appendChild(oben);

    const zeile1 = elementBauen("div", "protokoll-zeile");
    zeile1.appendChild(elementBauen("span", "", "Verkauf: " + summen.verkaufStueck + " Stück · " + euroText(summen.umsatz)));
    eintrag.appendChild(zeile1);

    const zeile2 = elementBauen("div", "protokoll-zeile");
    zeile2.appendChild(elementBauen("span", "klein", "Kassendifferenz: " + protokollDifferenzText(b.kassendifferenz)));
    eintrag.appendChild(zeile2);

    eintrag.addEventListener("click", () => protokollDetailZeigen(b.id));
    liste.appendChild(eintrag);
  });
  platz.appendChild(liste);
}

// ---------- Detailansicht ----------
async function protokollDetailZeigen(besuchId) {
  const platz = protokollPlatz;
  const meineNr = ++protokollZeichenNr;
  let besuch;
  let zeilen;
  let produkte;
  let faecher;
  let alleBesuche;
  let toleranzProzent;
  let toleranzEuro;
  try {
    besuch = await db.besuche.get(besuchId);
    zeilen = await db.besuchszeilen.where("besuch_id").equals(besuchId).toArray();
    produkte = await db.produkte.toArray();
    faecher = await db.faecher.toArray();
    alleBesuche = await db.besuche.toArray();
    toleranzProzent = await einstellungLesen("kassentoleranz_prozent");
    toleranzEuro = await einstellungLesen("kassentoleranz_euro");
  } catch (fehler) {
    if (meineNr !== protokollZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Der Besuch konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== protokollZeichenNr || aktuellerBildschirm !== "protokoll") return;
  if (!besuch || (besuch.status !== "abgeschlossen" && besuch.status !== "storniert")) {
    await protokollListeZeigen();
    return;
  }

  const fachNachId = {};
  faecher.forEach((f) => { fachNachId[f.id] = f; });
  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const fachNummer = (z) => (fachNachId[z.fach_id] ? fachNachId[z.fach_id].nummer : 0);
  zeilen.sort((a, b) => fachNummer(a) - fachNummer(b) || a.id - b.id);

  const summen = besuchSummen(zeilen);

  function zurueckKnopfBauen() {
    const knopf = elementBauen("button", "knopf knopf-hell", "‹ Zurück zur Liste");
    knopf.type = "button";
    knopf.addEventListener("click", () => protokollListeZeigen());
    return knopf;
  }

  platz.textContent = "";
  platz.appendChild(zurueckKnopfBauen());
  if (protokollDetailMeldung) {
    const okMeldung = elementBauen("p", "meldung-ok", protokollDetailMeldung);
    okMeldung.setAttribute("role", "status");
    platz.appendChild(okMeldung);
    protokollDetailMeldung = "";
  }

  // ----- Kopf -----
  const kopf = elementBauen("section", "karte");
  kopf.appendChild(elementBauen("h2", "", "Besuch vom " + datumZeitAnzeigen(besuch.datum_zeit)));
  if (besuch.status === "storniert") {
    kopf.appendChild(elementBauen("span", "badge badge-rot", "storniert"));
  }
  const zeitraeume = zeilen.filter((z) => z.zeitraum_von && z.zeitraum_bis);
  if (zeitraeume.length > 0) {
    const von = zeitraeume.map((z) => z.zeitraum_von).sort()[0];
    const bis = zeitraeume.map((z) => z.zeitraum_bis).sort()[zeitraeume.length - 1];
    kopf.appendChild(elementBauen("p", "klein",
      "Zeitraum dieses Besuchs: " + datumAnzeigen(von) + " – " + datumAnzeigen(bis)));
  }
  if (besuch.notiz) {
    kopf.appendChild(elementBauen("p", "", "Notiz: " + besuch.notiz));
  }
  if (besuch.status === "storniert") {
    kopf.appendChild(elementBauen("p", "hinweis",
      "Dieser Besuch ist storniert. Er bleibt im Protokoll sichtbar, zählt aber nicht mehr für die Auswertungen."));
  }
  platz.appendChild(kopf);

  // ----- Übersicht -----
  const uebersicht = elementBauen("section", "karte");
  uebersicht.appendChild(elementBauen("h2", "", "Übersicht"));
  const listeU = elementBauen("ul", "kasse-posten");
  [
    ["Verkauf", summen.verkaufStueck + " Stück · " + euroText(summen.umsatz)],
    ["Aufgefüllt", summen.auffuellStueck + " Stück"],
    ["Schwund", summen.schwundStueck + " Stück"]
  ].forEach(([name, wert]) => {
    const eintrag = elementBauen("li");
    const zeile = elementBauen("div", "kasse-zeile");
    zeile.appendChild(elementBauen("span", "", name));
    zeile.appendChild(elementBauen("span", "kasse-wert", wert));
    eintrag.appendChild(zeile);
    listeU.appendChild(eintrag);
  });
  uebersicht.appendChild(listeU);

  if (typeof besuch.bargeld_entnommen === "number" && typeof besuch.bargeld_erwartet === "number") {
    const differenz = typeof besuch.kassendifferenz === "number"
      ? besuch.kassendifferenz
      : kassendifferenz(besuch.bargeld_entnommen, besuch.bargeld_erwartet);
    const auffaellig = kassendifferenzAuffaellig(differenz, besuch.bargeld_erwartet, toleranzProzent, toleranzEuro);
    const box = elementBauen("div", "kasse-diff " + (differenz === 0 ? "gut" : auffaellig ? "auffaellig" : "leicht"));
    box.appendChild(elementBauen("div", "klein",
      "Gezählt " + euroText(besuch.bargeld_entnommen) + " · Erwartet " + euroText(besuch.bargeld_erwartet)));
    box.appendChild(elementBauen("div", "kasse-diff-zahl", "Differenz: " + protokollDifferenzText(differenz)));
    uebersicht.appendChild(box);
  }
  platz.appendChild(uebersicht);

  // ----- Fächer -----
  const faecherKarte = elementBauen("section", "karte");
  faecherKarte.appendChild(elementBauen("h2", "", "Fächer"));
  if (zeilen.length === 0) {
    faecherKarte.appendChild(elementBauen("p", "klein", "Zu diesem Besuch sind keine Zeilen gespeichert."));
  } else {
    const listeF = elementBauen("ul", "kasse-posten");
    zeilen.forEach((z) => {
      const fach = fachNachId[z.fach_id];
      const produkt = produktNachId[z.produkt_id];
      const eintrag = elementBauen("li");
      const zeile = elementBauen("div", "kasse-zeile");
      zeile.appendChild(elementBauen("span", "",
        "Fach " + (fach ? fach.nummer : "?") + " · " + (produkt ? produkt.name : "(unbekanntes Produkt)")));
      zeile.appendChild(elementBauen("span", "kasse-wert",
        (typeof z.verkauf_berechnet === "number" ? z.verkauf_berechnet : 0) + " Stück · " +
        euroText(typeof z.umsatz_berechnet === "number" ? z.umsatz_berechnet : 0)));
      eintrag.appendChild(zeile);

      const teile = [];
      if (typeof z.bestand_erwartet === "number") teile.push("erwartet " + z.bestand_erwartet);
      if (typeof z.bestand_ist === "number") teile.push("gezählt " + z.bestand_ist);
      if (z.auffuellmenge > 0) teile.push("aufgefüllt +" + z.auffuellmenge);
      if (z.schwund_menge > 0) {
        teile.push("Schwund " + z.schwund_menge + (z.schwund_grund ? " (" + z.schwund_grund + ")" : ""));
      }
      if (teile.length > 0) eintrag.appendChild(elementBauen("div", "klein", teile.join(" · ")));

      const preise = [];
      if (typeof z.verkaufspreis_zum_besuch === "number") preise.push("Verkaufspreis " + euroText(z.verkaufspreis_zum_besuch));
      if (typeof z.einkaufspreis_zum_besuch === "number") preise.push("Einkaufspreis " + euroText(z.einkaufspreis_zum_besuch));
      if (preise.length > 0) eintrag.appendChild(elementBauen("div", "klein", "Preis beim Besuch: " + preise.join(" · ")));

      listeF.appendChild(eintrag);
    });
    faecherKarte.appendChild(listeF);
  }
  platz.appendChild(faecherKarte);

  // ----- Aktionen (Korrigieren und Stornieren) -----
  if (besuch.status === "abgeschlossen") {
    const letzterAbgeschlossener = alleBesuche
      .filter((b) => b.status === "abgeschlossen")
      .sort((a, b) => (a.datum_zeit !== b.datum_zeit ? (a.datum_zeit < b.datum_zeit ? 1 : -1) : b.id - a.id))[0];
    const istLetzter = !!letzterAbgeschlossener && letzterAbgeschlossener.id === besuch.id;

    const aktionKarte = elementBauen("section", "karte");
    aktionKarte.appendChild(elementBauen("h2", "", "Aktionen"));

    aktionKarte.appendChild(elementBauen("p", "klein",
      "Korrigieren: Du kannst gezählten Bestand, Auffüllung, Schwund, entnommenes Bargeld und Notiz ändern. " +
      "Die App rechnet den Besuch neu. Ändert sich dadurch der Bestand nach dem Besuch, rechnet sie auch alle Folgebesuche neu. " +
      "Für jede Korrektur ist eine Begründung nötig."));
    const korrigieren = elementBauen("button", "knopf knopf-hell", "Besuch korrigieren");
    korrigieren.type = "button";
    korrigieren.addEventListener("click", () => protokollKorrekturZeigen(besuch.id));
    aktionKarte.appendChild(korrigieren);

    if (istLetzter) {
      aktionKarte.appendChild(elementBauen("p", "klein",
        "Stornieren bedeutet: Der Besuch bleibt im Protokoll sichtbar, zählt aber nicht mehr. Die Fachbestände gehen auf den Stand vor diesem Besuch zurück, " +
        "die Auffüllung wird im Lager zurückgebucht und die Schwund-Einträge dieses Besuchs werden entfernt."));

      const meldung = elementBauen("p", "meldung");
      meldung.setAttribute("role", "alert");
      const storno = elementBauen("button", "knopf knopf-hell", "Besuch stornieren");
      storno.type = "button";
      storno.addEventListener("click", async () => {
        meldung.textContent = "";
        const summen = besuchSummen(zeilen);
        const sicher = confirm(
          "Diesen Besuch stornieren?\n\n" +
          "Der Besuch bleibt im Protokoll sichtbar, zählt aber nicht mehr.\n\n" +
          "• Verkauf rückgängig: " + summen.verkaufStueck + " Stück (" + euroText(summen.umsatz) + ")\n" +
          "• Auffüllung aus dem Lager wird zurückgebucht: " + summen.auffuellStueck + " Stück\n" +
          "• Fachbestände gehen auf den Stand vor diesem Besuch zurück\n" +
          "• Schwund-Einträge dieses Besuchs werden entfernt\n\n" +
          "Das lässt sich nicht rückgängig machen."
        );
        if (!sicher) return;
        storno.disabled = true;
        try {
          await protokollBesuchStornieren(besuch.id);
        } catch (fehler) {
          storno.disabled = false;
          meldung.textContent = "Der Besuch wurde NICHT storniert: " + fehler.message;
          return;
        }
        protokollMeldung = "Der Besuch wurde storniert. ✅ Die Fachbestände sind wieder auf dem Stand vor diesem Besuch.";
        protokollListeZeigen();
      });
      aktionKarte.appendChild(storno);
      aktionKarte.appendChild(meldung);
    } else {
      aktionKarte.appendChild(elementBauen("p", "klein",
        "Nur der jeweils letzte gespeicherte Besuch lässt sich einfach stornieren. Frühere Besuche kannst du korrigieren; " +
        "dabei werden alle Folgebesuche neu berechnet."));
    }
    platz.appendChild(aktionKarte);
  }
  platz.appendChild(zurueckKnopfBauen());
}

// Storniert den letzten abgeschlossenen Besuch:
// Status auf "storniert", Fachbestände auf den Stand vor dem Besuch zurück, Schwund-Einträge des Besuchs entfernen.
// Die Auffüllung zählt danach nicht mehr als Abgang im Lager (das Lager wird aus den abgeschlossenen Besuchen berechnet).
async function protokollBesuchStornieren(besuchId) {
  const entwurf = await besuchEntwurfLaden();
  if (entwurf) {
    throw new Error("Es gibt einen unfertigen Besuch. Schließe oder verwirf ihn zuerst unter „Besuch“.");
  }

  const alleBesuche = await db.besuche.toArray();
  const letzter = alleBesuche
    .filter((b) => b.status === "abgeschlossen")
    .sort((a, b) => (a.datum_zeit !== b.datum_zeit ? (a.datum_zeit < b.datum_zeit ? 1 : -1) : b.id - a.id))[0];
  if (!letzter || letzter.id !== besuchId) {
    throw new Error("Nur der jeweils letzte gespeicherte Besuch lässt sich stornieren.");
  }

  let altText = "";
  let anzahlFaecher = 0;
  let anzahlSchwund = 0;
  await db.transaction("rw", db.besuche, db.besuchszeilen, db.faecher, db.schwund, async () => {
    const besuch = await db.besuche.get(besuchId);
    if (!besuch || besuch.status !== "abgeschlossen") throw new Error("Dieser Besuch ist nicht mehr offen.");
    const zeilen = await db.besuchszeilen.where("besuch_id").equals(besuchId).toArray();
    const summen = besuchSummen(zeilen);
    altText = "Status: abgeschlossen; Verkauf: " + summen.verkaufStueck + " Stück; Umsatz: " +
      euroText(summen.umsatz) + "; Kassendifferenz: " + protokollDifferenzText(besuch.kassendifferenz);

    for (const zeile of zeilen) {
      const fach = await db.faecher.get(zeile.fach_id);
      // Nur zurückbuchen, wenn das Fach noch dasselbe Produkt hat (sonst würde das falsche Produkt geändert).
      if (fach && fach.produkt_id === zeile.produkt_id) {
        await db.faecher.update(fach.id, { bestand_aktuell: zeile.bestand_erwartet });
        anzahlFaecher++;
      }
    }
    anzahlSchwund = await db.schwund.where("besuch_id").equals(besuchId).count();
    await db.schwund.where("besuch_id").equals(besuchId).delete();
    await db.besuche.update(besuchId, { status: "storniert", storniert_am: jetztAlsIso() });
  });

  await protokollSchreiben("Besuch", besuchId, "storniert", altText,
    "Status: storniert; Fachbestände wie vor dem Besuch (" + anzahlFaecher + " Fächer); Schwund-Einträge entfernt: " + anzahlSchwund, "");
}

// ---------- Korrigieren (Schritt 22) ----------

// Preishistorie einer Art (Verkauf) für ein Produkt.
function protokollHistorieVerkauf(historie, produktId) {
  return historie.filter((h) => h.produkt_id === produktId && h.art === "Verkauf");
}

// Kurztext eines Besuchs für das Änderungsprotokoll.
function protokollBesuchText(summen, bargeld, erwartet, differenz) {
  return "Verkauf: " + summen.verkaufStueck + " Stück; Umsatz: " + euroText(summen.umsatz) +
    "; Auffüllung: " + summen.auffuellStueck + " Stück; Schwund: " + summen.schwundStueck + " Stück; Entnommen: " +
    (typeof bargeld === "number" ? euroText(bargeld) : "–") + "; Erwartet: " +
    (typeof erwartet === "number" ? euroText(erwartet) : "–") + "; Kassendifferenz: " + protokollDifferenzText(differenz);
}

// Kurztext eines neu berechneten Folgebesuchs für das Änderungsprotokoll.
function protokollFolgeText(summen, erwartet, differenz) {
  return "Verkauf: " + summen.verkaufStueck + " Stück; Umsatz: " + euroText(summen.umsatz) +
    "; Erwartet in der Kasse: " + (typeof erwartet === "number" ? euroText(erwartet) : "–") +
    "; Kassendifferenz: " + protokollDifferenzText(differenz);
}

// Korrigiert einen gespeicherten Besuch:
// - rechnet den Besuch neu (Verkauf, Umsatz, erwartetes Bargeld, Kassendifferenz),
// - schreibt die Schwund-Einträge des Besuchs neu,
// - rechnet Folgebesuche neu, deren erwarteter Bestand sich ändert,
// - passt den aktuellen Fachbestand an, wenn dieser Besuch der letzte für das Fach war,
// - schreibt ins Änderungsprotokoll (mit Begründung).
// korrektur: { zeilen: [{ zeileId, bestand_ist, auffuellmenge, schwund_menge, schwund_grund }], bargeld_entnommen, notiz }
async function protokollBesuchKorrigieren(besuchId, korrektur, begruendung) {
  const entwurf = await besuchEntwurfLaden();
  if (entwurf) {
    throw new Error("Es gibt einen unfertigen Besuch. Schließe oder verwirf ihn zuerst unter „Besuch“.");
  }
  const bgr = (begruendung || "").trim();
  if (bgr === "") throw new Error("Bitte gib eine Begründung für die Korrektur ein.");
  if (!korrektur || !Array.isArray(korrektur.zeilen)) throw new Error("Die Korrektur ist unvollständig.");

  const historieAlle = await db.preishistorie.toArray();
  let ergebnis = { geaenderteFolge: 0, folgeLogs: [], altText: "", neuText: "", besuchDatum: "" };

  await db.transaction("rw", [db.besuche, db.besuchszeilen, db.faecher, db.schwund], async () => {
    const alleBesuche = await db.besuche.toArray();
    const kette = alleBesuche
      .filter((b) => b.status === "abgeschlossen")
      .sort((a, b) => (a.datum_zeit !== b.datum_zeit ? (a.datum_zeit < b.datum_zeit ? -1 : 1) : a.id - b.id));
    const pos = kette.findIndex((b) => b.id === besuchId);
    if (pos < 0) throw new Error("Nur gespeicherte Besuche lassen sich korrigieren. Stornierte Besuche bleiben storniert.");
    const besuch = await db.besuche.get(besuchId);
    if (!besuch || besuch.status !== "abgeschlossen") throw new Error("Dieser Besuch ist nicht mehr gespeichert.");

    const alleZeilen = await db.besuchszeilen.toArray();
    const zeilenNachBesuch = {};
    alleZeilen.forEach((z) => {
      if (!zeilenNachBesuch[z.besuch_id]) zeilenNachBesuch[z.besuch_id] = [];
      zeilenNachBesuch[z.besuch_id].push(z);
    });
    const faecher = await db.faecher.toArray();
    const fachNachId = {};
    faecher.forEach((f) => { fachNachId[f.id] = f; });

    const zeilen = zeilenNachBesuch[besuchId] || [];
    const korrekturNachZeile = {};
    korrektur.zeilen.forEach((k) => { korrekturNachZeile[k.zeileId] = k; });

    const zahlPruefen = (wert, text) => {
      if (typeof wert !== "number" || !Number.isInteger(wert) || wert < 0) {
        throw new Error(text + " muss eine ganze Zahl von 0 oder mehr sein.");
      }
      return wert;
    };

    // ----- Alte Werte merken, neue Werte prüfen -----
    const altSummen = besuchSummen(zeilen);
    const altBargeld = besuch.bargeld_entnommen;
    const altErwartet = besuch.bargeld_erwartet;
    const altDiff = besuch.kassendifferenz;
    const altNotiz = besuch.notiz || "";
    const neuBargeld = typeof korrektur.bargeld_entnommen === "number" && isFinite(korrektur.bargeld_entnommen) && korrektur.bargeld_entnommen >= 0
      ? aufCentRunden(korrektur.bargeld_entnommen) : altBargeld;
    const neuNotiz = korrektur.notiz === undefined ? altNotiz : String(korrektur.notiz).trim();

    let etwasGeaendert = neuNotiz !== altNotiz || (typeof neuBargeld === "number" && neuBargeld !== altBargeld);

    const plan = zeilen.map((zeile) => {
      const fach = fachNachId[zeile.fach_id];
      const fachNr = fach ? fach.nummer : "?";
      const k = korrekturNachZeile[zeile.id] || {};
      const altIst = zeile.bestand_ist;
      const altFuell = zeile.auffuellmenge || 0;
      const altSchwund = zeile.schwund_menge || 0;
      const altGrund = zeile.schwund_grund && SCHWUND_GRUENDE.includes(zeile.schwund_grund) ? zeile.schwund_grund : SCHWUND_GRUENDE[0];
      const ist = k.bestand_ist === undefined ? altIst : zahlPruefen(k.bestand_ist, "Fach " + fachNr + ": Der gezählte Bestand");
      const fuell = k.auffuellmenge === undefined ? altFuell : zahlPruefen(k.auffuellmenge, "Fach " + fachNr + ": Die Auffüllmenge");
      const schwund = k.schwund_menge === undefined ? altSchwund : zahlPruefen(k.schwund_menge, "Fach " + fachNr + ": Der Schwund");
      const grund = k.schwund_grund !== undefined && SCHWUND_GRUENDE.includes(k.schwund_grund) ? k.schwund_grund : altGrund;
      const kap = fach ? fach.kapazitaet : Infinity;
      if (ist > kap) throw new Error("Fach " + fachNr + ": Das Fach fasst höchstens " + kap + " Stück.");
      if (ist + fuell > kap) {
        throw new Error("Fach " + fachNr + ": Nach dem Auffüllen wären es " + (ist + fuell) + " Stück, das Fach fasst aber nur " + kap + ".");
      }
      if (schwund > zeile.bestand_erwartet) {
        throw new Error("Fach " + fachNr + ": Schwund geht höchstens bis zum erwarteten Bestand von " + zeile.bestand_erwartet + " Stück.");
      }
      if (ist !== altIst || fuell !== altFuell || schwund !== altSchwund || (schwund > 0 && grund !== altGrund)) etwasGeaendert = true;
      return { zeile: zeile, ist: ist, fuell: fuell, schwund: schwund, grund: grund, altIst: altIst, altFuell: altFuell };
    });
    if (!etwasGeaendert) throw new Error("Du hast nichts geändert.");

    // ----- Diesen Besuch neu rechnen -----
    let neueSummeUmsatz = 0;
    for (const p of plan) {
      const zeile = p.zeile;
      const rechnung = verkaufBerechnen(zeile.bestand_erwartet, p.schwund, p.ist);
      const verkauf = Math.max(0, rechnung.verkauf);
      const historie = protokollHistorieVerkauf(historieAlle, zeile.produkt_id);
      let von = zeile.zeitraum_von;
      let bis = zeile.zeitraum_bis;
      if (!von || !bis) {
        bis = datumAlsIso(new Date(besuch.datum_zeit));
        von = pos > 0 ? datumAlsIso(new Date(kette[pos - 1].datum_zeit)) : bis;
        if (von > bis) von = bis;
      }
      const umsatz = umsatzBerechnen(verkauf, von, bis, historie);
      neueSummeUmsatz += umsatz;
      p.neuNach = p.ist + p.fuell;
      p.altNach = p.altIst + p.altFuell;
      p.bis = bis;
      await db.besuchszeilen.update(zeile.id, {
        bestand_ist: p.ist,
        auffuellmenge: p.fuell,
        schwund_menge: p.schwund,
        schwund_grund: p.grund,
        verkauf_roh: rechnung.verkauf,
        verkauf_berechnet: verkauf,
        umsatz_berechnet: umsatz,
        zeitraum_von: von,
        zeitraum_bis: bis
      });
      // Zeile im Speicher aktualisieren (für die Folgebesuche und den Protokolltext)
      zeile.bestand_ist = p.ist;
      zeile.auffuellmenge = p.fuell;
      zeile.schwund_menge = p.schwund;
      zeile.schwund_grund = p.grund;
      zeile.verkauf_berechnet = verkauf;
      zeile.umsatz_berechnet = umsatz;
    }
    const neuesErwartet = aufCentRunden(neueSummeUmsatz);
    const neuDiff = typeof neuBargeld === "number" ? kassendifferenz(neuBargeld, neuesErwartet) : null;
    await db.besuche.update(besuchId, {
      bargeld_entnommen: neuBargeld,
      bargeld_erwartet: neuesErwartet,
      kassendifferenz: neuDiff,
      notiz: neuNotiz
    });

    // Schwund-Einträge dieses Besuchs neu schreiben (wie beim Abschließen).
    await db.schwund.where("besuch_id").equals(besuchId).delete();
    for (const p of plan) {
      if (p.schwund > 0) {
        await db.schwund.add({
          datum: p.bis,
          produkt_id: p.zeile.produkt_id,
          fach_id: p.zeile.fach_id,
          menge: p.schwund,
          grund: p.grund,
          ort: "Automat",
          besuch_id: besuchId
        });
      }
    }

    // ----- Folgebesuche neu rechnen -----
    // Geändert hat sich der Bestand nach dem Besuch (gezählt + aufgefüllt) in bestimmten Fächern.
    // Der nächste Besuch erwartet diesen neuen Bestand. Sein Bestand nach dem Besuch bleibt gleich
    // (gezählt + aufgefüllt), darum wird der Wert nur weitergegeben.
    const ausstehend = {};
    for (const p of plan) {
      if (p.neuNach !== p.altNach) ausstehend[p.zeile.fach_id] = { soll: p.neuNach, produktId: p.zeile.produkt_id };
    }
    const folgeLogs = [];
    let geaenderteFolge = 0;
    for (let k = pos + 1; k < kette.length; k++) {
      const folge = kette[k];
      const fzeilen = zeilenNachBesuch[folge.id] || [];
      if (fzeilen.length === 0) continue;
      const altFolgeSummen = besuchSummen(fzeilen);
      const altFolgeErwartet = folge.bargeld_erwartet;
      const altFolgeDiff = folge.kassendifferenz;
      let geaendert = false;

      for (const z of fzeilen) {
        const wunsch = ausstehend[z.fach_id];
        if (!wunsch) continue;
        if (z.produkt_id !== wunsch.produktId) {
          // Das Fach hat inzwischen ein anderes Produkt. Dann gilt der Bestand nach dem Produktwechsel.
          delete ausstehend[z.fach_id];
          continue;
        }
        if (wunsch.soll !== z.bestand_erwartet) {
          const rechnung = verkaufBerechnen(wunsch.soll, z.schwund_menge || 0, z.bestand_ist);
          const verkauf = Math.max(0, rechnung.verkauf);
          const historie = protokollHistorieVerkauf(historieAlle, z.produkt_id);
          let von = z.zeitraum_von;
          let bis = z.zeitraum_bis;
          if (!von || !bis) {
            bis = datumAlsIso(new Date(folge.datum_zeit));
            von = datumAlsIso(new Date(kette[k - 1].datum_zeit));
            if (von > bis) von = bis;
          }
          const umsatz = umsatzBerechnen(verkauf, von, bis, historie);
          await db.besuchszeilen.update(z.id, {
            bestand_erwartet: wunsch.soll,
            verkauf_roh: rechnung.verkauf,
            verkauf_berechnet: verkauf,
            umsatz_berechnet: umsatz
          });
          z.bestand_erwartet = wunsch.soll;
          z.verkauf_roh = rechnung.verkauf;
          z.verkauf_berechnet = verkauf;
          z.umsatz_berechnet = umsatz;
          geaendert = true;
        }
        // Bestand nach diesem Besuch = gezählt + aufgefüllt (unverändert). Gilt für den nächsten Besuch.
        ausstehend[z.fach_id] = { soll: (z.bestand_ist || 0) + (z.auffuellmenge || 0), produktId: z.produkt_id };
      }

      if (geaendert) {
        const neuFolgeSummen = besuchSummen(fzeilen);
        const neuFolgeErwartet = aufCentRunden(neuFolgeSummen.umsatz);
        const neuFolgeDiff = typeof folge.bargeld_entnommen === "number"
          ? kassendifferenz(folge.bargeld_entnommen, neuFolgeErwartet) : null;
        await db.besuche.update(folge.id, { bargeld_erwartet: neuFolgeErwartet, kassendifferenz: neuFolgeDiff });
        folge.bargeld_erwartet = neuFolgeErwartet;
        folge.kassendifferenz = neuFolgeDiff;
        geaenderteFolge++;
        folgeLogs.push({
          id: folge.id,
          altText: protokollFolgeText(altFolgeSummen, altFolgeErwartet, altFolgeDiff),
          neuText: protokollFolgeText(neuFolgeSummen, neuFolgeErwartet, neuFolgeDiff)
        });
      }
    }

    // ----- Fachbestand jetzt (nur wenn dieser Besuch der letzte für das Fach war) -----
    for (const p of plan) {
      if (p.neuNach === p.altNach) continue;
      const fach = fachNachId[p.zeile.fach_id];
      if (!fach || fach.produkt_id !== p.zeile.produkt_id) continue;
      let spaeter = false;
      for (let k = pos + 1; k < kette.length; k++) {
        if ((zeilenNachBesuch[kette[k].id] || []).some((z) => z.fach_id === p.zeile.fach_id && z.produkt_id === p.zeile.produkt_id)) {
          spaeter = true;
          break;
        }
      }
      if (!spaeter) {
        // Differenz übernehmen, damit späterer Schwund im Fach erhalten bleibt.
        const neuerBestand = fach.bestand_aktuell + (p.neuNach - p.altNach);
        await db.faecher.update(fach.id, { bestand_aktuell: neuerBestand });
        fach.bestand_aktuell = neuerBestand;
      }
    }

    ergebnis = {
      geaenderteFolge: geaenderteFolge,
      folgeLogs: folgeLogs,
      altText: protokollBesuchText(altSummen, altBargeld, altErwartet, altDiff),
      neuText: protokollBesuchText(besuchSummen(zeilen), neuBargeld, neuesErwartet, neuDiff),
      besuchDatum: datumZeitAnzeigen(besuch.datum_zeit)
    };
  });

  await protokollSchreiben("Besuch", besuchId, "geändert", ergebnis.altText, ergebnis.neuText, bgr);
  for (const f of ergebnis.folgeLogs) {
    await protokollSchreiben("Besuch", f.id, "geändert", f.altText, f.neuText,
      "Folgeänderung: Korrektur des Besuchs vom " + ergebnis.besuchDatum + " (" + bgr + ")");
  }
  return { geaenderteFolge: ergebnis.geaenderteFolge };
}

// Zeigt das Formular zum Korrigieren eines gespeicherten Besuchs.
async function protokollKorrekturZeigen(besuchId) {
  const platz = protokollPlatz;
  const meineNr = ++protokollZeichenNr;
  let besuch;
  let zeilen;
  let faecher;
  let produkte;
  let entwurf;
  try {
    besuch = await db.besuche.get(besuchId);
    zeilen = await db.besuchszeilen.where("besuch_id").equals(besuchId).toArray();
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
    entwurf = await besuchEntwurfLaden();
  } catch (fehler) {
    if (meineNr !== protokollZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Die Korrektur konnte nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== protokollZeichenNr || aktuellerBildschirm !== "protokoll") return;
  if (!besuch || besuch.status !== "abgeschlossen") {
    await protokollDetailZeigen(besuchId);
    return;
  }

  const fachNachId = {};
  faecher.forEach((f) => { fachNachId[f.id] = f; });
  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  zeilen.sort((a, b) => ((fachNachId[a.fach_id] ? fachNachId[a.fach_id].nummer : 0) - (fachNachId[b.fach_id] ? fachNachId[b.fach_id].nummer : 0)) || a.id - b.id);

  platz.textContent = "";
  const zurueck = elementBauen("button", "knopf knopf-hell", "‹ Zurück zum Besuch");
  zurueck.type = "button";
  zurueck.addEventListener("click", () => protokollDetailZeigen(besuchId));
  platz.appendChild(zurueck);

  const kopf = elementBauen("section", "karte");
  kopf.appendChild(elementBauen("h2", "", "Besuch vom " + datumZeitAnzeigen(besuch.datum_zeit) + " korrigieren"));
  kopf.appendChild(elementBauen("p", "klein",
    "Ändere nur, was falsch erfasst war. Beim Speichern rechnet die App diesen Besuch neu. " +
    "Ändert sich dadurch der Bestand im Fach nach dem Besuch, werden auch alle Folgebesuche neu berechnet. " +
    "Jede Korrektur braucht eine Begründung."));
  if (entwurf) {
    kopf.appendChild(elementBauen("p", "hinweis",
      "Es gibt einen unfertigen Besuch (Entwurf). Korrigieren geht erst, wenn du ihn gespeichert oder verworfen hast."));
  }
  platz.appendChild(kopf);

  // ----- Fächer -----
  const faecherKarte = elementBauen("section", "karte");
  faecherKarte.appendChild(elementBauen("h2", "", "Fächer"));
  const eingaben = [];
  zeilen.forEach((zeile) => {
    const fach = fachNachId[zeile.fach_id];
    const produkt = produktNachId[zeile.produkt_id];
    const fachNr = fach ? fach.nummer : "?";
    const box = elementBauen("div", "schwund-box");
    box.appendChild(elementBauen("h3", "schwund-titel",
      "Fach " + fachNr + " · " + (produkt ? produkt.name : "(unbekanntes Produkt)")));
    box.appendChild(elementBauen("p", "klein",
      "Vor dem Besuch erwartet: " + zeile.bestand_erwartet + " Stück" + (fach ? " · Kapazität " + fach.kapazitaet : "")));

    const istFeld = elementBauen("input", "eingabe");
    istFeld.type = "text";
    istFeld.inputMode = "numeric";
    istFeld.autocomplete = "off";
    istFeld.value = String(zeile.bestand_ist);
    istFeld.setAttribute("aria-label", "Gezählt Fach " + fachNr);
    box.appendChild(feldBauen("Gezählt (Stück)", istFeld));

    const fuellFeld = elementBauen("input", "eingabe");
    fuellFeld.type = "text";
    fuellFeld.inputMode = "numeric";
    fuellFeld.autocomplete = "off";
    fuellFeld.value = String(zeile.auffuellmenge || 0);
    fuellFeld.setAttribute("aria-label", "Aufgefüllt Fach " + fachNr);
    box.appendChild(feldBauen("Aufgefüllt (Stück)", fuellFeld));

    const schwundFeld = elementBauen("input", "eingabe");
    schwundFeld.type = "text";
    schwundFeld.inputMode = "numeric";
    schwundFeld.autocomplete = "off";
    schwundFeld.value = String(zeile.schwund_menge || 0);
    schwundFeld.setAttribute("aria-label", "Schwund Fach " + fachNr);
    box.appendChild(feldBauen("Schwund (Stück)", schwundFeld));

    const grundFeld = elementBauen("select", "eingabe");
    SCHWUND_GRUENDE.forEach((g) => {
      const option = elementBauen("option", "", g);
      option.value = g;
      grundFeld.appendChild(option);
    });
    grundFeld.value = zeile.schwund_grund && SCHWUND_GRUENDE.includes(zeile.schwund_grund)
      ? zeile.schwund_grund
      : SCHWUND_GRUENDE[0];
    grundFeld.setAttribute("aria-label", "Schwund-Grund Fach " + fachNr);
    box.appendChild(feldBauen("Grund für Schwund", grundFeld));

    faecherKarte.appendChild(box);
    eingaben.push({ zeile: zeile, fach: fach, fachNr: fachNr, istFeld: istFeld, fuellFeld: fuellFeld, schwundFeld: schwundFeld, grundFeld: grundFeld });
  });
  if (zeilen.length === 0) faecherKarte.appendChild(elementBauen("p", "klein", "Zu diesem Besuch sind keine Fächer gespeichert."));
  platz.appendChild(faecherKarte);

  // ----- Kasse und Notiz -----
  const kasseKarte = elementBauen("section", "karte");
  kasseKarte.appendChild(elementBauen("h2", "", "Kasse und Notiz"));
  let bargeldFeld = null;
  if (typeof besuch.bargeld_entnommen === "number") {
    bargeldFeld = elementBauen("input", "eingabe");
    bargeldFeld.type = "text";
    bargeldFeld.inputMode = "decimal";
    bargeldFeld.autocomplete = "off";
    bargeldFeld.value = besuchBetragAlsText(besuch.bargeld_entnommen);
    bargeldFeld.setAttribute("aria-label", "Entnommenes Bargeld");
    kasseKarte.appendChild(feldBauen("Entnommenes Bargeld (€)", bargeldFeld,
      "Erwartet und Kassendifferenz rechnet die App beim Speichern neu."));
  }
  const notizFeld = elementBauen("textarea", "eingabe");
  notizFeld.rows = 2;
  notizFeld.maxLength = 500;
  notizFeld.value = besuch.notiz || "";
  notizFeld.setAttribute("aria-label", "Notiz zum Besuch");
  kasseKarte.appendChild(feldBauen("Notiz zum Besuch (freiwillig)", notizFeld));
  platz.appendChild(kasseKarte);

  // ----- Begründung -----
  const bgrKarte = elementBauen("section", "karte");
  bgrKarte.appendChild(elementBauen("h2", "", "Begründung"));
  const bgrFeld = elementBauen("textarea", "eingabe");
  bgrFeld.rows = 2;
  bgrFeld.maxLength = 300;
  bgrFeld.setAttribute("aria-label", "Begründung der Korrektur");
  bgrKarte.appendChild(feldBauen("Warum korrigierst du diesen Besuch?", bgrFeld,
    "Pflicht. Zum Beispiel: Zählfehler bei Fach 2, Schwund vergessen, Bargeld falsch gezählt."));
  platz.appendChild(bgrKarte);

  const meldung = elementBauen("p", "meldung");
  meldung.setAttribute("role", "alert");
  const speichern = elementBauen("button", "knopf knopf-gross", "Korrektur speichern");
  speichern.type = "button";
  platz.appendChild(speichern);
  platz.appendChild(meldung);

  speichern.addEventListener("click", async () => {
    meldung.textContent = "";
    const zeilenKorrektur = [];
    for (const e of eingaben) {
      const kap = e.fach ? e.fach.kapazitaet : Infinity;
      const istText = e.istFeld.value.trim();
      if (!/^\d+$/.test(istText)) {
        meldung.textContent = "Fach " + e.fachNr + ": Bitte gib beim gezählten Bestand eine ganze Zahl von 0 oder mehr ein.";
        e.istFeld.focus();
        return;
      }
      const ist = Number(istText);
      if (ist > kap) {
        meldung.textContent = "Fach " + e.fachNr + ": Das Fach fasst höchstens " + kap + " Stück.";
        e.istFeld.focus();
        return;
      }
      const fuellText = e.fuellFeld.value.trim();
      if (!/^\d+$/.test(fuellText)) {
        meldung.textContent = "Fach " + e.fachNr + ": Bitte gib beim Auffüllen eine ganze Zahl von 0 oder mehr ein.";
        e.fuellFeld.focus();
        return;
      }
      const fuell = Number(fuellText);
      if (ist + fuell > kap) {
        meldung.textContent = "Fach " + e.fachNr + ": Nach dem Auffüllen wären es " + (ist + fuell) + " Stück, das Fach fasst aber nur " + kap + ".";
        e.fuellFeld.focus();
        return;
      }
      const schwundText = e.schwundFeld.value.trim();
      if (!/^\d+$/.test(schwundText)) {
        meldung.textContent = "Fach " + e.fachNr + ": Bitte gib beim Schwund eine ganze Zahl von 0 oder mehr ein.";
        e.schwundFeld.focus();
        return;
      }
      const schwund = Number(schwundText);
      if (schwund > e.zeile.bestand_erwartet) {
        meldung.textContent = "Fach " + e.fachNr + ": Schwund geht höchstens bis zum erwarteten Bestand von " + e.zeile.bestand_erwartet + " Stück.";
        e.schwundFeld.focus();
        return;
      }
      const grund = SCHWUND_GRUENDE.includes(e.grundFeld.value) ? e.grundFeld.value : SCHWUND_GRUENDE[0];
      zeilenKorrektur.push({ zeileId: e.zeile.id, bestand_ist: ist, auffuellmenge: fuell, schwund_menge: schwund, schwund_grund: grund });
    }
    let bargeld = null;
    if (bargeldFeld) {
      bargeld = zahlAusText(bargeldFeld.value.trim(), 2);
      if (bargeld === null || !isFinite(bargeld) || bargeld < 0 || bargeld > 99999) {
        meldung.textContent = "Bitte gib beim entnommenen Bargeld einen Betrag in Euro ein, z. B. 12,40 (höchstens 2 Nachkommastellen).";
        bargeldFeld.focus();
        return;
      }
    }
    const begruendung = bgrFeld.value.trim();
    if (begruendung === "") {
      meldung.textContent = "Bitte gib eine Begründung ein: Warum korrigierst du diesen Besuch?";
      bgrFeld.focus();
      return;
    }
    speichern.disabled = true;
    try {
      const ergebnis = await protokollBesuchKorrigieren(besuch.id, {
        zeilen: zeilenKorrektur,
        bargeld_entnommen: bargeld,
        notiz: notizFeld.value.trim()
      }, begruendung);
      protokollDetailMeldung = "Der Besuch wurde korrigiert. ✅ " + (ergebnis.geaenderteFolge > 0
        ? ergebnis.geaenderteFolge + (ergebnis.geaenderteFolge === 1 ? " Folgebesuch wurde" : " Folgebesuche wurden") + " neu berechnet."
        : "Die Folgebesuche bleiben unverändert.");
      protokollDetailZeigen(besuch.id);
    } catch (fehler) {
      speichern.disabled = false;
      meldung.textContent = "Die Korrektur wurde NICHT gespeichert: " + fehler.message;
    }
  });
}
