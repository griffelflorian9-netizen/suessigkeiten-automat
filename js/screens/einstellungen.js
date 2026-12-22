// Einstellungen: Backup erstellen und importieren (Schritte 23 und 24), Backup-Erinnerung (Schritt 26),
// Daten löschen, Sicherheit (PIN), Lager und der Systemstatus. Weitere Einstellungen kommen später dazu.
bildschirmRegistrieren("einstellungen", {
  titel: "Einstellungen",
  bereich: "mehr",
  zeichnen: function (platz) {
    platz.appendChild(einstellungenBackupKarte());
    platz.appendChild(einstellungenDatenKarte());

    const pinKarte = elementBauen("section", "karte");
    pinKarte.appendChild(elementBauen("h2", "", "Sicherheit"));
    const aendern = elementBauen("button", "knopf knopf-hell", "PIN ändern");
    aendern.type = "button";
    aendern.addEventListener("click", () => pinAendernStarten());
    pinKarte.appendChild(aendern);
    platz.appendChild(pinKarte);

    const lagerKarte = elementBauen("section", "karte");
    lagerKarte.appendChild(elementBauen("h2", "", "Lager"));
    const schalter = elementBauen("label", "schalter");
    const haken = elementBauen("input");
    haken.type = "checkbox";
    haken.checked = true;
    schalter.appendChild(haken);
    schalter.appendChild(elementBauen("span", "", "Warnen, wenn das Lager beim Auffüllen nicht reicht"));
    lagerKarte.appendChild(schalter);
    lagerKarte.appendChild(elementBauen("p", "klein",
      "Wenn du kein Lager führen möchtest, schalte die Warnung aus. Der Lagerbestand wird trotzdem berechnet."));
    einstellungLesen("lager_pruefung_aktiv").then((wert) => { haken.checked = wert !== false; });
    haken.addEventListener("change", () => { einstellungSchreiben("lager_pruefung_aktiv", haken.checked); });
    platz.appendChild(lagerKarte);

    platz.appendChild(einstellungenAbcKarte());
    platz.appendChild(einstellungenDarstellungKarte());

    const statusKarte = elementBauen("section", "karte");
    statusKarte.appendChild(elementBauen("h2", "", "Systemstatus"));
    ["js", "offline", "db", "speicher"].forEach((schluessel) => {
      statusKarte.appendChild(elementBauen("p", "hinweis", systemStatus[schluessel]));
    });
    statusKarte.appendChild(elementBauen("p", "klein", "App-Version: " + APP_VERSION));
    platz.appendChild(statusKarte);
  }
});

