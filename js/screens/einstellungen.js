// Einstellungen: Backup (Schritt 23), Sicherheit (PIN), Lager und der Systemstatus.
// Backup importieren, Erinnerungen und weitere Einstellungen kommen später dazu.
bildschirmRegistrieren("einstellungen", {
  titel: "Einstellungen",
  bereich: "mehr",
  zeichnen: function (platz) {
    platz.appendChild(einstellungenBackupKarte());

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

    const statusKarte = elementBauen("section", "karte");
    statusKarte.appendChild(elementBauen("h2", "", "Systemstatus"));
    ["js", "offline", "db", "speicher"].forEach((schluessel) => {
      statusKarte.appendChild(elementBauen("p", "hinweis", systemStatus[schluessel]));
    });
    statusKarte.appendChild(elementBauen("p", "klein", "App-Version: " + APP_VERSION));
    platz.appendChild(statusKarte);
  }
});

// Karte "Backup": zeigt das letzte Backup und erstellt auf Knopfdruck eine Backup-Datei.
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
  karte.appendChild(knopf);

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

  return karte;
}
