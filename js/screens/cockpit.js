// Cockpit (Startseite).
// Zeigt die vier Kennzahlen-Kacheln (Umsatz diese Woche, Rohgewinn diesen Monat,
// Fächer unter Mindestbestand, letzte Kassendifferenz), den Knopf "Neuer Besuch"
// und die Warnungen zu Mindestbestand und MHD.
// Die Top-3-Empfehlungen und die Backup-Erinnerung kommen in Schritt 26.

let cockpitZeichenNr = 0;

bildschirmRegistrieren("cockpit", {
  titel: "Cockpit",
  bereich: "cockpit",
  zeichnen: function (platz) {
    const meineNr = ++cockpitZeichenNr;
    cockpitZeigen(platz, meineNr);
  }
});

// Eine Kennzahlen-Kachel, die zu einem anderen Bildschirm führt.
function cockpitKachelBauen(titel, wert, text, ziel, warnung) {
  const kachel = elementBauen("a", "kachel" + (warnung ? " kachel-warnung" : ""));
  kachel.href = ziel;
  kachel.appendChild(elementBauen("div", "kachel-titel", titel));
  kachel.appendChild(elementBauen("div", "kachel-wert", wert));
  kachel.appendChild(elementBauen("div", "kachel-text", text));
  return kachel;
}

async function cockpitZeigen(platz, meineNr) {
  let faecher;
  let produkte;
  let besuche;
  let zeilen;
  let toleranzProzent;
  let toleranzEuro;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
    besuche = await db.besuche.toArray();
    zeilen = await db.besuchszeilen.toArray();
    toleranzProzent = await einstellungLesen("kassentoleranz_prozent");
    toleranzEuro = await einstellungLesen("kassentoleranz_euro");
  } catch (fehler) {
    if (meineNr !== cockpitZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Die Kennzahlen konnten nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== cockpitZeichenNr || aktuellerBildschirm !== "cockpit") return;

  const heute = heuteAlsIso();
  const woche = wochenGrenzen(heute);
  const monat = monatsGrenzen(heute);

  // Nur abgeschlossene Besuche zählen. Entwürfe und stornierte Besuche bleiben außen vor.
  const abgeschlosseneIds = new Set(besuche.filter((b) => b.status === "abgeschlossen").map((b) => b.id));
  const zeilenAbgeschlossen = zeilen.filter((z) => abgeschlosseneIds.has(z.besuch_id));

  const umsatzWoche = umsatzImZeitraum(zeilenAbgeschlossen, woche.von, woche.bis);
  const rohgewinnMonat = rohgewinnImZeitraum(zeilenAbgeschlossen, monat.von, monat.bis);
  const anzahlKnapp = faecherUnterMindestbestand(faecher, produkte);
  const anzahlBelegt = faecher.filter((f) => f.produkt_id !== null && f.produkt_id !== undefined).length;
  const letzte = letzteKassendifferenz(besuche);
  const entwurf = besuche.some((b) => b.status === "Entwurf");

  // ----- Kachel: letzte Kassendifferenz -----
  let kasseWert = "–";
  let kasseText = "Noch kein Besuch gespeichert.";
  let kasseAuffaellig = false;
  if (letzte) {
    const vomText = "Besuch vom " + datumAnzeigen(datumAlsIso(new Date(letzte.datum_zeit)));
    if (letzte.differenz === null) {
      kasseText = vomText + " · kein Betrag gespeichert.";
    } else {
      kasseWert = (letzte.differenz > 0 ? "+" : "") + euroText(letzte.differenz);
      if (letzte.erwartet === null) {
        kasseText = vomText;
      } else {
        kasseAuffaellig = kassendifferenzAuffaellig(letzte.differenz, letzte.erwartet, toleranzProzent, toleranzEuro);
        kasseText = vomText + (kasseAuffaellig ? " · außerhalb der Toleranz" : " · in Ordnung");
      }
    }
  }

  const meldungen = warnungenErmitteln(faecher, produkte, heute);

  platz.textContent = "";

  const uebersicht = elementBauen("section", "karte");
  uebersicht.appendChild(elementBauen("h2", "", "Überblick"));

  const raster = elementBauen("div", "kacheln");
  raster.appendChild(cockpitKachelBauen(
    "Umsatz diese Woche",
    euroText(umsatzWoche),
    "Woche " + datumAnzeigen(woche.von) + " – " + datumAnzeigen(woche.bis),
    "#auswertung",
    false
  ));
  raster.appendChild(cockpitKachelBauen(
    "Rohgewinn diesen Monat",
    euroText(rohgewinnMonat),
    "Umsatz minus Wareneinsatz · " + datumAnzeigen(monat.von) + " – " + datumAnzeigen(monat.bis),
    "#auswertung",
    false
  ));
  raster.appendChild(cockpitKachelBauen(
    "Fächer unter Mindestbestand",
    String(anzahlKnapp),
    anzahlKnapp === 0
      ? (anzahlBelegt === 0 ? "Noch kein Fach hat ein Produkt." : "Alle belegten Fächer haben genug Bestand.")
      : "von " + anzahlBelegt + (anzahlBelegt === 1 ? " belegtem Fach" : " belegten Fächern"),
    "#faecher",
    anzahlKnapp > 0
  ));
  raster.appendChild(cockpitKachelBauen(
    "Letzte Kassendifferenz",
    kasseWert,
    kasseText,
    "#protokoll",
    kasseAuffaellig
  ));
  uebersicht.appendChild(raster);
  platz.appendChild(uebersicht);

  const knopf = elementBauen("a", "knopf knopf-gross", "Neuer Besuch");
  knopf.href = "#besuch";
  platz.appendChild(knopf);

  if (entwurf) {
    platz.appendChild(elementBauen("p", "klein",
      "Es gibt einen unfertigen Besuch. Der Knopf „Neuer Besuch“ setzt ihn fort."));
  }

  platz.appendChild(warnungsKarteBauen("Warnungen", meldungen,
    meldungen.length > 0
      ? "Fülle knappe Fächer beim nächsten Besuch auf und prüfe abgelaufene Ware im Automaten und im Lager."
      : ""));
}
