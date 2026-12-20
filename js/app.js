// Startpunkt der App. Aktuell zeigt er nur, dass JavaScript funktioniert.

function heuteAlsText() {
  // Datumsformat TT.MM.JJJJ
  const jetzt = new Date();
  const tag = String(jetzt.getDate()).padStart(2, "0");
  const monat = String(jetzt.getMonth() + 1).padStart(2, "0");
  const jahr = jetzt.getFullYear();
  return tag + "." + monat + "." + jahr;
}

document.getElementById("datum-anzeige").textContent = "Heute ist der " + heuteAlsText() + ".";
document.getElementById("js-status").textContent = "JavaScript funktioniert. ✅";
