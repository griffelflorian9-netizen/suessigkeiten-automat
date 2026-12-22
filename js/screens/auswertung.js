// Auswertungen: Umsatz, Wareneinsatz, Rohgewinn, Marge, Schwundkosten und Gewinn nach Schwund
// nach Woche, Monat und Jahr mit Vergleich zur Vorperiode und zum Vorjahr
// (Schritt 27, Spezifikation 9.1 bis 9.3). Dazu die Warnungen zu Mindestbestand und MHD.

let auswertungZeichenNr = 0;
let auswertungArt = "woche";
let auswertungTag = null;     // Tag im gewählten Zeitraum; null = heute

const AUSWERTUNG_MONATE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember"
];

bildschirmRegistrieren("auswertung", {
  titel: "Auswertungen",
  bereich: "mehr",
  zeichnen: function (platz) {
    auswertungArt = "woche";
    auswertungTag = null;
    const meineNr = ++auswertungZeichenNr;
    auswertungZeigen(platz, meineNr);
  }
});

// Name eines Zeitraums, z. B. "Woche 21.12.2026 – 27.12.2026", "Dezember 2026", "Jahr 2026".
function auswertungZeitraumName(art, von, bis) {
  if (art === "woche") return "Woche " + datumAnzeigen(von) + " – " + datumAnzeigen(bis);
  if (art === "monat") {
    const monat = Number(von.slice(5, 7));
    return AUSWERTUNG_MONATE[monat - 1] + " " + von.slice(0, 4);
  }
  return "Jahr " + von.slice(0, 4);
}

// Plus- oder Minuszeichen für einen Vergleich (bei 0 leer).
function auswertungVorzeichen(zahl) {
  return zahl > 0 ? "+" : zahl < 0 ? "−" : "";
}

// Zeichnet die Auswertung neu, ohne den Bildschirm zu wechseln (z. B. nach einem Knopfdruck).
function auswertungNeuZeichnen() {
  if (aktuellerBildschirm !== "auswertung") return;
  const meineNr = ++auswertungZeichenNr;
  auswertungZeigen(document.getElementById("inhalt"), meineNr);
}

