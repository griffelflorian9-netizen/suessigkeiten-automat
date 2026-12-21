// Gemeinsame Anzeige der Warnungen (Mindestbestand und MHD) für Cockpit und Auswertungen.
// Die Regeln stehen in checks.js (warnungenErmitteln). Hier ist nur die Oberfläche.

function warnungsKarteBauen(titel, meldungen, hinweisText) {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", titel));

  if (!meldungen || meldungen.length === 0) {
    karte.appendChild(elementBauen("p", "", "✅ Keine Warnungen. Alle Fächer sind ausreichend gefüllt, und kein MHD läuft bald ab."));
    return karte;
  }

  const anzahlWarnungen = meldungen.filter((m) => m.stufe === "warnung").length;
  let zusammenfassung = meldungen.length + (meldungen.length === 1 ? " Meldung" : " Meldungen");
  if (anzahlWarnungen > 0) {
    zusammenfassung += " · " + anzahlWarnungen + (anzahlWarnungen === 1 ? " Warnung" : " Warnungen");
  }
  karte.appendChild(elementBauen("p", "klein", zusammenfassung));

  const liste = elementBauen("ul", "pruefliste warnungsliste");
  const symbole = { fehler: "⛔", warnung: "⚠️", hinweis: "ℹ️" };
  meldungen.forEach((m) => {
    const eintrag = elementBauen("li", "pruef-" + m.stufe);
    eintrag.appendChild(elementBauen("span", "pruef-symbol", symbole[m.stufe]));
    eintrag.appendChild(elementBauen("span", "", m.text));
    liste.appendChild(eintrag);
  });
  karte.appendChild(liste);

  if (hinweisText) {
    karte.appendChild(elementBauen("p", "klein", hinweisText));
  }
  return karte;
}
