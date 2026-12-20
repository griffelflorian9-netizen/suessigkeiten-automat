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

    const statusKarte = elementBauen("section", "karte");
    statusKarte.appendChild(elementBauen("h2", "", "Systemstatus"));
    ["js", "offline", "db", "speicher"].forEach((schluessel) => {
      statusKarte.appendChild(elementBauen("p", "hinweis", systemStatus[schluessel]));
    });
    statusKarte.appendChild(elementBauen("p", "klein", "App-Version: " + APP_VERSION));
    platz.appendChild(statusKarte);
  }
});
