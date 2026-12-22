// Cockpit (Startseite).
// Zeigt die vier Kennzahlen-Kacheln (Umsatz diese Woche, Rohgewinn diesen Monat,
// Fächer unter Mindestbestand, letzte Kassendifferenz), die Top-3-Handlungsempfehlungen,
// den Knopf "Neuer Besuch", bei Bedarf die Backup-Erinnerung und die Warnungen
// zu Mindestbestand und MHD.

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
  let belegungen;
  let toleranzProzent;
  let toleranzEuro;
  let letztesBackupDatum;
  let backupTage;
  let backupBesuche;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
    besuche = await db.besuche.toArray();
    zeilen = await db.besuchszeilen.toArray();
    belegungen = await db.fachbelegungen.toArray();
    toleranzProzent = await einstellungLesen("kassentoleranz_prozent");
    toleranzEuro = await einstellungLesen("kassentoleranz_euro");
    letztesBackupDatum = await einstellungLesen("letztes_backup_datum");
    backupTage = await einstellungLesen("backup_erinnerung_tage");
    backupBesuche = await einstellungLesen("backup_erinnerung_besuche");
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

  // Backup-Erinnerung und Top-3-Empfehlungen
  const backupInfo = backupErinnerungPruefen(besuche, letztesBackupDatum, heute, backupTage, backupBesuche);
  const empfehlungen = empfehlungenErmitteln({
    heute: heute,
    faecher: faecher,
    produkte: produkte,
    zeilen: zeilenAbgeschlossen,
    belegungen: belegungen,
    letzteKasse: letzte,
    toleranzProzent: toleranzProzent,
    toleranzEuro: toleranzEuro,
    backup: backupInfo
  });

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

  platz.appendChild(cockpitEmpfehlungenKarteBauen(empfehlungen));

  // Nächster sinnvoller Besuch (Schritt 31, Spezifikation 9.7)
  const naechsterBesuch = naechsterBesuchErmitteln(zeilenAbgeschlossen, produkte, faecher, heute);
  platz.appendChild(cockpitNaechsterBesuchKarteBauen(naechsterBesuch));

  const knopf = elementBauen("a", "knopf knopf-gross", "Neuer Besuch");
  knopf.href = "#besuch";
  platz.appendChild(knopf);

  if (entwurf) {
    platz.appendChild(elementBauen("p", "klein",
      "Es gibt einen unfertigen Besuch. Der Knopf „Neuer Besuch“ setzt ihn fort."));
  }

  if (backupInfo.faellig) {
    platz.appendChild(cockpitBackupKarteBauen(backupInfo));
  }

  platz.appendChild(warnungsKarteBauen("Warnungen", meldungen,
    meldungen.length > 0
      ? "Fülle knappe Fächer beim nächsten Besuch auf und prüfe abgelaufene Ware im Automaten und im Lager."
      : ""));
}

// Karte "Empfehlungen": zeigt die drei wichtigsten Handlungsempfehlungen.
function cockpitEmpfehlungenKarteBauen(empfehlungen) {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Empfehlungen"));
  if (!empfehlungen || empfehlungen.length === 0) {
    karte.appendChild(elementBauen("p", "", "✅ Zurzeit keine Empfehlungen. Alles ist in Ordnung."));
    return karte;
  }
  karte.appendChild(elementBauen("p", "klein", "Die drei wichtigsten Punkte zuerst. Tippe auf einen Punkt, um dorthin zu gehen."));
  const liste = elementBauen("ol", "empfehlungen");
  empfehlungen.slice(0, 3).forEach((e, i) => {
    const eintrag = elementBauen("li", "empfehlung empfehlung-p" + e.prioritaet);
    const link = elementBauen("a", "empfehlung-link");
    link.href = e.ziel;
    link.appendChild(elementBauen("span", "empfehlung-nr", String(i + 1)));
    link.appendChild(elementBauen("span", "empfehlung-text", e.text));
    eintrag.appendChild(link);
    liste.appendChild(eintrag);
  });
  karte.appendChild(liste);
  return karte;
}

// Karte "Nächster Besuch": Vorschlag, wann der nächste Besuch sinnvoll ist (Schritt 31).
function cockpitNaechsterBesuchKarteBauen(info) {
  const karte = elementBauen("section", "karte naechster-besuch");
  karte.appendChild(elementBauen("h2", "", "Nächster Besuch"));
  if (!info || info.tage === null) {
    karte.appendChild(elementBauen("p", "",
      "Noch keine Verkaufsdaten für einen Vorschlag. Sobald du Besuche gespeichert hast, zeigt die App hier, " +
      "wann der nächste Besuch sinnvoll ist."));
    return karte;
  }
  const text = info.tage === 0
    ? "Nächster Besuch sinnvoll jetzt."
    : "Nächster Besuch sinnvoll in ca. " + info.tage + (info.tage === 1 ? " Tag." : " Tagen.");
  karte.appendChild(elementBauen("p", "naechster-besuch-text", text));
  if (info.engstesFach) {
    const f = info.engstesFach;
    let zusatz;
    if (f.tageBisMindestbestand < 0) {
      zusatz = "Der Bestand in Fach " + f.fachNummer + " („" + f.produktName + "“) liegt unter dem Mindestbestand (" +
        f.mindestbestand + " Stück).";
    } else {
      zusatz = "Engstes Fach: Fach " + f.fachNummer + " („" + f.produktName + "\u201c). Der Bestand reicht noch ca. " +
        tageKurzText(f.tageBisMindestbestand) + " bis zum Mindestbestand (" + f.mindestbestand + " Stück).";
    }
    karte.appendChild(elementBauen("p", "klein", zusatz));
  }
  karte.appendChild(elementBauen("p", "klein", "Der Vorschlag ist ein Anhaltspunkt. Passe ihn an deinen Alltag an."));
  return karte;
}

// Karte "Backup-Erinnerung": erscheint nur, wenn das Backup fällig ist.
function cockpitBackupKarteBauen(info) {
  const karte = elementBauen("section", "karte backup-erinnerung");
  karte.appendChild(elementBauen("h2", "", "Backup-Erinnerung"));
  const teile = [];
  if (!info.hatteBackup) teile.push("Du hast noch kein Backup erstellt.");
  if (info.tageSeit !== null && info.tageSeit > info.tageGrenze) {
    teile.push(info.hatteBackup
      ? "Das letzte Backup ist " + info.tageSeit + " Tage alt."
      : "Der erste Besuch ist " + info.tageSeit + " Tage her.");
  }
  if (info.besucheSeit >= info.besucheGrenze) {
    if (info.hatteBackup) {
      teile.push("Seit dem letzten Backup gab es " + info.besucheSeit +
        (info.besucheSeit === 1 ? " Besuch." : " Besuche."));
    } else {
      teile.push("Du hast schon " + info.besucheSeit +
        (info.besucheSeit === 1 ? " Besuch" : " Besuche") + " gespeichert.");
    }
  }
  karte.appendChild(elementBauen("p", "",
    teile.join(" ") + " Deine Daten liegen nur auf diesem Gerät. Erstelle jetzt ein Backup, damit sie nicht verloren gehen."));
  const link = elementBauen("a", "knopf knopf-hell", "Zum Backup");
  link.href = "#einstellungen";
  karte.appendChild(link);
  return karte;
}
