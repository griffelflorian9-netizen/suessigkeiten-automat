// Umschalten zwischen den Bildschirmen.
// Jeder Bildschirm meldet sich mit einem Namen an (z. B. "cockpit").
// Die Adresse im Browser sieht dann so aus: ...#cockpit. Dadurch funktioniert auch die Zurück-Taste.

const bildschirme = {};
const STARTBILDSCHIRM = "cockpit";
let aktuellerBildschirm = null;

// Ein Bildschirm meldet sich an. "definition" hat:
//   titel   = Überschrift oben
//   bereich = welcher Punkt in der unteren Menüleiste leuchten soll
//   zeichnen(platz) = Funktion, die den Inhalt in "platz" hineinbaut
function bildschirmRegistrieren(name, definition) {
  bildschirme[name] = definition;
}

// Kleine Hilfsfunktion: baut ein Element (z. B. Überschrift oder Absatz).
function elementBauen(tag, klasse, text) {
  const element = document.createElement(tag);
  if (klasse) element.className = klasse;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Hilfsfunktion für Bildschirme, die noch leer sind: zeigt, was später dort entstehen soll.
function platzhalterBildschirm(name, titel, bereich, beschreibung, punkte) {
  bildschirmRegistrieren(name, {
    titel: titel,
    bereich: bereich,
    zeichnen: function (platz) {
      const karte = elementBauen("section", "karte");
      karte.appendChild(elementBauen("h2", "", titel));
      karte.appendChild(elementBauen("p", "", beschreibung));
      const liste = elementBauen("ul", "punkteliste");
      punkte.forEach((text) => liste.appendChild(elementBauen("li", "", text)));
      karte.appendChild(liste);
      karte.appendChild(elementBauen("p", "klein", "Dieser Bildschirm ist noch leer und wird in einem späteren Schritt gebaut."));
      platz.appendChild(karte);
    }
  });
}

function bildschirmNameAusAdresse() {
  const name = location.hash.replace("#", "");
  return bildschirme[name] ? name : STARTBILDSCHIRM;
}

// Zeigt den Bildschirm, der in der Adresse steht.
function bildschirmZeigen(nachObenScrollen) {
  const name = bildschirmNameAusAdresse();
  const definition = bildschirme[name];
  aktuellerBildschirm = name;

  const platz = document.getElementById("inhalt");
  platz.textContent = "";
  try {
    definition.zeichnen(platz);
  } catch (fehler) {
    platz.appendChild(elementBauen("p", "hinweis", "Dieser Bildschirm konnte nicht angezeigt werden: " + fehler.message));
  }

  document.getElementById("kopf-titel").textContent = definition.titel;
  document.title = definition.titel + " – Süßigkeiten-Automat";

  document.querySelectorAll("#nav a").forEach((link) => {
    const aktiv = link.dataset.bereich === definition.bereich;
    link.classList.toggle("aktiv", aktiv);
    if (aktiv) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  if (nachObenScrollen !== false) window.scrollTo(0, 0);
}

// Zeichnet einen Bildschirm neu, aber nur, wenn er gerade offen ist.
function bildschirmAktualisieren(name) {
  if (aktuellerBildschirm === name) bildschirmZeigen(false);
}

function routerStarten() {
  window.addEventListener("hashchange", () => bildschirmZeigen());
  bildschirmZeigen();
}
