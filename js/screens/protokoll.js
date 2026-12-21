// Besuchsprotokoll: Liste aller gespeicherten Besuche mit Datum, Verkauf und Kassendifferenz.
// Tippen auf einen Besuch öffnet die Detailansicht mit allen Fächern und Preisen.
// Entwürfe (unfertige Besuche) erscheinen hier nicht.
// Den jeweils letzten Besuch kann man stornieren (Schritt 21). Korrigieren folgt in Schritt 22.

let protokollPlatz = null;
let protokollMeldung = "";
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

  // ----- Aktionen (Stornieren) -----
  if (besuch.status === "abgeschlossen") {
    const letzterAbgeschlossener = alleBesuche
      .filter((b) => b.status === "abgeschlossen")
      .sort((a, b) => (a.datum_zeit !== b.datum_zeit ? (a.datum_zeit < b.datum_zeit ? 1 : -1) : b.id - a.id))[0];
    const istLetzter = !!letzterAbgeschlossener && letzterAbgeschlossener.id === besuch.id;

    const aktionKarte = elementBauen("section", "karte");
    aktionKarte.appendChild(elementBauen("h2", "", "Aktionen"));
    if (istLetzter) {
      aktionKarte.appendChild(elementBauen("p", "klein",
        "Stornieren bedeutet: Der Besuch bleibt im Protokoll sichtbar, zählt aber nicht mehr. Die Fachbestände gehen auf den Stand vor diesem Besuch zurück, " +
        "die Auffüllung wird im Lager zurückgebucht und die Schwund-Einträge dieses Besuchs werden entfernt."));
      aktionKarte.appendChild(elementBauen("p", "klein", "Korrigieren von Werten folgt im nächsten Schritt."));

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
        "Nur der jeweils letzte gespeicherte Besuch lässt sich einfach stornieren. Frühere Besuche kannst du im nächsten Schritt korrigieren; " +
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
