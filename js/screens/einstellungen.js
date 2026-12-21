// Einstellungen. Bis jetzt: PIN ändern und der Systemstatus (Prüfungen, die früher auf der Startseite standen).
// Backup, Erinnerungen und so weiter kommen später dazu.
bildschirmRegistrieren("einstellungen", {
  titel: "Einstellungen",
  bereich: "mehr",
  zeichnen: function (platz) {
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
