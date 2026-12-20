// Cockpit (Startseite). Die Kennzahlen und Empfehlungen kommen in einem späteren Schritt.
bildschirmRegistrieren("cockpit", {
  titel: "Cockpit",
  bereich: "cockpit",
  zeichnen: function (platz) {
    const karte = elementBauen("section", "karte");
    karte.appendChild(elementBauen("h2", "", "Willkommen"));
    karte.appendChild(elementBauen("p", "", "Hier siehst du später auf einen Blick: Umsatz diese Woche, Gewinn dieses Monats, Fächer mit knappem Bestand, die letzte Kassendifferenz und die wichtigsten Handlungsempfehlungen."));
    karte.appendChild(elementBauen("p", "klein", "Dieser Bildschirm ist noch leer und wird in einem späteren Schritt gebaut."));
    platz.appendChild(karte);

    const knopf = elementBauen("a", "knopf knopf-gross", "Neuer Besuch");
    knopf.href = "#besuch";
    platz.appendChild(knopf);
  }
});
