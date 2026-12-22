// Darstellung: Dunkelmodus (Schritt 36, Spezifikation Abschnitt 4).
// Die Einstellung steht in der Datenbank (Schlüssel "dunkelmodus", true oder false).
// Ist der Dunkelmodus an, bekommt das HTML-Element die Klasse "dunkel". Das CSS in style.css
// färbt dann Hintergründe dunkel und Texte hell. Die Einstellung wird im Backup mitgespeichert.

const DUNKELMODUS_STANDARD = false;

// Wandelt einen gespeicherten Wert in Wahr/Falsch um. Nur klare Ja-Werte schalten den Dunkelmodus ein.
function dunkelmodusPruefen(wert) {
  return wert === true || wert === 1 || wert === "1" || wert === "an" || wert === "ein" || wert === "true";
}

// Setzt oder entfernt die Klasse "dunkel" am HTML-Element. Gibt zurück, ob der Dunkelmodus jetzt an ist.
function dunkelmodusAnwenden(an, dokument) {
  const doc = dokument || (typeof document !== "undefined" ? document : null);
  if (!doc || !doc.documentElement) return false;
  const aktiv = dunkelmodusPruefen(an);
  doc.documentElement.classList.toggle("dunkel", aktiv);
  return aktiv;
}

// Ist der Dunkelmodus gerade an? (Am HTML-Element nachsehen.)
function dunkelmodusAktiv(dokument) {
  const doc = dokument || (typeof document !== "undefined" ? document : null);
  return !!(doc && doc.documentElement && doc.documentElement.classList.contains("dunkel"));
}

// Lädt die Einstellung aus der Datenbank und wendet sie an. Bei einem Fehler bleibt der Dunkelmodus aus.
async function dunkelmodusLaden() {
  let wert = DUNKELMODUS_STANDARD;
  try {
    wert = await einstellungLesen("dunkelmodus");
  } catch (fehler) {
    wert = DUNKELMODUS_STANDARD;
  }
  return dunkelmodusAnwenden(wert);
}

// Schaltet den Dunkelmodus um und speichert die Einstellung. Gibt den neuen Zustand zurück.
async function dunkelmodusSetzen(an) {
  const aktiv = dunkelmodusAnwenden(an);
  await einstellungSchreiben("dunkelmodus", aktiv);
  return aktiv;
}