// Karte "Backup": zeigt das letzte Backup, erstellt eine Backup-Datei und importiert eine Backup-Datei.
function einstellungenBackupKarte() {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Backup"));
  karte.appendChild(elementBauen("p", "",
    "Deine Daten liegen nur auf diesem Gerät. Wenn du die Websitedaten löschst oder das Handy verlierst, sind sie weg. " +
    "Ein Backup ist eine Datei mit allen Daten und Fotos. Bewahre sie an einem sicheren Ort auf."));
  karte.appendChild(elementBauen("p", "klein",
    "Auf dem Handy (Android) öffnet sich beim Erstellen das Teilen-Menü. Wähle dort einen Ort zum Speichern, " +
    "zum Beispiel Google Drive. Am PC wird die Datei heruntergeladen."));

  const letzteZeile = elementBauen("p", "hinweis", "Letztes Backup: wird geladen ...");
  letzteZeile.setAttribute("aria-live", "polite");
  karte.appendChild(letzteZeile);
  einstellungLesen("letztes_backup_datum").then((wert) => {
    if (!karte.isConnected) return;
    letzteZeile.textContent = wert ? "Letztes Backup: " + datumZeitAnzeigen(wert) : "Noch kein Backup erstellt.";
  }).catch(() => {
    if (karte.isConnected) letzteZeile.textContent = "Letztes Backup: konnte nicht gelesen werden.";
  });

  const knopf = elementBauen("button", "knopf", "Backup erstellen");
  knopf.type = "button";
  const importKnopf = elementBauen("button", "knopf knopf-hell", "Backup importieren");
  importKnopf.type = "button";
  const knopfReihe = elementBauen("div", "knopfreihe");
  knopfReihe.appendChild(knopf);
  knopfReihe.appendChild(importKnopf);
  karte.appendChild(knopfReihe);

  const dateiWahl = elementBauen("input");
  dateiWahl.type = "file";
  dateiWahl.accept = ".json,application/json";
  dateiWahl.hidden = true;
  dateiWahl.setAttribute("aria-label", "Backup-Datei auswählen");
  karte.appendChild(dateiWahl);

  karte.appendChild(elementBauen("p", "klein",
    "Beim Importieren werden ALLE Daten auf diesem Gerät gelöscht und durch die Backup-Datei ersetzt. " +
    "Danach gilt die PIN aus dem Backup. Merke dir diese PIN."));

  // ----- Backup-Erinnerung einstellen -----
  const erinnerung = elementBauen("div", "schwund-box");
  erinnerung.appendChild(elementBauen("h3", "schwund-titel", "Backup-Erinnerung"));
  erinnerung.appendChild(elementBauen("p", "klein",
    "Im Cockpit erscheint eine Erinnerung, wenn das letzte Backup älter ist oder mehrere Besuche zurückliegt."));

  const tageFeld = elementBauen("input", "eingabe");
  tageFeld.type = "number";
  tageFeld.min = "1";
  tageFeld.max = "365";
  tageFeld.step = "1";
  tageFeld.inputMode = "numeric";
  tageFeld.setAttribute("aria-label", "Backup-Erinnerung: älter als so viele Tage");
  erinnerung.appendChild(feldBauen("Älter als (Tage)", tageFeld));

  const besucheFeld = elementBauen("input", "eingabe");
  besucheFeld.type = "number";
  besucheFeld.min = "1";
  besucheFeld.max = "365";
  besucheFeld.step = "1";
  besucheFeld.inputMode = "numeric";
  besucheFeld.setAttribute("aria-label", "Backup-Erinnerung: ab so vielen Besuchen");
  erinnerung.appendChild(feldBauen("Oder Besuche seit dem letzten Backup", besucheFeld));

  const erinnerungStatus = elementBauen("p", "klein");
  erinnerungStatus.setAttribute("role", "status");
  erinnerung.appendChild(erinnerungStatus);
  karte.appendChild(erinnerung);

  einstellungLesen("backup_erinnerung_tage").then((wert) => {
    if (karte.isConnected) tageFeld.value = String(typeof wert === "number" ? wert : 30);
  }).catch(() => { if (karte.isConnected) tageFeld.value = "30"; });
  einstellungLesen("backup_erinnerung_besuche").then((wert) => {
    if (karte.isConnected) besucheFeld.value = String(typeof wert === "number" ? wert : 3);
  }).catch(() => { if (karte.isConnected) besucheFeld.value = "3"; });

  function erinnerungSpeichern(feld, schluessel, standard) {
    const text = feld.value.trim();
    const zahl = Number(text);
    if (!/^\d+$/.test(text) || zahl < 1 || zahl > 365) {
      erinnerungStatus.textContent = "Bitte gib eine ganze Zahl von 1 bis 365 ein.";
      einstellungLesen(schluessel).then((wert) => {
        if (karte.isConnected) feld.value = String(typeof wert === "number" ? wert : standard);
      }).catch(() => { if (karte.isConnected) feld.value = String(standard); });
      return;
    }
    erinnerungStatus.textContent = "";
    einstellungSchreiben(schluessel, zahl).then(() => {
      if (karte.isConnected) erinnerungStatus.textContent = "Backup-Erinnerung gespeichert. ✅";
    }).catch((fehler) => {
      if (karte.isConnected) erinnerungStatus.textContent = "Speichern fehlgeschlagen: " + fehler.message;
    });
  }
  tageFeld.addEventListener("change", () => erinnerungSpeichern(tageFeld, "backup_erinnerung_tage", 30));
  besucheFeld.addEventListener("change", () => erinnerungSpeichern(besucheFeld, "backup_erinnerung_besuche", 3));

  const okMeldung = elementBauen("p", "meldung-ok");
  okMeldung.setAttribute("role", "status");
  okMeldung.hidden = true;
  karte.appendChild(okMeldung);

  const meldung = elementBauen("p", "meldung");
  meldung.setAttribute("role", "alert");
  karte.appendChild(meldung);

  knopf.addEventListener("click", async () => {
    meldung.textContent = "";
    okMeldung.textContent = "";
    okMeldung.hidden = true;
    knopf.disabled = true;

    let backup;
    let ergebnis;
    try {
      backup = await backupErstellen(jetztAlsIso());
      ergebnis = await backupSpeichern(backup.dateiname, backup.text);
    } catch (fehler) {
      knopf.disabled = false;
      meldung.textContent = "Das Backup hat nicht geklappt: " + fehler.message;
      return;
    }
    knopf.disabled = false;

    if (ergebnis === "abgebrochen") {
      meldung.textContent = "Das Teilen wurde abgebrochen. Es wurde kein Backup gespeichert. Versuche es noch einmal.";
      return;
    }

    const jetzt = jetztAlsIso();
    let gespeichert = true;
    try {
      await einstellungSchreiben("letztes_backup_datum", jetzt);
    } catch (fehler) {
      gespeichert = false;
    }
    if (karte.isConnected) {
      letzteZeile.textContent = "Letztes Backup: " + datumZeitAnzeigen(jetzt);
    }
    okMeldung.hidden = false;
    okMeldung.textContent = (ergebnis === "geteilt"
      ? "Backup erstellt und geteilt. ✅ Prüfe, ob die Datei „" + backup.dateiname + "“ am gewünschten Ort gespeichert ist."
      : "Backup erstellt und heruntergeladen. ✅ Die Datei heißt „" + backup.dateiname + "“.") +
      (gespeichert ? "" : " Hinweis: Das Datum des letzten Backups konnte nicht gespeichert werden.");
  });

  // ----- Backup importieren -----
  importKnopf.addEventListener("click", () => dateiWahl.click());

  dateiWahl.addEventListener("change", async () => {
    const datei = dateiWahl.files && dateiWahl.files[0];
    if (!datei) return;
    meldung.textContent = "";
    okMeldung.textContent = "";
    okMeldung.hidden = true;

    let text;
    let daten;
    try {
      text = await backupDateiAlsText(datei);
      daten = backupTextLesen(text);
    } catch (fehler) {
      dateiWahl.value = "";
      meldung.textContent = "Der Import hat nicht geklappt: " + fehler.message;
      return;
    }

    const anzahl = backupDatensaetzeZaehlen(daten);
    const sicher = confirm(
      "Backup importieren?\n\n" +
      "Die Datei enthält " + anzahl + " Datensätze" +
      (daten.erstellt_am ? " (erstellt am " + datumZeitAnzeigen(daten.erstellt_am) + ")" : "") + ".\n\n" +
      "ALLE Daten auf diesem Gerät werden gelöscht und durch das Backup ersetzt: Produkte, Fotos, Fächer, Besuche, Lager, Schwund und Einstellungen.\n" +
      "Auch die PIN aus dem Backup gilt danach. Merke dir diese PIN.\n\n" +
      "Fortfahren?"
    );
    if (!sicher) {
      dateiWahl.value = "";
      meldung.textContent = "Der Import wurde abgebrochen. Es wurde nichts geändert.";
      return;
    }

    importKnopf.disabled = true;
    knopf.disabled = true;
    let ergebnis;
    try {
      ergebnis = await backupImportieren(text);
    } catch (fehler) {
      importKnopf.disabled = false;
      knopf.disabled = false;
      dateiWahl.value = "";
      meldung.textContent = "Der Import hat nicht geklappt: " + fehler.message;
      return;
    }
    importKnopf.disabled = false;
    knopf.disabled = false;
    dateiWahl.value = "";

    okMeldung.hidden = false;
    okMeldung.textContent = "Backup importiert: " + ergebnis.anzahl + " Datensätze sind wieder da. ✅" +
      (ergebnis.erstelltAm ? " Die Daten stammen aus dem Backup vom " + datumZeitAnzeigen(ergebnis.erstelltAm) + "." : "");
    let letztes = null;
    try {
      letztes = await einstellungLesen("letztes_backup_datum");
    } catch (fehler) {
      letztes = null;
    }
    if (karte.isConnected) {
      letzteZeile.textContent = letztes ? "Letztes Backup: " + datumZeitAnzeigen(letztes) : "Noch kein Backup erstellt.";
    }
  });

  return karte;
}

