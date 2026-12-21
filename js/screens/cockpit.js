// Cockpit (Startseite).
// Zeigt die Warnungen zu Mindestbestand und MHD. Die Kennzahlen-Kacheln, die Top-3-Empfehlungen
// und die Backup-Erinnerung kommen in Etappe 6 (Schritte 25 und 26).

let cockpitZeichenNr = 0;

bildschirmRegistrieren("cockpit", {
  titel: "Cockpit",
  bereich: "cockpit",
  zeichnen: function (platz) {
    const meineNr = ++cockpitZeichenNr;
    cockpitZeigen(platz, meineNr);
  }
});

async function cockpitZeigen(platz, meineNr) {
  let faecher;
  let produkte;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
  } catch (fehler) {
    if (meineNr !== cockpitZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Die Warnungen konnten nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== cockpitZeichenNr || aktuellerBildschirm !== "cockpit") return;

  const meldungen = warnungenErmitteln(faecher, produkte, heuteAlsIso());

  platz.textContent = "";

  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Willkommen"));
  karte.appendChild(elementBauen("p", "",
    "Hier siehst du später auf einen Blick: Umsatz diese Woche, Gewinn dieses Monats, Fächer mit knappem Bestand, " +
    "die letzte Kassendifferenz und die wichtigsten Handlungsempfehlungen."));
  karte.appendChild(elementBauen("p", "klein",
    "Warnungen zu Mindestbestand und MHD siehst du schon jetzt. Die Kennzahlen-Kacheln folgen in einem späteren Schritt."));
  platz.appendChild(karte);

  platz.appendChild(warnungsKarteBauen("Warnungen", meldungen,
    meldungen.length > 0
      ? "Fülle knappe Fächer beim nächsten Besuch auf und prüfe abgelaufene Ware im Automaten und im Lager."
      : ""));

  const knopf = elementBauen("a", "knopf knopf-gross", "Neuer Besuch");
  knopf.href = "#besuch";
  platz.appendChild(knopf);
}