async function auswertungZeigen(platz, meineNr) {
  let faecher;
  let produkte;
  let besuche;
  let alleZeilen;
  let schwundRoh;
  let lagerDaten;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
    besuche = await db.besuche.toArray();
    alleZeilen = await db.besuchszeilen.toArray();
    schwundRoh = await db.schwund.toArray();
    lagerDaten = await lagerDatenLaden();
  } catch (fehler) {
    if (meineNr !== auswertungZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Die Auswertungen konnten nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== auswertungZeichenNr || aktuellerBildschirm !== "auswertung") return;

  const heute = heuteAlsIso();

  // Nur abgeschlossene Besuche zählen. Entwürfe und stornierte Besuche bleiben außen vor.
  const abgeschlosseneIds = new Set(besuche.filter((b) => b.status === "abgeschlossen").map((b) => b.id));
  const zeilen = alleZeilen.filter((z) => abgeschlosseneIds.has(z.besuch_id));

  // Einkaufspreis für jeden Schwund-Eintrag bestimmen:
  // im Automaten der Preis aus der Besuchszeile, sonst der gleitende Einkaufspreis am Schwundtag,
  // ersatzweise der aktuelle Einkaufspreis des Produkts.
  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const zeileNachBesuchFach = {};
  zeilen.forEach((z) => { zeileNachBesuchFach[z.besuch_id + "|" + z.fach_id] = z; });

  const schwund = schwundRoh
    .filter((s) => s && (s.besuch_id === null || s.besuch_id === undefined || abgeschlosseneIds.has(s.besuch_id)))
    .map((s) => {
      let preis = null;
      if (s.besuch_id !== null && s.besuch_id !== undefined) {
        const z = zeileNachBesuchFach[s.besuch_id + "|" + s.fach_id];
        if (z && typeof z.einkaufspreis_zum_besuch === "number") preis = z.einkaufspreis_zum_besuch;
      }
      if (preis === null) preis = lagerPreisAmTag(lagerDaten, s.produkt_id, s.datum);
      if (preis === null) {
        const p = produktNachId[s.produkt_id];
        if (p && typeof p.einkaufspreis_aktuell === "number") preis = p.einkaufspreis_aktuell;
      }
      return { datum: s.datum, menge: s.menge, einkaufspreis: preis === null ? 0 : preis };
    });

  const bezug = auswertungTag || heute;
  const zeitraum = zeitraumGrenzen(auswertungArt, bezug);
  const auswertung = auswertungBerechnen(zeilen, schwund, auswertungArt, zeitraum.von, zeitraum.bis);
  const kennzahlen = auswertung.kennzahlen;
  const naechster = nachperiodenGrenzen(auswertungArt, zeitraum.von, zeitraum.bis);
  const kannWeiter = naechster.von <= heute;
  const einheit = auswertungArt === "woche" ? "Woche" : auswertungArt === "monat" ? "Monat" : "Jahr";

  const meldungen = warnungenErmitteln(faecher, produkte, heute);
  platz.textContent = "";

  // ----- Karte: Zeitraum und Kennzahlen -----
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Auswertungen"));
  karte.appendChild(elementBauen("p", "klein",
    "Umsatz, Wareneinsatz und Gewinn nach Woche, Monat und Jahr. Der Verkauf zwischen zwei Besuchen " +
    "wird gleichmäßig auf die Tage verteilt."));

  const wahl = elementBauen("div", "auswahl-reihe");
  [["woche", "Woche"], ["monat", "Monat"], ["jahr", "Jahr"]].forEach((eintrag) => {
    const art = eintrag[0];
    const aktiv = art === auswertungArt;
    const knopf = elementBauen("button", "auswahl-knopf" + (aktiv ? " aktiv" : ""), eintrag[1]);
    knopf.type = "button";
    knopf.setAttribute("aria-pressed", aktiv ? "true" : "false");
    knopf.addEventListener("click", () => {
      if (aktuellerBildschirm !== "auswertung") return;
      auswertungArt = art;
      auswertungTag = null;
      auswertungNeuZeichnen();
    });
    wahl.appendChild(knopf);
  });
  karte.appendChild(wahl);

  const navigation = elementBauen("div", "zeitraum-nav");
  const zurueck = elementBauen("button", "knopf knopf-hell knopf-klein", "‹ Zurück");
  zurueck.type = "button";
  zurueck.setAttribute("aria-label", "Vorherige " + einheit);
  zurueck.addEventListener("click", () => {
    if (aktuellerBildschirm !== "auswertung") return;
    const vor = vorperiodenGrenzen(auswertungArt, zeitraum.von, zeitraum.bis);
    auswertungTag = vor.von;
    auswertungNeuZeichnen();
  });
  const weiter = elementBauen("button", "knopf knopf-hell knopf-klein", "Weiter ›");
  weiter.type = "button";
  weiter.setAttribute("aria-label", "Nächste " + einheit);
  weiter.disabled = !kannWeiter;
  weiter.addEventListener("click", () => {
    if (aktuellerBildschirm !== "auswertung" || !kannWeiter) return;
    auswertungTag = naechster.von;
    auswertungNeuZeichnen();
  });
  navigation.appendChild(zurueck);
  navigation.appendChild(elementBauen("span", "zeitraum-name", auswertungZeitraumName(auswertungArt, zeitraum.von, zeitraum.bis)));
  navigation.appendChild(weiter);
  karte.appendChild(navigation);

  if (!kennzahlen.vorhanden) {
    karte.appendChild(elementBauen("p", "hinweis",
      "Für diesen Zeitraum gibt es keine abgeschlossenen Besuche. Die Werte sind deshalb 0,00 €."));
  }
  if (kennzahlen.schaetzung) {
    karte.appendChild(elementBauen("p", "auswertung-schaetzung",
      "Schätzung: Mindestens ein Besuchszeitraum ist länger als eine Woche. Der Verkauf wurde gleichmäßig " +
      "auf die Tage verteilt. Die Zahlen sind deshalb geschätzt."));
  }

  const liste = elementBauen("ul", "auswertung-liste");
  const wertZeile = (bezeichnung, wert, klasse) => {
    const eintrag = elementBauen("li", "auswertung-zeile" + (klasse ? " " + klasse : ""));
    eintrag.appendChild(elementBauen("span", "auswertung-label", bezeichnung));
    eintrag.appendChild(elementBauen("span", "auswertung-wert", wert));
    liste.appendChild(eintrag);
  };
  wertZeile("Umsatz", euroText(kennzahlen.umsatz));
  wertZeile("Wareneinsatz", euroText(kennzahlen.wareneinsatz));
  wertZeile("Rohgewinn", euroText(kennzahlen.rohgewinn));
  wertZeile("Marge", kennzahlen.marge === null ? "n. v." : prozentText(kennzahlen.marge));
  wertZeile("Schwundkosten", euroText(kennzahlen.schwundkosten));
  wertZeile("Gewinn nach Schwund", euroText(kennzahlen.gewinnNachSchwund), "auswertung-summe");
  karte.appendChild(liste);
  karte.appendChild(elementBauen("p", "klein",
    "Wareneinsatz = verkaufte Stück × Einkaufspreis. Rohgewinn = Umsatz − Wareneinsatz. " +
    "Gewinn nach Schwund = Rohgewinn − Schwundkosten. Marge = Rohgewinn geteilt durch Umsatz."));
  platz.appendChild(karte);

  // ----- Karte: Vergleich mit Vorperiode und Vorjahr -----
  const vergleichKarte = elementBauen("section", "karte");
  vergleichKarte.appendChild(elementBauen("h2", "", "Vergleich"));
  vergleichKarte.appendChild(elementBauen("p", "klein",
    "Differenz und Veränderung in Prozent. „n. v.“ heißt: Für diesen Zeitraum oder die Vergleichsperiode " +
    "fehlen Daten."));

  const vergleiche = auswertungArt === "jahr"
    ? [["Vorjahr", auswertung.vorjahr]]
    : [["Vorperiode", auswertung.vorperiode], ["Vorjahr", auswertung.vorjahr]];

  vergleiche.forEach((eintrag) => {
    const titel = eintrag[0];
    const block = eintrag[1];
    const abschnitt = elementBauen("div", "auswertung-vergleich");
    abschnitt.appendChild(elementBauen("h3", "auswertung-vergleich-titel",
      titel + ": " + auswertungZeitraumName(auswertungArt, block.zeitraum.von, block.zeitraum.bis)));

    const listeV = elementBauen("ul", "auswertung-liste");
    const vergleichZeile = (bezeichnung, jetztWert, vorherWert, v, istMarge) => {
      const zeile = elementBauen("li", "auswertung-zeile");
      zeile.appendChild(elementBauen("span", "auswertung-label", bezeichnung));
      let text;
      if (!v.vorhanden) {
        text = "n. v.";
      } else {
        const jetztText = istMarge ? prozentText(jetztWert) : euroText(jetztWert);
        const vorherText = istMarge ? prozentText(vorherWert) : euroText(vorherWert);
        text = jetztText + " statt " + vorherText + " · " + auswertungVorzeichen(v.differenz) +
          (istMarge ? prozentpunkteText(Math.abs(v.differenz)) : euroText(Math.abs(v.differenz)));
        if (!istMarge) {
          text += " (" + (v.prozent === null
            ? "n. v."
            : auswertungVorzeichen(v.prozent) + prozentText(Math.abs(v.prozent))) + ")";
        }
      }
      zeile.appendChild(elementBauen("span", "auswertung-wert", text));
      listeV.appendChild(zeile);
    };

    const k = block.kennzahlen;
    vergleichZeile("Umsatz", kennzahlen.umsatz, k.umsatz, block.umsatz, false);
    vergleichZeile("Wareneinsatz", kennzahlen.wareneinsatz, k.wareneinsatz, block.wareneinsatz, false);
    vergleichZeile("Rohgewinn", kennzahlen.rohgewinn, k.rohgewinn, block.rohgewinn, false);
    vergleichZeile("Marge", kennzahlen.marge, k.marge, block.marge, true);
    vergleichZeile("Gewinn nach Schwund", kennzahlen.gewinnNachSchwund, k.gewinnNachSchwund, block.gewinnNachSchwund, false);
    abschnitt.appendChild(listeV);
    vergleichKarte.appendChild(abschnitt);
  });
  platz.appendChild(vergleichKarte);

  // ----- Warnungen (Mindestbestand und MHD) -----
  platz.appendChild(warnungsKarteBauen("Warnungen: Mindestbestand und MHD", meldungen, ""));
}