// Karte "ABC-Analyse": Grenzen für A und B einstellen (Schritt 30).
// A bis Prozent und B bis Prozent: ganze Zahlen von 1 bis 99, A muss kleiner als B sein.
function einstellungenAbcKarte() {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "ABC-Analyse"));
  karte.appendChild(elementBauen("p", "",
    "Die ABC-Analyse ordnet deine Produkte nach Rohgewinn. A sind die stärksten Produkte, B die mittleren, C der Rest. " +
    "Stelle hier ein, bis zu welchem kumulierten Anteil am Gesamtgewinn ein Produkt zu A oder B gehört."));
  karte.appendChild(elementBauen("p", "klein",
    "Die Werte gelten für die Auswertung unter „Mehr“ → „Auswertungen“."));

  const aFeld = elementBauen("input", "eingabe");
  aFeld.type = "number";
  aFeld.min = "1";
  aFeld.max = "99";
  aFeld.step = "1";
  aFeld.inputMode = "numeric";
  aFeld.setAttribute("aria-label", "ABC-Analyse: A bis so vielen Prozent");
  karte.appendChild(feldBauen("A bis (Prozent)", aFeld));

  const bFeld = elementBauen("input", "eingabe");
  bFeld.type = "number";
  bFeld.min = "1";
  bFeld.max = "99";
  bFeld.step = "1";
  bFeld.inputMode = "numeric";
  bFeld.setAttribute("aria-label", "ABC-Analyse: B bis so vielen Prozent");
  karte.appendChild(feldBauen("B bis (Prozent)", bFeld));

  const status = elementBauen("p", "klein");
  status.setAttribute("role", "status");
  karte.appendChild(status);

  function felderSetzen(grenzen) {
    const g = abcGrenzenPruefen(grenzen);
    if (karte.isConnected) {
      aFeld.value = String(g[0]);
      bFeld.value = String(g[1]);
    }
  }
  einstellungLesen("abc_grenzen").then(felderSetzen).catch(() => felderSetzen([80, 95]));

  function speichern() {
    const aText = aFeld.value.trim();
    const bText = bFeld.value.trim();
    const a = Number(aText);
    const b = Number(bText);
    if (!/^\d+$/.test(aText) || !/^\d+$/.test(bText) || a < 1 || a > 99 || b < 1 || b > 99 || a >= b) {
      status.textContent = "Bitte gib ganze Zahlen von 1 bis 99 ein. A muss kleiner als B sein.";
      einstellungLesen("abc_grenzen").then(felderSetzen).catch(() => felderSetzen([80, 95]));
      return;
    }
    status.textContent = "";
    einstellungSchreiben("abc_grenzen", [a, b]).then(() => {
      if (karte.isConnected) status.textContent = "ABC-Grenzen gespeichert. ✅";
    }).catch((fehler) => {
      if (karte.isConnected) status.textContent = "Speichern fehlgeschlagen: " + fehler.message;
    });
  }
  aFeld.addEventListener("change", speichern);
  bFeld.addEventListener("change", speichern);
  return karte;
}

