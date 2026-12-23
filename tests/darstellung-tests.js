// Testfälle für js/darstellung.js: Dunkelmodus-Wert prüfen, Klasse setzen und entfernen.
// Die Tests brauchen keinen Browser; für das HTML-Element wird ein kleines Fake-Dokument benutzt.

function fakeDokument() {
  const klassen = new Set();
  return {
    documentElement: {
      classList: {
        toggle(name, force) {
          if (force) klassen.add(name);
          else klassen.delete(name);
          return !!force;
        },
        contains(name) {
          return klassen.has(name);
        }
      }
    }
  };
}

const DARSTELLUNG_TESTS = [
  { name: "Dunkelmodus prüfen: nur klare Ja-Werte schalten ihn ein", lauf() {
    gleich(dunkelmodusPruefen(true), true);
    gleich(dunkelmodusPruefen(1), true);
    gleich(dunkelmodusPruefen("1"), true);
    gleich(dunkelmodusPruefen("an"), true);
    gleich(dunkelmodusPruefen("ein"), true);
    gleich(dunkelmodusPruefen("true"), true);
    gleich(dunkelmodusPruefen(false), false);
    gleich(dunkelmodusPruefen(0), false);
    gleich(dunkelmodusPruefen("0"), false);
    gleich(dunkelmodusPruefen("aus"), false);
    gleich(dunkelmodusPruefen(""), false);
    gleich(dunkelmodusPruefen(null), false);
    gleich(dunkelmodusPruefen(undefined), false);
    gleich(dunkelmodusPruefen("nein"), false);
    gleich(dunkelmodusPruefen({}), false);
  } },
  { name: "Dunkelmodus anwenden: Klasse dunkel wird gesetzt und wieder entfernt", lauf() {
    const doc = fakeDokument();
    gleich(dunkelmodusAnwenden(true, doc), true);
    gleich(doc.documentElement.classList.contains("dunkel"), true);
    gleich(dunkelmodusAktiv(doc), true);
    gleich(dunkelmodusAnwenden("an", doc), true);
    gleich(dunkelmodusAktiv(doc), true);
    gleich(dunkelmodusAnwenden(false, doc), false);
    gleich(doc.documentElement.classList.contains("dunkel"), false);
    gleich(dunkelmodusAktiv(doc), false);
    gleich(dunkelmodusAnwenden("aus", doc), false);
    gleich(dunkelmodusAktiv(doc), false);
  } },
  { name: "Dunkelmodus anwenden: ohne HTML-Element passiert nichts", lauf() {
    const kaputt = {};
    gleich(dunkelmodusAnwenden(true, kaputt), false);
    gleich(dunkelmodusAktiv(kaputt), false);
  } },
  { name: "Dunkelmodus Standard: aus", lauf() {
    gleich(DUNKELMODUS_STANDARD, false);
  } }
];
