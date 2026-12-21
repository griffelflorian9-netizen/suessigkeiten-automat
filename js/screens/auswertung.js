// Auswertungen (Umsatz, Gewinn, Produkte, Fächer ...).
// Die Auswertungen selbst entstehen in Etappe 7. Hier stehen schon die Warnungen
// zu Mindestbestand und MHD.

let auswertungZeichenNr = 0;

bildschirmRegistrieren("auswertung", {
  titel: "Auswertungen",
  bereich: "mehr",
  zeichnen: function (platz) {
    const meineNr = ++auswertungZeichenNr;
    auswertungZeigen(platz, meineNr);
  }
});

async function auswertungZeigen(platz, meineNr) {
  let faecher;
  let produkte;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
  } catch (fehler) {
    if (meineNr !== auswertungZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Die Warnungen konnten nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== auswertungZeichenNr || aktuellerBildschirm !== "auswertung") return;

  const meldungen = warnungenErmitteln(faecher, produkte, heuteAlsIso());
  platz.textContent = "";

  platz.appendChild(warnungsKarteBauen("Warnungen: Mindestbestand und MHD", meldungen, ""));

  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Auswertungen"));
  karte.appendChild(elementBauen("p", "", "Hier wertest du deine Zahlen aus:"));
  const liste = elementBauen("ul", "punkteliste");
  [
    "Umsatz, Wareneinsatz, Gewinn und Marge nach Woche, Monat und Jahr",
    "Bestseller und Ladenhüter",
    "Verkaufstempo und Reichweite"
  ].forEach((text) => liste.appendChild(elementBauen("li", "", text)));
  karte.appendChild(liste);
  karte.appendChild(elementBauen("p", "klein", "Diese Auswertungen entstehen in einem späteren Schritt. Die Warnungen oben sind bereits aktiv."));
  platz.appendChild(karte);
}