// Karte "Darstellung": Dunkelmodus ein- und ausschalten (Schritt 36).
function einstellungenDarstellungKarte() {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Darstellung"));
  karte.appendChild(elementBauen("p", "",
    "Schalte hier den Dunkelmodus ein. Dann werden Hintergründe dunkel und Texte hell. " +
    "Die Einstellung gilt auf diesem Gerät. Sie wird im Backup mitgespeichert."));

  const schalter = elementBauen("label", "schalter");
  const haken = elementBauen("input");
  haken.type = "checkbox";
  haken.id = "dunkelmodus-haken";
  haken.setAttribute("aria-label", "Dunkelmodus");
  schalter.appendChild(haken);
  schalter.appendChild(elementBauen("span", "", "Dunkelmodus"));
  karte.appendChild(schalter);

  const status = elementBauen("p", "klein");
  status.setAttribute("role", "status");
  karte.appendChild(status);

  haken.checked = dunkelmodusAktiv();
  einstellungLesen("dunkelmodus").then((wert) => {
    if (karte.isConnected) haken.checked = dunkelmodusPruefen(wert);
  }).catch(() => {});

  haken.addEventListener("change", async () => {
    status.textContent = "";
    try {
      const aktiv = await dunkelmodusSetzen(haken.checked);
      haken.checked = aktiv;
      status.textContent = aktiv ? "Dunkelmodus ist an." : "Dunkelmodus ist aus.";
    } catch (fehler) {
      haken.checked = dunkelmodusAktiv();
      status.textContent = "Speichern fehlgeschlagen: " + fehler.message;
    }
  });
  return karte;
}

// Karte "Daten löschen": setzt die App mit zwei Sicherheitsabfragen komplett zurück.
function einstellungenDatenKarte() {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Daten löschen"));
  karte.appendChild(elementBauen("p", "",
    "Damit fängst du neu an: Alle Produkte, Fotos, Fächer, Besuche, Lagerdaten und Einstellungen werden gelöscht. " +
    "Auch die PIN wird gelöscht und muss neu festgelegt werden. Ohne Backup-Datei sind die Daten danach weg."));

  const knopf = elementBauen("button", "knopf knopf-hell", "Alle Daten löschen");
  knopf.type = "button";
  karte.appendChild(knopf);

  const meldung = elementBauen("p", "meldung");
  meldung.setAttribute("role", "alert");
  karte.appendChild(meldung);

  knopf.addEventListener("click", async () => {
    meldung.textContent = "";
    const erste = confirm(
      "Alle Daten löschen?\n\n" +
      "Dabei werden ALLE Daten auf diesem Gerät gelöscht: Produkte, Fotos, Fächer, Besuche, Lager, Schwund, Protokolle und Einstellungen. " +
      "Auch die PIN wird gelöscht. Nur mit einer Backup-Datei kannst du die Daten danach wieder einspielen.\n\nFortfahren?"
    );
    if (!erste) return;
    const zweite = confirm("Wirklich ALLE Daten unwiderruflich löschen?");
    if (!zweite) return;
    knopf.disabled = true;
    try {
      await backupDatenbankLeeren();
    } catch (fehler) {
      knopf.disabled = false;
      meldung.textContent = "Das Löschen hat nicht geklappt: " + fehler.message;
      return;
    }
    bildschirmAktualisieren("einstellungen");
    await pinUiStarten();
  });

  return karte;
}
